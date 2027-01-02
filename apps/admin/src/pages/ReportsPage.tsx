import { useQuery } from '@tanstack/react-query';
import { Badge, Button, Card, Skeleton } from '@marketplace/ui';
import { apiClient } from '../lib/api';
import { useAdminAuthStore } from '../stores/authStore';

interface DashboardMetrics {
  customers?: { total?: number; active?: number };
  sellers?: { total?: number; pendingVerification?: number; approved?: number };
  products?: { total?: number; pendingApproval?: number; approved?: number };
  orders?: { total?: number };
}

interface FinanceSummary {
  totalPayments: number;
  capturedCount: number;
  capturedAmountPaise: number;
  failedCount: number;
  pendingCount: number;
}

function formatInr(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function AdminReportsPage() {
  const token = useAdminAuthStore((s) => s.accessToken);

  const { data: dashRes, isLoading: loadingDash } = useQuery({
    queryKey: ['admin-reports-dashboard'],
    enabled: Boolean(token),
    queryFn: () =>
      apiClient.get<{ success: boolean; data: DashboardMetrics }>('/admin/dashboard', token ?? undefined),
  });

  const { data: finRes, isLoading: loadingFin } = useQuery({
    queryKey: ['admin-reports-finance'],
    enabled: Boolean(token),
    queryFn: () =>
      apiClient.get<FinanceSummary>('/admin/finance/summary', token ?? undefined),
  });

  const m = dashRes?.data;
  const f = finRes;

  const exportCsv = () => {
    const rows = [
      ['Metric', 'Value'],
      ['Customers Total', String(m?.customers?.total ?? 0)],
      ['Sellers Total', String(m?.sellers?.total ?? 0)],
      ['Sellers Pending Verification', String(m?.sellers?.pendingVerification ?? 0)],
      ['Sellers Approved', String(m?.sellers?.approved ?? 0)],
      ['Products Total', String(m?.products?.total ?? 0)],
      ['Products Pending Approval', String(m?.products?.pendingApproval ?? 0)],
      ['Products Approved', String(m?.products?.approved ?? 0)],
      ['Orders Total', String(m?.orders?.total ?? 0)],
      ['Payments Total (Sandbox)', String(f?.totalPayments ?? 0)],
      ['Captured Payments (Sandbox)', String(f?.capturedCount ?? 0)],
      ['Captured Amount INR (Sandbox)', ((f?.capturedAmountPaise ?? 0) / 100).toFixed(2)],
      ['Failed Payments', String(f?.failedCount ?? 0)],
      ['Pending Payments', String(f?.pendingCount ?? 0)],
    ];
    const sanitizeCsvCell = (raw: string): string => {
      const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const csv = rows.map((r) => r.map(sanitizeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `skinfinity-snapshot-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loadingDash || loadingFin) {
    return <Skeleton className="h-64 w-full" />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Reports &amp; Analytics</h1>
          <p className="text-sm text-slate-600">
            Live marketplace snapshot aggregated from MongoDB. Exportable directly to CSV with zero external analytics cost.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="warning">Staging Snapshot</Badge>
          <Button size="sm" onClick={exportCsv}>
            Export CSV Snapshot
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card><p className="text-xs text-slate-500">Customers</p><p className="mt-1 text-2xl font-bold">{m?.customers?.total ?? 0}</p></Card>
        <Card><p className="text-xs text-slate-500">Sellers (Approved / Total)</p><p className="mt-1 text-2xl font-bold">{m?.sellers?.approved ?? 0} / {m?.sellers?.total ?? 0}</p></Card>
        <Card><p className="text-xs text-slate-500">Products (Approved / Total)</p><p className="mt-1 text-2xl font-bold">{m?.products?.approved ?? 0} / {m?.products?.total ?? 0}</p></Card>
        <Card><p className="text-xs text-slate-500">Pending Reviews (Sellers / Products)</p><p className="mt-1 text-2xl font-bold text-amber-700">{m?.sellers?.pendingVerification ?? 0} / {m?.products?.pendingApproval ?? 0}</p></Card>
      </div>

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-slate-900">Sandbox Payments Summary</h2>
          <Badge tone="info">No Real Revenue</Badge>
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <div><p className="text-xs text-slate-500">Total Payments</p><p className="text-lg font-bold">{f?.totalPayments ?? 0}</p></div>
          <div><p className="text-xs text-slate-500">Captured Amount</p><p className="text-lg font-bold text-emerald-700">{formatInr(f?.capturedAmountPaise ?? 0)}</p></div>
          <div><p className="text-xs text-slate-500">Pending</p><p className="text-lg font-bold text-amber-700">{f?.pendingCount ?? 0}</p></div>
          <div><p className="text-xs text-slate-500">Failed</p><p className="text-lg font-bold text-rose-700">{f?.failedCount ?? 0}</p></div>
        </div>
      </Card>

      <p className="text-xs text-slate-500">
        Scheduled emailed reports and historical data-warehouse exports remain deferred under the ₹0 development budget.
      </p>
    </div>
  );
}
