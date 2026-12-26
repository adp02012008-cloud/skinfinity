import { BadRequestException, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { argon2Verify, argon2id } from 'hash-wasm';
import { ERROR_CODES } from '../../../common/constants/error-codes';

// OWASP Password Storage Cheat Sheet baseline for Argon2id (19 MiB, t=2, p=1)
const ARGON2_MEMORY_SIZE = 19_456;
const ARGON2_ITERATIONS = 2;
const ARGON2_PARALLELISM = 1;
const ARGON2_HASH_LENGTH = 32;

const COMMON_WEAK_PASSWORDS = new Set([
  'password12345678',
  '1234567890123456',
  'qwertyuiopasdfgh',
  'letmeinplease123',
  'adminadminadmin1',
  'skinfinity123456',
]);

@Injectable()
export class PasswordService {
  validatePasswordPolicy(password: string): void {
    if (typeof password !== 'string' || password.length < 15) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Password must be at least 15 characters long.',
      });
    }
    if (password.length > 128) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Password must not exceed 128 characters.',
      });
    }
    if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase().replace(/\s+/g, ''))) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Choose a stronger, less common passphrase.',
      });
    }
  }

  async hashPassword(password: string): Promise<string> {
    this.validatePasswordPolicy(password);
    return argon2id({
      password,
      salt: randomBytes(16),
      parallelism: ARGON2_PARALLELISM,
      iterations: ARGON2_ITERATIONS,
      memorySize: ARGON2_MEMORY_SIZE,
      hashLength: ARGON2_HASH_LENGTH,
      outputType: 'encoded',
    });
  }

  async verifyPassword(passwordHash: string, plainPassword: string): Promise<boolean> {
    if (!passwordHash || !plainPassword || plainPassword.length > 128) {
      return false;
    }
    try {
      return await argon2Verify({ password: plainPassword, hash: passwordHash });
    } catch {
      return false;
    }
  }

  needsRehash(passwordHash: string): boolean {
    return !passwordHash.startsWith(
      `$argon2id$v=19$m=${ARGON2_MEMORY_SIZE},t=${ARGON2_ITERATIONS},p=${ARGON2_PARALLELISM}$`,
    );
  }
}
