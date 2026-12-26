import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';

@Injectable()
export class CryptoService {
  generateOpaqueToken(bytes = 48): string {
    return randomBytes(bytes).toString('base64url');
  }

  generateRecoveryCode(): string {
    const raw = randomBytes(5).toString('hex').toUpperCase();
    return `${raw.slice(0, 5)}-${raw.slice(5, 10)}`;
  }

  sha256Hex(value: string): string {
    return createHash('sha256').update(value, 'utf8').digest('hex');
  }

  safeEqualHex(a: string, b: string): boolean {
    if (a.length !== b.length) {
      return false;
    }
    return timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  }

  private deriveAesKey(rawKey: string): Buffer {
    return createHash('sha256').update(rawKey, 'utf8').digest();
  }

  encryptSecret(plaintext: string, encryptionKey: string): string {
    if (!encryptionKey || encryptionKey.length < 16) {
      throw new Error('MFA_ENCRYPTION_KEY must be configured with at least 16 characters');
    }
    const key = this.deriveAesKey(encryptionKey);
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `${iv.toString('base64url')}.${authTag.toString('base64url')}.${encrypted.toString('base64url')}`;
  }

  decryptSecret(ciphertext: string, encryptionKey: string): string {
    const parts = ciphertext.split('.');
    if (parts.length !== 3) {
      throw new Error('Invalid encrypted secret format');
    }
    const [ivB64, tagB64, dataB64] = parts;
    const key = this.deriveAesKey(encryptionKey);
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64url')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  }
}
