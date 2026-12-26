import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { Types } from 'mongoose';
import type { AuditLogDocument } from '../../audit/schemas/audit-log.schema';

export type AuthAuditEvent =
  | 'USER_REGISTERED'
  | 'LOGIN_SUCCEEDED'
  | 'LOGIN_FAILED'
  | 'LOGOUT'
  | 'SESSION_REVOKED'
  | 'TOKEN_REUSE_DETECTED'
  | 'PASSWORD_CHANGED'
  | 'PASSWORD_RESET_REQUESTED'
  | 'PASSWORD_RESET_COMPLETED'
  | 'ADMIN_MFA_ENABLED'
  | 'ADMIN_MFA_FAILED'
  | 'ADMIN_MFA_RECOVERY_USED'
  | 'ACCOUNT_DELETION_REQUESTED'
  | 'ADMIN_BOOTSTRAP_CREATED';

@Injectable()
export class AuthAuditService {
  private readonly logger = new Logger(AuthAuditService.name);

  constructor(
    @Optional() @InjectModel('AuditLog') private readonly auditModel?: Model<AuditLogDocument>,
  ) {}

  async record(params: {
    action: AuthAuditEvent;
    actorUserId?: string;
    actorRole?: string;
    resourceType?: string;
    resourceId?: string;
    outcome: 'SUCCESS' | 'DENIED' | 'FAILURE';
    changeSummary?: Record<string, unknown>;
    requestId?: string;
  }): Promise<void> {
    if (!this.auditModel) {
      this.logger.debug(`Audit (no DB): ${params.action} outcome=${params.outcome}`);
      return;
    }
    try {
      await this.auditModel.create({
        actorUserId: params.actorUserId ? new Types.ObjectId(params.actorUserId) : undefined,
        actorRole: params.actorRole,
        action: params.action,
        resourceType: params.resourceType ?? 'auth',
        resourceId: params.resourceId,
        outcome: params.outcome,
        changeSummary: params.changeSummary ?? {},
        requestId: params.requestId,
      });
    } catch (error) {
      this.logger.warn(`Failed to write audit log ${params.action}: ${(error as Error).message}`);
    }
  }
}
