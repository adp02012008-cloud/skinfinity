import { create } from 'zustand';
import type { AuthenticatedUser } from '@marketplace/shared-types';

interface AuthState {
  user: AuthenticatedUser | null;
  accessToken: string | null;
  setSession: (user: AuthenticatedUser, accessToken: string) => void;
  clearSession: () => void;
}

// Access token kept strictly in memory (never in localStorage).
// Refresh tokens live exclusively in HttpOnly cookies managed by the API.
export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  accessToken: null,
  setSession: (user, accessToken) => set({ user, accessToken }),
  clearSession: () => set({ user: null, accessToken: null }),
}));
