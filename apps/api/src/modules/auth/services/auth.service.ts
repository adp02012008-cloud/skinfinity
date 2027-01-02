import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import type {
  AuthSessionResponse,
  AuthenticatedUser,
  PortalContext,
  SessionSummary,
} from '@marketplace/shared-types';
import { ERROR_CODES } from '../../../common/constants/error-codes';
import type { AppEnv } from '../../../config/env.validation';
import type { UserDocument } from '../../users/schemas/user.schema';
import type { SessionDocument } from '../../users/schemas/session.schema';
import type { PasswordResetTokenDocument } from '../../users/schemas/password-reset-token.schema';
import type { AddressDocument } from '../../users/schemas/address.schema';
import type { SellerMembershipDocument } from '../../users/schemas/seller-membership.schema';
import type { SellerDocument } from '../../sellers/schemas/seller.schema';
import { hasAdminRole, resolvePermissionsForRoles } from '../constants/role-permissions';
import type {
  AddressDto,
  ChangePasswordDto,
  LoginDto,
  MfaConfirmDto,
  MfaVerifyDto,
  RegisterDto,
  ResetPasswordDto,
  SellerRegisterDto,
  UpdateProfileDto,
} from '../dto/auth.dto';
import { AuthAuditService } from './auth-audit.service';
import { ReferenceNumberService } from '../../../common/services/reference-number.service';
import { CryptoService } from './crypto.service';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';
import { TotpService } from './totp.service';

