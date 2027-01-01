import { createApiClient } from '@marketplace/api-client';
import { useSellerAuthStore } from '../stores/authStore';
import { restoreSellerSession } from './secureAuth';

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';

export const appConfig = {
  appName: import.meta.env.VITE_APP_NAME || 'Skinfinity Seller',
  apiBaseUrl,
};

async function refreshSellerAccessToken(): Promise<string | null> {
  const ok = await restoreSellerSession();
  return ok ? useSellerAuthStore.getState().accessToken : null;
}

export const apiClient = createApiClient({
  baseUrl: apiBaseUrl,
  onUnauthorized: refreshSellerAccessToken,
});

/**
 * Authenticated fetch wrapper for binary uploads/downloads (e.g. FormData / blob)
 * with single-flight 401 token refresh and one retry.
 */
export async function authorizedFetch(
  input: string,
  init: RequestInit = {},
  _retried = false,
): Promise<Response> {
  const token = useSellerAuthStore.getState().accessToken;
  const headers = new Headers(init.headers);
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const response = await fetch(input, { ...init, headers, credentials: 'include' });
  if (response.status === 401 && !_retried && headers.has('Authorization')) {
    const freshToken = await refreshSellerAccessToken();
    if (freshToken) {
      const retryHeaders = new Headers(init.headers);
      retryHeaders.set('Authorization', `Bearer ${freshToken}`);
      return authorizedFetch(input, { ...init, headers: retryHeaders }, true);
    }
  }
  return response;
}
