import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Badge, Button, Card, CopyableReference, Input } from '@marketplace/ui';
import type { Order, RefundSummary, ReturnRequestSummary, SupportTicketSummary } from '@marketplace/shared-types';
import { apiClient } from '../lib/api';
import { useAuthStore } from '../stores/authStore';

function formatInr(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function useAuthHeaders(): Record<string, string> {
  const token = useAuthStore((s) => s.accessToken);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function BuyerReturnsPage() {
  const headers = useAuthHeaders();
  const { data = [], isLoading } = useQuery<ReturnRequestSummary[]>({
    queryKey: ['buyer-returns'],
    queryFn: () => apiClient.request('/returns', { headers }),
  });

  if (isLoading) return <div className="py-10 text-center text-sm text-slate-500">Loading returns...</div>;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">My Returns</h1>
      {data.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-600">No return requests yet.</Card>
      ) : (
        <div className="space-y-3">
          {data.map((r) => (
            <Card key={r.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CopyableReference label="Return" value={r.returnNumber || r.id} />
                <p className="mt-1 text-xs text-slate-600">Qty: {r.quantity} · Reason: {r.reason}</p>
              </div>
              <Badge tone={r.status === 'REJECTED' ? 'danger' : r.status === 'COMPLETED' ? 'success' : 'warning'}>
                {r.status}
              </Badge>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function BuyerRefundsPage() {
  const headers = useAuthHeaders();
  const { data = [], isLoading } = useQuery<RefundSummary[]>({
    queryKey: ['buyer-refunds'],
    queryFn: () => apiClient.request('/refunds', { headers }),
  });

  if (isLoading) return <div className="py-10 text-center text-sm text-slate-500">Loading refunds...</div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-slate-900">My Refunds</h1>
        <Badge tone="warning">Development Test / Sandbox</Badge>
      </div>
      {data.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-600">No refunds recorded yet.</Card>
      ) : (
        <div className="space-y-3">
          {data.map((r) => (
            <Card key={r.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-bold text-slate-900">{formatInr(r.amountPaise)}</p>
                <p className="text-xs text-slate-600">{r.reason}</p>
              </div>
              <Badge tone={r.status === 'PROCESSED' ? 'success' : 'warning'}>{r.status}</Badge>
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

export function BuyerSupportPage() {
  const headers = useAuthHeaders();
  const qc = useQueryClient();
  const [searchParams] = useSearchParams();
  const [category, setCategory] = useState('ORDER');
  const [orderId, setOrderId] = useState(searchParams.get('orderId') ?? '');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data = [], isLoading } = useQuery<SupportTicketSummary[]>({
    queryKey: ['buyer-support-tickets'],
    queryFn: () => apiClient.request('/support/tickets', { headers }),
  });

  const ordersQuery = useQuery<{ items: Order[] }>({
    queryKey: ['buyer-orders-support-picker'],
    queryFn: () => apiClient.listOrders({ page: 1, limit: 30 }, headers),
  });

  const messagesQuery = useQuery<TicketMessage[]>({
    queryKey: ['buyer-support-messages', activeTicketId],
    enabled: Boolean(activeTicketId),
    queryFn: () => apiClient.request(`/support/tickets/${activeTicketId}/messages`, { headers }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiClient.request('/support/tickets', {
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
      setSubject('');
      setDescription('');
      setErrorMsg('');
      void qc.invalidateQueries({ queryKey: ['buyer-support-tickets'] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const replyMutation = useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) =>
      apiClient.request(`/support/tickets/${id}/messages`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ content }),
      }),
    onSuccess: () => {
      setReplyText('');
      setErrorMsg('');
      void qc.invalidateQueries({ queryKey: ['buyer-support-messages', activeTicketId] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Support Tickets</h1>
        <p className="text-sm text-slate-600">Select a related order if needed. Ticket references are generated automatically.</p>
      </div>
      <Card className="space-y-3">
        <h2 className="font-semibold text-slate-900">Create a Ticket</h2>
        {errorMsg && <p className="text-xs text-rose-600">{errorMsg}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="buyerTicketCategory" className="mb-1 block text-sm font-medium text-slate-700">Issue Category</label>
            <select
              id="buyerTicketCategory"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="ORDER">Order Issue</option>
              <option value="DELIVERY">Delivery & Tracking</option>
              <option value="RETURN">Return Request</option>
              <option value="REFUND">Refund Status</option>
              <option value="PAYMENT">Payment Issue</option>
              <option value="GENERAL">General Help</option>
            </select>
          </div>
          <div>
            <label htmlFor="buyerTicketOrder" className="mb-1 block text-sm font-medium text-slate-700">Related Order (optional)</label>
            <select
              id="buyerTicketOrder"
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="">No specific order</option>
              {(ordersQuery.data?.items ?? []).map((o) => (
                <option key={o.id} value={o.id}>{o.orderNumber} — {o.orderStatus}</option>
              ))}
            </select>
          </div>
        </div>
        <Input label="Subject" placeholder="Short summary of your issue" value={subject} onChange={(e) => setSubject(e.target.value)} />
        <Input label="Description" placeholder="Describe your issue (min 5 chars)" value={description} onChange={(e) => setDescription(e.target.value)} />
        <Button
          disabled={subject.trim().length < 3 || description.trim().length < 5 || createMutation.isPending}
          onClick={() => createMutation.mutate()}
        >
          {createMutation.isPending ? 'Submitting...' : 'Submit Ticket'}
        </Button>
      </Card>

      {isLoading ? (
        <div className="text-sm text-slate-500">Loading tickets...</div>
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
                    <p className="text-xs text-slate-600">{t.category}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={t.status === 'RESOLVED' ? 'success' : 'info'}>{t.status}</Badge>
                    <Button size="sm" variant="outline" onClick={() => setActiveTicketId(expanded ? null : t.id)}>
                      {expanded ? 'Hide Conversation' : 'Conversation'}
                    </Button>
                  </div>
                </div>
                {expanded ? (
                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    {messagesQuery.isLoading ? (
                      <p className="text-xs text-slate-600">Loading messages...</p>
                    ) : (messagesQuery.data ?? []).length === 0 ? (
                      <p className="text-xs text-slate-600">No replies yet.</p>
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
