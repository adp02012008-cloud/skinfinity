import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Card, Input } from '@marketplace/ui';
import type { RefundSummary, ReturnRequestSummary, SupportTicketSummary } from '@marketplace/shared-types';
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
                <p className="font-mono text-sm font-semibold text-slate-900">{r.returnNumber || r.id}</p>
                <p className="text-xs text-slate-500">Qty: {r.quantity} · Reason: {r.reason}</p>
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
      <div className="flex items-center justify-between">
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
                <p className="text-xs text-slate-500">{r.reason}</p>
              </div>
              <Badge tone={r.status === 'PROCESSED' ? 'success' : 'warning'}>{r.status}</Badge>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function BuyerSupportPage() {
  const headers = useAuthHeaders();
  const qc = useQueryClient();
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data = [], isLoading } = useQuery<SupportTicketSummary[]>({
    queryKey: ['buyer-support-tickets'],
    queryFn: () => apiClient.request('/support/tickets', { headers }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiClient.request('/support/tickets', {
        method: 'POST',
        headers,
        body: JSON.stringify({ category: 'ORDER', subject: subject.trim(), description: description.trim() }),
      }),
    onSuccess: () => {
      setSubject('');
      setDescription('');
      setErrorMsg('');
      void qc.invalidateQueries({ queryKey: ['buyer-support-tickets'] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Support Tickets</h1>
      <Card className="space-y-3">
        <h2 className="font-semibold text-slate-900">Create a Ticket</h2>
        {errorMsg && <p className="text-xs text-rose-600">{errorMsg}</p>}
        <Input placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
        <Input placeholder="Describe your issue (min 5 chars)" value={description} onChange={(e) => setDescription(e.target.value)} />
        <Button
          disabled={subject.trim().length < 3 || description.trim().length < 5 || createMutation.isPending}
          onClick={() => createMutation.mutate()}
        >
          Submit Ticket
        </Button>
      </Card>

      {isLoading ? (
        <div className="text-sm text-slate-500">Loading tickets...</div>
      ) : data.length === 0 ? (
        <Card className="py-8 text-center text-sm text-slate-600">No support tickets yet.</Card>
      ) : (
        <div className="space-y-3">
          {data.map((t) => (
            <Card key={t.id} className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-mono text-xs text-slate-500">{t.ticketNumber}</p>
                <p className="font-semibold text-slate-900">{t.subject}</p>
              </div>
              <Badge tone={t.status === 'RESOLVED' ? 'success' : 'info'}>{t.status}</Badge>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
