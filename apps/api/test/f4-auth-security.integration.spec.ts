import '../src/config/load-env';
import { ConfigService } from '@nestjs/config';
import mongoose, { Types } from 'mongoose';
import { createApiClient } from '../../../packages/api-client/src/index';
import type { AppEnv } from '../src/config/env.validation';
import { COLLECTIONS } from '../src/database/database.constants';
import { AuditLogSchema } from '../src/modules/audit/schemas/audit-log.schema';
import { AuthAuditService } from '../src/modules/auth/services/auth-audit.service';
import { AuthService } from '../src/modules/auth/services/auth.service';
import { CryptoService } from '../src/modules/auth/services/crypto.service';
import { PasswordService } from '../src/modules/auth/services/password.service';
import { TokenService } from '../src/modules/auth/services/token.service';
import { TotpService } from '../src/modules/auth/services/totp.service';
import { SellerSchema } from '../src/modules/sellers/schemas/seller.schema';
import { AddressSchema } from '../src/modules/users/schemas/address.schema';
import { PasswordResetTokenSchema } from '../src/modules/users/schemas/password-reset-token.schema';
import { SellerMembershipSchema } from '../src/modules/users/schemas/seller-membership.schema';
import { SessionSchema } from '../src/modules/users/schemas/session.schema';
import { UserSchema } from '../src/modules/users/schemas/user.schema';

const testUri = process.env.MONGODB_TEST_URI;
const describeLive = testUri ? describe : describe.skip;

