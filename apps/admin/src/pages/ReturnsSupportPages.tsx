import { useQuery } from '@tanstack/react-query';
import { Badge, Card } from '@marketplace/ui';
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
            <Card key={r.id} className="flex items-center justify-between">
              <div>
                <p className="font-mono text-sm font-semibold">{r.returnNumber || r.id}</p>
                <p className="text-xs text-slate-500">Qty: {r.quantity} · Sellable: {r.sellableQuantity ?? 0} · {r.reason}</p>
              </div>
              <Badge tone={r.status === 'REJECTED' ? 'danger' : 'warning'}>{r.status}</Badge>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminSupportPage() {
  const headers = useAdminHeaders();
  const { data = [], isLoading } = useQuery<SupportTicketSummary[]>({
    queryKey: ['admin-support-tickets'],
    queryFn: () => apiClient.request('/admin/support/tickets', { headers }),
  });

  if (isLoading) return <div className="py-10 text-sm text-slate-500">Loading support tickets...</div>;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Support Tickets</h1>
      {data.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-600">No support tickets yet.</Card>
      ) : (
        <div className="space-y-3">
          {data.map((t) => (
            <Card key={t.id} className="flex items-center justify-between">
              <div>
                <p className="font-mono text-xs text-slate-500">{t.ticketNumber} · {t.contextRole}</p>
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
            <Card key={d.id} className="flex items-center justify-between">
              <div>
                <p className="font-mono text-xs text-slate-500">{d.disputeNumber} · {d.category}</p>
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
