import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { Badge, Button, Card, Input } from '@marketplace/ui';
import type { ShipmentSummary } from '@marketplace/shared-types';
import { apiClient } from '../lib/api';
import { useAuthStore } from '../stores/authStore';

function useAuthHeaders(): Record<string, string> {
  const token = useAuthStore((s) => s.accessToken);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function OrderTrackingPage() {
  const { id } = useParams<{ id: string }>();
  const headers = useAuthHeaders();
  const qc = useQueryClient();
  const [issueText, setIssueText] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState('');

  const { data: shipments = [], isLoading } = useQuery<ShipmentSummary[]>({
    queryKey: ['order-shipments', id],
    queryFn: () => apiClient.request(`/orders/${id}/shipments`, { headers }),
    enabled: Boolean(id),
  });

  const confirmMutation = useMutation({
    mutationFn: (shipmentId: string) =>
      apiClient.request(`/orders/${id}/shipments/${shipmentId}/confirm-delivery`, {
        method: 'POST',
        headers,
      }),
    onSuccess: () => {
      setErrorMsg('');
      void qc.invalidateQueries({ queryKey: ['order-shipments', id] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const issueMutation = useMutation({
    mutationFn: ({ shipmentId, description }: { shipmentId: string; description: string }) =>
      apiClient.request(`/orders/${id}/shipments/${shipmentId}/report-issue`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ description }),
      }),
    onSuccess: () => {
      setErrorMsg('');
      void qc.invalidateQueries({ queryKey: ['order-shipments', id] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  if (isLoading) return <div className="py-10 text-center text-sm text-slate-500">Loading tracking information...</div>;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Order Tracking</h1>
      {errorMsg && <div className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{errorMsg}</div>}

      {shipments.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-600">
          Your seller has not created a shipment yet. You will see updates here as soon as packing begins.
        </Card>
      ) : (
        <div className="space-y-4">
          {shipments.map((s) => (
            <Card key={s.id} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <p className="font-mono text-sm font-semibold text-slate-900">{s.shipmentNumber || s.id}</p>
                  <p className="text-xs text-slate-500">
                    {s.shippingMethod} {s.courierName ? `· ${s.courierName}` : ''} {s.trackingNumber ? `· ${s.trackingNumber}` : ''}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Badge tone={s.status === 'DELIVERED' ? 'success' : s.status === 'FAILED' ? 'danger' : 'info'}>{s.status}</Badge>
                  <Badge tone={s.deliveryConfirmationStatus === 'BUYER_CONFIRMED' ? 'success' : 'warning'}>
                    {s.deliveryConfirmationStatus}
                  </Badge>
                </div>
              </div>

              {s.trackingUrl && s.trackingUrl.startsWith('https://') && (
                <p className="text-xs text-slate-600">
                  Seller-provided link:{' '}
                  <a href={s.trackingUrl} target="_blank" rel="noopener noreferrer" className="text-indigo-600 underline">
                    Track externally
                  </a>
                </p>
              )}

              <ul className="space-y-2 text-sm">
                {(s.events ?? []).map((e) => (
                  <li key={e.id} className="border-l-2 border-indigo-200 pl-3">
                    <p className="font-medium text-slate-900">
                      {e.status} <span className="text-[11px] font-normal text-slate-500">({e.source})</span>
                    </p>
                    <p className="text-xs text-slate-600">{e.description}</p>
                    <p className="text-[11px] text-slate-400">{new Date(e.eventAt).toLocaleString()}</p>
                  </li>
                ))}
              </ul>

              {s.status === 'DELIVERED' && s.deliveryConfirmationStatus === 'SELLER_MARKED' && (
                <div className="space-y-3 rounded-lg bg-slate-50 p-3">
                  <p className="text-xs text-slate-700">
                    Your seller reported this shipment as delivered. Confirm receipt only after you actually receive it.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" disabled={confirmMutation.isPending} onClick={() => confirmMutation.mutate(s.id)}>
                      Confirm Receipt
                    </Button>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <Input
                      placeholder="Report a delivery problem..."
                      value={issueText[s.id] ?? ''}
                      onChange={(e) => setIssueText((prev) => ({ ...prev, [s.id]: e.target.value }))}
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={(issueText[s.id] ?? '').trim().length < 5 || issueMutation.isPending}
                      onClick={() => issueMutation.mutate({ shipmentId: s.id, description: issueText[s.id].trim() })}
                    >
                      Report Issue
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
