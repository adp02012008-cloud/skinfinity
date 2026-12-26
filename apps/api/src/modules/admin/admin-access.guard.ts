import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error-codes';
import { hasAdminRole, resolvePermissionsForRoles } from '../auth/constants/role-permissions';
import type { AuthContext } from '../auth/guards/auth.guards';
import type { SessionDocument } from '../users/schemas/session.schema';
import type { UserDocument } from '../users/schemas/user.schema';

@Injectable()
export class AdminAccessGuard implements CanActivate {
  constructor(
    @Optional() @InjectModel('User') private readonly userModel?: Model<UserDocument>,
    @Optional() @InjectModel('Session') private readonly sessionModel?: Model<SessionDocument>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!this.userModel || !this.sessionModel) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.DATABASE_UNAVAILABLE,
        message: 'Database is not configured. Add MONGODB_URI to apps/api/.env.',
      });
    }

    const req = context.switchToHttp().getRequest<{ user?: AuthContext }>();
    if (!req.user?.userId || !req.user.sessionId) {
      throw new UnauthorizedException({
        code: ERROR_CODES.UNAUTHENTICATED,
        message: 'Authentication required.',
      });
    }

    if (req.user.portal !== 'ADMIN') {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message: 'Administrator portal session required.',
      });
    }

    const [user, session] = await Promise.all([
      this.userModel.findById(req.user.userId).select('roles accountStatus mfaEnabled'),
      this.sessionModel.findById(req.user.sessionId).select('status mfaVerified expiresAt portalContext'),
    ]);

    if (!user || user.accountStatus !== 'ACTIVE' || !hasAdminRole(user.roles)) {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message: 'Active administrator account required.',
      });
    }

    if (
      !session ||
      session.status !== 'ACTIVE' ||
      session.portalContext !== 'ADMIN' ||
      session.expiresAt.getTime() <= Date.now() ||
      !session.mfaVerified
    ) {
      throw new UnauthorizedException({
        code: ERROR_CODES.UNAUTHENTICATED,
        message: 'Valid MFA-verified administrator session required.',
      });
    }

    req.user = {
      ...req.user,
      roles: user.roles,
      permissions: resolvePermissionsForRoles(user.roles),
    };
    return true;
  }
}
