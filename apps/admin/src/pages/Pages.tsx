import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Badge, Card, Skeleton } from '@marketplace/ui';
import { apiClient } from '../lib/api';
import { useAdminAuthStore } from '../stores/authStore';

interface DashboardMetrics {
  customers?: { total: number; active: number; suspended: number };
  sellers?: { total: number; pendingVerification: number; approved: number; suspended: number };
  catalogue?: { totalProducts: number; pendingApproval: number; approvedProducts: number; activeListings: number };
  inventory?: { lowStock: number; outOfStock: number };
  storage?: { failedUploads: number };
}

export function AdminDashboardPage() {
  const accessToken = useAdminAuthStore((s) => s.accessToken);
  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin', 'dashboard'],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: DashboardMetrics }>('/admin/dashboard', accessToken ?? undefined),
  });

  const m = data?.data ?? {};
  const cards = [
    { label: 'Total Customers', value: m.customers?.total ?? 0, to: '/customers' },
    { label: 'Total Sellers', value: m.sellers?.total ?? 0, to: '/sellers' },
    { label: 'Pending Sellers', value: m.sellers?.pendingVerification ?? 0, to: '/sellers/pending' },
    { label: 'Pending Products', value: m.catalogue?.pendingApproval ?? 0, to: '/products/pending' },
    { label: 'Total Products', value: m.catalogue?.totalProducts ?? 0, to: '/products' },
    { label: 'Active Listings', value: m.catalogue?.activeListings ?? 0, to: '/listings' },
    { label: 'Low Stock Alerts', value: m.inventory?.lowStock ?? 0, to: '/inventory' },
    { label: 'Out of Stock', value: m.inventory?.outOfStock ?? 0, to: '/inventory' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Marketplace Overview</h1>
          <p className="text-sm text-slate-600">
            Live staging metrics from MongoDB Atlas. Simulated/test transactions are not real revenue.
          </p>
        </div>
        <Badge tone="info">Staging Live</Badge>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => <Skeleton key={i} className="h-24 w-full" />)}
        </div>
      ) : isError ? (
        <Card className="p-4 text-sm text-rose-700">Failed to load dashboard metrics. Verify your admin session.</Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((item) => (
            <Link key={item.label} to={item.to}>
              <Card className="p-5 transition-shadow hover:shadow-md">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  {item.label}
                </p>
                <p className="mt-2 text-2xl font-bold text-slate-900">{item.value}</p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminPlaceholderPage({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <Card>
      <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
      <p className="mt-2 text-sm text-slate-600">{description}</p>
    </Card>
  );
}
