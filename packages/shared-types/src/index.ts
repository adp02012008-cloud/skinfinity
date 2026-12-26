export type EntityId = string;

export type UserRole = 'buyer' | 'seller' | 'admin';

export type PortalContext = 'BUYER' | 'SELLER' | 'ADMIN';

export type AccountStatus =
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'DEACTIVATED'
  | 'DELETION_PENDING'
  | 'DELETED';

export interface SellerMembershipSummary {
  sellerId: string;
  storeName: string;
  storeSlug: string;
  sellerRole: 'SELLER_OWNER' | 'SELLER_MANAGER' | 'SELLER_STAFF';
  verificationStatus: 'DRAFT' | 'PENDING' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED';
  accountStatus: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
}

export interface AuthenticatedUser {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  roles: string[];
  permissions: string[];
  accountStatus: AccountStatus;
  emailVerified: boolean;
  mfaEnabled: boolean;
  sellerMemberships?: SellerMembershipSummary[];
}

export interface AuthSessionResponse {
  user: AuthenticatedUser;
  accessToken: string;
  expiresInSeconds: number;
  portalContext: PortalContext;
  mfaRequired?: boolean;
  mfaEnrollmentRequired?: boolean;
  mfaChallengeToken?: string;
}

export interface SessionSummary {
  id: string;
  portalContext: PortalContext;
  deviceInfo?: string;
  lastActivityAt: string;
  createdAt: string;
  isCurrent: boolean;
}

export interface HealthResponse {
  status: 'ok';
  service: string;
}

export interface ReadinessResponse {
  status: 'ok' | 'degraded';
  service: string;
  database: 'connected' | 'disconnected' | 'unconfigured';
}

export interface PaginationParams {
  page: number;
  limit: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
}

export interface ApiPaginatedResponse<T> {
  success: true;
  data: T[];
  meta: PaginationMeta;
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
  requestId?: string;
  timestamp?: string;
}

export interface ApiErrorResponse {
  statusCode: number;
  message: string | string[];
  error?: string;
  code?: string;
  requestId?: string;
  timestamp?: string;
  path?: string;
}
