import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Card, Input } from '@marketplace/ui';
import type { ReturnRequestSummary, SupportTicketSummary } from '@marketplace/shared-types';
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

export function SellerReturnsPage() {
  const headers = useSellerHeaders();
  const qc = useQueryClient();
  const [errorMsg, setErrorMsg] = useState('');

  const { data = [], isLoading } = useQuery<ReturnRequestSummary[]>({
    queryKey: ['seller-returns'],
    queryFn: () => apiClient.request('/seller/returns', { headers }),
  });

  const actionMutation = useMutation({
    mutationFn: ({ id, path, body }: { id: string; path: string; body?: Record<string, unknown> }) =>
      apiClient.request(`/seller/returns/${id}/${path}`, {
        method: 'POST',
        headers,
        body: body ? JSON.stringify(body) : undefined,
      }),
    onSuccess: () => {
      setErrorMsg('');
      void qc.invalidateQueries({ queryKey: ['seller-returns'] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  if (isLoading) return <div className="py-10 text-sm text-slate-500">Loading returns...</div>;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Returns Management</h1>
      {errorMsg && <div className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{errorMsg}</div>}
      {data.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-600">No return requests yet.</Card>
      ) : (
        <div className="space-y-3">
          {data.map((r) => (
            <Card key={r.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono text-sm font-semibold">{r.returnNumber || r.id}</p>
                <p className="text-xs text-slate-500">Qty: {r.quantity} · {r.reason}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={r.status === 'REJECTED' ? 'danger' : r.status === 'INSPECTED' ? 'success' : 'warning'}>{r.status}</Badge>
                {r.status === 'REQUESTED' && (
                  <>
                    <Button size="sm" onClick={() => actionMutation.mutate({ id: r.id, path: 'approve' })}>Approve</Button>
                    <Button size="sm" variant="outline" onClick={() => actionMutation.mutate({ id: r.id, path: 'reject', body: { reason: 'Not eligible' } })}>Reject</Button>
                  </>
                )}
                {(r.status === 'APPROVED' || r.status === 'PICKUP_SCHEDULED') && (
                  <Button size="sm" onClick={() => actionMutation.mutate({ id: r.id, path: 'receive' })}>Mark Received</Button>
                )}
                {r.status === 'RECEIVED' && (
                  <Button
                    size="sm"
                    onClick={() =>
                      actionMutation.mutate({
                        id: r.id,
                        path: 'inspect',
                        body: { receivedQuantity: r.quantity, sellableQuantity: r.quantity, unsellableQuantity: 0, inspectionOutcome: 'SELLABLE' },
                      })
                    }
                  >
                    Pass Inspection & Restock
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function SellerSupportPage() {
  const headers = useSellerHeaders();
  const qc = useQueryClient();
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');

  const { data = [], isLoading } = useQuery<SupportTicketSummary[]>({
    queryKey: ['seller-support-tickets'],
    queryFn: () => apiClient.request('/seller/support/tickets', { headers }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiClient.request('/seller/support/tickets', {
        method: 'POST',
        headers,
        body: JSON.stringify({ category: 'SELLER', subject: subject.trim(), description: description.trim() }),
      }),
    onSuccess: () => {
      setSubject('');
      setDescription('');
      void qc.invalidateQueries({ queryKey: ['seller-support-tickets'] });
    },
  });

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Seller Support</h1>
      <Card className="space-y-3">
        <Input placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
        <Input placeholder="Describe your issue" value={description} onChange={(e) => setDescription(e.target.value)} />
        <Button disabled={subject.trim().length < 3 || description.trim().length < 5} onClick={() => createMutation.mutate()}>
          Open Ticket
        </Button>
      </Card>
      {isLoading ? (
        <div className="text-sm text-slate-500">Loading...</div>
      ) : data.length === 0 ? (
        <Card className="py-8 text-center text-sm text-slate-600">No support tickets yet.</Card>
      ) : (
        <div className="space-y-3">
          {data.map((t) => (
            <Card key={t.id} className="flex items-center justify-between">
              <div>
                <p className="font-mono text-xs text-slate-500">{t.ticketNumber}</p>
                <p className="font-semibold text-slate-900">{t.subject}</p>
              </div>
              <Badge tone="info">{t.status}</Badge>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
