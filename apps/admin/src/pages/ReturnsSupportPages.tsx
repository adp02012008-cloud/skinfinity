import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Card, CopyableReference, Input } from '@marketplace/ui';
import type { DisputeSummary, ReturnRequestSummary, SupportTicketSummary } from '@marketplace/shared-types';
import { apiClient } from '../lib/api';
import { useAdminAuthStore } from '../stores/authStore';

function useAdminHeaders(): Record<string, string> {
  const token = useAdminAuthStore((s) => s.accessToken);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function AdminReturnsPage() {
  const headers = useAdminHeaders();
  const { data = [], isLoading } = useQuery<ReturnRequestSummary[]>({
    queryKey: ['admin-returns'],
    queryFn: () => apiClient.request('/admin/returns', { headers }),
  });

  if (isLoading) return <div className="py-10 text-sm text-slate-500">Loading returns...</div>;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Returns Overview</h1>
      {data.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-600">No returns submitted yet.</Card>
      ) : (
        <div className="space-y-3">
          {data.map((r) => (
            <Card key={r.id} className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CopyableReference label="Return" value={r.returnNumber || r.id} />
                <p className="mt-1 text-xs text-slate-600">Qty: {r.quantity} · Sellable: {r.sellableQuantity ?? 0} · {r.reason}</p>
              </div>
              <Badge tone={r.status === 'REJECTED' ? 'danger' : 'warning'}>{r.status}</Badge>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

interface AdminTicketMessage {
  id: string;
  senderId: string;
  content: string;
  isInternalNote: boolean;
  createdAt: string;
}

export function AdminSupportPage() {
  const headers = useAdminHeaders();
  const qc = useQueryClient();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [noteText, setNoteText] = useState('');
  const [resolutionText, setResolutionText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data = [], isLoading } = useQuery<SupportTicketSummary[]>({
    queryKey: ['admin-support-tickets'],
    queryFn: () => apiClient.request('/admin/support/tickets', { headers }),
  });

  const messagesQuery = useQuery<AdminTicketMessage[]>({
    queryKey: ['admin-support-messages', activeId],
    enabled: Boolean(activeId),
    queryFn: () => apiClient.request(`/admin/support/tickets/${activeId}/messages`, { headers }),
  });

  const replyMutation = useMutation({
    mutationFn: ({ id, content, internal }: { id: string; content: string; internal: boolean }) =>
      apiClient.request(`/admin/support/tickets/${id}/${internal ? 'internal-notes' : 'messages'}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ content }),
      }),
    onSuccess: (_res, vars) => {
      setErrorMsg('');
      if (vars.internal) setNoteText('');
      else setReplyText('');
      void qc.invalidateQueries({ queryKey: ['admin-support-messages', activeId] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const resolveMutation = useMutation({
    mutationFn: ({ id, resolution }: { id: string; resolution: string }) =>
      apiClient.request(`/admin/support/tickets/${id}/resolve`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ resolution }),
      }),
    onSuccess: () => {
      setErrorMsg('');
      setResolutionText('');
      void qc.invalidateQueries({ queryKey: ['admin-support-tickets'] });
      void qc.invalidateQueries({ queryKey: ['admin-support-messages', activeId] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  if (isLoading) return <div className="py-10 text-sm text-slate-500">Loading support tickets...</div>;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Support Tickets</h1>
        <p className="text-sm text-slate-600">Internal admin notes are strictly hidden from buyer and seller clients.</p>
      </div>
      {errorMsg ? <div className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{errorMsg}</div> : null}
      {data.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-600">No support tickets yet.</Card>
      ) : (
        <div className="space-y-3">
          {data.map((t) => {
            const expanded = activeId === t.id;
            return (
              <Card key={t.id} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CopyableReference label="Ticket" value={t.ticketNumber} />
                      <Badge tone="neutral">{t.contextRole}</Badge>
                    </div>
                    <p className="mt-1 font-semibold text-slate-900">{t.subject}</p>
                    <p className="text-xs text-slate-600">{t.category}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={t.status === 'RESOLVED' ? 'success' : 'info'}>{t.status}</Badge>
                    <Button size="sm" variant="outline" onClick={() => setActiveId(expanded ? null : t.id)}>
                      {expanded ? 'Hide Thread' : 'Manage Thread'}
                    </Button>
                  </div>
                </div>
                {expanded ? (
                  <div className="space-y-3 border-t border-slate-100 pt-3">
                    {messagesQuery.isLoading ? (
                      <p className="text-xs text-slate-600">Loading messages...</p>
                    ) : (messagesQuery.data ?? []).length === 0 ? (
                      <p className="text-xs text-slate-600">No messages yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {(messagesQuery.data ?? []).map((m) => (
                          <div
                            key={m.id}
                            className={`rounded-lg px-3 py-2 text-xs ${
                              m.isInternalNote ? 'border border-amber-200 bg-amber-50 text-amber-900' : 'bg-slate-50 text-slate-800'
                            }`}
                          >
                            <div className="mb-1 flex items-center gap-2">
                              <Badge tone={m.isInternalNote ? 'warning' : 'info'}>
                                {m.isInternalNote ? 'INTERNAL NOTE' : 'CUSTOMER VISIBLE'}
                              </Badge>
                              <span className="text-[11px] text-slate-600">{new Date(m.createdAt).toLocaleString()}</span>
                            </div>
                            <p>{m.content}</p>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="flex gap-2">
                        <Input
                          placeholder="Customer-visible reply..."
                          aria-label="Customer-visible reply"
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                        />
                        <Button
                          size="sm"
                          disabled={replyMutation.isPending || replyText.trim().length < 1}
                          onClick={() => replyMutation.mutate({ id: t.id, content: replyText.trim(), internal: false })}
                        >
                          Reply
                        </Button>
                      </div>
                      <div className="flex gap-2">
                        <Input
                          placeholder="Internal admin note (hidden)..."
                          aria-label="Internal admin note"
                          value={noteText}
                          onChange={(e) => setNoteText(e.target.value)}
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={replyMutation.isPending || noteText.trim().length < 1}
                          onClick={() => replyMutation.mutate({ id: t.id, content: noteText.trim(), internal: true })}
                        >
                          Add Note
                        </Button>
                      </div>
                    </div>
                    {t.status !== 'RESOLVED' ? (
                      <div className="flex gap-2 border-t border-slate-100 pt-2">
                        <Input
                          placeholder="Resolution summary (min 3 chars)..."
                          aria-label="Resolution summary"
                          value={resolutionText}
                          onChange={(e) => setResolutionText(e.target.value)}
                        />
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={resolveMutation.isPending || resolutionText.trim().length < 3}
                          onClick={() => resolveMutation.mutate({ id: t.id, resolution: resolutionText.trim() })}
                        >
                          Resolve
                        </Button>
                      </div>
                    ) : null}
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

export function AdminDisputesPage() {
  const headers = useAdminHeaders();
  const { data = [], isLoading } = useQuery<DisputeSummary[]>({
    queryKey: ['admin-disputes'],
    queryFn: () => apiClient.request('/admin/disputes', { headers }),
  });

  if (isLoading) return <div className="py-10 text-sm text-slate-500">Loading disputes...</div>;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Disputes</h1>
      {data.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-600">No active disputes.</Card>
      ) : (
        <div className="space-y-3">
          {data.map((d) => (
            <Card key={d.id} className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CopyableReference label="Dispute" value={d.disputeNumber} />
                <p className="mt-1 text-xs text-slate-600">{d.category}</p>
                <p className="text-sm text-slate-800">{d.description}</p>
              </div>
              <Badge tone={d.status === 'RESOLVED' ? 'success' : 'danger'}>{d.status}</Badge>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
