import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Card, CopyableReference, Input } from '@marketplace/ui';
import type { ReturnRequestSummary, SellerOrder, SupportTicketSummary } from '@marketplace/shared-types';
import { apiClient } from '../lib/api';
import { useSellerAuthStore } from '../stores/authStore';

function formatInr(paise?: number): string {
  if (typeof paise !== 'number') return 'Calculated on approval';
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Returns Management</h1>
          <p className="text-sm text-slate-600">Eligible refund amounts are calculated automatically by the backend in sandbox mode.</p>
        </div>
        <Badge tone="warning">Sandbox Refunds Only</Badge>
      </div>
      {errorMsg && <div className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{errorMsg}</div>}
      {data.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-600">No return requests yet.</Card>
      ) : (
        <div className="space-y-3">
          {data.map((r) => (
            <Card key={r.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CopyableReference label="Return" value={r.returnNumber || r.id} />
                <p className="mt-1 text-xs text-slate-600">Qty: {r.quantity} · Reason: {r.reason}</p>
                <p className="text-xs text-slate-500">Eligible refund (auto): <span className="font-semibold text-slate-800">{formatInr((r as ReturnRequestSummary & { refundAmountPaise?: number }).refundAmountPaise)}</span></p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={r.status === 'REJECTED' ? 'danger' : r.status === 'INSPECTED' ? 'success' : 'warning'}>{r.status}</Badge>
                {r.status === 'REQUESTED' && (
                  <>
                    <Button size="sm" disabled={actionMutation.isPending} onClick={() => actionMutation.mutate({ id: r.id, path: 'approve' })}>Approve</Button>
                    <Button size="sm" variant="outline" disabled={actionMutation.isPending} onClick={() => actionMutation.mutate({ id: r.id, path: 'reject', body: { reason: 'Not eligible' } })}>Reject</Button>
                  </>
                )}
                {(r.status === 'APPROVED' || r.status === 'PICKUP_SCHEDULED') && (
                  <Button size="sm" disabled={actionMutation.isPending} onClick={() => actionMutation.mutate({ id: r.id, path: 'receive' })}>Mark Received</Button>
                )}
                {r.status === 'RECEIVED' && (
                  <Button
                    size="sm"
                    disabled={actionMutation.isPending}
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

interface TicketMessage {
  id: string;
  senderId: string;
  content: string;
  createdAt: string;
}

export function SellerSupportPage() {
  const headers = useSellerHeaders();
  const qc = useQueryClient();
  const [category, setCategory] = useState('ORDER');
  const [orderId, setOrderId] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data = [], isLoading } = useQuery<SupportTicketSummary[]>({
    queryKey: ['seller-support-tickets'],
    queryFn: () => apiClient.request('/seller/support/tickets', { headers }),
  });

  const ordersQuery = useQuery<{ items: SellerOrder[]; total: number }>({
    queryKey: ['seller-orders-support-picker'],
    queryFn: () => apiClient.request('/seller/orders', { headers, query: { page: 1, limit: 30 } }),
  });

  const messagesQuery = useQuery<TicketMessage[]>({
    queryKey: ['seller-support-messages', activeTicketId],
    enabled: Boolean(activeTicketId),
    queryFn: () => apiClient.request(`/seller/support/tickets/${activeTicketId}/messages`, { headers }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiClient.request('/seller/support/tickets', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          category,
          subject: subject.trim(),
          description: description.trim(),
          ...(orderId ? { orderId } : {}),
        }),
      }),
    onSuccess: () => {
      setErrorMsg('');
      setSubject('');
      setDescription('');
      setOrderId('');
      void qc.invalidateQueries({ queryKey: ['seller-support-tickets'] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const replyMutation = useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) =>
      apiClient.request(`/seller/support/tickets/${id}/messages`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ content }),
      }),
    onSuccess: () => {
      setErrorMsg('');
      setReplyText('');
      void qc.invalidateQueries({ queryKey: ['seller-support-messages', activeTicketId] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Seller Support</h1>
        <p className="text-sm text-slate-600">Select an order from the list if relevant. Ticket references are assigned automatically.</p>
      </div>
      {errorMsg && <div className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{errorMsg}</div>}
      <Card className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="ticketCategory" className="mb-1 block text-sm font-medium text-slate-700">Issue Category</label>
            <select
              id="ticketCategory"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="ORDER">Order Issue</option>
              <option value="SHIPPING">Shipping & Delivery</option>
              <option value="RETURN">Return / Refund</option>
              <option value="PAYOUT">Earnings / Settlement</option>
              <option value="PRODUCT">Product / Catalogue</option>
              <option value="SELLER">General Account</option>
            </select>
          </div>
          <div>
            <label htmlFor="ticketOrder" className="mb-1 block text-sm font-medium text-slate-700">Related Order (optional)</label>
            <select
              id="ticketOrder"
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="">No specific order</option>
              {(ordersQuery.data?.items ?? []).map((o) => (
                <option key={o.id} value={o.id}>{o.sellerOrderNumber} — {o.orderStatus}</option>
              ))}
            </select>
          </div>
        </div>
        <Input label="Subject" placeholder="Short summary of your issue" value={subject} onChange={(e) => setSubject(e.target.value)} />
        <Input label="Description" placeholder="Describe your issue" value={description} onChange={(e) => setDescription(e.target.value)} />
        <Button disabled={createMutation.isPending || subject.trim().length < 3 || description.trim().length < 5} onClick={() => createMutation.mutate()}>
          {createMutation.isPending ? 'Opening...' : 'Open Ticket'}
        </Button>
      </Card>
      {isLoading ? (
        <div className="text-sm text-slate-500">Loading...</div>
      ) : data.length === 0 ? (
        <Card className="py-8 text-center text-sm text-slate-600">No support tickets yet.</Card>
      ) : (
        <div className="space-y-3">
          {data.map((t) => {
            const expanded = activeTicketId === t.id;
            return (
              <Card key={t.id} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CopyableReference label="Ticket" value={t.ticketNumber} />
                    <p className="mt-1 font-semibold text-slate-900">{t.subject}</p>
                    <p className="text-xs text-slate-500">{t.category}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone="info">{t.status}</Badge>
                    <Button size="sm" variant="outline" onClick={() => setActiveTicketId(expanded ? null : t.id)}>
                      {expanded ? 'Hide Conversation' : 'Conversation'}
                    </Button>
                  </div>
                </div>
                {expanded ? (
                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    {messagesQuery.isLoading ? (
                      <p className="text-xs text-slate-500">Loading messages...</p>
                    ) : (messagesQuery.data ?? []).length === 0 ? (
                      <p className="text-xs text-slate-500">No replies yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {(messagesQuery.data ?? []).map((m) => (
                          <div key={m.id} className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                            <p>{m.content}</p>
                            <p className="mt-1 text-[11px] text-slate-600">{new Date(m.createdAt).toLocaleString()}</p>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <Input
                        placeholder="Write a reply..."
                        aria-label="Reply to support ticket"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                      />
                      <Button
                        size="sm"
                        disabled={replyMutation.isPending || replyText.trim().length < 1}
                        onClick={() => replyMutation.mutate({ id: t.id, content: replyText.trim() })}
                      >
                        Send
                      </Button>
                    </div>
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
