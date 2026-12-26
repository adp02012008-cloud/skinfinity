import { SetMetadata } from '@nestjs/common';
import type { SystemRoleCode } from '../../database/database.constants';

export const IS_PUBLIC_KEY = 'skinfinity:isPublic';
export const REQUIRED_ROLES_KEY = 'skinfinity:requiredRoles';
export const REQUIRED_PERMISSIONS_KEY = 'skinfinity:requiredPermissions';

/**
 * Metadata-only decorators prepared for Phase 5 Authentication & RBAC guards.
 * No fake authentication guard is registered in Phase 4.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const RequireRoles = (...roles: SystemRoleCode[]) => SetMetadata(REQUIRED_ROLES_KEY, roles);
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions);
