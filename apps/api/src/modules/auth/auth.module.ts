import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ReferenceNumberService } from '../../common/services/reference-number.service';
import { COLLECTIONS } from '../../database/database.constants';
import { AuditLogSchema } from '../audit/schemas/audit-log.schema';
import { SellerSchema } from '../sellers/schemas/seller.schema';
import { AddressSchema } from '../users/schemas/address.schema';
import { PasswordResetTokenSchema } from '../users/schemas/password-reset-token.schema';
import { SellerMembershipSchema } from '../users/schemas/seller-membership.schema';
import { SessionSchema } from '../users/schemas/session.schema';
import { UserSchema } from '../users/schemas/user.schema';
import { AuthController } from './auth.controller';
import { JwtAuthGuard, PermissionsGuard, RolesGuard, SellerOwnershipGuard } from './guards/auth.guards';
import { AuthAuditService } from './services/auth-audit.service';
import { AuthService } from './services/auth.service';
import { CryptoService } from './services/crypto.service';
import { PasswordService } from './services/password.service';
import { TokenService } from './services/token.service';
import { TotpService } from './services/totp.service';

const hasMongoUri = Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim().length > 0);

@Module({
  imports: hasMongoUri
    ? [
        MongooseModule.forFeature([
          { name: 'User', schema: UserSchema, collection: COLLECTIONS.USERS },
          { name: 'Session', schema: SessionSchema, collection: COLLECTIONS.SESSIONS },
          { name: 'PasswordResetToken', schema: PasswordResetTokenSchema, collection: COLLECTIONS.PASSWORD_RESET_TOKENS },
          { name: 'Address', schema: AddressSchema, collection: COLLECTIONS.ADDRESSES },
          { name: 'Seller', schema: SellerSchema, collection: COLLECTIONS.SELLERS },
          { name: 'SellerMembership', schema: SellerMembershipSchema, collection: COLLECTIONS.SELLER_MEMBERSHIPS },
          { name: 'AuditLog', schema: AuditLogSchema, collection: COLLECTIONS.AUDIT_LOGS },
        ]),
      ]
    : [],
  controllers: [AuthController],
  providers: [
    PasswordService,
    CryptoService,
    TokenService,
    TotpService,
    AuthAuditService,
    AuthService,
    JwtAuthGuard,
    RolesGuard,
    PermissionsGuard,
    SellerOwnershipGuard,
    ReferenceNumberService,
  ],
  exports: [TokenService, PasswordService, CryptoService, JwtAuthGuard, RolesGuard, PermissionsGuard, SellerOwnershipGuard, ReferenceNumberService],
})
export class AuthModule {}
