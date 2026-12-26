import { create } from 'zustand';
import type { AuthenticatedUser, SellerMembershipSummary } from '@marketplace/shared-types';

interface SellerAuthState {
  user: AuthenticatedUser | null;
  accessToken: string | null;
  activeSeller: SellerMembershipSummary | null;
  setSession: (user: AuthenticatedUser, accessToken: string, activeSeller?: SellerMembershipSummary | null) => void;
  clearSession: () => void;
}

export const useSellerAuthStore = create<SellerAuthState>((set) => ({
  user: null,
  accessToken: null,
  activeSeller: null,
  setSession: (user, accessToken, activeSeller = null) =>
    set({
      user,
      accessToken,
      activeSeller: activeSeller ?? user.sellerMemberships?.[0] ?? null,
    }),
  clearSession: () => set({ user: null, accessToken: null, activeSeller: null }),
}));
