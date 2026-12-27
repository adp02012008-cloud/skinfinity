import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge, Button, Card, EmptyState, Input, Skeleton } from '@marketplace/ui';
import { formatPaiseToInr } from '@marketplace/utilities';
import { apiClient } from '../lib/api';
import { useAdminAuthStore } from '../stores/authStore';

export function AdminCategoriesPage() {
  const accessToken = useAdminAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'categories'],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: Array<{ id: string; name: string; slug: string; description?: string; isActive: boolean }> }>('/admin/categories', accessToken ?? undefined),
  });

  const create = useMutation({
    mutationFn: () => apiClient.post('/admin/categories', { name: name.trim(), slug: slug.trim() || name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'), description: description.trim() || undefined }, accessToken ?? undefined),
    onSuccess: () => {
      setName(''); setSlug(''); setDescription(''); setMsg('Category created.');
      void qc.invalidateQueries({ queryKey: ['admin', 'categories'] });
    },
    onError: () => setMsg('Could not create category (check unique slug).'),
  });

  const toggle = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => apiClient.patch(`/admin/categories/${id}`, { isActive }, accessToken ?? undefined),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin', 'categories'] }),
  });

  const items = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Category Management</h1>
        <p className="text-sm text-slate-600">Create, activate, or deactivate marketplace categories.</p>
      </div>

      <Card className="max-w-2xl space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Create Category</h2>
        <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="grid gap-3 sm:grid-cols-2">
          <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Electronics" />
          <Input label="Slug (optional)" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="electronics" />
          <div className="sm:col-span-2">
            <Input label="Description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Devices and accessories" />
          </div>
          {msg ? <p className="text-xs text-indigo-700 sm:col-span-2">{msg}</p> : null}
          <div><Button type="submit" disabled={create.isPending}>Add Category</Button></div>
        </form>
      </Card>

      {isLoading ? <Skeleton className="h-40 w-full" /> : items.length === 0 ? (
        <EmptyState title="No categories yet" description="Create your first category above." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[540px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Slug</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{c.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{c.slug}</td>
                  <td className="px-4 py-3"><Badge tone={c.isActive ? 'success' : 'warning'}>{c.isActive ? 'ACTIVE' : 'INACTIVE'}</Badge></td>
                  <td className="px-4 py-3 text-right">
                    <Button size="sm" variant="outline" onClick={() => toggle.mutate({ id: c.id, isActive: !c.isActive })}>
                      {c.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export function AdminBrandsPage() {
  const accessToken = useAdminAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'brands'],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: Array<{ id: string; name: string; slug: string; isActive: boolean }> }>('/admin/brands', accessToken ?? undefined),
  });

  const create = useMutation({
    mutationFn: () => apiClient.post('/admin/brands', { name: name.trim(), slug: slug.trim() || name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') }, accessToken ?? undefined),
    onSuccess: () => { setName(''); setSlug(''); setMsg('Brand created.'); void qc.invalidateQueries({ queryKey: ['admin', 'brands'] }); },
    onError: () => setMsg('Could not create brand.'),
  });

  const toggle = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => apiClient.patch(`/admin/brands/${id}`, { isActive }, accessToken ?? undefined),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin', 'brands'] }),
  });

  const items = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Brand Management</h1>
        <p className="text-sm text-slate-600">Create and moderate verified brands.</p>
      </div>
      <Card className="max-w-xl">
        <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="grid gap-3 sm:grid-cols-2">
          <Input label="Brand Name" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input label="Slug (optional)" value={slug} onChange={(e) => setSlug(e.target.value)} />
          {msg ? <p className="text-xs text-indigo-700 sm:col-span-2">{msg}</p> : null}
          <div><Button type="submit" disabled={create.isPending}>Add Brand</Button></div>
        </form>
      </Card>
      {isLoading ? <Skeleton className="h-32 w-full" /> : items.length === 0 ? (
        <EmptyState title="No brands yet" description="Add your first brand above." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Slug</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((b) => (
                <tr key={b.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{b.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{b.slug}</td>
                  <td className="px-4 py-3"><Badge tone={b.isActive ? 'success' : 'warning'}>{b.isActive ? 'ACTIVE' : 'INACTIVE'}</Badge></td>
                  <td className="px-4 py-3 text-right">
                    <Button size="sm" variant="outline" onClick={() => toggle.mutate({ id: b.id, isActive: !b.isActive })}>
                      {b.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export function AdminProductsPage({ pendingOnly = false }: { pendingOnly?: boolean }) {
  const accessToken = useAdminAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'products', pendingOnly],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: Array<{ id: string; name: string; slug: string; approvalStatus: string }> }>(`/admin/products${pendingOnly ? '?status=PENDING_APPROVAL' : ''}`, accessToken ?? undefined),
  });
  const act = useMutation({
    mutationFn: ({ id, op }: { id: string; op: 'approve' | 'reject' | 'archive' }) =>
      apiClient.post(`/admin/products/${id}/${op}`, op === 'approve' ? {} : { reason: `Admin ${op}` }, accessToken ?? undefined),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin', 'products'] }),
  });

  const items = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{pendingOnly ? 'Pending Product Approval' : 'All Products'}</h1>
        <p className="text-sm text-slate-600">Approve, reject, or archive seller-submitted products.</p>
      </div>
      {isLoading ? <Skeleton className="h-40 w-full" /> : items.length === 0 ? (
        <EmptyState title={pendingOnly ? 'No pending products' : 'No products found'} description="Submitted products will appear here." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Slug</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{p.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{p.slug}</td>
                  <td className="px-4 py-3"><Badge tone={p.approvalStatus === 'APPROVED' ? 'success' : 'warning'}>{p.approvalStatus}</Badge></td>
                  <td className="flex justify-end gap-2 px-4 py-3">
                    {p.approvalStatus !== 'APPROVED' ? <Button size="sm" onClick={() => act.mutate({ id: p.id, op: 'approve' })}>Approve</Button> : null}
                    <Button size="sm" variant="outline" onClick={() => act.mutate({ id: p.id, op: 'reject' })}>Reject</Button>
                    <Button size="sm" variant="danger" onClick={() => act.mutate({ id: p.id, op: 'archive' })}>Archive</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export function AdminListingsPage() {
  const accessToken = useAdminAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'listings'],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: Array<{ id: string; sellerSku: string; sellingPricePaise: number; listingStatus: string }> }>('/admin/listings', accessToken ?? undefined),
  });
  const act = useMutation({
    mutationFn: ({ id, op }: { id: string; op: 'suspend' | 'restore' }) =>
      apiClient.post(`/admin/listings/${id}/${op}`, { reason: `Admin ${op}` }, accessToken ?? undefined),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin', 'listings'] }),
  });

  const items = data?.data ?? [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Seller Listings</h1>
      {isLoading ? <Skeleton className="h-40 w-full" /> : items.length === 0 ? (
        <EmptyState title="No seller listings yet" description="Active and draft seller offers will appear here." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">SKU</th><th className="px-4 py-3">Price</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{l.sellerSku}</td>
                  <td className="px-4 py-3">{formatPaiseToInr(l.sellingPricePaise)}</td>
                  <td className="px-4 py-3"><Badge tone={l.listingStatus === 'ACTIVE' ? 'success' : 'warning'}>{l.listingStatus}</Badge></td>
                  <td className="px-4 py-3 text-right">
                    {l.listingStatus === 'SUSPENDED' ? (
                      <Button size="sm" variant="outline" onClick={() => act.mutate({ id: l.id, op: 'restore' })}>Restore</Button>
                    ) : (
                      <Button size="sm" variant="danger" onClick={() => act.mutate({ id: l.id, op: 'suspend' })}>Suspend</Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export function AdminInventoryPage() {
  const accessToken = useAdminAuthStore((s) => s.accessToken);
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'inventory'],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: Array<{ id: string; availableQuantity: number; reservedQuantity: number; lowStockThreshold?: number }> }>('/admin/inventory', accessToken ?? undefined),
  });
  const items = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Inventory Monitoring</h1>
        <p className="text-sm text-slate-600">Read-only stock overview across all sellers.</p>
      </div>
      {isLoading ? <Skeleton className="h-40 w-full" /> : items.length === 0 ? (
        <EmptyState title="No inventory records" description="Stock records are created when sellers publish listings." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Record ID</th><th className="px-4 py-3">Available</th><th className="px-4 py-3">Reserved</th><th className="px-4 py-3">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((i) => (
                <tr key={i.id}>
                  <td className="px-4 py-3 font-mono text-xs">{i.id}</td>
                  <td className="px-4 py-3 font-semibold">{i.availableQuantity}</td>
                  <td className="px-4 py-3">{i.reservedQuantity}</td>
                  <td className="px-4 py-3">
                    <Badge tone={i.availableQuantity === 0 ? 'danger' : i.availableQuantity <= (i.lowStockThreshold ?? 5) ? 'warning' : 'success'}>
                      {i.availableQuantity === 0 ? 'OUT_OF_STOCK' : i.availableQuantity <= (i.lowStockThreshold ?? 5) ? 'LOW_STOCK' : 'IN_STOCK'}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
