import { create } from 'zustand';
import type { AuthenticatedUser } from '@marketplace/shared-types';

interface AdminAuthState {
  user: AuthenticatedUser | null;
  accessToken: string | null;
  mfaVerified: boolean;
  setSession: (user: AuthenticatedUser, accessToken: string, mfaVerified: boolean) => void;
  clearSession: () => void;
}

export const useAdminAuthStore = create<AdminAuthState>((set) => ({
  user: null,
  accessToken: null,
  mfaVerified: false,
  setSession: (user, accessToken, mfaVerified) => set({ user, accessToken, mfaVerified }),
  clearSession: () => set({ user: null, accessToken: null, mfaVerified: false }),
}));
