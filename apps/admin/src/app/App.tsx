import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import type { AuthenticatedUser } from '@marketplace/shared-types';
import { appConfig } from '../lib/api';
import { router } from '../routes/router';
import { useAdminAuthStore } from '../stores/authStore';

const queryClient = new QueryClient();

export function App() {
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await fetch(`${appConfig.apiBaseUrl}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'X-Portal-Context': 'ADMIN' },
        });
        if (!res.ok || !active) return;
        const json = (await res.json()) as {
          success?: boolean;
          data?: { user?: AuthenticatedUser; accessToken?: string };
        };
        if (json.success && json.data?.user && json.data?.accessToken && active) {
          useAdminAuthStore.getState().setSession(json.data.user, json.data.accessToken, true);
        }
      } catch {
        // No active session cookie — stay on MFA login gate.
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