const MAX_FAILED_ATTEMPTS = 5;
const THROTTLE_DURATION_MS = 15 * 60 * 1000;
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface IssuedAuthResult {
  response: AuthSessionResponse;
  rawRefreshToken?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly configService: ConfigService<AppEnv, true>,
    private readonly passwordService: PasswordService,
    private readonly cryptoService: CryptoService,
    private readonly tokenService: TokenService,
    private readonly totpService: TotpService,
    private readonly auditService: AuthAuditService,
    @Optional() @InjectModel('User') private readonly userModel?: Model<UserDocument>,
    @Optional() @InjectModel('Session') private readonly sessionModel?: Model<SessionDocument>,
    @Optional() @InjectModel('PasswordResetToken') private readonly resetModel?: Model<PasswordResetTokenDocument>,
    @Optional() @InjectModel('Address') private readonly addressModel?: Model<AddressDocument>,
    @Optional() @InjectModel('Seller') private readonly sellerModel?: Model<SellerDocument>,
    @Optional() @InjectModel('SellerMembership') private readonly membershipModel?: Model<SellerMembershipDocument>,
    @Optional() private readonly refService?: ReferenceNumberService,
  ) {}

  private requireDb(): {
    userModel: Model<UserDocument>;
    sessionModel: Model<SessionDocument>;
    resetModel: Model<PasswordResetTokenDocument>;
    addressModel: Model<AddressDocument>;
    sellerModel: Model<SellerDocument>;
    membershipModel: Model<SellerMembershipDocument>;
  } {
    if (
      !this.userModel ||
      !this.sessionModel ||
      !this.resetModel ||
      !this.addressModel ||
      !this.sellerModel ||
      !this.membershipModel
    ) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.DATABASE_UNAVAILABLE,
        message: 'Database is not configured. Add MONGODB_URI to apps/api/.env.',
      });
    }
    return {
      userModel: this.userModel,
      sessionModel: this.sessionModel,
      resetModel: this.resetModel,
      addressModel: this.addressModel,
      sellerModel: this.sellerModel,
      membershipModel: this.membershipModel,
    };
  }

  private getMfaEncryptionKey(): string {
    const key = this.configService.get('MFA_ENCRYPTION_KEY', { infer: true });
    if (!key || key.length < 16) {
      throw new Error('MFA_ENCRYPTION_KEY must be configured with at least 16 characters');
    }
    return key;
  }

  private toSafeUser(user: UserDocument): AuthenticatedUser {
    return {
      id: user._id.toString(),
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      roles: user.roles,
      permissions: resolvePermissionsForRoles(user.roles),
      accountStatus: user.accountStatus as AuthenticatedUser['accountStatus'],
      emailVerified: Boolean(user.emailVerified),
      mfaEnabled: Boolean(user.mfaEnabled),
    };
  }

  private async issueSession(
    user: UserDocument,
    portalContext: PortalContext,
    deviceInfo?: string,
    mfaVerified = false,
    tokenFamilyId?: string,
  ): Promise<IssuedAuthResult> {
    const { sessionModel, userModel } = this.requireDb();
    const rawRefreshToken = this.cryptoService.generateOpaqueToken(48);
    const refreshTokenHash = this.cryptoService.sha256Hex(rawRefreshToken);
    const familyId = tokenFamilyId ?? this.cryptoService.generateOpaqueToken(16);

    const session = await sessionModel.create({
      userId: user._id,
      refreshTokenHash,
      tokenFamilyId: familyId,
      portalContext,
      mfaVerified,
      status: 'ACTIVE',
      lastActivityAt: new Date(),
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      deviceInfo: deviceInfo?.slice(0, 250),
    });

    await userModel.updateOne(
      { _id: user._id },
      { $set: { lastLoginAt: new Date(), failedLoginAttempts: 0 }, $unset: { loginThrottledUntil: 1 } },
    );

    const { token: accessToken, expiresInSeconds } = this.tokenService.signAccessToken(
      user._id.toString(),
      session._id.toString(),
      portalContext,
    );

    return {
      rawRefreshToken,
      response: {
        user: this.toSafeUser(user),
        accessToken,
        expiresInSeconds,
        portalContext,
      },
    };
  }

  async registerBuyer(dto: RegisterDto, deviceInfo?: string, requestId?: string): Promise<IssuedAuthResult> {
    if (!dto.acceptTerms) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'You must accept the terms and conditions.',
      });
    }

    const { userModel } = this.requireDb();
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await userModel.findOne({ normalizedEmail }).select('_id');
    if (existing) {
      throw new ConflictException({
        code: ERROR_CODES.DUPLICATE_RESOURCE,
        message: 'An account with this email already exists.',
      });
    }

    const passwordHash = await this.passwordService.hashPassword(dto.password);
    const user = await userModel.create({
      fullName: dto.fullName.trim(),
      email: dto.email.trim(),
      normalizedEmail,
      phone: dto.phone?.trim() || undefined,
      passwordHash,
      roles: ['BUYER'], // Server-assigned only; never trust client role input
      accountStatus: 'ACTIVE',
      emailVerified: false, // Never mark verified without a real verification channel
      mfaEnabled: false,
    });

    await this.auditService.record({
      action: 'USER_REGISTERED',
      actorUserId: user._id.toString(),
      actorRole: 'BUYER',
      resourceId: user._id.toString(),
      outcome: 'SUCCESS',
      requestId,
    });

    return this.issueSession(user, 'BUYER', deviceInfo, false);
  }

  async registerSeller(dto: SellerRegisterDto, existingUserId?: string, deviceInfo?: string, requestId?: string) {
    if (!dto.acceptTerms) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'You must accept the seller terms.',
      });
    }

    const { userModel, sellerModel, membershipModel } = this.requireDb();
    let user: UserDocument | null = null;

    if (existingUserId) {
      user = await userModel.findById(existingUserId);
      if (!user || user.accountStatus !== 'ACTIVE') {
        throw new UnauthorizedException({ code: ERROR_CODES.UNAUTHENTICATED, message: 'Active account required.' });
      }
    } else {
      if (!dto.fullName || !dto.email || !dto.password) {
        throw new BadRequestException({
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'Owner name, email, and password are required for new seller registration.',
        });
      }
      const normalizedEmail = dto.email.trim().toLowerCase();
      const exists = await userModel.findOne({ normalizedEmail }).select('_id');
      if (exists) {
        throw new ConflictException({
          code: ERROR_CODES.DUPLICATE_RESOURCE,
          message: 'An account with this email already exists. Sign in first to add a seller store.',
        });
      }
      const passwordHash = await this.passwordService.hashPassword(dto.password);
      user = await userModel.create({
        fullName: dto.fullName.trim(),
        email: dto.email.trim(),
        normalizedEmail,
        phone: dto.phone?.trim() || undefined,
        passwordHash,
        roles: ['BUYER', 'SELLER_OWNER'],
        accountStatus: 'ACTIVE',
        emailVerified: false,
      });
    }

    const baseSlug = dto.storeName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 80);
    const storeSlug = `${baseSlug || 'store'}-${Date.now().toString(36)}`;
    const referenceCode = this.refService ? await this.refService.generate('SEL') : undefined;

    const seller = await sellerModel.create({
      ownerUserId: user._id,
      ...(referenceCode ? { referenceCode } : {}),
      businessName: dto.businessName.trim(),
      storeName: dto.storeName.trim(),
      storeSlug,
      businessType: dto.businessType,
      contactEmail: user.email,
      contactPhone: dto.phone?.trim() || user.phone,
      verificationStatus: 'PENDING', // Never auto-approve sellers
      accountStatus: 'ACTIVE',
    });

    await membershipModel.create({
      sellerId: seller._id,
      userId: user._id,
      sellerRole: 'SELLER_OWNER',
      permissionCodes: resolvePermissionsForRoles(['SELLER_OWNER']),
      status: 'ACTIVE',
    });

    if (!user.roles.includes('SELLER_OWNER')) {
      await userModel.updateOne({ _id: user._id }, { $addToSet: { roles: 'SELLER_OWNER' } });
      user.roles.push('SELLER_OWNER');
    }

    await this.auditService.record({
      action: 'USER_REGISTERED',
      actorUserId: user._id.toString(),
      actorRole: 'SELLER_OWNER',
      resourceType: 'sellers',
      resourceId: seller._id.toString(),
      outcome: 'SUCCESS',
      requestId,
    });

    const sessionResult = await this.issueSession(user, 'SELLER', deviceInfo, false);
    return {
      ...sessionResult,
      seller: {
        id: seller._id.toString(),
        storeName: seller.storeName,
        storeSlug: seller.storeSlug,
        verificationStatus: seller.verificationStatus,
        accountStatus: seller.accountStatus,
      },
    };
  }

  private async verifyCredentials(email: string, password: string, requestId?: string): Promise<UserDocument> {
    const { userModel } = this.requireDb();
    const normalizedEmail = email.trim().toLowerCase();
    const user = await userModel
      .findOne({ normalizedEmail })
      .select('+passwordHash +failedLoginAttempts +loginThrottledUntil +mfaSecretEncrypted +mfaRecoveryCodeHashes +mfaLastUsedStep');

    if (!user) {
      await this.auditService.record({ action: 'LOGIN_FAILED', outcome: 'FAILURE', requestId });
      throw new UnauthorizedException({
        code: ERROR_CODES.UNAUTHENTICATED,
        message: 'Invalid email or password.',
      });
    }

    if (user.loginThrottledUntil && user.loginThrottledUntil.getTime() > Date.now()) {
      throw new ForbiddenException({
        code: ERROR_CODES.RATE_LIMIT_EXCEEDED,
        message: 'Too many failed login attempts. Please wait and try again.',
      });
    }

    if (user.accountStatus !== 'ACTIVE') {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message: 'This account is not active.',
      });
    }

    const valid = await this.passwordService.verifyPassword(user.passwordHash, password);
    if (!valid) {
      const nextAttempts = (user.failedLoginAttempts ?? 0) + 1;
      const update: Record<string, unknown> = { failedLoginAttempts: nextAttempts };
      if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
        update.loginThrottledUntil = new Date(Date.now() + THROTTLE_DURATION_MS);
      }
      await userModel.updateOne({ _id: user._id }, { $set: update });
      await this.auditService.record({
        action: 'LOGIN_FAILED',
        actorUserId: user._id.toString(),
        outcome: 'FAILURE',
        requestId,
      });
      throw new UnauthorizedException({
        code: ERROR_CODES.UNAUTHENTICATED,
        message: 'Invalid email or password.',
      });
    }

    return user;
  }

  async login(
    dto: LoginDto,
    portalContext: PortalContext,
    deviceInfo?: string,
    requestId?: string,
  ): Promise<IssuedAuthResult> {
    const user = await this.verifyCredentials(dto.email, dto.password, requestId);

    if (portalContext === 'ADMIN') {
      if (!hasAdminRole(user.roles)) {
        await this.auditService.record({
          action: 'LOGIN_FAILED',
          actorUserId: user._id.toString(),
          outcome: 'DENIED',
          requestId,
        });
        throw new ForbiddenException({
          code: ERROR_CODES.FORBIDDEN,
          message: 'Administrator access is required.',
        });
      }
      const challengeToken = this.tokenService.signMfaChallengeToken(user._id.toString());
      return {
        response: {
          user: this.toSafeUser(user),
          accessToken: '',
          expiresInSeconds: 0,
          portalContext: 'ADMIN',
          mfaRequired: user.mfaEnabled,
          mfaEnrollmentRequired: !user.mfaEnabled,
          mfaChallengeToken: challengeToken,
        },
      };
    }

    if (portalContext === 'SELLER') {
      const { membershipModel } = this.requireDb();
      const memberships = await membershipModel.find({ userId: user._id, status: 'ACTIVE' }).select('_id');
      if (memberships.length === 0) {
        throw new ForbiddenException({
          code: ERROR_CODES.FORBIDDEN,
          message: 'No active seller membership found for this account.',
        });
      }
    }

    const result = await this.issueSession(user, portalContext, deviceInfo, false);
    await this.auditService.record({
      action: 'LOGIN_SUCCEEDED',
      actorUserId: user._id.toString(),
      actorRole: portalContext,
      outcome: 'SUCCESS',
      requestId,
    });
    return result;
  }

  async setupAdminMfa(challengeToken: string) {
    const payload = this.tokenService.verifyMfaChallengeToken(challengeToken);
    const { userModel } = this.requireDb();
    const user = await userModel.findById(payload.sub);
    if (!user || !hasAdminRole(user.roles)) {
      throw new ForbiddenException({ code: ERROR_CODES.FORBIDDEN, message: 'Admin access required.' });
    }
    if (user.mfaEnabled) {
      throw new ConflictException({ code: ERROR_CODES.CONFLICT, message: 'MFA is already enabled.' });
    }

    const secretBase32 = this.totpService.generateBase32Secret();
    const encrypted = this.cryptoService.encryptSecret(secretBase32, this.getMfaEncryptionKey());
    const otpAuthUri = this.totpService.buildOtpAuthUri(user.email, secretBase32);
    const qrCodeDataUrl = await this.totpService.generateQrDataUrl(otpAuthUri);

    await userModel.updateOne({ _id: user._id }, { $set: { mfaSecretEncrypted: encrypted } });

    return {
      qrCodeDataUrl,
      manualEntryKey: secretBase32,
    };
  }

  async confirmAdminMfaEnrollment(dto: MfaConfirmDto, deviceInfo?: string, requestId?: string) {
    const payload = this.tokenService.verifyMfaChallengeToken(dto.challengeToken);
    const { userModel } = this.requireDb();
    const user = await userModel.findById(payload.sub).select('+mfaSecretEncrypted +mfaLastUsedStep');
    if (!user || !user.mfaSecretEncrypted || !hasAdminRole(user.roles)) {
      throw new ForbiddenException({ code: ERROR_CODES.FORBIDDEN, message: 'MFA setup not initiated.' });
    }

    const secret = this.cryptoService.decryptSecret(user.mfaSecretEncrypted, this.getMfaEncryptionKey());
    const check = this.totpService.verifyCode(secret, dto.code, user.mfaLastUsedStep);
    if (!check.valid) {
      throw new UnauthorizedException({ code: ERROR_CODES.UNAUTHENTICATED, message: 'Invalid authenticator code.' });
    }

    const recoveryCodes = Array.from({ length: 8 }, () => this.cryptoService.generateRecoveryCode());
    const recoveryHashes = recoveryCodes.map((code) => this.cryptoService.sha256Hex(code));

    await userModel.updateOne(
      { _id: user._id },
      {
        $set: {
          mfaEnabled: true,
          mfaRecoveryCodeHashes: recoveryHashes,
          mfaLastUsedStep: check.matchedStep,
        },
      },
    );

    user.mfaEnabled = true;
    await this.auditService.record({
      action: 'ADMIN_MFA_ENABLED',
      actorUserId: user._id.toString(),
      actorRole: 'ADMIN',
      outcome: 'SUCCESS',
      requestId,
    });

    const sessionResult = await this.issueSession(user, 'ADMIN', deviceInfo, true);
    return { ...sessionResult, recoveryCodes };
  }

  async verifyAdminMfa(dto: MfaVerifyDto, deviceInfo?: string, requestId?: string): Promise<IssuedAuthResult> {
    const payload = this.tokenService.verifyMfaChallengeToken(dto.challengeToken);
    const { userModel } = this.requireDb();
    const user = await userModel
      .findById(payload.sub)
      .select('+mfaSecretEncrypted +mfaRecoveryCodeHashes +mfaLastUsedStep');

    if (!user || !user.mfaEnabled || !hasAdminRole(user.roles)) {
      throw new ForbiddenException({ code: ERROR_CODES.FORBIDDEN, message: 'Admin MFA is not enabled.' });
    }

    if (dto.code && user.mfaSecretEncrypted) {
      const secret = this.cryptoService.decryptSecret(user.mfaSecretEncrypted, this.getMfaEncryptionKey());
      const check = this.totpService.verifyCode(secret, dto.code, user.mfaLastUsedStep);
      if (!check.valid || check.matchedStep === undefined) {
        await this.auditService.record({ action: 'ADMIN_MFA_FAILED', actorUserId: user._id.toString(), outcome: 'FAILURE', requestId });
        throw new UnauthorizedException({ code: ERROR_CODES.UNAUTHENTICATED, message: 'Invalid authenticator code.' });
      }
      const claimed = await userModel.findOneAndUpdate(
        {
          _id: user._id,
          $or: [
            { mfaLastUsedStep: { $exists: false } },
            { mfaLastUsedStep: null },
            { mfaLastUsedStep: { $lt: check.matchedStep } },
          ],
        },
        { $set: { mfaLastUsedStep: check.matchedStep } },
        { new: true },
      );
      if (!claimed) {
        await this.auditService.record({ action: 'ADMIN_MFA_FAILED', actorUserId: user._id.toString(), outcome: 'FAILURE', requestId });
        throw new UnauthorizedException({ code: ERROR_CODES.UNAUTHENTICATED, message: 'Authenticator code already used.' });
      }
    } else if (dto.recoveryCode) {
      const candidateHash = this.cryptoService.sha256Hex(dto.recoveryCode.trim().toUpperCase());
      const matchIndex = user.mfaRecoveryCodeHashes.findIndex((h) => this.cryptoService.safeEqualHex(h, candidateHash));
      if (matchIndex === -1) {
        await this.auditService.record({ action: 'ADMIN_MFA_FAILED', actorUserId: user._id.toString(), outcome: 'FAILURE', requestId });
        throw new UnauthorizedException({ code: ERROR_CODES.UNAUTHENTICATED, message: 'Invalid recovery code.' });
      }
      const remaining = [...user.mfaRecoveryCodeHashes];
      remaining.splice(matchIndex, 1);
      await userModel.updateOne({ _id: user._id }, { $set: { mfaRecoveryCodeHashes: remaining } });
      await this.auditService.record({ action: 'ADMIN_MFA_RECOVERY_USED', actorUserId: user._id.toString(), outcome: 'SUCCESS', requestId });
    } else {
      throw new BadRequestException({ code: ERROR_CODES.VALIDATION_ERROR, message: 'Provide a 6-digit code or recovery code.' });
    }

    return this.issueSession(user, 'ADMIN', deviceInfo, true);
  }

  async rotateRefreshToken(rawRefreshToken: string | undefined, deviceInfo?: string, requestId?: string): Promise<IssuedAuthResult> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException({ code: ERROR_CODES.UNAUTHENTICATED, message: 'Refresh token required.' });
    }
    const { sessionModel, userModel } = this.requireDb();
    const tokenHash = this.cryptoService.sha256Hex(rawRefreshToken);

    const existing = await sessionModel.findOne({ refreshTokenHash: tokenHash }).select('+refreshTokenHash');
    if (!existing) {
      throw new UnauthorizedException({ code: ERROR_CODES.UNAUTHENTICATED, message: 'Invalid refresh token.' });
    }

    // Reuse detection: if an already rotated token is replayed, revoke entire token family!
    if (existing.status === 'ROTATED') {
      await sessionModel.updateMany(
        { tokenFamilyId: existing.tokenFamilyId, status: 'ACTIVE' },
        { $set: { status: 'COMPROMISED', revokedAt: new Date(), revocationReason: 'TOKEN_REUSE_DETECTED' } },
      );
      await this.auditService.record({
        action: 'TOKEN_REUSE_DETECTED',
        actorUserId: existing.userId.toString(),
        outcome: 'DENIED',
        requestId,
      });
      throw new UnauthorizedException({ code: ERROR_CODES.UNAUTHENTICATED, message: 'Session compromised. Please log in again.' });
    }

    if (existing.status !== 'ACTIVE' || existing.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException({ code: ERROR_CODES.UNAUTHENTICATED, message: 'Session expired or revoked.' });
    }

    const user = await userModel.findById(existing.userId);
    if (!user || user.accountStatus !== 'ACTIVE') {
      throw new ForbiddenException({ code: ERROR_CODES.FORBIDDEN, message: 'Account is not active.' });
    }

    const claimed = await sessionModel.findOneAndUpdate(
      { _id: existing._id, status: 'ACTIVE' },
      { $set: { status: 'ROTATED', lastActivityAt: new Date() } },
      { new: true },
    );
    if (!claimed) {
      throw new UnauthorizedException({ code: ERROR_CODES.UNAUTHENTICATED, message: 'Refresh token already rotated.' });
    }

    return this.issueSession(
      user,
      existing.portalContext as PortalContext,
      deviceInfo ?? existing.deviceInfo,
      Boolean(existing.mfaVerified),
      existing.tokenFamilyId,
    );
  }

  async logout(sessionId: string, userId: string, requestId?: string): Promise<void> {
    const { sessionModel } = this.requireDb();
    await sessionModel.updateOne(
      { _id: new Types.ObjectId(sessionId), userId: new Types.ObjectId(userId) },
      { $set: { status: 'REVOKED', revokedAt: new Date(), revocationReason: 'USER_LOGOUT' } },
    );
    await this.auditService.record({ action: 'LOGOUT', actorUserId: userId, outcome: 'SUCCESS', requestId });
  }

  async logoutAll(userId: string, requestId?: string): Promise<void> {
    const { sessionModel } = this.requireDb();
    await sessionModel.updateMany(
      { userId: new Types.ObjectId(userId), status: 'ACTIVE' },
      { $set: { status: 'REVOKED', revokedAt: new Date(), revocationReason: 'LOGOUT_ALL' } },
    );
    await this.auditService.record({ action: 'SESSION_REVOKED', actorUserId: userId, outcome: 'SUCCESS', requestId });
  }

  async getMe(userId: string): Promise<AuthenticatedUser> {
    const { userModel, membershipModel, sellerModel } = this.requireDb();
    const user = await userModel.findById(userId);
    if (!user) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'User not found.' });
    }
    const safeUser = this.toSafeUser(user);
    const memberships = await membershipModel.find({ userId: user._id, status: 'ACTIVE' });
    if (memberships.length > 0) {
      const sellerIds = memberships.map((m) => m.sellerId);
      const sellers = await sellerModel.find({ _id: { $in: sellerIds } });
      const sellerMap = new Map(sellers.map((s) => [s._id.toString(), s]));
      safeUser.sellerMemberships = memberships
        .map((m) => {
          const s = sellerMap.get(m.sellerId.toString());
          if (!s) return null;
          return {
            sellerId: s._id.toString(),
            storeName: s.storeName,
            storeSlug: s.storeSlug,
            sellerRole: m.sellerRole as 'SELLER_OWNER' | 'SELLER_MANAGER' | 'SELLER_STAFF',
            verificationStatus: s.verificationStatus as 'DRAFT' | 'PENDING' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED',
            accountStatus: s.accountStatus as 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED',
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);
    }
    return safeUser;
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<AuthenticatedUser> {
    const { userModel } = this.requireDb();
    const update: Record<string, unknown> = {};
    if (dto.fullName !== undefined) update.fullName = dto.fullName.trim();
    if (dto.phone !== undefined) update.phone = dto.phone.trim() || undefined;
    const updated = await userModel.findByIdAndUpdate(userId, { $set: update }, { new: true });
    if (!updated) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'User not found.' });
    }
    return this.toSafeUser(updated);
  }

  async listSessions(userId: string, currentSessionId: string): Promise<SessionSummary[]> {
    const { sessionModel } = this.requireDb();
    const sessions = await sessionModel
      .find({ userId: new Types.ObjectId(userId), status: 'ACTIVE', expiresAt: { $gt: new Date() } })
      .sort({ lastActivityAt: -1 });

    return sessions.map((s) => ({
      id: s._id.toString(),
      portalContext: s.portalContext as PortalContext,
      deviceInfo: s.deviceInfo,
      lastActivityAt: s.lastActivityAt.toISOString(),
      createdAt: (s as unknown as { createdAt?: Date }).createdAt?.toISOString() ?? new Date().toISOString(),
      isCurrent: s._id.toString() === currentSessionId,
    }));
  }

  async revokeSession(userId: string, targetSessionId: string): Promise<void> {
    const { sessionModel } = this.requireDb();
    const res = await sessionModel.updateOne(
      { _id: new Types.ObjectId(targetSessionId), userId: new Types.ObjectId(userId), status: 'ACTIVE' },
      { $set: { status: 'REVOKED', revokedAt: new Date(), revocationReason: 'USER_REVOKED' } },
    );
    if (res.matchedCount === 0) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Session not found.' });
    }
  }

  async changePassword(userId: string, currentSessionId: string, dto: ChangePasswordDto, requestId?: string): Promise<void> {
    const { userModel, sessionModel } = this.requireDb();
    const user = await userModel.findById(userId).select('+passwordHash');
    if (!user) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'User not found.' });
    }
    const valid = await this.passwordService.verifyPassword(user.passwordHash, dto.currentPassword);
    if (!valid) {
      throw new UnauthorizedException({ code: ERROR_CODES.UNAUTHENTICATED, message: 'Current password is incorrect.' });
    }
    const newHash = await this.passwordService.hashPassword(dto.newPassword);
    await userModel.updateOne({ _id: user._id }, { $set: { passwordHash: newHash, passwordChangedAt: new Date() } });
    await sessionModel.updateMany(
      { userId: user._id, status: 'ACTIVE', _id: { $ne: new Types.ObjectId(currentSessionId) } },
      { $set: { status: 'REVOKED', revokedAt: new Date(), revocationReason: 'PASSWORD_CHANGED' } },
    );
    await this.auditService.record({ action: 'PASSWORD_CHANGED', actorUserId: userId, outcome: 'SUCCESS', requestId });
  }

  async forgotPassword(email: string, requestId?: string): Promise<{ message: string }> {
    const { userModel, resetModel } = this.requireDb();
    const normalizedEmail = email.trim().toLowerCase();
    const user = await userModel.findOne({ normalizedEmail }).select('_id accountStatus');
    if (user && user.accountStatus === 'ACTIVE') {
      const rawToken = this.cryptoService.generateOpaqueToken(32);
      const tokenHash = this.cryptoService.sha256Hex(rawToken);
      await resetModel.create({
        userId: user._id,
        tokenHash,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      });
      await this.auditService.record({ action: 'PASSWORD_RESET_REQUESTED', actorUserId: user._id.toString(), outcome: 'SUCCESS', requestId });
    }
    // Generic message: never reveal account existence or expose reset tokens
    return {
      message:
        'If an account exists for that email, a password reset instruction would be sent once an email provider is configured.',
    };
  }

  async resetPassword(dto: ResetPasswordDto, requestId?: string): Promise<void> {
    const { resetModel, userModel, sessionModel } = this.requireDb();
    const tokenHash = this.cryptoService.sha256Hex(dto.token);
    const record = await resetModel.findOne({ tokenHash }).select('+tokenHash');
    if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException({ code: ERROR_CODES.INVALID_REQUEST, message: 'Invalid or expired reset token.' });
    }
    const newHash = await this.passwordService.hashPassword(dto.newPassword);
    await resetModel.updateOne({ _id: record._id }, { $set: { usedAt: new Date() } });
    await userModel.updateOne({ _id: record.userId }, { $set: { passwordHash: newHash, passwordChangedAt: new Date() } });
    await sessionModel.updateMany(
      { userId: record.userId, status: 'ACTIVE' },
      { $set: { status: 'REVOKED', revokedAt: new Date(), revocationReason: 'PASSWORD_RESET' } },
    );
    await this.auditService.record({ action: 'PASSWORD_RESET_COMPLETED', actorUserId: record.userId.toString(), outcome: 'SUCCESS', requestId });
  }

  async listAddresses(userId: string) {
    const { addressModel } = this.requireDb();
    return addressModel.find({ userId: new Types.ObjectId(userId) }).sort({ isDefault: -1, createdAt: -1 });
  }

  async createAddress(userId: string, dto: AddressDto) {
    const { addressModel } = this.requireDb();
    if (dto.isDefault) {
      await addressModel.updateMany({ userId: new Types.ObjectId(userId) }, { $set: { isDefault: false } });
    }
    return addressModel.create({ ...dto, userId: new Types.ObjectId(userId) });
  }

  async updateAddress(userId: string, addressId: Types.ObjectId, dto: Partial<AddressDto>) {
    const { addressModel } = this.requireDb();
    if (dto.isDefault) {
      await addressModel.updateMany({ userId: new Types.ObjectId(userId) }, { $set: { isDefault: false } });
    }
    const updated = await addressModel.findOneAndUpdate(
      { _id: addressId, userId: new Types.ObjectId(userId) },
      { $set: dto },
      { new: true },
    );
    if (!updated) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Address not found.' });
    }
    return updated;
  }

  async deleteAddress(userId: string, addressId: Types.ObjectId): Promise<void> {
    const { addressModel } = this.requireDb();
    const res = await addressModel.deleteOne({ _id: addressId, userId: new Types.ObjectId(userId) });
    if (res.deletedCount === 0) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Address not found.' });
    }
  }

  async requestAccountDeletion(userId: string, requestId?: string): Promise<void> {
    const { userModel, sessionModel } = this.requireDb();
    await userModel.updateOne(
      { _id: new Types.ObjectId(userId) },
      { $set: { deletionStatus: 'REQUESTED', deletionRequestedAt: new Date(), accountStatus: 'DELETION_PENDING' } },
    );
    await sessionModel.updateMany(
      { userId: new Types.ObjectId(userId), status: 'ACTIVE' },
      { $set: { status: 'REVOKED', revokedAt: new Date(), revocationReason: 'ACCOUNT_DELETION_REQUESTED' } },
    );
    await this.auditService.record({ action: 'ACCOUNT_DELETION_REQUESTED', actorUserId: userId, outcome: 'SUCCESS', requestId });
  }
}
