export const SEED_PERMISSIONS = [
  { code: 'seller.approve', name: 'Approve Sellers', resource: 'seller', action: 'approve', description: 'Approve or reject seller onboarding applications' },
  { code: 'seller.suspend', name: 'Suspend Sellers', resource: 'seller', action: 'suspend', description: 'Suspend or reactivate seller accounts' },
  { code: 'product.approve', name: 'Approve Products', resource: 'product', action: 'approve', description: 'Approve or reject products for storefront visibility' },
  { code: 'product.create', name: 'Create Products', resource: 'product', action: 'create', description: 'Submit new master products or listings' },
  { code: 'inventory.update', name: 'Update Inventory', resource: 'inventory', action: 'update', description: 'Update available stock quantities' },
  { code: 'order.read', name: 'Read Orders', resource: 'order', action: 'read', description: 'View customer and seller orders' },
  { code: 'order.manage', name: 'Manage Orders', resource: 'order', action: 'manage', description: 'Accept, pack, ship, and update orders' },
  { code: 'refund.process', name: 'Process Refunds', resource: 'refund', action: 'process', description: 'Approve and process buyer refunds' },
  { code: 'settlement.process', name: 'Process Settlements', resource: 'settlement', action: 'process', description: 'Approve and disburse seller settlements' },
  { code: 'audit.read', name: 'Read Audit Logs', resource: 'audit', action: 'read', description: 'Inspect administrative audit logs' },
] as const;

export const SEED_ROLES = [
  { code: 'BUYER', name: 'Buyer', description: 'Customer account on Skinfinity storefront', permissionCodes: ['order.read'] },
  { code: 'SELLER_OWNER', name: 'Seller Owner', description: 'Primary owner of a seller store', permissionCodes: ['product.create', 'inventory.update', 'order.read', 'order.manage'] },
  { code: 'SELLER_MANAGER', name: 'Seller Manager', description: 'Manages catalog, inventory, and orders for a seller', permissionCodes: ['product.create', 'inventory.update', 'order.read', 'order.manage'] },
  { code: 'SELLER_STAFF', name: 'Seller Staff', description: 'Handles packing and order updates for a seller', permissionCodes: ['order.read', 'order.manage'] },
  { code: 'SUPER_ADMIN', name: 'Super Admin', description: 'Full platform control', permissionCodes: SEED_PERMISSIONS.map((p) => p.code) },
  { code: 'ADMIN', name: 'Admin', description: 'General marketplace administrator', permissionCodes: ['seller.approve', 'seller.suspend', 'product.approve', 'order.read', 'audit.read'] },
  { code: 'PRODUCT_ADMIN', name: 'Product Admin', description: 'Manages categories, brands, and product approvals', permissionCodes: ['product.approve', 'product.create'] },
  { code: 'ORDER_ADMIN', name: 'Order Admin', description: 'Monitors orders and shipments', permissionCodes: ['order.read', 'order.manage'] },
  { code: 'FINANCE_ADMIN', name: 'Finance Admin', description: 'Manages refunds, commissions, and settlements', permissionCodes: ['refund.process', 'settlement.process', 'order.read'] },
  { code: 'SUPPORT_ADMIN', name: 'Support Admin', description: 'Handles customer and seller support tickets', permissionCodes: ['order.read'] },
  { code: 'MARKETING_ADMIN', name: 'Marketing Admin', description: 'Manages coupons and promotions', permissionCodes: [] },
  { code: 'ANALYST', name: 'Analyst', description: 'Read-only reporting and analytics', permissionCodes: ['order.read', 'audit.read'] },
] as const;

export const SEED_CATEGORIES = [
  { name: 'Skincare', slug: 'skincare', description: 'Daily cleansers, serums, and moisturisers', pathSlugs: ['skincare'], displayOrder: 1 },
  { name: 'Haircare', slug: 'haircare', description: 'Shampoos, conditioners, and hair oils', pathSlugs: ['haircare'], displayOrder: 2 },
  { name: 'Electronics', slug: 'electronics', description: 'Everyday personal electronics and accessories', pathSlugs: ['electronics'], displayOrder: 3 },
  { name: 'Fashion', slug: 'fashion', description: 'Apparel, footwear, and accessories', pathSlugs: ['fashion'], displayOrder: 4 },
] as const;

export const SEED_BRANDS = [
  { name: 'Skinfinity Demo Brand', normalizedName: 'skinfinity demo brand', slug: 'skinfinity-demo-brand', description: 'Fictional development brand fixture', verificationStatus: 'VERIFIED' },
] as const;

export const SEED_SETTINGS = [
  { key: 'marketplace.default_commission_bps', value: 1000, category: 'finance', description: 'Default commission in basis points (1000 = 10%)' },
  { key: 'marketplace.default_return_window_days', value: 7, category: 'orders', description: 'Default return eligibility window in days' },
  { key: 'marketplace.currency', value: 'INR', category: 'general', description: 'Primary marketplace currency' },
] as const;
