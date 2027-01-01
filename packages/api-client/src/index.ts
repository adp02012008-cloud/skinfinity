import type {
  ApiErrorEnvelope,
  ApiErrorResponse,
  Cart,
  CheckoutQuote,
  CheckoutSession,
  CouponResult,
  HealthResponse,
  Order,
  ReadinessResponse,
  SimulatedPaymentOutcome,
} from '@marketplace/shared-types';

export class ApiClientError extends Error {
  readonly statusCode: number;
  readonly code?: string;
  readonly requestId?: string;
  readonly details?: ApiErrorResponse | ApiErrorEnvelope;

  constructor(
    message: string,
    statusCode: number,
    options?: {
      code?: string;
      requestId?: string;
      details?: ApiErrorResponse | ApiErrorEnvelope;
    },
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = options?.code;
    this.requestId = options?.requestId;
    this.details = options?.details;
  }
}

export interface ApiClientConfig {
  baseUrl: string;
  timeoutMs?: number;
  /**
   * Optional single-flight callback invoked once on a 401 response for an
   * authenticated request. Should return a fresh access token on success or
   * null if the session cannot be recovered.
   */
  onUnauthorized?: () => Promise<string | null>;
}

export interface ApiRequestOptions extends RequestInit {
  query?: Record<string, string | number | boolean | undefined | null>;
  timeoutMs?: number;
}

export interface ApiClient {
  request<T>(path: string, init?: ApiRequestOptions): Promise<T>;
  get<T>(path: string, accessToken?: string): Promise<T>;
  post<T>(path: string, body?: unknown, accessToken?: string): Promise<T>;
  patch<T>(path: string, body?: unknown, accessToken?: string): Promise<T>;
  delete<T>(path: string, accessToken?: string): Promise<T>;
  getHealth(): Promise<HealthResponse>;
  getReadiness(): Promise<ReadinessResponse>;
  getCart(headers?: Record<string, string>): Promise<Cart>;
  addCartItem(body: { listingId: string; quantity: number }, headers?: Record<string, string>): Promise<Cart>;
  updateCartItem(listingId: string, body: { quantity: number }, headers?: Record<string, string>): Promise<Cart>;
  removeCartItem(listingId: string, headers?: Record<string, string>): Promise<Cart>;
  applyCartCoupon(body: { code: string }, headers?: Record<string, string>): Promise<CouponResult>;
  removeCartCoupon(headers?: Record<string, string>): Promise<{ removed: boolean }>;
  createCheckoutQuote(
    body: {
      addressId: string;
      selectedListingIds?: string[];
      couponCode?: string;
      buyNowItem?: { listingId: string; quantity: number };
    },
    headers?: Record<string, string>,
  ): Promise<CheckoutQuote>;
  getCheckoutSession(id: string, headers?: Record<string, string>): Promise<CheckoutSession>;
  placeOrder(body: { sessionId: string }, idempotencyKey: string, headers?: Record<string, string>): Promise<Order>;
  listOrders(query?: { page?: number; limit?: number; status?: string }, headers?: Record<string, string>): Promise<{ items: Order[]; total: number; page: number; limit: number; totalPages: number }>;
  getOrder(id: string, headers?: Record<string, string>): Promise<Order>;
  cancelOrder(id: string, body: { reason: string }, headers?: Record<string, string>): Promise<Order>;
  simulatePayment(
    orderId: string,
    body: { outcome: SimulatedPaymentOutcome },
    headers?: Record<string, string>,
  ): Promise<{ order: Order; paymentStatus: string; attemptStatus: string; isSimulated: true }>;
}

function normalizeBaseUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new Error('API client baseUrl must not be empty');
  }
  return trimmed;
}

