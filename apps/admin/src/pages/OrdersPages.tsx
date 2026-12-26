import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Card, Input } from '@marketplace/ui';
import type { InventoryReservation, Order } from '@marketplace/shared-types';
import { apiClient } from '../lib/api';
import { useAdminAuthStore } from '../stores/authStore';

function formatInr(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function useAdminHeaders(): Record<string, string> {
  const token = useAdminAuthStore((s) => s.accessToken);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function AdminOrdersPage() {
  const headers = useAdminHeaders();
  const { data, isLoading } = useQuery<{ items: Order[]; total: number }>({
    queryKey: ['admin-orders'],
    queryFn: () => apiClient.request('/admin/orders', { headers, query: { page: 1, limit: 30 } }),
  });

  if (isLoading) return <div className="py-10 text-sm text-slate-500">Loading orders...</div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Marketplace Orders</h1>
          <p className="text-sm text-slate-600">Development test orders are clearly marked and excluded from real revenue.</p>
        </div>
        <Link to="/inventory/reservations"><Button variant="secondary" size="sm">View Inventory Reservations</Button></Link>
      </div>

      {!data || data.items.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-600">No orders have been placed yet.</Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Order #</th>
                <th className="px-4 py-3">Seller Orders</th>
                <th className="px-4 py-3">Total (Test)</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((o) => (
                <tr key={o.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{o.orderNumber}</td>
                  <td className="px-4 py-3 text-slate-600">{o.sellerOrders?.length ?? 0}</td>
                  <td className="px-4 py-3 font-medium">{formatInr(o.grandTotalPaise)}</td>
                  <td className="px-4 py-3"><Badge tone="warning">{o.paymentStatus} (Sim)</Badge></td>
                  <td className="px-4 py-3"><Badge tone={o.orderStatus === 'CANCELLED' ? 'danger' : 'neutral'}>{o.orderStatus}</Badge></td>
                  <td className="px-4 py-3"><Link to={`/orders/${o.id}`}><Button variant="secondary" size="sm">Inspect</Button></Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AdminOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const headers = useAdminHeaders();
  const qc = useQueryClient();
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data: order, isLoading } = useQuery<Order>({
    queryKey: ['admin-order', id],
    queryFn: () => apiClient.request(`/admin/orders/${id}`, { headers }),
    enabled: Boolean(id),
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      apiClient.request<Order>(`/admin/orders/${id}/cancel`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ reason: reason.trim() }),
      }),
    onSuccess: (updated) => {
      setErrorMsg('');
      qc.setQueryData(['admin-order', id], updated);
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  if (isLoading || !order) return <div className="py-10 text-sm text-slate-500">Loading order...</div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{order.orderNumber}</h1>
          <p className="text-xs text-slate-500">Development test order · Payment: {order.paymentStatus}</p>
        </div>
        <Badge tone={order.orderStatus === 'CANCELLED' ? 'danger' : 'success'}>{order.orderStatus}</Badge>
      </div>

      {errorMsg && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{errorMsg}</div>}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {order.sellerOrders?.map((so) => (
            <Card key={so.id} className="space-y-2">
              <div className="flex justify-between">
                <h2 className="font-semibold text-slate-900">{so.sellerOrderNumber}</h2>
                <Badge tone="neutral">{so.orderStatus}</Badge>
              </div>
              <div className="divide-y divide-slate-100 text-sm">
                {so.itemSnapshots.map((item) => (
                  <div key={item.listingId} className="flex justify-between py-1.5">
                    <span>{item.productTitle} × {item.quantity}</span>
                    <span>{formatInr(item.lineSubtotalPaise)}</span>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>

        <Card className="space-y-4">
          <h2 className="font-semibold text-slate-900">Admin Override</h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span>Subtotal</span><span>{formatInr(order.subtotalPaise)}</span></div>
            <div className="flex justify-between"><span>Discount</span><span>-{formatInr(order.discountPaise)}</span></div>
            <div className="flex justify-between"><span>Shipping</span><span>{formatInr(order.shippingPaise)}</span></div>
            <div className="flex justify-between border-t pt-2 font-bold"><span>Total</span><span>{formatInr(order.grandTotalPaise)}</span></div>
          </div>
          {order.orderStatus !== 'CANCELLED' && (
            <div className="space-y-2 border-t pt-3">
              <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Cancellation reason" />
              <Button
                variant="secondary"
                className="w-full text-red-700"
                disabled={reason.trim().length < 3 || cancelMutation.isPending}
                onClick={() => cancelMutation.mutate()}
              >
                Cancel Order
              </Button>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

export function AdminReservationsPage() {
  const headers = useAdminHeaders();
  const { data, isLoading } = useQuery<{ items: InventoryReservation[]; total: number }>({
    queryKey: ['admin-reservations'],
    queryFn: () => apiClient.request('/admin/inventory/reservations', { headers, query: { page: 1, limit: 50 } }),
  });

  if (isLoading) return <div className="py-10 text-sm text-slate-500">Loading reservations...</div>;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Inventory Reservations</h1>
      {!data || data.items.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-600">No inventory reservations recorded yet.</Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Key</th>
                <th className="px-4 py-3">Qty</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Expires</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-mono text-xs">{r.reservationKey}</td>
                  <td className="px-4 py-3">{r.reservedQuantity}</td>
                  <td className="px-4 py-3"><Badge tone={r.status === 'ACTIVE' ? 'warning' : r.status === 'CONFIRMED' ? 'success' : 'neutral'}>{r.status}</Badge></td>
                  <td className="px-4 py-3 text-xs text-slate-500">{new Date(r.expiresAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
