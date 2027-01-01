import { useQuery } from '@tanstack/react-query';
import { Badge, Button, Card } from '@marketplace/ui';
import type {
  LedgerTransactionSummary,
  PaymentSummary,
  ReconciliationIssue,
  RefundSummary,
  SettlementSummary,
} from '@marketplace/shared-types';
import { apiClient } from '../lib/api';
import { useAdminAuthStore } from '../stores/authStore';

function formatInr(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function useAdminHeaders(): Record<string, string> {
  const token = useAdminAuthStore((s) => s.accessToken);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function AdminPaymentsPage() {
  const headers = useAdminHeaders();
  const { data: summary } = useQuery<{
    totalPayments: number;
    capturedCount: number;
    capturedAmountPaise: number;
    failedCount: number;
    pendingCount: number;
  }>({
    queryKey: ['admin-finance-summary'],
    queryFn: () => apiClient.request('/admin/finance/summary', { headers }),
  });
  const { data: payments, isLoading } = useQuery<{ items: PaymentSummary[] }>({
    queryKey: ['admin-payments'],
    queryFn: () => apiClient.request('/admin/payments', { headers, query: { page: 1, limit: 30 } }),
  });

  if (isLoading) return <div className="py-10 text-sm text-slate-500">Loading payments...</div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-slate-900">Payments & Gateways</h1>
        <Badge tone="warning">Simulated / Sandbox — Not Real Revenue</Badge>
      </div>

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card><p className="text-xs text-slate-500">Total Payments</p><p className="mt-1 text-2xl font-bold">{summary.totalPayments}</p></Card>
          <Card><p className="text-xs text-slate-500">Captured (Test)</p><p className="mt-1 text-2xl font-bold text-emerald-700">{formatInr(summary.capturedAmountPaise)}</p></Card>
          <Card><p className="text-xs text-slate-500">Pending</p><p className="mt-1 text-2xl font-bold text-amber-700">{summary.pendingCount}</p></Card>
          <Card><p className="text-xs text-slate-500">Failed</p><p className="mt-1 text-2xl font-bold text-rose-700">{summary.failedCount}</p></Card>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Provider</th>
              <th className="px-4 py-3">Amount</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Verified</th>
              <th className="px-4 py-3">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(payments?.items ?? []).map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3 font-medium uppercase">{p.provider}</td>
                <td className="px-4 py-3 font-semibold">{formatInr(p.amountPaise)}</td>
                <td className="px-4 py-3"><Badge tone={p.status === 'CAPTURED' ? 'success' : p.status === 'FAILED' ? 'danger' : 'warning'}>{p.status}</Badge></td>
                <td className="px-4 py-3 text-xs">{p.verified ? 'Yes' : 'No'}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{new Date(p.createdAt).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminLedgerPage() {
  const headers = useAdminHeaders();
  const { data, isLoading } = useQuery<{ items: LedgerTransactionSummary[] }>({
    queryKey: ['admin-ledger'],
    queryFn: () => apiClient.request('/admin/ledger', { headers, query: { page: 1, limit: 30 } }),
  });

  if (isLoading) return <div className="py-10 text-sm text-slate-500">Loading ledger...</div>;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Double-Entry Ledger</h1>
        <Badge tone="info">Immutable · Balanced Per Currency</Badge>
      </div>
      {(data?.items ?? []).length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-600">No ledger transactions posted yet.</Card>
      ) : (
        <div className="space-y-3">
          {data?.items.map((tx) => (
            <Card key={tx.id} className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-semibold text-indigo-700">{tx.transactionRef}</span>
                  <span className="ml-2 text-xs text-slate-500">{tx.description}</span>
                </div>
                <Badge tone="neutral">{tx.transactionType}</Badge>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {(tx.entries ?? []).map((e) => (
                  <div key={e.id} className="flex justify-between py-1">
                    <span className="font-medium">{e.direction}</span>
                    <span>{formatInr(e.amountPaise)}</span>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminSettlementsPage() {
  const headers = useAdminHeaders();
  const { data = [], isLoading } = useQuery<SettlementSummary[]>({
    queryKey: ['admin-settlements'],
    queryFn: () => apiClient.request('/admin/settlements', { headers }),
  });
  const { data: recon } = useQuery<{ issues: ReconciliationIssue[]; checkedAt: string }>({
    queryKey: ['admin-reconciliation'],
    queryFn: () => apiClient.request('/admin/finance/reconciliation', { headers }),
  });

  if (isLoading) return <div className="py-10 text-sm text-slate-500">Loading settlements...</div>;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Settlements & Reconciliation</h1>
        <Badge tone="warning">Live Payouts Disabled</Badge>
      </div>

      {recon && (
        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">Reconciliation Issues</h2>
            <Badge tone={recon.issues.length === 0 ? 'success' : 'danger'}>{recon.issues.length} issue(s)</Badge>
          </div>
          {recon.issues.length === 0 ? (
            <p className="text-xs text-emerald-700">All ledger transactions and captured payments reconcile cleanly.</p>
          ) : (
            <ul className="space-y-1 text-xs text-rose-700">
              {recon.issues.map((i, idx) => (
                <li key={idx}>[{i.severity}] {i.type}: {i.message}</li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {data.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-600">No settlements generated yet.</Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Ref</th>
                <th className="px-4 py-3">Net Payable</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-mono text-xs">{s.settlementRef}</td>
                  <td className="px-4 py-3 font-bold">{formatInr(s.netPayablePaise)}</td>
                  <td className="px-4 py-3"><Badge tone="warning">{s.status}</Badge></td>
                  <td className="px-4 py-3 text-xs text-slate-500">{new Date(s.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AdminReconciliationPage() {
  const headers = useAdminHeaders();
  const { data: recon, isLoading, isFetching, refetch } = useQuery<{
    issues: ReconciliationIssue[];
    checkedAt: string;
  }>({
    queryKey: ['admin-reconciliation'],
    queryFn: () => apiClient.request('/admin/finance/reconciliation', { headers }),
  });

  if (isLoading) return <div className="py-10 text-sm text-slate-500">Running financial reconciliation...</div>;

  const issues = recon?.issues ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Financial Reconciliation</h1>
          <p className="text-sm text-slate-600">
            Automated checks verifying ledger balance, captured payments, and seller settlement integrity.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={issues.length === 0 ? 'success' : 'danger'}>
            {issues.length === 0 ? 'Balanced' : `${issues.length} issue(s)`}
          </Badge>
          <Button size="sm" variant="outline" disabled={isFetching} onClick={() => void refetch()}>
            {isFetching ? 'Checking...' : 'Re-run Check'}
          </Button>
        </div>
      </div>

      {recon?.checkedAt ? (
        <p className="text-xs text-slate-500">Last checked: {new Date(recon.checkedAt).toLocaleString()}</p>
      ) : null}

      {issues.length === 0 ? (
        <Card className="border-emerald-200 bg-emerald-50/60 py-8 text-center">
          <p className="text-sm font-semibold text-emerald-800">All ledger entries and captured payments reconcile cleanly.</p>
          <p className="mt-1 text-xs text-emerald-700">Live payouts remain disabled on staging (₹0 development environment).</p>
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {issues.map((i, idx) => (
                <tr key={idx}>
                  <td className="px-4 py-3">
                    <Badge tone={i.severity === 'CRITICAL' ? 'danger' : 'warning'}>{i.severity}</Badge>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{i.type}</td>
                  <td className="px-4 py-3 text-xs text-slate-700">{i.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AdminRefundsPage() {
  const headers = useAdminHeaders();
  const { data = [], isLoading } = useQuery<RefundSummary[]>({
    queryKey: ['admin-refunds'],
    queryFn: () => apiClient.request('/admin/refunds', { headers }),
  });

  if (isLoading) return <div className="py-10 text-sm text-slate-500">Loading refunds...</div>;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Refunds</h1>
      {data.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-600">No refunds recorded yet.</Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-bold">{formatInr(r.amountPaise)}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{r.reason}</td>
                  <td className="px-4 py-3"><Badge tone={r.status === 'PROCESSED' ? 'success' : 'warning'}>{r.status}</Badge></td>
                  <td className="px-4 py-3 text-xs text-slate-500">{new Date(r.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
