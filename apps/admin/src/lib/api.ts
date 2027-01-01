import { createApiClient } from '@marketplace/api-client';
import type { AuthenticatedUser } from '@marketplace/shared-types';
import { useAdminAuthStore } from '../stores/authStore';

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';

export const appConfig = {
  appName: import.meta.env.VITE_APP_NAME || 'Marketplace Admin',
  apiBaseUrl,
};

let adminRefreshInFlight: Promise<string | null> | null = null;

async function refreshAdminAccessToken(): Promise<string | null> {
  if (adminRefreshInFlight) return adminRefreshInFlight;
  adminRefreshInFlight = (async () => {
    try {
      const response = await fetch(`${apiBaseUrl}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Portal-Context': 'ADMIN',
        },
      });
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          useAdminAuthStore.getState().clearSession();
        }
        return null;
      }
      const json = (await response.json()) as {
        success?: boolean;
        data?: { user?: AuthenticatedUser; accessToken?: string };
      };
      if (!json.success || !json.data?.user || !json.data?.accessToken) {
        return null;
      }
      useAdminAuthStore.getState().setSession(
        json.data.user,
        json.data.accessToken,
        useAdminAuthStore.getState().mfaVerified,
      );
      return json.data.accessToken;
    } catch {
      return null;
    } finally {
      adminRefreshInFlight = null;
    }
  })();
  return adminRefreshInFlight;
}

export const apiClient = createApiClient({
  baseUrl: apiBaseUrl,
  onUnauthorized: refreshAdminAccessToken,
});
