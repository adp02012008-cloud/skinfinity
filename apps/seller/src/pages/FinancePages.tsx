import { useQuery } from '@tanstack/react-query';
import { Badge, Card } from '@marketplace/ui';
import type { LedgerEntrySummary, SellerEarningsSummary, SettlementSummary } from '@marketplace/shared-types';
import { apiClient } from '../lib/api';
import { useSellerAuthStore } from '../stores/authStore';

function formatInr(paise: number): string {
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

export function SellerEarningsPage() {
  const headers = useSellerHeaders();
  const { data, isLoading } = useQuery<SellerEarningsSummary>({
    queryKey: ['seller-finance-summary'],
    queryFn: () => apiClient.request('/seller/finance/summary', { headers }),
  });

  if (isLoading || !data) return <div className="py-10 text-sm text-slate-500">Loading earnings...</div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Earnings & Balances</h1>
          <p className="text-sm text-slate-600">Authoritative double-entry ledger balances for your store.</p>
        </div>
        <Badge tone="warning">Test / Sandbox — Not Withdrawable Money</Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs font-medium text-slate-500">Gross Eligible Sales</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{formatInr(data.grossEligibleSalesPaise)}</p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-slate-500">Marketplace Commission</p>
          <p className="mt-1 text-2xl font-bold text-rose-700">-{formatInr(data.commissionPaise)}</p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-slate-500">Held Pending Fulfilment</p>
          <p className="mt-1 text-2xl font-bold text-amber-700">{formatInr(data.heldAmountPaise)}</p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-slate-500">Ledger Payable Balance</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">{formatInr(data.payableBalancePaise)}</p>
        </Card>
      </div>
    </div>
  );
}

export function SellerLedgerPage() {
  const headers = useSellerHeaders();
  const { data, isLoading } = useQuery<{ items: LedgerEntrySummary[]; total: number }>({
    queryKey: ['seller-ledger'],
    queryFn: () => apiClient.request('/seller/finance/ledger', { headers, query: { page: 1, limit: 30 } }),
  });

  if (isLoading) return <div className="py-10 text-sm text-slate-500">Loading ledger...</div>;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Financial Ledger</h1>
        <Badge tone="warning">Read-only · Test Mode</Badge>
      </div>

      {!data || data.items.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-600">No ledger entries posted yet.</Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Direction</th>
                <th className="px-4 py-3">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-3 text-xs text-slate-500">{new Date(e.createdAt).toLocaleString()}</td>
                  <td className="px-4 py-3">
                    <Badge tone={e.direction === 'CREDIT' ? 'success' : 'danger'}>{e.direction}</Badge>
                  </td>
                  <td className="px-4 py-3 font-medium">{formatInr(e.amountPaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function SellerSettlementsPage() {
  const headers = useSellerHeaders();
  const { data = [], isLoading } = useQuery<SettlementSummary[]>({
    queryKey: ['seller-settlements'],
    queryFn: () => apiClient.request('/seller/finance/settlements', { headers }),
  });

  if (isLoading) return <div className="py-10 text-sm text-slate-500">Loading settlements...</div>;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Settlements</h1>
        <Badge tone="warning">Sandbox — Live Payouts Disabled</Badge>
      </div>

      {data.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-600">
          No settlements created yet. Settlements require confirmed delivery eligibility (Phase 12).
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Ref</th>
                <th className="px-4 py-3">Gross</th>
                <th className="px-4 py-3">Commission</th>
                <th className="px-4 py-3">Net Payable</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-mono text-xs">{s.settlementRef}</td>
                  <td className="px-4 py-3">{formatInr(s.grossEligibleSalesPaise)}</td>
                  <td className="px-4 py-3 text-rose-700">-{formatInr(s.commissionPaise)}</td>
                  <td className="px-4 py-3 font-bold">{formatInr(s.netPayablePaise)}</td>
                  <td className="px-4 py-3"><Badge tone={s.status === 'PAID' ? 'success' : 'warning'}>{s.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
