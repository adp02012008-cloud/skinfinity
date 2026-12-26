import type {
  ApiErrorEnvelope,
  ApiErrorResponse,
  HealthResponse,
  ReadinessResponse,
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
}

export interface ApiRequestOptions extends RequestInit {
  query?: Record<string, string | number | boolean | undefined | null>;
  timeoutMs?: number;
}

export interface ApiClient {
  request<T>(path: string, init?: ApiRequestOptions): Promise<T>;
  getHealth(): Promise<HealthResponse>;
  getReadiness(): Promise<ReadinessResponse>;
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

  async function request<T>(path: string, init: ApiRequestOptions = {}): Promise<T> {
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
    getHealth: () => request<HealthResponse>('/health', { method: 'GET' }),
    getReadiness: () => request<ReadinessResponse>('/health/ready', { method: 'GET' }),
  };
}
