import { createApiClient } from '@marketplace/api-client';
import { useAuthStore } from '../stores/authStore';
import { restoreBuyerSession } from './secureAuth';

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';

export const appConfig = {
  appName: import.meta.env.VITE_APP_NAME || 'Sk infinity',
  apiBaseUrl,
};

export const apiClient = createApiClient({
  baseUrl: apiBaseUrl,
  onUnauthorized: async () => {
    const ok = await restoreBuyerSession();
    return ok ? useAuthStore.getState().accessToken : null;
  },
});
