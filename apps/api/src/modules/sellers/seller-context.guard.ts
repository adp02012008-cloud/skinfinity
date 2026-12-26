import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error-codes';
import type { AuthContext } from '../auth/guards/auth.guards';
import type { SellerMembershipDocument } from '../users/schemas/seller-membership.schema';
import type { SellerDocument } from './schemas/seller.schema';

export interface SellerRequestContext extends AuthContext {
  sellerId: string;
  sellerRole: string;
  sellerVerificationStatus: string;
  sellerAccountStatus: string;
}

@Injectable()
export class SellerContextGuard implements CanActivate {
  constructor(
    @Optional() @InjectModel('SellerMembership') private readonly membershipModel?: Model<SellerMembershipDocument>,
    @Optional() @InjectModel('Seller') private readonly sellerModel?: Model<SellerDocument>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!this.membershipModel || !this.sellerModel) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.DATABASE_UNAVAILABLE,
        message: 'Database is not configured. Add MONGODB_URI to apps/api/.env.',
      });
    }

    const req = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      user?: SellerRequestContext;
    }>();

    if (!req.user?.userId) {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message: 'Authenticated seller account required.',
      });
    }

    const requestedSellerHeader = req.headers['x-seller-id'];
    const filter: Record<string, unknown> = {
      userId: new Types.ObjectId(req.user.userId),
      status: 'ACTIVE',
    };
    if (requestedSellerHeader && Types.ObjectId.isValid(requestedSellerHeader)) {
      filter.sellerId = new Types.ObjectId(requestedSellerHeader);
    }

    const membership = await this.membershipModel.findOne(filter);
    if (!membership) {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message: 'No active seller membership found for this account.',
      });
    }

    const seller = await this.sellerModel.findById(membership.sellerId);
    if (!seller) {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message: 'Seller store not found.',
      });
    }

    req.user = {
      ...req.user,
      sellerId: seller._id.toString(),
      sellerRole: membership.sellerRole,
      permissions: membership.permissionCodes,
      sellerVerificationStatus: seller.verificationStatus,
      sellerAccountStatus: seller.accountStatus,
    };
    return true;
  }
}
