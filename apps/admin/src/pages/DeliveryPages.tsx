import { useQuery } from '@tanstack/react-query';
import { Badge, Card } from '@marketplace/ui';
import type { DeliveryDashboardMetrics, ShipmentSummary } from '@marketplace/shared-types';
import { apiClient } from '../lib/api';
import { useAdminAuthStore } from '../stores/authStore';

function useAdminHeaders(): Record<string, string> {
  const token = useAdminAuthStore((s) => s.accessToken);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function AdminDeliveryPage() {
  const headers = useAdminHeaders();
  const { data: metrics } = useQuery<DeliveryDashboardMetrics>({
    queryKey: ['admin-delivery-dashboard'],
    queryFn: () => apiClient.request('/admin/delivery/dashboard', { headers }),
  });
  const { data: shipments, isLoading } = useQuery<{ items: ShipmentSummary[] }>({
    queryKey: ['admin-shipments'],
    queryFn: () => apiClient.request('/admin/shipments', { headers, query: { page: 1, limit: 30 } }),
  });

  if (isLoading) return <div className="py-10 text-sm text-slate-500">Loading delivery overview...</div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-slate-900">Delivery Monitoring</h1>
        <Badge tone="info">Seller-Managed Fulfilment</Badge>
      </div>

      {metrics && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card><p className="text-xs text-slate-500">Total Shipments</p><p className="mt-1 text-2xl font-bold">{metrics.totalShipments}</p></Card>
          <Card><p className="text-xs text-slate-500">Awaiting Dispatch</p><p className="mt-1 text-2xl font-bold text-amber-700">{metrics.awaitingDispatch}</p></Card>
          <Card><p className="text-xs text-slate-500">Buyer Confirmed</p><p className="mt-1 text-2xl font-bold text-emerald-700">{metrics.buyerConfirmedDelivered}</p></Card>
          <Card><p className="text-xs text-slate-500">Failed / Disputed</p><p className="mt-1 text-2xl font-bold text-rose-700">{metrics.failedDeliveries + metrics.disputedDeliveries}</p></Card>
        </div>
      )}

      {(shipments?.items ?? []).length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-600">No shipments recorded yet.</Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Shipment #</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Confirmation</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shipments?.items.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-mono text-xs">{s.shipmentNumber || s.id}</td>
                  <td className="px-4 py-3 text-xs">{s.shippingMethod}</td>
                  <td className="px-4 py-3"><Badge tone={s.status === 'DELIVERED' ? 'success' : s.status === 'FAILED' ? 'danger' : 'neutral'}>{s.status}</Badge></td>
                  <td className="px-4 py-3"><Badge tone={s.deliveryConfirmationStatus === 'BUYER_CONFIRMED' ? 'success' : 'warning'}>{s.deliveryConfirmationStatus}</Badge></td>
                  <td className="px-4 py-3 text-xs text-slate-500">{new Date(s.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
