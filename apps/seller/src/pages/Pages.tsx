import { Badge, Card, EmptyState } from '@marketplace/ui';

export function DashboardPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Seller Dashboard</h1>
          <p className="text-sm text-slate-600">
            Phase 2 foundation — no real sales, orders, or earnings are loaded yet.
          </p>
        </div>
        <Badge tone="warning">Development Placeholder</Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Active Listings', value: '—' },
          { label: 'Pending Orders', value: '—' },
          { label: 'Total Sales', value: '—' },
          { label: 'Pending Settlements', value: '—' },
        ].map((item) => (
          <Card key={item.label} className="p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {item.label}
            </p>
            <p className="mt-2 text-2xl font-bold text-slate-400">{item.value}</p>
            <p className="mt-1 text-xs text-slate-500">Available after Phase 3 & Phase 7</p>
          </Card>
        ))}
      </div>

      <EmptyState
        title="No seller data connected yet"
        description="Once MongoDB schemas (Phase 3), authentication (Phase 5), and seller modules (Phase 7) are built, your real business metrics will appear here."
      />
    </div>
  );
}

export function SellerPlaceholderPage({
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
