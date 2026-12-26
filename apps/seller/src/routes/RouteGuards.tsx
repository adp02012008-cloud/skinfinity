import { Skeleton } from '@marketplace/ui';
import { Suspense } from 'react';
import { Navigate } from 'react-router-dom';
import { useSellerAuthStore } from '../stores/authStore';

export function RouteFallback() {
  return (
    <div className="space-y-4 py-6" aria-busy="true" aria-label="Loading page">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-32 w-full" />
    </div>
  );
}

export function LazyPage({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<RouteFallback />}>{children}</Suspense>;
}

export function ProtectedSellerRoute({ children }: { children: React.ReactNode }) {
  const user = useSellerAuthStore((state) => state.user);
  const activeSeller = useSellerAuthStore((state) => state.activeSeller);
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (activeSeller && activeSeller.accountStatus === 'SUSPENDED') {
    return <Navigate to="/account-suspended" replace />;
  }
  if (activeSeller && activeSeller.verificationStatus !== 'APPROVED') {
    return <Navigate to="/verification-pending" replace />;
  }
  return <LazyPage>{children}</LazyPage>;
}
