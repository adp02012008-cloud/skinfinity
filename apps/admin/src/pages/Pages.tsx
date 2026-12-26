import { Badge, Card, EmptyState } from '@marketplace/ui';

export function AdminDashboardPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Marketplace Overview</h1>
          <p className="text-sm text-slate-600">
            Phase 2 foundation — no administrative records or privileged actions are active yet.
          </p>
        </div>
        <Badge tone="warning">Foundation Placeholder</Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Total Customers', value: '—' },
          { label: 'Pending Sellers', value: '—' },
          { label: 'Pending Products', value: '—' },
          { label: 'Pending Settlements', value: '—' },
        ].map((item) => (
          <Card key={item.label} className="p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {item.label}
            </p>
            <p className="mt-2 text-2xl font-bold text-slate-400">{item.value}</p>
            <p className="mt-1 text-xs text-slate-500">Connected after Phase 3 & Phase 8</p>
          </Card>
        ))}
      </div>

      <EmptyState
        title="No administrative data exposed"
        description="RBAC, authentication (Phase 5), and MongoDB-backed admin workflows (Phase 8) will power this dashboard securely."
      />
    </div>
  );
}

export function AdminPlaceholderPage({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <Card>
      <Badge tone="warning">Foundation Placeholder</Badge>
      <h1 className="mt-3 text-2xl font-bold text-slate-900">{title}</h1>
      <p className="mt-2 text-sm text-slate-600">{description}</p>
    </Card>
  );
}
