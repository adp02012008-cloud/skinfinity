import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Card, Input } from '@marketplace/ui';
import type { ShipmentSummary } from '@marketplace/shared-types';
import { apiClient } from '../lib/api';
import { useSellerAuthStore } from '../stores/authStore';

function useSellerHeaders(): Record<string, string> {
  const token = useSellerAuthStore((s) => s.accessToken);
  const seller = useSellerAuthStore((s) => s.activeSeller);
  const h: Record<string, string> = {};
  if (token) h.Authorization = `Bearer ${token}`;
  if (seller?.sellerId) h['x-seller-id'] = seller.sellerId;
  return h;
}

export function SellerShipmentsPage({ statusFilter }: { statusFilter?: string }) {
  const headers = useSellerHeaders();
  const { data, isLoading } = useQuery<{ items: ShipmentSummary[]; total: number }>({
    queryKey: ['seller-shipments', statusFilter ?? 'all'],
    queryFn: () =>
      apiClient.request('/seller/shipments', {
        headers,
        query: { page: 1, limit: 30, status: statusFilter },
      }),
  });

  if (isLoading) return <div className="py-10 text-sm text-slate-500">Loading shipments...</div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Shipments</h1>
          <p className="text-sm text-slate-600">Seller-managed deliveries, tracking updates, and delivery confirmation status.</p>
        </div>
        <Badge tone="info">Seller-Managed Logistics</Badge>
      </div>

      {!data || data.items.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-600">No shipments in this status yet.</Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Shipment #</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Confirmation</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{s.shipmentNumber || s.id}</td>
                  <td className="px-4 py-3 text-xs">{s.shippingMethod}</td>
                  <td className="px-4 py-3"><Badge tone={s.status === 'DELIVERED' ? 'success' : s.status === 'FAILED' ? 'danger' : 'neutral'}>{s.status}</Badge></td>
                  <td className="px-4 py-3"><Badge tone={s.deliveryConfirmationStatus === 'BUYER_CONFIRMED' ? 'success' : 'warning'}>{s.deliveryConfirmationStatus}</Badge></td>
                  <td className="px-4 py-3"><Link to={`/shipments/${s.id}`}><Button variant="outline" size="sm">Manage</Button></Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function SellerShipmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const headers = useSellerHeaders();
  const qc = useQueryClient();
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data: shipment, isLoading } = useQuery<ShipmentSummary>({
    queryKey: ['seller-shipment', id],
    queryFn: () => apiClient.request(`/seller/shipments/${id}`, { headers }),
    enabled: Boolean(id),
  });

  const actionMutation = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: Record<string, unknown> }) =>
      apiClient.request<ShipmentSummary>(`/seller/shipments/${id}/${path}`, {
        method: 'POST',
        headers,
        body: body ? JSON.stringify(body) : undefined,
      }),
    onSuccess: (updated) => {
      setErrorMsg('');
      qc.setQueryData(['seller-shipment', id], updated);
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  if (isLoading || !shipment) return <div className="py-10 text-sm text-slate-500">Loading shipment...</div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{shipment.shipmentNumber || shipment.id}</h1>
          <p className="text-xs text-slate-500">{shipment.shippingMethod} · {shipment.courierName || 'Self-managed'}</p>
        </div>
        <div className="flex gap-2">
          <Badge tone={shipment.status === 'DELIVERED' ? 'success' : 'neutral'}>{shipment.status}</Badge>
          <Badge tone={shipment.deliveryConfirmationStatus === 'BUYER_CONFIRMED' ? 'success' : 'warning'}>
            {shipment.deliveryConfirmationStatus}
          </Badge>
        </div>
      </div>

      {errorMsg && <div className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{errorMsg}</div>}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="space-y-3 lg:col-span-2">
          <h2 className="font-semibold text-slate-900">Tracking Timeline</h2>
          <ul className="space-y-2 text-sm">
            {(shipment.events ?? []).map((e) => (
              <li key={e.id} className="border-l-2 border-indigo-200 pl-3">
                <p className="font-medium text-slate-900">{e.status} <span className="text-[11px] text-slate-500">({e.source})</span></p>
                <p className="text-xs text-slate-600">{e.description}</p>
                <p className="text-[11px] text-slate-600">{new Date(e.eventAt).toLocaleString()}</p>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="space-y-3">
          <h2 className="font-semibold text-slate-900">Actions</h2>
          {shipment.status === 'PACKING' && (
            <Button className="w-full" onClick={() => actionMutation.mutate({ path: 'ready-to-ship' })}>Mark Ready to Ship</Button>
          )}
          {shipment.status === 'READY_TO_SHIP' && (
            <Button className="w-full" onClick={() => actionMutation.mutate({ path: 'dispatch' })}>Dispatch Shipment</Button>
          )}
          {['SHIPPED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'].includes(shipment.status) && (
            <>
              <Button className="w-full" onClick={() => actionMutation.mutate({ path: 'report-delivered' })}>
                Report Delivered
              </Button>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Failure notes (optional)" />
              <Button
                variant="outline"
                className="w-full text-rose-700"
                onClick={() => actionMutation.mutate({ path: 'report-failure', body: { reason: 'CUSTOMER_UNAVAILABLE', notes } })}
              >
                Report Delivery Failure
              </Button>
            </>
          )}
          {shipment.status === 'FAILED' && (
            <>
              <Button className="w-full" onClick={() => actionMutation.mutate({ path: 'reattempt' })}>Schedule Reattempt</Button>
              <Button variant="outline" className="w-full text-rose-700" onClick={() => actionMutation.mutate({ path: 'return-to-origin' })}>
                Initiate Return to Origin
              </Button>
            </>
          )}
          <p className="text-[11px] text-slate-500">
            Seller-reported delivery does not release settlements until buyer confirmation or admin review.
          </p>
        </Card>
      </div>
    </div>
  );
}
