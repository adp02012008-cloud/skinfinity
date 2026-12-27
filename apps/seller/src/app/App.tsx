import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import type { AuthenticatedUser, SellerMembershipSummary } from '@marketplace/shared-types';
import { appConfig } from '../lib/api';
import { router } from '../routes/router';
import { useSellerAuthStore } from '../stores/authStore';

const queryClient = new QueryClient();

export function App() {
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await fetch(`${appConfig.apiBaseUrl}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'X-Portal-Context': 'SELLER' },
        });
        if (!res.ok || !active) return;
        const json = (await res.json()) as {
          success?: boolean;
          data?: {
            user?: AuthenticatedUser;
            accessToken?: string;
            sellerMemberships?: SellerMembershipSummary[];
          };
        };
        if (json.success && json.data?.user && json.data?.accessToken && active) {
          useSellerAuthStore
            .getState()
            .setSession(json.data.user, json.data.accessToken, json.data.sellerMemberships?.[0] ?? null);
        }
      } catch {
        // Offline or no active refresh cookie — remain signed out cleanly.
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
