import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Card, CopyableReference, Input } from '@marketplace/ui';
import type { SellerOrder } from '@marketplace/shared-types';
import { apiClient } from '../lib/api';
import { useSellerAuthStore } from '../stores/authStore';

function formatInr(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function useSellerHeaders(): Record<string, string> {
  const token = useSellerAuthStore((s) => s.accessToken);
  const seller = useSellerAuthStore((s) => s.activeSeller);
  const h: Record<string, string> = {};
  if (token) h.Authorization = `Bearer ${token}`;
  if (seller?.sellerId) h['x-seller-id'] = seller.sellerId;
  return h;
}

export function SellerOrdersPage({ statusFilter }: { statusFilter?: string }) {
  const headers = useSellerHeaders();
  const { data, isLoading } = useQuery<{ items: SellerOrder[]; total: number }>({
    queryKey: ['seller-orders', statusFilter ?? 'all'],
    queryFn: () =>
      apiClient.request('/seller/orders', {
        headers,
        query: { page: 1, limit: 20, status: statusFilter },
      }),
  });

  if (isLoading) return <div className="py-10 text-sm text-slate-500">Loading seller orders...</div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Seller Orders</h1>
          <p className="text-sm text-slate-600">Only your store's confirmed test orders appear here. Unpaid orders are excluded.</p>
        </div>
        <Badge tone="warning">Development Test Mode</Badge>
      </div>

      {!data || data.items.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-600">No orders in this status yet.</Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Order #</th>
                <th className="px-4 py-3">Items</th>
                <th className="px-4 py-3">Amount (Test)</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((so) => (
                <tr key={so.id}>
                  <td className="px-4 py-3 font-medium text-slate-900"><CopyableReference value={so.sellerOrderNumber} /></td>
                  <td className="px-4 py-3 text-slate-600">{so.itemSnapshots.length} line(s)</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{formatInr(so.sellerPayablePaise ?? so.subtotalPaise)}</td>
                  <td className="px-4 py-3"><Badge tone={so.orderStatus === 'CANCELLED' ? 'danger' : 'neutral'}>{so.orderStatus}</Badge></td>
                  <td className="px-4 py-3">
                    <Link to={`/orders/${so.id}`}><Button variant="secondary" size="sm">Manage</Button></Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function SellerOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const headers = useSellerHeaders();
  const qc = useQueryClient();
  const [rejectReason, setRejectReason] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data: order, isLoading } = useQuery<SellerOrder>({
    queryKey: ['seller-order', id],
    queryFn: () => apiClient.request(`/seller/orders/${id}`, { headers }),
    enabled: Boolean(id),
  });

  const actionMutation = useMutation({
    mutationFn: ({ action, body }: { action: 'accept' | 'reject' | 'pack'; body?: { reason: string } }) =>
      apiClient.request<SellerOrder>(`/seller/orders/${id}/${action}`, {
        method: 'POST',
        headers,
        body: body ? JSON.stringify(body) : undefined,
      }),
    onSuccess: (updated) => {
      setErrorMsg('');
      qc.setQueryData(['seller-order', id], updated);
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  if (isLoading || !order) return <div className="py-10 text-sm text-slate-500">Loading order...</div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">{order.sellerOrderNumber}</h1>
            <CopyableReference label="Order" value={order.sellerOrderNumber} />
          </div>
          <p className="text-xs text-slate-500">Placed {new Date(order.createdAt).toLocaleString()}</p>
        </div>
        <Badge tone={order.orderStatus === 'CANCELLED' ? 'danger' : 'success'}>{order.orderStatus}</Badge>
      </div>

      {errorMsg && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{errorMsg}</div>}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="space-y-3 lg:col-span-2">
          <h2 className="font-semibold text-slate-900">Purchased Items</h2>
          <div className="divide-y divide-slate-100 text-sm">
            {order.itemSnapshots.map((item) => (
              <div key={item.listingId} className="flex justify-between py-2">
                <div>
                  <p className="font-medium text-slate-900">{item.productTitle}</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <CopyableReference label="SKU" value={item.sellerSku} />
                    <span>Qty {item.quantity}</span>
                  </div>
                </div>
                <span className="font-medium">{formatInr(item.lineSubtotalPaise)}</span>
              </div>
            ))}
          </div>
          <div className="border-t border-slate-100 pt-3 text-sm font-bold flex justify-between">
            <span>Seller Order Total (Test)</span>
            <span>{formatInr(order.sellerPayablePaise ?? order.subtotalPaise)}</span>
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="font-semibold text-slate-900">Actions</h2>
          {order.orderStatus === 'CONFIRMED' && (
            <Button className="w-full" disabled={actionMutation.isPending} onClick={() => actionMutation.mutate({ action: 'accept' })}>
              Accept Order
            </Button>
          )}
          {order.orderStatus === 'ACCEPTED' && (
            <Button className="w-full" disabled={actionMutation.isPending} onClick={() => actionMutation.mutate({ action: 'pack' })}>
              Start Packing
            </Button>
          )}
          {['ACCEPTED', 'PACKING', 'PACKED'].includes(order.orderStatus) && (
            <Link to="/shipments" className="block">
              <Button variant="outline" className="w-full">Prepare Shipment</Button>
            </Link>
          )}
          {['CONFIRMED', 'ACCEPTED'].includes(order.orderStatus) && (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <Input
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Rejection reason (min 3 chars)"
              />
              <Button
                variant="secondary"
                className="w-full text-red-700"
                disabled={rejectReason.trim().length < 3 || actionMutation.isPending}
                onClick={() => actionMutation.mutate({ action: 'reject', body: { reason: rejectReason.trim() } })}
              >
                Reject / Cancel
              </Button>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
