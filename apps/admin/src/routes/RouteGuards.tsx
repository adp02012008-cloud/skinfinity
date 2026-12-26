import { Skeleton } from '@marketplace/ui';
import { Suspense } from 'react';
import { Navigate } from 'react-router-dom';
import { useAdminAuthStore } from '../stores/authStore';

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

export function ProtectedAdminRoute({ children }: { children: React.ReactNode }) {
  const user = useAdminAuthStore((state) => state.user);
  const mfaVerified = useAdminAuthStore((state) => state.mfaVerified);
  if (!user || !mfaVerified) {
    return <Navigate to="/login" replace />;
  }
  return <LazyPage>{children}</LazyPage>;
}
