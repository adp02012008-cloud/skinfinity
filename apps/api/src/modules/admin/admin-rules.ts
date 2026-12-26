import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ERROR_CODES } from '../../common/constants/error-codes';
import { calculateBasisPointsAmount } from '../../database/utils/money.util';

const FORBIDDEN_SETTING_SUBSTRINGS = ['secret', 'password', 'private_key', 'mongodb_uri', 'jwt', 'mfa_key', 'api_key'];

export function calculateCommissionPreview(params: {
  sellingPricePaise: number;
  percentageBasisPoints: number;
  fixedAmountPaise?: number;
}): {
  sellingPricePaise: number;
  commissionPaise: number;
  sellerNetBeforeAdjustmentsPaise: number;
} {
  const fixed = params.fixedAmountPaise ?? 0;
  if (!Number.isSafeInteger(params.sellingPricePaise) || params.sellingPricePaise < 0) {
    throw new BadRequestException({ code: ERROR_CODES.VALIDATION_ERROR, message: 'Invalid sellingPricePaise.' });
  }
  if (!Number.isSafeInteger(fixed) || fixed < 0) {
    throw new BadRequestException({ code: ERROR_CODES.VALIDATION_ERROR, message: 'Invalid fixedAmountPaise.' });
  }
  const pctAmount = calculateBasisPointsAmount(params.sellingPricePaise, params.percentageBasisPoints);
  const commissionPaise = Math.min(params.sellingPricePaise, pctAmount + fixed);
  return {
    sellingPricePaise: params.sellingPricePaise,
    commissionPaise,
    sellerNetBeforeAdjustmentsPaise: params.sellingPricePaise - commissionPaise,
  };
}

export function assertNoCircularCategory(
  categoryId: string,
  newParentId: string | null | undefined,
  parentAncestorIds: string[],
): void {
  if (!newParentId) return;
  if (categoryId === newParentId) {
    throw new BadRequestException({
      code: ERROR_CODES.VALIDATION_ERROR,
      message: 'A category cannot be its own parent.',
    });
  }
  if (parentAncestorIds.includes(categoryId)) {
    throw new BadRequestException({
      code: ERROR_CODES.VALIDATION_ERROR,
      message: 'Circular category hierarchy is not allowed.',
    });
  }
}

export function assertCanSuspendAdmin(targetRoles: string[], activeSuperAdminCount: number): void {
  if (targetRoles.includes('SUPER_ADMIN') && activeSuperAdminCount <= 1) {
    throw new BadRequestException({
      code: ERROR_CODES.CONFLICT,
      message: 'Cannot suspend the last active SUPER_ADMIN account.',
    });
  }
}

export function assertSafeSettingKey(key: string): void {
  const lower = key.toLowerCase();
  if (FORBIDDEN_SETTING_SUBSTRINGS.some((token) => lower.includes(token))) {
    throw new ForbiddenException({
      code: ERROR_CODES.FORBIDDEN,
      message: 'Secrets and credentials cannot be stored in marketplace settings.',
    });
  }
}

export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const trimmed = str.replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function assertSellerEligibleForApproval(status: string): void {
  if (status !== 'PENDING' && status !== 'UNDER_REVIEW') {
    throw new BadRequestException({
      code: ERROR_CODES.INVALID_STATE_TRANSITION,
      message: `Cannot approve or reject a seller in status ${status}.`,
    });
  }
}