describeLive('Batch F4 — Authentication, Token Refresh Concurrency, MFA Replay & Security', () => {
  const runId = `f4-${Date.now().toString(36)}`;
  const mfaKey = `f4_mfa_enc_key_${runId}_padding_32b`;
  const jwtAccessSecret = `f4_jwt_access_${runId}_min_32_bytes_ok`;
  const jwtRefreshSecret = `f4_jwt_refresh_${runId}_min_32_bytes_ok`;
  const testPassword = `Str0ng!Pass#${runId}`;

  let conn: mongoose.Connection;
  let auth: AuthService;
  let passwordSvc: PasswordService;
  let cryptoSvc: CryptoService;
  let tokenSvc: TokenService;
  let totpSvc: TotpService;

  const models: Record<string, mongoose.Model<Record<string, unknown>>> = {};
  const createdUserIds: Types.ObjectId[] = [];

  beforeAll(async () => {
    conn = await mongoose
      .createConnection(testUri!, {
        dbName: 'skinfinity_test',
        serverSelectionTimeoutMS: 10000,
      })
      .asPromise();

    // MANDATORY SAFETY GUARD
    if (conn.db?.databaseName !== 'skinfinity_test') {
      throw new Error(`ABORTING F4 TESTS: expected skinfinity_test, got ${conn.db?.databaseName}`);
    }

    const m = (name: string, schema: mongoose.Schema, collection: string) => {
      models[name] = conn.model<Record<string, unknown>>(name, schema, collection);
      return models[name];
    };

    const User = m('User', UserSchema, COLLECTIONS.USERS);
    const Session = m('Session', SessionSchema, COLLECTIONS.SESSIONS);
    const PasswordResetToken = m('PasswordResetToken', PasswordResetTokenSchema, COLLECTIONS.PASSWORD_RESET_TOKENS);
    const Address = m('Address', AddressSchema, COLLECTIONS.ADDRESSES);
    const Seller = m('Seller', SellerSchema, COLLECTIONS.SELLERS);
    const SellerMembership = m('SellerMembership', SellerMembershipSchema, COLLECTIONS.SELLER_MEMBERSHIPS);
    const AuditLog = m('AuditLog', AuditLogSchema, COLLECTIONS.AUDIT_LOGS);

    const configValues: Record<string, unknown> = {
      NODE_ENV: 'test',
      JWT_ACCESS_SECRET: jwtAccessSecret,
      JWT_REFRESH_SECRET: jwtRefreshSecret,
      JWT_ACCESS_TTL: '15m',
      JWT_REFRESH_TTL: '7d',
      MFA_ENCRYPTION_KEY: mfaKey,
      PASSWORD_PEPPER: '',
    };
    const configService = { get: (k: string) => configValues[k] } as unknown as ConfigService<AppEnv, true>;

    passwordSvc = new PasswordService();
    cryptoSvc = new CryptoService();
    tokenSvc = new TokenService(configService);
    totpSvc = new TotpService();
    const auditSvc = new AuthAuditService(AuditLog as never);

    auth = new AuthService(
      configService,
      passwordSvc,
      cryptoSvc,
      tokenSvc,
      totpSvc,
      auditSvc,
      User as never,
      Session as never,
      PasswordResetToken as never,
      Address as never,
      Seller as never,
      SellerMembership as never,
    );
  }, 30000);

  afterAll(async () => {
    if (!conn) return;
    try {
      if (conn.db?.databaseName === 'skinfinity_test' && createdUserIds.length > 0) {
        await Promise.all([
          models.Session.deleteMany({ userId: { $in: createdUserIds } }),
          models.AuditLog.deleteMany({ actorUserId: { $in: createdUserIds } }),
          models.Address.deleteMany({ userId: { $in: createdUserIds } }),
          models.SellerMembership.deleteMany({ userId: { $in: createdUserIds } }),
          models.User.deleteMany({ _id: { $in: createdUserIds } }),
        ]);
      }
    } finally {
      await conn.close();
    }
  }, 30000);

  const randomPhone = () => `9${Math.floor(100_000_000 + Math.random() * 899_999_999)}`;

  it('enforces real Argon2id login, hides password hashes, and isolates portal account types', async () => {
    const email = `${runId}-buyer@test.local`;
    const reg = await auth.registerBuyer({
      fullName: 'F4 Buyer',
      email,
      phone: randomPhone(),
      password: testPassword,
      acceptTerms: true,
    });
    const buyerId = new Types.ObjectId(reg.response.user!.id);
    createdUserIds.push(buyerId);

    // No passwordHash or MFA secret leaked in response
    const serialized = JSON.stringify(reg.response);
    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain('mfaSecretEncrypted');

    // Valid buyer login works
    const ok = await auth.login({ email, password: testPassword }, 'BUYER');
    expect(ok.response.accessToken).toBeTruthy();

    // Invalid password & nonexistent email rejected
    await expect(auth.login({ email, password: 'WrongPassword123!' }, 'BUYER')).rejects.toThrow();
    await expect(auth.login({ email: `${runId}-nobody@test.local`, password: testPassword }, 'BUYER')).rejects.toThrow();

    // Account-type isolation: Buyer cannot authenticate into SELLER or ADMIN portals
    await expect(auth.login({ email, password: testPassword }, 'SELLER')).rejects.toThrow();
    await expect(auth.login({ email, password: testPassword }, 'ADMIN')).rejects.toThrow();

    // Verify access token signature check rejects tampered token & malformed token
    expect(() => tokenSvc.verifyAccessToken(`${ok.response.accessToken}tampered`)).toThrow();
    expect(() => tokenSvc.verifyAccessToken('not.a.jwt')).toThrow();
    expect(() => tokenSvc.verifyMfaChallengeToken(ok.response.accessToken!)).toThrow();

    // Suspended account blocked from login & refresh
    await models.User.updateOne({ _id: buyerId }, { $set: { accountStatus: 'SUSPENDED' } });
    await expect(auth.login({ email, password: testPassword }, 'BUYER')).rejects.toThrow();
    await expect(auth.rotateRefreshToken(ok.rawRefreshToken)).rejects.toThrow();
  }, 30000);

  it('enforces atomic single-winner refresh rotation and revokes entire family on token reuse', async () => {
    const email = `${runId}-rot@test.local`;
    const reg = await auth.registerBuyer({
      fullName: 'F4 Rot Buyer',
      email,
      phone: randomPhone(),
      password: testPassword,
      acceptTerms: true,
    });
    createdUserIds.push(new Types.ObjectId(reg.response.user!.id));

    const initialRefresh = reg.rawRefreshToken!;

    // 5 concurrent refreshes using the EXACT SAME active refresh token -> strictly 1 succeeds, 4 rejected
    const race = await Promise.allSettled(
      Array.from({ length: 5 }, () => auth.rotateRefreshToken(initialRefresh)),
    );
    const winners = race.filter((r) => r.status === 'fulfilled') as Array<PromiseFulfilledResult<Awaited<ReturnType<AuthService['rotateRefreshToken']>>>>;
    const losers = race.filter((r) => r.status === 'rejected');
    expect(winners.length).toBe(1);
    expect(losers.length).toBe(4);

    const newRefresh = winners[0].value.rawRefreshToken!;
    expect(newRefresh).not.toBe(initialRefresh);

    // Replaying the ALREADY ROTATED token MUST revoke the entire token family!
    await expect(auth.rotateRefreshToken(initialRefresh)).rejects.toThrow();
    // Even the legitimate newest token in that family is now compromised and rejected!
    await expect(auth.rotateRefreshToken(newRefresh)).rejects.toThrow();

    const compromisedCount = await models.Session.countDocuments({
      userId: new Types.ObjectId(reg.response.user!.id),
      status: 'COMPROMISED',
    });
    expect(compromisedCount).toBeGreaterThanOrEqual(1);

    // Fresh login + logout invalidates refresh immediately
    const login2 = await auth.login({ email, password: testPassword }, 'BUYER');
    const decoded = tokenSvc.verifyAccessToken(login2.response.accessToken!);
    await auth.logout(decoded.sid, reg.response.user!.id);
    await expect(auth.rotateRefreshToken(login2.rawRefreshToken)).rejects.toThrow();
  }, 30000);

  it('enforces real Admin TOTP MFA encryption, enrollment, and atomic concurrent replay prevention', async () => {
    const email = `${runId}-admin@test.local`;
    const passwordHash = await passwordSvc.hashPassword(testPassword);
    const adminDoc = await models.User.create({
      fullName: 'F4 Super Admin',
      email,
      normalizedEmail: email.toLowerCase(),
      passwordHash,
      roles: ['SUPER_ADMIN'],
      accountStatus: 'ACTIVE',
      emailVerified: true,
      mfaEnabled: false,
    });
    const adminId = adminDoc._id as Types.ObjectId;
    createdUserIds.push(adminId);

    // Step 1: password login initiates MFA enrollment challenge (NO accessToken issued!)
    const login1 = await auth.login({ email, password: testPassword }, 'ADMIN');
    expect(login1.response.mfaEnrollmentRequired).toBe(true);
    expect(login1.response.accessToken).toBe('');
    expect(login1.response.mfaChallengeToken).toBeTruthy();

    // Challenge token cannot be used as an ordinary access token
    expect(() => tokenSvc.verifyAccessToken(login1.response.mfaChallengeToken!)).toThrow();

    // Step 2: real TOTP setup & confirm enrollment
    const setup = await auth.setupAdminMfa(login1.response.mfaChallengeToken!);
    const storedBefore = (await models.User.findById(adminId).select('+mfaSecretEncrypted').lean()) as unknown as {
      mfaSecretEncrypted: string;
    };
    expect(storedBefore.mfaSecretEncrypted).toBeTruthy();
    expect(storedBefore.mfaSecretEncrypted).not.toBe(setup.manualEntryKey); // encrypted at rest!

    const currentStep = Math.floor(Date.now() / 30_000);
    const enrollCode = totpSvc.generateCodeForStep(setup.manualEntryKey, currentStep);
    const confirmed = await auth.confirmAdminMfaEnrollment({
      challengeToken: login1.response.mfaChallengeToken!,
      code: enrollCode,
    });
    expect(confirmed.response.accessToken).toBeTruthy();
    expect(confirmed.recoveryCodes.length).toBeGreaterThanOrEqual(8);

    // Step 3: Next login requires MFA; invalid TOTP rejected; concurrent replay of valid code allows strictly 1 winner!
    const login2 = await auth.login({ email, password: testPassword }, 'ADMIN');
    expect(login2.response.mfaRequired).toBe(true);
    await expect(
      auth.verifyAdminMfa({ challengeToken: login2.response.mfaChallengeToken!, code: '000000' }),
    ).rejects.toThrow();

    // Advance by +30s step cleanly to avoid colliding with enrollment step inside the same test second
    const nextStepMs = Date.now() + 30_000;
    const realStepNow = Math.floor(Date.now() / 30_000);
    const fakeNowSpy = jest.spyOn(Date, 'now').mockReturnValue(nextStepMs);
    try {
      const nextStep = Math.floor(nextStepMs / 30_000);
      const freshCode = totpSvc.generateCodeForStep(setup.manualEntryKey, nextStep);
      expect(nextStep).toBeGreaterThan(realStepNow);

      const [m1, m2] = await Promise.allSettled([
        auth.verifyAdminMfa({ challengeToken: login2.response.mfaChallengeToken!, code: freshCode }),
        auth.verifyAdminMfa({ challengeToken: login2.response.mfaChallengeToken!, code: freshCode }),
      ]);
      const okCount = [m1, m2].filter((r) => r.status === 'fulfilled').length;
      const failCount = [m1, m2].filter((r) => r.status === 'rejected').length;
      expect(okCount).toBe(1);
      expect(failCount).toBe(1);

      // Sequential replay of same TOTP code MUST also be rejected
      await expect(
        auth.verifyAdminMfa({ challengeToken: login2.response.mfaChallengeToken!, code: freshCode }),
      ).rejects.toThrow();
    } finally {
      fakeNowSpy.mockRestore();
    }
  }, 30000);

  it('coordinates single-flight refresh in @marketplace/api-client for 5, 10, and 20 concurrent 401s', async () => {
    const originalFetch = global.fetch;
    try {
      for (const concurrency of [5, 10, 20]) {
        let refreshCalls = 0;
        let retriedWithFresh = 0;

        global.fetch = jest.fn(async (_url: string | URL | Request, init?: RequestInit) => {
          const authHeader = new Headers(init?.headers).get('Authorization');
          if (authHeader === 'Bearer fresh-token') {
            retriedWithFresh += 1;
            return new Response(JSON.stringify({ success: true, data: { ok: true } }), { status: 200 });
          }
          return new Response(JSON.stringify({ success: false, error: { code: 'UNAUTHENTICATED', message: 'Expired' } }), { status: 401 });
        }) as typeof fetch;

        const client = createApiClient({
          baseUrl: 'https://api.test.local/api/v1',
          onUnauthorized: async () => {
            refreshCalls += 1;
            await new Promise((r) => setTimeout(r, 25));
            return 'fresh-token';
          },
        });

        const results = await Promise.all(
          Array.from({ length: concurrency }, () => client.get('/orders', 'expired-token')),
        );
        expect(results.length).toBe(concurrency);
        expect(refreshCalls).toBe(1);
        expect(retriedWithFresh).toBe(concurrency);
      }

      // Auth bypass paths & 403 Forbidden MUST NEVER trigger refresh
      let bypassRefreshCalls = 0;
      global.fetch = jest.fn(async (url: string | URL | Request) => {
        const u = String(url);
        return new Response(JSON.stringify({ ok: false }), { status: u.includes('/forbidden') ? 403 : 401 });
      }) as typeof fetch;

      const bypassClient = createApiClient({
        baseUrl: 'https://api.test.local/api/v1',
        onUnauthorized: async () => {
          bypassRefreshCalls += 1;
          return 'never';
        },
      });
      await Promise.allSettled([
        bypassClient.post('/auth/login', {}, 'old'),
        bypassClient.post('/auth/refresh', {}, 'old'),
        bypassClient.post('/auth/logout', {}, 'old'),
        bypassClient.get('/forbidden', 'old'),
      ]);
      expect(bypassRefreshCalls).toBe(0);
    } finally {
      global.fetch = originalFetch;
    }
  });
});
