import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge, Button, Card, EmptyState, Input, Skeleton } from '@marketplace/ui';
import { apiClient } from '../lib/api';
import { useAdminAuthStore } from '../stores/authStore';

export function AdminStoragePage() {
  const accessToken = useAdminAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const [cleanupMsg, setCleanupMsg] = useState<string | null>(null);
  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin', 'storage', 'usage'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiClient.get<{
        success: boolean;
        data: { fileCount?: number; totalFiles?: number; totalBytes?: number; warningLevel?: string; failedUploads?: number };
      }>('/admin/storage/usage', accessToken ?? undefined),
  });
  const dryRunCleanup = useMutation({
    mutationFn: () => apiClient.post<{ success: boolean; data: { scanned: number; skippedReferenced: number; candidates: string[] } }>('/admin/storage/cleanup', { olderThanHours: 24, dryRun: true }, accessToken ?? undefined),
    onSuccess: (res) => {
      const d = res.data;
      setCleanupMsg(`Dry run: scanned ${d.scanned}, protected ${d.skippedReferenced} referenced, ${d.candidates.length} orphan candidate(s).`);
      void qc.invalidateQueries({ queryKey: ['admin', 'storage', 'usage'] });
    },
    onError: (e) => setCleanupMsg(e instanceof Error ? e.message : 'Unable to run storage scan.'),
  });
  const usage = data?.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-slate-900">Storage Management (GridFS)</h1>
        <Button size="sm" variant="outline" disabled={dryRunCleanup.isPending} onClick={() => dryRunCleanup.mutate()}>
          Scan Orphan Uploads (Dry Run)
        </Button>
      </div>
      {cleanupMsg ? <p className="rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-800">{cleanupMsg}</p> : null}
      {isError ? (
        <Card className="p-4 text-sm text-rose-700">Unable to load storage metrics.</Card>
      ) : isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <Card><p className="text-xs uppercase text-slate-500">Total Files</p><p className="mt-2 text-2xl font-bold">{usage?.fileCount ?? usage?.totalFiles ?? 0}</p></Card>
          <Card><p className="text-xs uppercase text-slate-500">Total Bytes</p><p className="mt-2 text-2xl font-bold">{usage?.totalBytes ?? 0}</p></Card>
          <Card><p className="text-xs uppercase text-slate-500">Status</p><p className="mt-2"><Badge tone="info">{usage?.warningLevel ?? 'OK'}</Badge></p></Card>
        </div>
      )}
    </div>
  );
}

export function AdminAdministratorsPage() {
  const accessToken = useAdminAuthStore((s) => s.accessToken);
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'administrators'],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: Array<{ id: string; fullName: string; email: string; roles: string[]; accountStatus: string; mfaEnabled?: boolean }> }>('/admin/administrators', accessToken ?? undefined),
  });
  const admins = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Administrators &amp; Roles</h1>
        <p className="text-sm text-slate-600">Read-only least-privilege overview. New Super Admins are bootstrapped privately via CLI.</p>
      </div>
      {isLoading ? <Skeleton className="h-32 w-full" /> : admins.length === 0 ? (
        <EmptyState title="No administrators found" description="No administrator records returned." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Roles</th><th className="px-4 py-3">MFA</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {admins.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-3 font-medium">{a.fullName}</td>
                  <td className="px-4 py-3 text-slate-600">{a.email}</td>
                  <td className="px-4 py-3 text-xs">{a.roles.join(', ')}</td>
                  <td className="px-4 py-3"><Badge tone={a.mfaEnabled ? 'success' : 'danger'}>{a.mfaEnabled ? 'ENABLED' : 'OFF'}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export function AdminAuditLogsPage() {
  const accessToken = useAdminAuthStore((s) => s.accessToken);
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'audit-logs'],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: Array<{ id: string; action: string; resourceType: string; outcome: string; createdAt: string }> }>('/admin/audit-logs?limit=50', accessToken ?? undefined),
  });
  const logs = data?.data ?? [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Audit Logs</h1>
      {isLoading ? <Skeleton className="h-48 w-full" /> : logs.length === 0 ? (
        <EmptyState title="No audit logs yet" description="Sensitive actions will be recorded here." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Action</th><th className="px-4 py-3">Resource</th><th className="px-4 py-3">Outcome</th><th className="px-4 py-3">Time</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3 font-mono text-xs">{l.action}</td>
                  <td className="px-4 py-3 text-slate-600">{l.resourceType}</td>
                  <td className="px-4 py-3"><Badge tone={l.outcome === 'SUCCESS' ? 'success' : 'warning'}>{l.outcome}</Badge></td>
                  <td className="px-4 py-3 text-xs text-slate-500">{new Date(l.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export function AdminDeferredFeaturePage({ title, description }: { title: string; description: string }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
          <p className="text-sm text-slate-600">{description}</p>
        </div>
        <Badge tone="warning">Deferred / Pre-Launch</Badge>
      </div>
      <EmptyState
        title="Not yet implemented"
        description="This module is intentionally deferred for a future release and is kept separate from the main dashboard to avoid misleading status indicators."
      />
    </div>
  );
}

export function AdminSettingsPage() {
  const accessToken = useAdminAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ['admin', 'settings'],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: Array<{ key: string; value: unknown; description?: string }> }>('/admin/settings', accessToken ?? undefined),
  });
  const save = useMutation({
    mutationFn: () => apiClient.patch(`/admin/settings/${encodeURIComponent(key.trim())}`, { value: value.trim() }, accessToken ?? undefined),
    onSuccess: () => { setKey(''); setValue(''); setMsg('Setting saved.'); void qc.invalidateQueries({ queryKey: ['admin', 'settings'] }); },
    onError: () => setMsg('Rejected — secret-like keys are blocked.'),
  });

  const items = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Marketplace Settings</h1>
        <p className="text-sm text-slate-600">Non-secret configuration only. Secret-like keys are rejected server-side.</p>
      </div>
      <Card className="max-w-xl">
        <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-3">
          <Input label="Setting Key" value={key} onChange={(e) => setKey(e.target.value)} required placeholder="marketplace.support_hours" />
          <Input label="Value" value={value} onChange={(e) => setValue(e.target.value)} required placeholder="Mon-Sat 9AM-6PM IST" />
          {msg ? <p className="text-xs text-indigo-700">{msg}</p> : null}
          <Button type="submit" disabled={save.isPending}>Save Setting</Button>
        </form>
      </Card>
      <div className="space-y-2">
        {items.map((s) => (
          <Card key={s.key} className="flex items-center justify-between text-sm">
            <span className="font-mono text-xs font-semibold">{s.key}</span>
            <span className="text-slate-700">{String(s.value)}</span>
          </Card>
        ))}
      </div>
    </div>
  );
}