function buildUrl(
  baseUrl: string,
  path: string,
  query?: Record<string, string | number | boolean | undefined | null>,
): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${baseUrl}${normalizedPath}`;
  if (!query) {
    return url;
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null) {
      params.set(key, String(value));
    }
  }
  const queryString = params.toString();
  return queryString ? `${url}?${queryString}` : url;
}

export function createApiClient(config: ApiClientConfig): ApiClient {
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const defaultTimeoutMs = config.timeoutMs ?? 10_000;
  let refreshPromise: Promise<string | null> | null = null;

  const isAuthBypassPath = (path: string): boolean => {
    const p = path.toLowerCase();
    return (
      p.includes('/auth/login') ||
      p.includes('/auth/register') ||
      p.includes('/auth/refresh') ||
      p.includes('/auth/logout') ||
      p.includes('/seller/register') ||
      p.startsWith('/health')
    );
  };

  async function runSingleFlightRefresh(): Promise<string | null> {
    if (!config.onUnauthorized) return null;
    if (!refreshPromise) {
      refreshPromise = config.onUnauthorized().finally(() => {
        refreshPromise = null;
      });
    }
    return refreshPromise;
  }

  async function request<T>(path: string, init: ApiRequestOptions = {}, _retried = false): Promise<T> {
    const { query, timeoutMs = defaultTimeoutMs, signal, ...fetchInit } = init;
    const url = buildUrl(baseUrl, path, query);
    const headers = new Headers(fetchInit.headers);

    if (fetchInit.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    if (signal) {
      signal.addEventListener('abort', () => controller.abort(), { once: true });
    }

    try {
      const response = await fetch(url, {
        ...fetchInit,
        headers,
        credentials: 'include',
        signal: controller.signal,
      });

      if (
        response.status === 401 &&
        !_retried &&
        config.onUnauthorized &&
        headers.has('Authorization') &&
        !isAuthBypassPath(path)
      ) {
        clearTimeout(timer);
        const freshToken = await runSingleFlightRefresh();
        if (freshToken) {
          const retryHeaders = new Headers(fetchInit.headers);
          retryHeaders.set('Authorization', `Bearer ${freshToken}`);
          return request<T>(path, { ...init, headers: retryHeaders }, true);
        }
      }

      if (!response.ok) {
        let payload: ApiErrorResponse | ApiErrorEnvelope | undefined;
        try {
          payload = (await response.json()) as ApiErrorResponse | ApiErrorEnvelope;
        } catch {
          // Response body was not JSON
        }

        let message = `Request failed with status ${response.status}`;
        let code: string | undefined;
        let requestId = response.headers.get('X-Request-ID') ?? undefined;

        if (payload && 'success' in payload && payload.success === false) {
          message = payload.error.message;
          code = payload.error.code;
          requestId = requestId ?? payload.requestId;
        } else if (payload && 'message' in payload) {
          if (typeof payload.message === 'string') {
            message = payload.message;
          } else if (Array.isArray(payload.message)) {
            message = payload.message.join(', ');
          }
          code = payload.code;
          requestId = requestId ?? payload.requestId;
        }

        throw new ApiClientError(message, response.status, {
          code,
          requestId,
          details: payload,
        });
      }

      if (response.status === 204) {
        return undefined as T;
      }

      return (await response.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    request,
    get: <T>(path: string, accessToken?: string) =>
      request<T>(path, {
        method: 'GET',
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      }),
    post: <T>(path: string, body?: unknown, accessToken?: string) =>
      request<T>(path, {
        method: 'POST',
        body: body !== undefined ? JSON.stringify(body) : undefined,
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      }),
    patch: <T>(path: string, body?: unknown, accessToken?: string) =>
      request<T>(path, {
        method: 'PATCH',
        body: body !== undefined ? JSON.stringify(body) : undefined,
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      }),
    delete: <T>(path: string, accessToken?: string) =>
      request<T>(path, {
        method: 'DELETE',
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      }),
    getHealth: () => request<HealthResponse>('/health', { method: 'GET' }),
    getReadiness: () => request<ReadinessResponse>('/health/ready', { method: 'GET' }),
    getCart: (headers) => request<Cart>('/cart', { method: 'GET', headers }),
    addCartItem: (body, headers) =>
      request<Cart>('/cart/items', { method: 'POST', body: JSON.stringify(body), headers }),
    updateCartItem: (listingId, body, headers) =>
      request<Cart>(`/cart/items/${listingId}`, { method: 'PATCH', body: JSON.stringify(body), headers }),
    removeCartItem: (listingId, headers) =>
      request<Cart>(`/cart/items/${listingId}`, { method: 'DELETE', headers }),
    applyCartCoupon: (body, headers) =>
      request<CouponResult>('/cart/coupon', { method: 'POST', body: JSON.stringify(body), headers }),
    removeCartCoupon: (headers) =>
      request<{ removed: boolean }>('/cart/coupon', { method: 'DELETE', headers }),
    createCheckoutQuote: (body, headers) =>
      request<CheckoutQuote>('/checkout/quote', { method: 'POST', body: JSON.stringify(body), headers }),
    getCheckoutSession: (id, headers) =>
      request<CheckoutSession>(`/checkout/sessions/${id}`, { method: 'GET', headers }),
    placeOrder: (body, idempotencyKey, headers) =>
      request<Order>('/checkout', {
        method: 'POST',
        body: JSON.stringify(body),
        headers: { ...headers, 'Idempotency-Key': idempotencyKey },
      }),
    listOrders: (query, headers) =>
      request('/orders', { method: 'GET', query, headers }),
    getOrder: (id, headers) =>
      request<Order>(`/orders/${id}`, { method: 'GET', headers }),
    cancelOrder: (id, body, headers) =>
      request<Order>(`/orders/${id}/cancel`, { method: 'POST', body: JSON.stringify(body), headers }),
    simulatePayment: (orderId, body, headers) =>
      request(`/dev/payments/${orderId}/simulate`, { method: 'POST', body: JSON.stringify(body), headers }),
  };
}
