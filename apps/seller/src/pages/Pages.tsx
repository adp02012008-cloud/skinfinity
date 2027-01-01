import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Badge, Card, Skeleton } from '@marketplace/ui';
import { apiClient } from '../lib/api';
import { useSellerAuthStore } from '../stores/authStore';

interface SellerDashboardData {
  products?: { total: number; draft: number; pendingApproval: number; approved: number; rejected: number };
  listings?: { active: number; inactive: number };
  inventory?: { totalAvailableUnits: number; lowStock: number; outOfStock: number };
  orders?: { total: number; pending: number };
}

export function DashboardPage() {
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const activeSeller = useSellerAuthStore((s) => s.activeSeller);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['seller', 'dashboard'],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: SellerDashboardData }>('/seller/dashboard', accessToken ?? undefined),
  });

  const m = data?.data;
  const cards = [
    { label: 'Total Products', value: m?.products?.total ?? 0, sub: `${m?.products?.pendingApproval ?? 0} pending review`, to: '/products' },
    { label: 'Active Listings', value: m?.listings?.active ?? 0, sub: `${m?.listings?.inactive ?? 0} inactive`, to: '/listings' },
    { label: 'Low Stock Items', value: m?.inventory?.lowStock ?? 0, sub: `${m?.inventory?.outOfStock ?? 0} out of stock`, to: '/inventory' },
    { label: 'Pending Orders', value: m?.orders?.pending ?? 0, sub: `${m?.orders?.total ?? 0} total orders`, to: '/orders' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {activeSeller?.storeName ?? 'Seller Dashboard'}
          </h1>
          <p className="text-sm text-slate-600">Live overview of your store, catalogue, and orders.</p>
        </div>
        <Badge tone={activeSeller?.verificationStatus === 'APPROVED' ? 'success' : 'warning'}>
          {activeSeller?.verificationStatus ?? 'ACTIVE'}
        </Badge>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-24 w-full" />)}
        </div>
      ) : isError ? (
        <Card className="p-4 text-sm text-rose-700">Unable to load dashboard metrics right now.</Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((item) => (
            <Link key={item.label} to={item.to}>
              <Card className="p-5 transition-shadow hover:shadow-md">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{item.label}</p>
                <p className="mt-2 text-2xl font-bold text-slate-900">{item.value}</p>
                <p className="mt-1 text-xs text-slate-500">{item.sub}</p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function SellerPlaceholderPage({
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
