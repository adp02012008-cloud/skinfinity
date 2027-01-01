import { create } from 'zustand';
import type { AuthenticatedUser, SellerMembershipSummary } from '@marketplace/shared-types';

export function resolveSellerLandingPath(
  seller?: { verificationStatus?: string; accountStatus?: string } | null,
): string | null {
  if (!seller) return null;
  if (seller.accountStatus === 'SUSPENDED' || seller.accountStatus === 'DEACTIVATED') {
    return '/account-suspended';
  }
  if (seller.verificationStatus === 'APPROVED' && seller.accountStatus === 'ACTIVE') {
    return '/dashboard';
  }
  if (seller.verificationStatus === 'REJECTED') {
    return '/verification-rejected';
  }
  if (seller.verificationStatus === 'PENDING' || seller.verificationStatus === 'UNDER_REVIEW') {
    return '/verification-pending';
  }
  if (seller.verificationStatus === 'DRAFT' || seller.verificationStatus === 'INCOMPLETE') {
    return '/onboarding';
  }
  return null;
}

export function isSellerFullyApproved(
  seller?: { verificationStatus?: string; accountStatus?: string } | null,
): boolean {
  return Boolean(seller && seller.verificationStatus === 'APPROVED' && seller.accountStatus === 'ACTIVE');
}

interface SellerAuthState {
  user: AuthenticatedUser | null;
  accessToken: string | null;
  activeSeller: SellerMembershipSummary | null;
  setSession: (user: AuthenticatedUser, accessToken: string, activeSeller?: SellerMembershipSummary | null) => void;
  updateActiveSeller: (patch: Partial<SellerMembershipSummary>) => void;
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
  updateActiveSeller: (patch) =>
    set((state) => ({
      activeSeller: state.activeSeller
        ? { ...state.activeSeller, ...patch }
        : (patch as SellerMembershipSummary),
    })),
  clearSession: () => set({ user: null, accessToken: null, activeSeller: null }),
}));
