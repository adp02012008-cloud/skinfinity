import { createApiClient } from '@marketplace/api-client';

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';

export const appConfig = {
  appName: import.meta.env.VITE_APP_NAME || 'Marketplace Seller',
  apiBaseUrl,
};

export const apiClient = createApiClient({ baseUrl: apiBaseUrl });
