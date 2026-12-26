import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { hasAdminRole, resolvePermissionsForRoles } from './constants/role-permissions';
import { SellerOwnershipGuard } from './guards/auth.guards';
import { CryptoService } from './services/crypto.service';
import { PasswordService } from './services/password.service';
import { TokenService } from './services/token.service';
import { TotpService } from './services/totp.service';

describe('Phase 5 auth, RBAC, MFA & security services', () => {
  it('hashes and verifies passwords with Argon2id (pure WASM) and enforces min 15 chars', async () => {
    const pwd = new PasswordService();
    expect(() => pwd.validatePasswordPolicy('short')).toThrow(BadRequestException);
    expect(() => pwd.validatePasswordPolicy('password12345678')).toThrow(BadRequestException);

    const passphrase = 'correct horse battery staple skinfinity';
    const hash = await pwd.hashPassword(passphrase);
    expect(hash.startsWith('$argon2id$v=19$')).toBe(true);
    expect(await pwd.verifyPassword(hash, passphrase)).toBe(true);
    expect(await pwd.verifyPassword(hash, 'wrong passphrase entirely')).toBe(false);
    expect(pwd.needsRehash(hash)).toBe(false);
  });

  it('encrypts/decrypts TOTP secrets with AES-256-GCM and hashes tokens securely', () => {
    const crypto = new CryptoService();
    const key = 'a-very-strong-mfa-encryption-key-32bytes';
    const secret = 'JBSWY3DPEHPK3PXP';
    const ciphertext = crypto.encryptSecret(secret, key);
    expect(ciphertext).not.toContain(secret);
    expect(crypto.decryptSecret(ciphertext, key)).toBe(secret);

    const token = crypto.generateOpaqueToken(32);
    const hash = crypto.sha256Hex(token);
    expect(hash).toHaveLength(64);
    expect(crypto.safeEqualHex(hash, crypto.sha256Hex(token))).toBe(true);
  });

  it('generates and verifies RFC 6238 TOTP codes and prevents replay', () => {
    const totp = new TotpService();
    const secret = totp.generateBase32Secret();
    const now = Date.now();
    const currentStep = Math.floor(now / 1000 / 30);
    const code = totp.generateCodeForStep(secret, currentStep);

    const first = totp.verifyCode(secret, code, undefined, 1, now);
    expect(first.valid).toBe(true);
    expect(first.matchedStep).toBe(currentStep);

    // Replaying the same step must be rejected
    const replay = totp.verifyCode(secret, code, first.matchedStep, 1, now);
    expect(replay.valid).toBe(false);
  });

  it('matches official RFC 6238 Appendix B SHA-1 test vectors (6-digit truncation)', () => {
    const totp = new TotpService();
    // Base32 encoding of ASCII "12345678901234567890"
    const rfcSecretBase32 = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    const vectors: Array<[number, string]> = [
      [59, '287082'],
      [1_111_111_109, '081804'],
      [1_111_111_111, '050471'],
      [1_234_567_890, '005924'],
      [2_000_000_000, '279037'],
      [20_000_000_000, '353130'],
    ];
    for (const [unixSeconds, expected6] of vectors) {
      const step = Math.floor(unixSeconds / 30);
      expect(totp.generateCodeForStep(rfcSecretBase32, step)).toBe(expected6);
    }
  });

  it('signs and strictly verifies portal-scoped JWT access tokens', () => {
    const config = new ConfigService({
      JWT_ACCESS_SECRET: 'super-strong-test-jwt-secret-key-at-least-32-chars',
    });
    const tokens = new TokenService(config as never);
    const { token } = tokens.signAccessToken('user-1', 'session-1', 'BUYER');

    const payload = tokens.verifyAccessToken(token, 'BUYER');
    expect(payload.sub).toBe('user-1');
    expect(payload.sid).toBe('session-1');

    // Wrong portal audience must fail
    expect(() => tokens.verifyAccessToken(token, 'ADMIN')).toThrow(UnauthorizedException);

    // MFA challenge token cannot be used as an access token
    const mfaToken = tokens.signMfaChallengeToken('admin-1');
    expect(() => tokens.verifyAccessToken(mfaToken, 'ADMIN')).toThrow(UnauthorizedException);
    expect(tokens.verifyMfaChallengeToken(mfaToken).sub).toBe('admin-1');
  });

  it('enforces least-privilege RBAC and seller ownership', () => {
    expect(hasAdminRole(['BUYER'])).toBe(false);
    expect(hasAdminRole(['SELLER_OWNER'])).toBe(false);
    expect(hasAdminRole(['PRODUCT_ADMIN'])).toBe(true);

    const productAdminPerms = resolvePermissionsForRoles(['PRODUCT_ADMIN']);
    expect(productAdminPerms).toContain('product.approve');
    expect(productAdminPerms).not.toContain('settlement.process');

    const guard = new SellerOwnershipGuard();
    const ctxSame = {
      switchToHttp: () => ({
        getRequest: () => ({ user: { sellerId: 'seller-A' }, params: { sellerId: 'seller-A' } }),
      }),
    };
    expect(guard.canActivate(ctxSame as never)).toBe(true);

    const ctxOther = {
      switchToHttp: () => ({
        getRequest: () => ({ user: { sellerId: 'seller-A' }, params: { sellerId: 'seller-B' } }),
      }),
    };
    expect(() => guard.canActivate(ctxOther as never)).toThrow(ForbiddenException);
  });
});
