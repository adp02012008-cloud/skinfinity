import { Injectable } from '@nestjs/common';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import * as QRCode from 'qrcode';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_STEP_SECONDS = 30;
const TOTP_DIGITS = 6;

function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32Decode(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) {
      continue;
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

@Injectable()
export class TotpService {
  generateBase32Secret(byteLength = 20): string {
    return base32Encode(randomBytes(byteLength));
  }

  buildOtpAuthUri(accountEmail: string, secretBase32: string, issuer = 'Skinfinity Admin'): string {
    const label = encodeURIComponent(`${issuer}:${accountEmail}`);
    const encIssuer = encodeURIComponent(issuer);
    return `otpauth://totp/${label}?secret=${secretBase32}&issuer=${encIssuer}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_STEP_SECONDS}`;
  }

  async generateQrDataUrl(otpAuthUri: string): Promise<string> {
    return QRCode.toDataURL(otpAuthUri, { width: 220, margin: 1 });
  }

  generateCodeForStep(secretBase32: string, counterStep: number): string {
    const key = base32Decode(secretBase32);
    const counterBuffer = Buffer.alloc(8);
    counterBuffer.writeBigUInt64BE(BigInt(counterStep));

    const hmac = createHmac('sha1', key).update(counterBuffer).digest();
    const offset = hmac[hmac.length - 1] & 0x0f;
    const binary =
      ((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff);

    return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0');
  }

  verifyCode(
    secretBase32: string,
    code: string,
    lastUsedStep?: number,
    windowSteps = 1,
    nowMs = Date.now(),
  ): { valid: boolean; matchedStep?: number } {
    if (!/^\d{6}$/.test(code)) {
      return { valid: false };
    }

    const currentStep = Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);
    const providedBuffer = Buffer.from(code, 'utf8');

    for (let delta = -windowSteps; delta <= windowSteps; delta += 1) {
      const candidateStep = currentStep + delta;
      // Replay prevention: reject steps already consumed
      if (lastUsedStep !== undefined && candidateStep <= lastUsedStep) {
        continue;
      }
      const expectedBuffer = Buffer.from(this.generateCodeForStep(secretBase32, candidateStep), 'utf8');
      if (timingSafeEqual(providedBuffer, expectedBuffer)) {
        return { valid: true, matchedStep: candidateStep };
      }
    }

    return { valid: false };
  }
}
