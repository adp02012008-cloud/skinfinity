import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Card } from '@marketplace/ui';
import { apiClient } from '../lib/api';
import { useAdminAuthStore } from '../stores/authStore';

interface JobSummary {
  pending: number;
  processing: number;
  retryScheduled: number;
  completed: number;
  failed: number;
  deadLetter: number;
  outboxPending: number;
}

interface JobRow {
  id: string;
  jobType: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  lockOwner?: string;
  lastError?: string;
  runAt: string;
}

function useAdminHeaders(): Record<string, string> {
  const token = useAdminAuthStore((s) => s.accessToken);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function AdminSystemJobsPage({ deadLetterOnly = false }: { deadLetterOnly?: boolean }) {
  const headers = useAdminHeaders();
  const qc = useQueryClient();

  const { data: summary } = useQuery<JobSummary>({
    queryKey: ['admin-jobs-summary'],
    queryFn: () => apiClient.request('/admin/system/jobs/summary', { headers }),
  });

  const { data: jobs, isLoading } = useQuery<{ items: JobRow[] }>({
    queryKey: ['admin-jobs', deadLetterOnly ? 'dead-letter' : 'all'],
    queryFn: () =>
      apiClient.request('/admin/system/jobs', {
        headers,
        query: deadLetterOnly ? { page: 1, limit: 50, status: 'DEAD_LETTER' } : { page: 1, limit: 30 },
      }),
  });

  const retryMutation = useMutation({
    mutationFn: (id: string) =>
      apiClient.request(`/admin/system/jobs/${id}/retry`, { method: 'POST', headers }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-jobs'] });
      void qc.invalidateQueries({ queryKey: ['admin-jobs-summary'] });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) =>
      apiClient.request(`/admin/system/jobs/${id}/cancel`, { method: 'POST', headers }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-jobs'] });
      void qc.invalidateQueries({ queryKey: ['admin-jobs-summary'] });
    },
  });

  if (isLoading) return <div className="py-10 text-sm text-slate-500">Loading job monitor...</div>;

  const visibleJobs = deadLetterOnly
    ? (jobs?.items ?? []).filter((j) => j.status === 'DEAD_LETTER' || j.status === 'FAILED')
    : (jobs?.items ?? []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {deadLetterOnly ? 'Dead-Letter Jobs' : 'Background Jobs & Outbox'}
          </h1>
          <p className="text-sm text-slate-600">
            {deadLetterOnly
              ? 'Inspect failed and dead-letter background jobs. Retry safely or cancel permanently.'
              : 'MongoDB-backed job queue with lease fencing, exponential backoff, and dead-letter recovery.'}
          </p>
        </div>
        <Badge tone="info">No Redis / BullMQ Required</Badge>
      </div>

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card><p className="text-xs text-slate-500">Pending / Retry</p><p className="mt-1 text-2xl font-bold">{summary.pending + summary.retryScheduled}</p></Card>
          <Card><p className="text-xs text-slate-500">Processing</p><p className="mt-1 text-2xl font-bold text-indigo-700">{summary.processing}</p></Card>
          <Card><p className="text-xs text-slate-500">Dead Letter</p><p className="mt-1 text-2xl font-bold text-rose-700">{summary.deadLetter}</p></Card>
          <Card><p className="text-xs text-slate-500">Outbox Pending</p><p className="mt-1 text-2xl font-bold text-amber-700">{summary.outboxPending}</p></Card>
        </div>
      )}

      {visibleJobs.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-600">
          {deadLetterOnly ? 'No dead-letter or failed jobs.' : 'No background jobs queued yet.'}
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Attempts</th>
                <th className="px-4 py-3">Last Error</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleJobs.map((j) => (
                <tr key={j.id}>
                  <td className="px-4 py-3 font-mono text-xs">{j.jobType}</td>
                  <td className="px-4 py-3"><Badge tone={j.status === 'COMPLETED' ? 'success' : j.status === 'DEAD_LETTER' || j.status === 'FAILED' ? 'danger' : 'warning'}>{j.status}</Badge></td>
                  <td className="px-4 py-3 text-xs">{j.attempts}/{j.maxAttempts}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{j.lastError || '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {(j.status === 'FAILED' || j.status === 'DEAD_LETTER') && (
                        <Button size="sm" variant="outline" disabled={retryMutation.isPending} onClick={() => retryMutation.mutate(j.id)}>
                          Retry
                        </Button>
                      )}
                      {j.status !== 'COMPLETED' && j.status !== 'CANCELLED' && (
                        <Button size="sm" variant="outline" disabled={cancelMutation.isPending} onClick={() => cancelMutation.mutate(j.id)}>
                          Cancel
                        </Button>
                      )}
                    </div>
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
