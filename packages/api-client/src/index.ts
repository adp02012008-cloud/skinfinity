import type { ApiErrorResponse, HealthResponse } from '@marketplace/shared-types';

export class ApiClientError extends Error {
  readonly statusCode: number;
  readonly details?: ApiErrorResponse;

  constructor(message: string, statusCode: number, details?: ApiErrorResponse) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

export interface ApiClientConfig {
  baseUrl: string;
}

export interface ApiClient {
  request<T>(path: string, init?: RequestInit): Promise<T>;
  getHealth(): Promise<HealthResponse>;
}

function normalizeBaseUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new Error('API client baseUrl must not be empty');
  }
  return trimmed;
}

export function createApiClient(config: ApiClientConfig): ApiClient {
  const baseUrl = normalizeBaseUrl(config.baseUrl);

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const headers = new Headers(init.headers);

    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const response = await fetch(`${baseUrl}${normalizedPath}`, {
      ...init,
      headers,
      credentials: 'include',
    });

    if (!response.ok) {
      let errorPayload: ApiErrorResponse | undefined;
      try {
        errorPayload = (await response.json()) as ApiErrorResponse;
      } catch {
        // Response body was not JSON
      }
      const message =
        typeof errorPayload?.message === 'string'
          ? errorPayload.message
          : Array.isArray(errorPayload?.message)
            ? errorPayload.message.join(', ')
            : `Request failed with status ${response.status}`;

      throw new ApiClientError(message, response.status, errorPayload);
    }

    return (await response.json()) as T;
  }

  return {
    request,
    getHealth: () => request<HealthResponse>('/health', { method: 'GET' }),
  };
}
