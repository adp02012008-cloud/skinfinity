export const DATABASE_NAMES = {
  DEV: 'skinfinity_dev',
  TEST: 'skinfinity_test',
  PROD: 'skinfinity_prod',
} as const;

export const GRIDFS_BUCKET_NAME = 'skinfinity_files';

export const COLLECTIONS = {
  // Users & authentication (7)
  USERS: 'users',
  ROLES: 'roles',
  PERMISSIONS: 'permissions',
  SESSIONS: 'sessions',
  PASSWORD_RESET_TOKENS: 'password_reset_tokens',
  SELLER_MEMBERSHIPS: 'seller_memberships',
  ADDRESSES: 'addresses',

  // Sellers (3)
  SELLERS: 'sellers',
  SELLER_DOCUMENTS: 'seller_documents',
  SELLER_SERVICEABILITY: 'seller_serviceability',

  // Catalogue (6)
  CATEGORIES: 'categories',
  BRANDS: 'brands',
  PRODUCTS: 'products',
  PRODUCT_VARIANTS: 'product_variants',
  PRODUCT_REVISIONS: 'product_revisions',
  SELLER_LISTINGS: 'seller_listings',

  // Inventory (3)
  INVENTORY: 'inventory',
  INVENTORY_RESERVATIONS: 'inventory_reservations',
  INVENTORY_MOVEMENTS: 'inventory_movements',

  // Shopping (3)
  CARTS: 'carts',
  WISHLISTS: 'wishlists',
  CHECKOUT_SESSIONS: 'checkout_sessions',

  // Orders (3)
  ORDERS: 'orders',
  SELLER_ORDERS: 'seller_orders',
  ORDER_STATUS_HISTORY: 'order_status_history',

  // Payments (4)
  PAYMENTS: 'payments',
  PAYMENT_ATTEMPTS: 'payment_attempts',
  WEBHOOK_EVENTS: 'webhook_events',
  REFUNDS: 'refunds',

  // Finance (7)
  COMMISSION_RULES: 'commission_rules',
  FINANCIAL_ACCOUNTS: 'financial_accounts',
  LEDGER_TRANSACTIONS: 'ledger_transactions',
  LEDGER_ENTRIES: 'ledger_entries',
  SETTLEMENTS: 'settlements',
  SETTLEMENT_ITEMS: 'settlement_items',
  INVOICES: 'invoices',

  // Shipping / Delivery (2)
  SHIPMENTS: 'shipments',
  SHIPMENT_EVENTS: 'shipment_events',

  // Returns & Disputes (2)
  RETURNS: 'returns',
  DISPUTES: 'disputes',

  // Reviews (1)
  REVIEWS: 'reviews',

  // Promotions (3)
  COUPONS: 'coupons',
  COUPON_REDEMPTIONS: 'coupon_redemptions',
  PROMOTIONS: 'promotions',

  // Support (2)
  SUPPORT_TICKETS: 'support_tickets',
  SUPPORT_MESSAGES: 'support_messages',

  // Notifications (1)
  NOTIFICATIONS: 'notifications',

  // Jobs, Outbox, Audit, Settings, Storage (5)
  JOBS: 'jobs',
  OUTBOX_EVENTS: 'outbox_events',
  AUDIT_LOGS: 'audit_logs',
  SETTINGS: 'settings',
  FILE_ASSETS: 'file_assets',
} as const;

export const SYSTEM_ROLE_CODES = [
  'BUYER',
  'SELLER_OWNER',
  'SELLER_MANAGER',
  'SELLER_STAFF',
  'SUPER_ADMIN',
  'ADMIN',
  'PRODUCT_ADMIN',
  'ORDER_ADMIN',
  'FINANCE_ADMIN',
  'SUPPORT_ADMIN',
  'MARKETING_ADMIN',
  'ANALYST',
] as const;

export type SystemRoleCode = (typeof SYSTEM_ROLE_CODES)[number];
