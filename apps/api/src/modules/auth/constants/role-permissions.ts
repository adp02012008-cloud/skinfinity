import type { SystemRoleCode } from '../../../database/database.constants';

export const ROLE_PERMISSION_MATRIX: Record<SystemRoleCode, readonly string[]> = {
  BUYER: ['user.read', 'order.read'],
  SELLER_OWNER: [
    'seller.manage_own',
    'product.read',
    'product.create',
    'product.update',
    'inventory.read',
    'inventory.update',
    'order.read',
    'order.manage',
    'finance.read',
    'settlement.read',
  ],
  SELLER_MANAGER: [
    'product.read',
    'product.create',
    'product.update',
    'inventory.read',
    'inventory.update',
    'order.read',
    'order.manage',
  ],
  SELLER_STAFF: ['inventory.read', 'order.read', 'order.manage'],
  SUPER_ADMIN: [
    'user.read',
    'user.manage',
    'seller.read',
    'seller.approve',
    'seller.reject',
    'seller.suspend',
    'product.read',
    'product.approve',
    'product.reject',
    'order.read',
    'order.manage',
    'payment.read',
    'refund.review',
    'refund.process',
    'finance.read',
    'settlement.read',
    'settlement.process',
    'support.read',
    'support.manage',
    'role.read',
    'role.manage',
    'permission.manage',
    'audit.read',
    'settings.manage',
  ],
  ADMIN: [
    'user.read',
    'seller.read',
    'seller.approve',
    'seller.reject',
    'seller.suspend',
    'product.read',
    'product.approve',
    'product.reject',
    'order.read',
    'support.read',
    'audit.read',
  ],
  PRODUCT_ADMIN: ['product.read', 'product.approve', 'product.reject', 'seller.read'],
  ORDER_ADMIN: ['order.read', 'order.manage', 'support.read'],
  FINANCE_ADMIN: [
    'payment.read',
    'refund.review',
    'refund.process',
    'finance.read',
    'settlement.read',
    'settlement.process',
    'order.read',
  ],
  SUPPORT_ADMIN: ['user.read', 'order.read', 'support.read', 'support.manage'],
  MARKETING_ADMIN: ['product.read'],
  ANALYST: ['order.read', 'finance.read', 'audit.read'],
};

export const ADMIN_ROLES: readonly SystemRoleCode[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'PRODUCT_ADMIN',
  'ORDER_ADMIN',
  'FINANCE_ADMIN',
  'SUPPORT_ADMIN',
  'MARKETING_ADMIN',
  'ANALYST',
];

export function resolvePermissionsForRoles(roles: string[]): string[] {
  const perms = new Set<string>();
  for (const role of roles) {
    const rolePerms = ROLE_PERMISSION_MATRIX[role as SystemRoleCode];
    if (rolePerms) {
      rolePerms.forEach((p) => perms.add(p));
    }
  }
  return Array.from(perms);
}

export function hasAdminRole(roles: string[]): boolean {
  return roles.some((role) => (ADMIN_ROLES as readonly string[]).includes(role));
}
