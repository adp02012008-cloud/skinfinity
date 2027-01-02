import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Card, CopyableReference, EmptyState, ErrorMessage, Input, Skeleton } from '@marketplace/ui';
import { formatPaiseToInr } from '@marketplace/utilities';
import { apiClient, appConfig } from '../lib/api';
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

function productTone(status: string): 'success' | 'warning' | 'danger' | 'info' {
  switch (status) {
    case 'APPROVED':
      return 'success';
    case 'REJECTED':
      return 'danger';
    case 'PENDING_APPROVAL':
      return 'info';
    default:
      return 'warning';
  }
}

export function AdminProductsPage({ pendingOnly = false }: { pendingOnly?: boolean }) {
  const accessToken = useAdminAuthStore((s) => s.accessToken);
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'products', pendingOnly],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiClient.get<{
        success: boolean;
        data: Array<{ id?: string; _id?: string; name: string; slug: string; approvalStatus: string; imageAssetIds?: string[] }>;
      }>(`/admin/products${pendingOnly ? '?status=PENDING_APPROVAL' : ''}`, accessToken ?? undefined),
  });

  const items = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{pendingOnly ? 'Pending Product Approval' : 'All Products'}</h1>
        <p className="text-sm text-slate-600">Inspect submitted product details and images before approving, rejecting, or archiving.</p>
      </div>
      {isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : items.length === 0 ? (
        <EmptyState title={pendingOnly ? 'No pending products' : 'No products found'} description="Submitted products will appear here." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Slug</th>
                <th className="px-4 py-3">Images</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((p) => {
                const pid = p.id ?? p._id ?? '';
                return (
                  <tr key={pid}>
                    <td className="px-4 py-3 font-medium text-slate-900">{p.name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{p.slug}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{p.imageAssetIds?.length ?? 0} / 5</td>
                    <td className="px-4 py-3">
                      <Badge tone={productTone(p.approvalStatus)}>{p.approvalStatus}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link to={`/products/${pid}`}>
                        <Button size="sm" variant="outline">Review Details</Button>
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

interface AdminProductDetailsPayload {
  product: {
    _id: string;
    name: string;
    slug: string;
    description: string;
    shortDescription?: string;
    approvalStatus: string;
    rejectionReason?: string;
    seoTitle?: string;
    seoDescription?: string;
    createdAt?: string;
    updatedAt?: string;
  };
  category: { _id: string; name: string; slug: string } | null;
  brand: { _id: string; name: string; slug: string } | null;
  seller: {
    _id: string;
    storeName: string;
    businessName: string;
    verificationStatus: string;
    accountStatus: string;
  } | null;
  images: Array<{
    id: string;
    isPrimary: boolean;
    order: number;
    originalFilename: string | null;
    mimeType: string | null;
    size: number | null;
    width: number | null;
    height: number | null;
    status: string;
  }>;
  variants?: Array<{
    id: string;
    variantCode: string;
    size: string | null;
    colour: string | null;
    weightOrVolume: string | null;
    isActive: boolean;
  }>;
  listings?: Array<{
    id: string;
    sellerSku: string;
    variantId: string | null;
    sellingPricePaise: number;
    mrpPaise: number;
    listingStatus: string;
    availableQuantity: number;
    reservedQuantity: number;
  }>;
  revisions?: Array<{
    _id: string;
    status: string;
    reason?: string;
    baseSnapshot: Record<string, unknown>;
    proposedChanges: Record<string, unknown>;
    rejectionReason?: string;
    createdAt?: string;
  }>;
}

export function AdminProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const accessToken = useAdminAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [enlargedImageId, setEnlargedImageId] = useState<string | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin', 'product-detail', id],
    enabled: Boolean(accessToken && id),
    queryFn: () =>
      apiClient.get<{ success: boolean; data: AdminProductDetailsPayload }>(
        `/admin/products/${id}`,
        accessToken ?? undefined,
      ),
  });

  const detail = data?.data;

  useEffect(() => {
    if (!accessToken || !id || !detail?.images?.length) return;
    let cancelled = false;
    const created: string[] = [];

    void (async () => {
      const map: Record<string, string> = {};
      for (const img of detail.images) {
        try {
          const res = await fetch(`${appConfig.apiBaseUrl}/admin/products/${id}/images/${img.id}`, {
            headers: { Authorization: `Bearer ${accessToken}` },
          });
          if (!res.ok) continue;
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          created.push(url);
          map[img.id] = url;
        } catch {
          // Leave missing preview gracefully
        }
      }
      if (!cancelled) {
        setPreviewUrls(map);
      } else {
        created.forEach((u) => URL.revokeObjectURL(u));
      }
    })();

    return () => {
      cancelled = true;
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [accessToken, id, detail?.images]);

  const act = useMutation({
    mutationFn: ({ op, body }: { op: 'approve' | 'reject' | 'archive'; body: Record<string, unknown> }) =>
      apiClient.post(`/admin/products/${id}/${op}`, body, accessToken ?? undefined),
    onSuccess: (_res, vars) => {
      setActionError(null);
      setActionSuccess(`Product ${vars.op} action completed.`);
      setReason('');
      void qc.invalidateQueries({ queryKey: ['admin', 'product-detail', id] });
      void qc.invalidateQueries({ queryKey: ['admin', 'products'] });
    },
    onError: (err) => {
      setActionSuccess(null);
      setActionError(err instanceof Error ? err.message : 'Action failed.');
    },
  });

  const reviewRevision = useMutation({
    mutationFn: ({ revisionId, op, body }: { revisionId: string; op: 'approve' | 'reject'; body: Record<string, unknown> }) =>
      apiClient.post(`/admin/revisions/${revisionId}/${op}`, body, accessToken ?? undefined),
    onSuccess: (_res, vars) => {
      setActionError(null);
      setActionSuccess(`Revision ${vars.op} completed.`);
      setReason('');
      void qc.invalidateQueries({ queryKey: ['admin', 'product-detail', id] });
      void qc.invalidateQueries({ queryKey: ['admin', 'products'] });
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : 'Revision action failed.'),
  });

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (isError || !detail) {
    return (
      <EmptyState
        title="Product not found"
        description="Unable to load this product's review details."
        action={
          <Link to="/products">
            <Button variant="outline">Back to Products</Button>
          </Link>
        }
      />
    );
  }

  const { product, category, brand, seller, images, variants = [], listings = [], revisions = [] } = detail;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">{product.name}</h1>
            <Badge tone={productTone(product.approvalStatus)}>{product.approvalStatus}</Badge>
            <CopyableReference label="Ref" value={(product as { referenceCode?: string | null }).referenceCode} />
          </div>
          <p className="text-xs text-slate-500">Slug: {product.slug}</p>
        </div>
        <Link to="/products">
          <Button variant="outline">Back to Products</Button>
        </Link>
      </div>

      {actionError ? <ErrorMessage message={actionError} /> : null}
      {actionSuccess ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">
          {actionSuccess}
        </div>
      ) : null}

      {product.rejectionReason ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          <p className="font-semibold">Rejection Reason</p>
          <p className="mt-0.5">{product.rejectionReason}</p>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="space-y-4 lg:col-span-2">
          <h2 className="text-base font-semibold text-slate-900">Product Information</h2>
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs uppercase text-slate-500">Category</p>
              <p className="font-medium text-slate-900">{category?.name ?? '—'}</p>
            </div>
            <div>
              <p className="text-xs uppercase text-slate-500">Brand</p>
              <p className="font-medium text-slate-900">{brand?.name ?? 'No brand'}</p>
            </div>
            <div>
              <p className="text-xs uppercase text-slate-500">Submitted By</p>
              {seller ? (
                <Link to={`/sellers/${seller._id}`} className="font-medium text-indigo-700 hover:underline">
                  {seller.storeName} ({seller.businessName})
                </Link>
              ) : (
                <p className="text-slate-600">—</p>
              )}
            </div>
            <div>
              <p className="text-xs uppercase text-slate-500">Seller Status</p>
              {seller ? (
                <div className="flex gap-1.5">
                  <Badge tone={seller.verificationStatus === 'APPROVED' ? 'success' : 'warning'}>
                    {seller.verificationStatus}
                  </Badge>
                  <Badge tone={seller.accountStatus === 'ACTIVE' ? 'success' : 'danger'}>
                    {seller.accountStatus}
                  </Badge>
                </div>
              ) : (
                <p className="text-slate-600">—</p>
              )}
            </div>
          </div>
          {product.shortDescription ? (
            <div>
              <p className="text-xs uppercase text-slate-500">Short Description</p>
              <p className="mt-1 text-sm text-slate-800">{product.shortDescription}</p>
            </div>
          ) : null}
          <div>
            <p className="text-xs uppercase text-slate-500">Full Description</p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">{product.description}</p>
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Moderation Actions</h2>
          <div>
            <label htmlFor="modReason" className="mb-1 block text-xs font-medium text-slate-700">
              Reason (required for Reject / Archive)
            </label>
            <textarea
              id="modReason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why the product is being rejected or archived..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex flex-col gap-2">
            {product.approvalStatus === 'PENDING_APPROVAL' ? (
              <>
                <Button
                  disabled={act.isPending}
                  onClick={() => act.mutate({ op: 'approve', body: {} })}
                >
                  Approve Product
                </Button>
                <Button
                  variant="outline"
                  disabled={act.isPending}
                  onClick={() => {
                    if (reason.trim().length < 3) {
                      setActionError('Enter a clear rejection reason (at least 3 characters).');
                      return;
                    }
                    act.mutate({ op: 'reject', body: { reason: reason.trim() } });
                  }}
                >
                  Reject Product
                </Button>
              </>
            ) : null}
            {product.approvalStatus !== 'ARCHIVED' ? (
              <Button
                variant="danger"
                disabled={act.isPending}
                onClick={() => {
                  if (reason.trim().length < 3) {
                    setActionError('Enter a reason before archiving (at least 3 characters).');
                    return;
                  }
                  act.mutate({ op: 'archive', body: { reason: reason.trim() } });
                }}
              >
                Archive Product
              </Button>
            ) : null}
          </div>
        </Card>
      </div>

      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Product Images ({images.length} / 5)
          </h2>
          <p className="text-xs text-slate-500">Click any image to enlarge preview.</p>
        </div>
        {images.length === 0 ? (
          <p className="text-sm text-slate-600">No images uploaded for this product.</p>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
            {images.map((img) => {
              const url = previewUrls[img.id];
              return (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => url && setEnlargedImageId(img.id)}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-sm transition hover:border-indigo-400"
                >
                  <div className="relative aspect-square bg-slate-100">
                    {url ? (
                      <img src={url} alt={img.originalFilename ?? 'Product image'} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-slate-400">
                        Loading...
                      </div>
                    )}
                    {img.isPrimary ? (
                      <span className="absolute left-1.5 top-1.5 rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                        Primary
                      </span>
                    ) : null}
                  </div>
                  <div className="p-2">
                    <p className="truncate text-xs font-medium text-slate-800">
                      {img.originalFilename ?? `Image ${img.order + 1}`}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {img.size ? `${(img.size / 1024).toFixed(0)} KB` : '—'}
                      {img.width && img.height ? ` • ${img.width}×${img.height}` : ''}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {variants.length > 0 ? (
        <Card className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Variants ({variants.length})</h2>
          <div className="flex flex-wrap gap-2">
            {variants.map((v) => (
              <Badge key={v.id} tone={v.isActive ? 'info' : 'warning'}>
                {[v.colour, v.size, v.weightOrVolume].filter(Boolean).join(' / ') || v.variantCode} ({v.variantCode})
              </Badge>
            ))}
          </div>
        </Card>
      ) : null}

      {listings.length > 0 ? (
        <Card className="overflow-x-auto p-0">
          <div className="border-b border-slate-200 px-4 py-3">
            <h2 className="text-base font-semibold text-slate-900">Prepared &amp; Active Seller Listings ({listings.length})</h2>
          </div>
          <table className="w-full min-w-[540px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-2">SKU</th><th className="px-4 py-2">Price / MRP</th><th className="px-4 py-2">Stock</th><th className="px-4 py-2">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {listings.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2 font-mono text-xs">{l.sellerSku}</td>
                  <td className="px-4 py-2">{formatPaiseToInr(l.sellingPricePaise)} <span className="text-xs text-slate-500 line-through">{formatPaiseToInr(l.mrpPaise)}</span></td>
                  <td className="px-4 py-2 text-xs">{l.availableQuantity} avail ({l.reservedQuantity} rsv)</td>
                  <td className="px-4 py-2"><Badge tone={l.listingStatus === 'ACTIVE' ? 'success' : 'warning'}>{l.listingStatus}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : null}

      {revisions.length > 0 ? (
        <Card className="space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Revision History ({revisions.length})</h2>
          {revisions.map((rev) => {
            const changedKeys = Object.keys(rev.proposedChanges ?? {});
            return (
              <div key={rev._id} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={productTone(rev.status)}>{rev.status}</Badge>
                    <span className="text-xs font-medium text-slate-700">
                      Changed fields: {changedKeys.length ? changedKeys.join(', ') : 'None'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    {rev.createdAt ? new Date(rev.createdAt).toLocaleString() : ''}
                  </div>
                </div>
                {rev.reason ? <p className="text-xs text-slate-700"><strong>Seller reason:</strong> {rev.reason}</p> : null}
                {rev.rejectionReason ? <p className="text-xs text-rose-700"><strong>Rejection reason:</strong> {rev.rejectionReason}</p> : null}
                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Field</th>
                        <th className="px-3 py-2">Current Approved</th>
                        <th className="px-3 py-2">Proposed Change</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {changedKeys.map((k) => {
                        const oldVal = (rev.baseSnapshot ?? {})[k];
                        const newVal = (rev.proposedChanges ?? {})[k];
                        if (k === 'imageAssetIds' && Array.isArray(newVal)) {
                          const oldIds = Array.isArray(oldVal) ? oldVal.map(String) : [];
                          const newIds = newVal.map(String);
                          const added = newIds.filter((x) => !oldIds.includes(x)).length;
                          const removed = oldIds.filter((x) => !newIds.includes(x)).length;
                          const primaryChanged = oldIds[0] !== newIds[0];
                          return (
                            <tr key={k} className="bg-amber-50/40">
                              <td className="px-3 py-2 font-mono font-semibold text-slate-800">product images</td>
                              <td className="px-3 py-2 text-slate-600">{oldIds.length} image(s)</td>
                              <td className="px-3 py-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span className="font-medium text-slate-800">{newIds.length} image(s)</span>
                                {added > 0 ? <Badge tone="info">+{added} added</Badge> : null}
                                {removed > 0 ? <Badge tone="warning">−{removed} removed</Badge> : null}
                                {primaryChanged ? <Badge tone="success">Primary changed</Badge> : null}
                              </td>
                            </tr>
                          );
                        }
                        if (k === 'variants' && Array.isArray(newVal)) {
                          const oldArr = Array.isArray(oldVal) ? (oldVal as Array<Record<string, unknown>>) : [];
                          const oldByCode = new Map(oldArr.map((v) => [String(v.variantCode ?? '').toUpperCase(), v]));
                          return (
                            <tr key={k} className="bg-amber-50/40">
                              <td className="px-3 py-2 font-mono font-semibold text-slate-800">variants</td>
                              <td className="px-3 py-2 text-slate-600">{oldArr.length} existing variant(s)</td>
                              <td className="px-3 py-2 space-y-1">
                                {(newVal as Array<Record<string, unknown>>).map((pv) => {
                                  const code = String(pv.variantCode ?? '').toUpperCase();
                                  const prev = oldByCode.get(code);
                                  const tag = !prev ? 'ADDED' : pv.isActive === false ? 'DEACTIVATED' : 'MODIFIED';
                                  const imgCount = Array.isArray(pv.imageAssetIds) ? pv.imageAssetIds.length : 0;
                                  return (
                                    <div key={code} className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                      <Badge tone={tag === 'ADDED' ? 'info' : tag === 'DEACTIVATED' ? 'warning' : 'success'}>{tag}</Badge>
                                      <span className="font-mono font-semibold">{code}</span>
                                      <span className="text-slate-600">
                                        {[pv.colour, pv.size, pv.weightOrVolume].filter(Boolean).join(' / ') || 'Default'}
                                      </span>
                                      <span className="text-slate-500">({imgCount} img{imgCount === 1 ? '' : 's'})</span>
                                    </div>
                                  );
                                })}
                              </td>
                            </tr>
                          );
                        }
                        return (
                          <tr key={k} className="bg-amber-50/40">
                            <td className="px-3 py-2 font-mono font-semibold text-slate-800">{k}</td>
                            <td className="px-3 py-2 text-slate-600">{typeof oldVal === 'object' ? JSON.stringify(oldVal) : String(oldVal ?? '—')}</td>
                            <td className="px-3 py-2 font-medium text-indigo-800">{typeof newVal === 'object' ? JSON.stringify(newVal) : String(newVal ?? '—')}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {rev.status === 'PENDING_APPROVAL' ? (
                  <div className="flex flex-wrap justify-end gap-2 pt-2">
                    <Button size="sm" disabled={reviewRevision.isPending} onClick={() => reviewRevision.mutate({ revisionId: rev._id, op: 'approve', body: {} })}>
                      Approve Revision
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={reviewRevision.isPending}
                      onClick={() => {
                        const clean = reason.trim();
                        if (!clean || clean.length < 3 || ['null', 'undefined'].includes(clean.toLowerCase())) {
                          setActionError('Enter a meaningful rejection reason (at least 3 characters) in the Moderation Actions box first.');
                          return;
                        }
                        reviewRevision.mutate({ revisionId: rev._id, op: 'reject', body: { reason: clean } });
                      }}
                    >
                      Reject Revision
                    </Button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </Card>
      ) : null}

      {enlargedImageId && previewUrls[enlargedImageId] ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 p-4"
          onClick={() => setEnlargedImageId(null)}
        >
          <div className="relative max-h-[90vh] max-w-3xl overflow-hidden rounded-xl bg-white p-2 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <img
              src={previewUrls[enlargedImageId]}
              alt="Enlarged product preview"
              className="max-h-[80vh] w-auto rounded-lg object-contain"
            />
            <div className="mt-2 flex justify-end">
              <Button size="sm" variant="outline" onClick={() => setEnlargedImageId(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      ) : null}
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
