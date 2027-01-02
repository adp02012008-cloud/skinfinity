import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge, Button, Card, CopyableReference, EmptyState, ErrorMessage, Input, Skeleton } from '@marketplace/ui';
import { formatPaiseToInr } from '@marketplace/utilities';
import {
  MAX_PRODUCT_IMAGES,
  ProductImageManager,
  type ManagedProductImage,
} from '../components/ProductImageManager';
import { apiClient, appConfig } from '../lib/api';
import { useSellerAuthStore } from '../stores/authStore';

interface SellerProductRecord {
  id?: string;
  _id?: string;
  name: string;
  description?: string;
  shortDescription?: string;
  slug: string;
  referenceCode?: string | null;
  categoryId?: string;
  categoryName?: string;
  brandId?: string | null;
  attributes?: Record<string, string | number | boolean>;
  approvalStatus: string;
  rejectionReason?: string | null;
  imageAssetIds?: string[];
  primaryImageId?: string | null;
  variantCount?: number;
  listingCount?: number;
  sellerSku?: string | null;
  minPricePaise?: number | null;
  maxPricePaise?: number | null;
  totalAvailableStock?: number;
  listingStatuses?: string[];
  pendingRevisionCount?: number;
  seoTitle?: string;
  seoDescription?: string;
  updatedAt?: string | null;
}

interface WorkspacePayload {
  product: SellerProductRecord;
  variants: Array<{
    _id: string;
    variantCode: string;
    size?: string;
    colour?: string;
    weightOrVolume?: string;
    imageAssetIds?: string[];
    isActive: boolean;
  }>;
  listings: Array<{
    _id: string;
    variantId?: string | null;
    sellerSku: string;
    sellingPricePaise: number;
    mrpPaise: number;
    listingStatus: string;
    returnWindowDays: number;
  }>;
  inventory: Array<{
    _id: string;
    listingId: string;
    availableQuantity: number;
    reservedQuantity: number;
    safetyStock: number;
  }>;
  revisions: Array<{
    _id: string;
    status: string;
    reason?: string;
    rejectionReason?: string;
    createdAt?: string;
  }>;
}

function statusBadgeTone(status: string): 'success' | 'warning' | 'danger' | 'info' {
  switch (status) {
    case 'APPROVED':
    case 'ACTIVE':
      return 'success';
    case 'REJECTED':
      return 'danger';
    case 'PENDING_APPROVAL':
      return 'info';
    default:
      return 'warning';
  }
}

function productIdOf(p: { id?: string; _id?: string }): string {
  return p.id ?? p._id ?? '';
}

function formatRejectionReason(reason?: string | null): string {
  const trimmed = typeof reason === 'string' ? reason.trim() : '';
  if (!trimmed || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'undefined') {
    return 'No rejection reason was recorded.';
  }
  return trimmed;
}

function discountPct(priceInr: string, mrpInr: string): number {
  const p = Number(priceInr);
  const m = Number(mrpInr);
  if (!Number.isFinite(p) || !Number.isFinite(m) || m <= 0 || p >= m) return 0;
  return Math.round(((m - p) / m) * 100);
}

function formatPriceRange(min?: number | null, max?: number | null): string {
  if (typeof min !== 'number') return '—';
  if (typeof max === 'number' && max !== min) {
    return `${formatPaiseToInr(min)} – ${formatPaiseToInr(max)}`;
  }
  return formatPaiseToInr(min);
}

export function SellerProductsPage() {
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const { data, isLoading, isError } = useQuery({
    queryKey: ['seller', 'products', search, statusFilter],
    enabled: Boolean(accessToken),
    queryFn: () => {
      const qs = new URLSearchParams({ limit: '50' });
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter) qs.set('status', statusFilter);
      return apiClient.get<{ success: boolean; data: SellerProductRecord[] }>(
        `/seller/products?${qs.toString()}`,
        accessToken ?? undefined,
      );
    },
  });

  const submit = useMutation({
    mutationFn: (id: string) =>
      apiClient.post(`/seller/products/${id}/submit`, {}, accessToken ?? undefined),
    onSuccess: () => {
      setActionError(null);
      void qc.invalidateQueries({ queryKey: ['seller', 'products'] });
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : 'Unable to submit product.'),
  });

  const remove = useMutation({
    mutationFn: (id: string) =>
      apiClient.delete(`/seller/products/${id}`, accessToken ?? undefined),
    onSuccess: () => {
      setConfirmDeleteId(null);
      setActionError(null);
      void qc.invalidateQueries({ queryKey: ['seller', 'products'] });
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : 'Unable to delete draft.'),
  });

  const products = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Products</h1>
          <p className="text-sm text-slate-600">
            Manage drafts, pending reviews, approved items, pricing, stock, and revision requests.
          </p>
        </div>
        <Link to="/products/new">
          <Button>Add Product</Button>
        </Link>
      </div>

      {actionError ? <ErrorMessage message={actionError} /> : null}

      <div className="flex flex-wrap items-center gap-2">
        <Input
          placeholder="Search by name, SKU, or ref..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="DRAFT">DRAFT</option>
          <option value="PENDING_APPROVAL">PENDING_APPROVAL</option>
          <option value="APPROVED">APPROVED</option>
          <option value="REJECTED">REJECTED</option>
          <option value="ARCHIVED">ARCHIVED</option>
        </select>
        {search || statusFilter ? (
          <Button size="sm" variant="outline" onClick={() => { setSearch(''); setStatusFilter(''); }}>
            Clear
          </Button>
        ) : null}
      </div>

      {isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : isError ? (
        <Card className="p-4 text-sm text-rose-700">Unable to load products.</Card>
      ) : products.length === 0 ? (
        <EmptyState
          title="No products yet"
          description="Submit your first product for administrator approval."
          action={
            <Link to="/products/new">
              <Button>Add Product</Button>
            </Link>
          }
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">SKU / Variants</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Stock</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Listing</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {products.map((p) => {
                const pid = productIdOf(p);
                const canEdit = p.approvalStatus !== 'ARCHIVED';
                const canSubmit = p.approvalStatus === 'DRAFT' || p.approvalStatus === 'REJECTED';
                const hasListing = (p.listingCount ?? 0) > 0;
                const listingLabel = hasListing && p.listingStatuses?.length ? p.listingStatuses.join(', ') : 'Not configured';
                const skuOrVar = (p.variantCount ?? 0) > 0
                  ? `${p.variantCount} variant${p.variantCount === 1 ? '' : 's'}`
                  : hasListing
                    ? (p.sellerSku ?? '—')
                    : 'Not configured';
                const apiOrigin = appConfig.apiBaseUrl.replace(/\/api\/v1\/?$/, '');
                const thumbUrl = p.primaryImageId && p.approvalStatus === 'APPROVED'
                  ? `${apiOrigin}/api/v1/files/public/${p.primaryImageId}`
                  : null;
                return (
                  <tr key={pid}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                          {thumbUrl ? (
                            <img src={thumbUrl} alt={p.name} className="h-full w-full object-cover" loading="lazy" />
                          ) : (
                            <div className="flex h-full items-center justify-center text-[10px] font-medium text-slate-600">
                              {p.imageAssetIds?.length ?? 0} img
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900">{p.name}</p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                            <CopyableReference label="Ref" value={p.referenceCode} />
                          </div>
                          <p className="text-[11px] text-slate-500">
                            {p.imageAssetIds?.length ?? 0}/{MAX_PRODUCT_IMAGES} images
                            {p.updatedAt ? ` · ${new Date(p.updatedAt).toLocaleDateString()}` : ''}
                          </p>
                          {p.approvalStatus === 'REJECTED' ? (
                            <p className="mt-0.5 text-xs text-rose-700">
                              Reason: {formatRejectionReason(p.rejectionReason)}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{p.categoryName ?? '—'}</td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {(p.variantCount ?? 0) > 0 ? (
                        <span className="font-mono">{skuOrVar}</span>
                      ) : hasListing && p.sellerSku ? (
                        <CopyableReference value={p.sellerSku} />
                      ) : (
                        <span className="text-amber-700">{skuOrVar}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-900">
                      {hasListing ? formatPriceRange(p.minPricePaise, p.maxPricePaise) : <span className="font-normal text-amber-700">Not configured</span>}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-800">
                      {hasListing && typeof p.totalAvailableStock === 'number' ? p.totalAvailableStock : <span className="font-normal text-amber-700">Not configured</span>}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={statusBadgeTone(p.approvalStatus)}>{p.approvalStatus}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      {hasListing && p.listingStatuses?.length ? (
                        <Badge tone={p.listingStatuses.includes('ACTIVE') ? 'success' : 'warning'}>
                          {listingLabel}
                        </Badge>
                      ) : (
                        <Badge tone="warning">Not configured</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {canEdit ? (
                          <Link to={`/products/${pid}/edit`}>
                            <Button size="sm" variant={p.approvalStatus === 'APPROVED' && !hasListing ? 'primary' : 'outline'}>
                              {p.approvalStatus === 'APPROVED'
                                ? (hasListing ? 'Manage' : 'Set Up Listing')
                                : p.approvalStatus === 'PENDING_APPROVAL'
                                  ? 'View'
                                  : 'Edit'}
                            </Button>
                          </Link>
                        ) : null}
                        {canSubmit ? (
                          <Button
                            size="sm"
                            disabled={submit.isPending}
                            onClick={() => submit.mutate(pid)}
                          >
                            {p.approvalStatus === 'REJECTED' ? 'Resubmit' : 'Submit'}
                          </Button>
                        ) : null}
                        {p.approvalStatus === 'DRAFT' ? (
                          confirmDeleteId === pid ? (
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={remove.isPending}
                              onClick={() => remove.mutate(pid)}
                            >
                              Confirm Delete
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setConfirmDeleteId(pid)}
                            >
                              Delete
                            </Button>
                          )
                        ) : null}
                      </div>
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

export function EditProductPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const accessToken = useSellerAuthStore((s) => s.accessToken);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['seller', 'product-workspace', id],
    enabled: Boolean(accessToken && id),
    queryFn: () =>
      apiClient.get<{ success: boolean; data: WorkspacePayload }>(
        `/seller/products/${id}/workspace`,
        accessToken ?? undefined,
      ),
  });

  const { data: catData } = useQuery({
    queryKey: ['seller', 'categories'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiClient.get<{ success: boolean; data: Array<{ id?: string; _id?: string; name: string }> }>(
        '/seller/categories',
        accessToken ?? undefined,
      ),
  });
  const { data: brandData } = useQuery({
    queryKey: ['seller', 'brands'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiClient.get<{ success: boolean; data: Array<{ id?: string; _id?: string; name: string }> }>(
        '/seller/brands',
        accessToken ?? undefined,
      ),
  });
  const { data: deliveryData } = useQuery({
    queryKey: ['seller', 'serviceability'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiClient.get<{
        success: boolean;
        data: Array<{ id: string; pinCodes: string[]; shippingChargePaise: number; estimatedMinDays: number; estimatedMaxDays: number }>;
      }>('/seller/serviceability', accessToken ?? undefined),
  });

  const workspace = data?.data;
  const product = workspace?.product;
  const simpleListing = workspace?.listings.find((l) => !l.variantId) ?? workspace?.listings[0];
  const simpleInv = simpleListing
    ? workspace?.inventory.find((i) => i.listingId === simpleListing._id)
    : undefined;

  const [hydratedId, setHydratedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [warranty, setWarranty] = useState('');
  const [specsText, setSpecsText] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [images, setImages] = useState<ManagedProductImage[]>([]);
  const [sku, setSku] = useState('');
  const [mrpInr, setMrpInr] = useState('');
  const [priceInr, setPriceInr] = useState('');
  const [stock, setStock] = useState('0');
  const [safetyStock, setSafetyStock] = useState('5');
  const [returnWindowDays, setReturnWindowDays] = useState('7');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!workspace || !product) return;
    const pid = productIdOf(product);
    if (hydratedId === pid) return;
    setName(product.name ?? '');
    setShortDescription(product.shortDescription ?? '');
    setDescription(product.description ?? '');
    setCategoryId(product.categoryId ?? '');
    setBrandId(product.brandId ?? '');
    const attrs = product.attributes ?? {};
    setWarranty(attrs.warranty !== undefined ? String(attrs.warranty) : '');
    const specLines = Object.entries(attrs)
      .filter(([k]) => k !== 'warranty')
      .map(([k, v]) => `${k}: ${String(v)}`);
    setSpecsText(specLines.join('\n'));
    setSeoTitle(product.seoTitle ?? '');
    setSeoDescription(product.seoDescription ?? '');
    setImages(
      (product.imageAssetIds ?? []).map((assetId, idx) => ({
        key: `existing-${assetId}-${idx}`,
        assetId,
        filename: `Product image ${idx + 1}`,
        status: 'ready',
      })),
    );
    if (simpleListing) {
      setSku(simpleListing.sellerSku ?? '');
      setMrpInr(String(simpleListing.mrpPaise / 100));
      setPriceInr(String(simpleListing.sellingPricePaise / 100));
      setReturnWindowDays(String(simpleListing.returnWindowDays ?? 7));
    }
    if (simpleInv) {
      setStock(String(simpleInv.availableQuantity ?? 0));
      setSafetyStock(String(simpleInv.safetyStock ?? 5));
    }
    setHydratedId(pid);
    setDirty(false);
  }, [workspace, product, simpleListing, simpleInv, hydratedId]);

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (isError || !workspace || !product) {
    return (
      <EmptyState
        title="Product not found"
        description="The requested product could not be loaded or does not belong to your store."
        action={
          <Link to="/products">
            <Button variant="outline">Back to Products</Button>
          </Link>
        }
      />
    );
  }

  const pid = productIdOf(product);
  const categories = catData?.data ?? [];
  const brands = brandData?.data ?? [];
  const deliveryRules = deliveryData?.data ?? [];
  const hasVariants = workspace.variants.length > 0;
  const canEditDirectly = product.approvalStatus === 'DRAFT' || product.approvalStatus === 'REJECTED';
  const isApproved = product.approvalStatus === 'APPROVED';
  const isPending = product.approvalStatus === 'PENDING_APPROVAL';

  const handleSave = async (submitForApproval: boolean) => {
    if (!accessToken || !canEditDirectly || busy) return;
    setError(null);
    setSuccessMsg(null);

    if (name.trim().length < 2) return setError('Enter a product name (at least 2 characters).');
    if (description.trim().length < 10) return setError('Enter a description (at least 10 characters).');
    if (!categoryId) return setError('Select a category.');
    if (images.some((i) => i.status === 'uploading')) return setError('Wait for image uploads to finish.');
    if (images.some((i) => i.status === 'failed')) return setError('Remove or retry failed image uploads.');

    const readyIds = Array.from(
      new Set(images.filter((i) => i.status === 'ready' && i.assetId).map((i) => i.assetId!)),
    );

    const attributes: Record<string, string> = {};
    if (warranty.trim()) attributes.warranty = warranty.trim();
    for (const line of specsText.split('\n')) {
      const idx = line.indexOf(':');
      if (idx > 0) {
        const k = line.slice(0, idx).trim();
        const v = line.slice(idx + 1).trim();
        if (k && v) attributes[k] = v;
      }
    }

    if (!hasVariants) {
      const mrp = Number(mrpInr);
      const price = Number(priceInr);
      if (!Number.isFinite(mrp) || mrp <= 0) return setError('Enter a valid MRP.');
      if (!Number.isFinite(price) || price <= 0 || price > mrp) {
        return setError('Selling price must be positive and cannot exceed MRP.');
      }
    }

    setBusy(true);
    try {
      await apiClient.patch(
        `/seller/products/${pid}/unified`,
        {
          name: name.trim(),
          shortDescription: shortDescription.trim() || undefined,
          description: description.trim(),
          categoryId,
          brandId: brandId || null,
          attributes,
          imageAssetIds: readyIds,
          seoTitle: seoTitle.trim() || undefined,
          seoDescription: seoDescription.trim() || undefined,
          submitForApproval,
          simpleOffer: !hasVariants
            ? {
                listingId: simpleListing?._id,
                sellingPricePaise: Math.round(Number(priceInr) * 100),
                mrpPaise: Math.round(Number(mrpInr) * 100),
                availableQuantity: Math.max(0, Math.floor(Number(stock || 0))),
                safetyStock: Math.max(0, Math.floor(Number(safetyStock || 5))),
                returnWindowDays: Math.max(0, Math.min(60, Math.floor(Number(returnWindowDays || 7)))),
              }
            : undefined,
        },
        accessToken,
      );
      setDirty(false);
      await qc.invalidateQueries({ queryKey: ['seller', 'product-workspace', id] });
      await qc.invalidateQueries({ queryKey: ['seller', 'products'] });
      await qc.invalidateQueries({ queryKey: ['seller', 'listings'] });
      await qc.invalidateQueries({ queryKey: ['seller', 'inventory'] });
      setSuccessMsg(submitForApproval ? 'Product saved and submitted for approval.' : 'All changes saved.');
      if (submitForApproval) {
        navigate('/products');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save changes.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">
              {isApproved ? 'Manage Product' : isPending ? 'Product Under Review' : 'Edit Product Workspace'}
            </h1>
            <Badge tone={statusBadgeTone(product.approvalStatus)}>{product.approvalStatus}</Badge>
            <CopyableReference label="Ref" value={product.referenceCode} />
          </div>
          <p className="text-sm text-slate-600">
            {isApproved
              ? 'Update your own pricing and stock below, or request a moderated catalogue revision.'
              : isPending
                ? 'This product is awaiting administrator review. Editing is paused until review completes.'
                : 'Edit details, images, specifications, warranty, pricing, SKU, stock, and return settings in one place.'}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            if (!dirty || window.confirm('You have unsaved changes. Leave without saving?')) {
              navigate('/products');
            }
          }}
        >
          Back to Products
        </Button>
      </div>

      {product.approvalStatus === 'REJECTED' ? (
        <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          <p className="font-semibold">Previous submission rejected</p>
          <p className="mt-0.5">{formatRejectionReason(product.rejectionReason)}</p>
        </div>
      ) : null}

      {error ? <ErrorMessage message={error} /> : null}
      {successMsg ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">
          {successMsg}
        </div>
      ) : null}

      {/* 1. Basic Information & Specifications */}
      <Card className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">1. Basic Information &amp; Specifications</h2>
        <Input label="Product Name" value={name} disabled={!canEditDirectly} onChange={(e) => { setName(e.target.value); setDirty(true); }} />
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="eCat" className="mb-1 block text-sm font-medium text-slate-700">Category</label>
            <select id="eCat" value={categoryId} disabled={!canEditDirectly} onChange={(e) => { setCategoryId(e.target.value); setDirty(true); }} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm disabled:bg-slate-50">
              <option value="">Select category...</option>
              {categories.map((c) => {
                const cid = c.id ?? c._id ?? '';
                return <option key={cid} value={cid}>{c.name}</option>;
              })}
            </select>
          </div>
          <div>
            <label htmlFor="eBrand" className="mb-1 block text-sm font-medium text-slate-700">Brand</label>
            <select id="eBrand" value={brandId} disabled={!canEditDirectly} onChange={(e) => { setBrandId(e.target.value); setDirty(true); }} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm disabled:bg-slate-50">
              <option value="">Unbranded / No brand</option>
              {brands.map((b) => {
                const bid = b.id ?? b._id ?? '';
                return <option key={bid} value={bid}>{b.name}</option>;
              })}
            </select>
          </div>
        </div>
        <Input label="Short Description" value={shortDescription} disabled={!canEditDirectly} onChange={(e) => { setShortDescription(e.target.value); setDirty(true); }} />
        <div>
          <label htmlFor="eDesc" className="mb-1 block text-sm font-medium text-slate-700">Full Description</label>
          <textarea id="eDesc" rows={4} value={description} disabled={!canEditDirectly} onChange={(e) => { setDescription(e.target.value); setDirty(true); }} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Warranty" value={warranty} disabled={!canEditDirectly} onChange={(e) => { setWarranty(e.target.value); setDirty(true); }} placeholder="e.g. 6 months seller warranty" />
          <div>
            <label htmlFor="eSpecs" className="mb-1 block text-sm font-medium text-slate-700">Specifications (Key: Value per line)</label>
            <textarea id="eSpecs" rows={3} value={specsText} disabled={!canEditDirectly} onChange={(e) => { setSpecsText(e.target.value); setDirty(true); }} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50" />
          </div>
        </div>
      </Card>

      {/* 2. Images */}
      <Card>
        <h2 className="mb-3 text-base font-semibold text-slate-900">2. Product Images</h2>
        <ProductImageManager
          accessToken={accessToken}
          value={images}
          disabled={!canEditDirectly || busy}
          onChange={(next) => { setImages(next); setDirty(true); }}
        />
      </Card>

      {/* 3. Pricing, Variants & Inventory */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            3. {hasVariants ? `Variants, Pricing & Inventory (${workspace.variants.length})` : 'Pricing, SKU & Inventory'}
          </h2>
          {isApproved ? (
            <div className="flex gap-2">
              <Link to="/listings"><Button size="sm" variant="outline">Manage in Listings</Button></Link>
              <Link to="/inventory"><Button size="sm" variant="outline">Adjust Stock</Button></Link>
            </div>
          ) : null}
        </div>

        {hasVariants ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Variant</th>
                  <th className="px-3 py-2">SKU</th>
                  <th className="px-3 py-2">MRP / Price</th>
                  <th className="px-3 py-2">Available</th>
                  <th className="px-3 py-2">Reserved</th>
                  <th className="px-3 py-2">Listing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {workspace.variants.map((v) => {
                  const l = workspace.listings.find((x) => x.variantId === v._id);
                  const inv = l ? workspace.inventory.find((x) => x.listingId === l._id) : undefined;
                  return (
                    <tr key={v._id}>
                      <td className="px-3 py-2 font-medium text-slate-900">
                        {[v.colour, v.size, v.weightOrVolume].filter(Boolean).join(' / ') || v.variantCode}
                      </td>
                      <td className="px-3 py-2 font-mono">{l?.sellerSku ?? '—'}</td>
                      <td className="px-3 py-2">
                        {l ? `${formatPaiseToInr(l.sellingPricePaise)} / ${formatPaiseToInr(l.mrpPaise)}` : '—'}
                      </td>
                      <td className="px-3 py-2 font-semibold">{inv?.availableQuantity ?? 0}</td>
                      <td className="px-3 py-2">{inv?.reservedQuantity ?? 0}</td>
                      <td className="px-3 py-2">
                        {l ? <Badge tone={statusBadgeTone(l.listingStatus)}>{l.listingStatus}</Badge> : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1">
              <span className="block text-sm font-medium text-slate-700">Seller SKU (Auto-assigned)</span>
              <div className="flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-700">
                {sku || 'SKU will be assigned automatically.'}
              </div>
            </div>
            <Input label="MRP (₹)" type="number" min="0" value={mrpInr} disabled={!canEditDirectly} onChange={(e) => { setMrpInr(e.target.value); setDirty(true); }} />
            <Input
              label={`Selling Price (₹)${discountPct(priceInr, mrpInr) > 0 ? ` — ${discountPct(priceInr, mrpInr)}% off` : ''}`}
              type="number"
              min="0"
              value={priceInr}
              disabled={!canEditDirectly}
              onChange={(e) => { setPriceInr(e.target.value); setDirty(true); }}
            />
            <Input label="Available Stock" type="number" min="0" value={stock} disabled={!canEditDirectly} onChange={(e) => { setStock(e.target.value); setDirty(true); }} />
            <Input label="Low-Stock Threshold" type="number" min="0" value={safetyStock} disabled={!canEditDirectly} onChange={(e) => { setSafetyStock(e.target.value); setDirty(true); }} />
            <Input label="Return Window (Days)" type="number" min="0" max="60" value={returnWindowDays} disabled={!canEditDirectly} onChange={(e) => { setReturnWindowDays(e.target.value); setDirty(true); }} />
            {simpleInv && simpleInv.reservedQuantity > 0 ? (
              <p className="text-xs text-amber-700 sm:col-span-3">
                Reserved in active orders: {simpleInv.reservedQuantity} units (protected from edits).
              </p>
            ) : null}
          </div>
        )}
      </Card>

      {/* 4. Delivery & SEO */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">4. Delivery &amp; SEO</h2>
          <Link to="/settings/delivery" className="text-xs font-medium text-indigo-600 hover:underline">Manage PIN Rules</Link>
        </div>
        {deliveryRules.length === 0 ? (
          <p className="text-xs text-amber-700">No delivery rules configured yet.</p>
        ) : (
          <div className="space-y-1.5 text-xs">
            {deliveryRules.map((r) => (
              <div key={r.id} className="flex flex-wrap justify-between rounded-lg bg-slate-50 px-3 py-2">
                <span className="font-mono text-slate-700">PINs: {r.pinCodes.join(', ')}</span>
                <span className="font-semibold text-slate-900">
                  {formatPaiseToInr(r.shippingChargePaise)} · {r.estimatedMinDays}–{r.estimatedMaxDays} days
                </span>
              </div>
            ))}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="SEO Title" value={seoTitle} disabled={!canEditDirectly} onChange={(e) => { setSeoTitle(e.target.value); setDirty(true); }} />
          <Input label="SEO Description" value={seoDescription} disabled={!canEditDirectly} onChange={(e) => { setSeoDescription(e.target.value); setDirty(true); }} />
        </div>
      </Card>

      {/* 5. Review & Save */}
      {canEditDirectly ? (
        <Card className="space-y-4">
          <h2 className="text-base font-semibold text-slate-900">5. Review &amp; Save</h2>
          <div className="grid gap-3 rounded-lg bg-slate-50 p-3 text-sm sm:grid-cols-4">
            <div><span className="text-[11px] uppercase text-slate-500">Product</span><p className="font-semibold">{name || '—'}</p></div>
            <div><span className="text-[11px] uppercase text-slate-500">Images</span><p className="font-semibold">{images.filter((i) => i.status === 'ready').length}/{MAX_PRODUCT_IMAGES}</p></div>
            {!hasVariants ? (
              <>
                <div><span className="text-[11px] uppercase text-slate-500">SKU</span><p className="font-mono text-xs font-semibold">{sku || 'Assigned automatically'}</p></div>
                <div><span className="text-[11px] uppercase text-slate-500">Price / Stock</span><p className="font-semibold">{priceInr ? `₹${priceInr}` : '—'} · {stock} units</p></div>
              </>
            ) : (
              <div><span className="text-[11px] uppercase text-slate-500">Variants</span><p className="font-semibold">{workspace.variants.length}</p></div>
            )}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={busy} onClick={() => void handleSave(false)}>
              {busy ? 'Saving...' : 'Save Changes'}
            </Button>
            <Button disabled={busy} onClick={() => void handleSave(true)}>
              {busy
                ? 'Submitting...'
                : product.approvalStatus === 'REJECTED'
                  ? 'Save & Resubmit for Approval'
                  : 'Save & Submit for Approval'}
            </Button>
          </div>
        </Card>
      ) : null}

      {isApproved && workspace.listings.length === 0 ? (
        <ConfigureListingCard
          productId={pid}
          variants={workspace.variants}
        />
      ) : null}

      {isApproved && workspace.listings.length > 0 ? (
        <ApprovedCommercialCard
          productId={pid}
          listings={workspace.listings}
          inventory={workspace.inventory}
          variants={workspace.variants}
        />
      ) : null}

      {isApproved ? (
        <RevisionRequestCard
          product={product}
          variants={workspace.variants}
          revisions={workspace.revisions}
          categories={categories}
          brands={brands}
        />
      ) : null}
    </div>
  );
}

function ConfigureListingCard({
  productId,
  variants,
  compact = false,
}: {
  productId: string;
  variants: WorkspacePayload['variants'];
  compact?: boolean;
}) {
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const [variantId, setVariantId] = useState(variants[0]?._id ?? '');
  const [mrpInr, setMrpInr] = useState('');
  const [priceInr, setPriceInr] = useState('');
  const [initialStock, setInitialStock] = useState('10');
  const [safetyStock, setSafetyStock] = useState('5');
  const [returnWindowDays, setReturnWindowDays] = useState('7');
  const [activateNow, setActivateNow] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || busy) return;
    setErrMsg(null);
    setOkMsg(null);

    const mrp = Number(mrpInr);
    const price = Number(priceInr);
    if (!Number.isFinite(mrp) || mrp <= 0) return setErrMsg('Enter a valid MRP.');
    if (!Number.isFinite(price) || price <= 0 || price > mrp) {
      return setErrMsg('Selling price must be positive and cannot exceed MRP.');
    }

    setBusy(true);
    try {
      const res = await apiClient.post<{ success: boolean; data: { _id?: string; id?: string } }>(
        '/seller/listings',
        {
          productId,
          variantId: variantId || undefined,
          sellingPricePaise: Math.round(price * 100),
          mrpPaise: Math.round(mrp * 100),
          initialStock: Math.max(0, Math.floor(Number(initialStock || 0))),
          safetyStock: Math.max(0, Math.floor(Number(safetyStock || 5))),
          returnWindowDays: Math.max(0, Math.min(60, Math.floor(Number(returnWindowDays || 7)))),
        },
        accessToken,
      );
      const listingId = res.data?.id ?? res.data?._id;
      if (activateNow && listingId) {
        await apiClient.post(`/seller/listings/${listingId}/activate`, {}, accessToken);
      }
      await qc.invalidateQueries({ queryKey: ['seller', 'product-workspace', productId] });
      await qc.invalidateQueries({ queryKey: ['seller', 'products'] });
      await qc.invalidateQueries({ queryKey: ['seller', 'listings'] });
      await qc.invalidateQueries({ queryKey: ['seller', 'inventory'] });
      setOkMsg(
        activateNow
          ? 'Listing and inventory created and activated. Product is now ready for buyers.'
          : 'Listing and inventory created as DRAFT. Activate when ready.',
      );
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to create listing.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className={compact ? 'border-indigo-200 bg-indigo-50/40 space-y-4' : 'border-amber-300 bg-amber-50/60 space-y-4'}>
      <div>
        <Badge tone={compact ? 'info' : 'warning'}>{compact ? 'Set Up Offer' : 'Listing Not Configured'}</Badge>
        <h2 className="mt-2 text-lg font-semibold text-slate-900">
          {compact
            ? 'Configure pricing and inventory for an approved variant.'
            : 'Your product is approved. Configure pricing and inventory to start selling.'}
        </h2>
        <p className="text-xs text-slate-600">
          SKU will be assigned automatically when saved. Existing listings and SKUs remain untouched.
        </p>
      </div>
      {errMsg ? <ErrorMessage message={errMsg} /> : null}
      {okMsg ? <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">{okMsg}</p> : null}
      <form onSubmit={handleCreate} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1">
            <span className="block text-sm font-medium text-slate-700">Seller SKU</span>
            <div className="flex h-10 items-center rounded-lg border border-dashed border-slate-300 bg-white px-3 text-xs text-slate-500">
              SKU will be assigned automatically.
            </div>
          </div>
          <Input label="MRP (₹)" type="number" min="0" value={mrpInr} onChange={(e) => setMrpInr(e.target.value)} required />
          <Input
            label={`Selling Price (₹)${discountPct(priceInr, mrpInr) > 0 ? ` — ${discountPct(priceInr, mrpInr)}% off` : ''}`}
            type="number"
            min="0"
            value={priceInr}
            onChange={(e) => setPriceInr(e.target.value)}
            required
          />
          <Input label="Initial Stock" type="number" min="0" value={initialStock} onChange={(e) => setInitialStock(e.target.value)} />
          <Input label="Low-Stock Threshold" type="number" min="0" value={safetyStock} onChange={(e) => setSafetyStock(e.target.value)} />
          <Input label="Return Window (Days)" type="number" min="0" max="60" value={returnWindowDays} onChange={(e) => setReturnWindowDays(e.target.value)} />
          {variants.length > 0 ? (
            <div>
              <label htmlFor="cfgVar" className="mb-1 block text-sm font-medium text-slate-700">Variant</label>
              <select id="cfgVar" value={variantId} onChange={(e) => setVariantId(e.target.value)} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">
                {variants.map((v) => (
                  <option key={v._id} value={v._id}>
                    {[v.colour, v.size, v.weightOrVolume].filter(Boolean).join(' / ') || v.variantCode}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-800">
          <input type="checkbox" checked={activateNow} onChange={(e) => setActivateNow(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
          <span>Activate listing immediately so buyers can purchase</span>
        </label>
        <div className="flex justify-end">
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving...' : 'Save Selling Details'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function ApprovedCommercialCard({
  productId,
  listings,
  inventory,
  variants,
}: {
  productId: string;
  listings: WorkspacePayload['listings'];
  inventory: WorkspacePayload['inventory'];
  variants: WorkspacePayload['variants'];
}) {
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const [msg, setMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [editingListingId, setEditingListingId] = useState<string | null>(null);
  const [priceInr, setPriceInr] = useState('');
  const [mrpInr, setMrpInr] = useState('');
  const [returnDays, setReturnDays] = useState('7');
  const [adjReason, setAdjReason] = useState('Direct stock adjustment');
  const [customDelta, setCustomDelta] = useState('');
  const [editSafety, setEditSafety] = useState('5');

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['seller', 'product-workspace', productId] });
    void qc.invalidateQueries({ queryKey: ['seller', 'products'] });
    void qc.invalidateQueries({ queryKey: ['seller', 'listings'] });
    void qc.invalidateQueries({ queryKey: ['seller', 'inventory'] });
  };

  const savePrice = useMutation({
    mutationFn: (id: string) =>
      apiClient.patch(
        `/seller/listings/${id}`,
        {
          sellingPricePaise: Math.round(Number(priceInr) * 100),
          mrpPaise: Math.round(Number(mrpInr) * 100),
          returnWindowDays: Math.max(0, Math.min(60, Math.floor(Number(returnDays || 7)))),
        },
        accessToken ?? undefined,
      ),
    onSuccess: () => {
      setEditingListingId(null);
      setErrMsg(null);
      setMsg('Pricing and return window updated directly.');
      invalidate();
    },
    onError: (e) => setErrMsg(e instanceof Error ? e.message : 'Unable to update pricing.'),
  });

  const toggleStatus = useMutation({
    mutationFn: ({ id, op }: { id: string; op: 'activate' | 'deactivate' }) =>
      apiClient.post(`/seller/listings/${id}/${op}`, {}, accessToken ?? undefined),
    onSuccess: () => {
      setErrMsg(null);
      setMsg('Listing status updated.');
      invalidate();
    },
    onError: (e) => setErrMsg(e instanceof Error ? e.message : 'Unable to change listing status.'),
  });

  const saveSafety = useMutation({
    mutationFn: ({ invId, safety }: { invId: string; safety: number }) =>
      apiClient.patch(`/seller/inventory/${invId}/settings`, { safetyStock: Math.max(0, Math.floor(safety)) }, accessToken ?? undefined),
    onSuccess: () => {
      setErrMsg(null);
      setMsg('Low-stock threshold updated.');
      invalidate();
    },
    onError: (e) => setErrMsg(e instanceof Error ? e.message : 'Unable to update threshold.'),
  });

  const adjustStock = useMutation({
    mutationFn: ({ invId, delta }: { invId: string; delta: number }) =>
      apiClient.post(
        `/seller/inventory/${invId}/adjust`,
        { delta, reason: adjReason.trim() || 'Direct stock adjustment' },
        accessToken ?? undefined,
      ),
    onSuccess: () => {
      setErrMsg(null);
      setMsg('Stock adjusted and recorded in inventory history.');
      invalidate();
    },
    onError: (e) => setErrMsg(e instanceof Error ? e.message : 'Unable to adjust stock.'),
  });

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Direct Commercial Management</h2>
          <p className="text-xs text-slate-600">
            Update pricing, return window, stock, and listing status directly here — no reapproval needed.
          </p>
        </div>
        <Input
          label="Stock Adjustment Reason"
          value={adjReason}
          onChange={(e) => setAdjReason(e.target.value)}
        />
      </div>
      {errMsg ? <ErrorMessage message={errMsg} /> : null}
      {msg ? <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">{msg}</p> : null}
      <div className="space-y-3">
        {listings.map((l) => {
          const inv = inventory.find((i) => i.listingId === l._id);
          const v = l.variantId ? variants.find((x) => x._id === l.variantId) : null;
          const vLabel = v
            ? [v.colour, v.size, v.weightOrVolume].filter(Boolean).join(' / ') || v.variantCode
            : 'Simple Product Offer';
          const isEditing = editingListingId === l._id;
          return (
            <div key={l._id} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{vLabel}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <CopyableReference label="SKU" value={l.sellerSku} />
                    <span className="text-xs text-slate-600">Return: {l.returnWindowDays} days</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={statusBadgeTone(l.listingStatus)}>{l.listingStatus}</Badge>
                  {l.listingStatus === 'ACTIVE' ? (
                    <Button size="sm" variant="outline" onClick={() => toggleStatus.mutate({ id: l._id, op: 'deactivate' })}>
                      Deactivate
                    </Button>
                  ) : (
                    <Button size="sm" onClick={() => toggleStatus.mutate({ id: l._id, op: 'activate' })}>
                      Activate
                    </Button>
                  )}
                </div>
              </div>

              {isEditing ? (
                <div className="grid gap-3 sm:grid-cols-4">
                  <Input label="MRP (₹)" type="number" min="0" value={mrpInr} onChange={(e) => setMrpInr(e.target.value)} />
                  <Input label="Selling Price (₹)" type="number" min="0" value={priceInr} onChange={(e) => setPriceInr(e.target.value)} />
                  <Input label="Return Days" type="number" min="0" max="60" value={returnDays} onChange={(e) => setReturnDays(e.target.value)} />
                  <div className="flex items-end gap-2">
                    <Button size="sm" disabled={savePrice.isPending} onClick={() => savePrice.mutate(l._id)}>Save</Button>
                    <Button size="sm" variant="outline" onClick={() => setEditingListingId(null)}>Cancel</Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                  <div>
                    <span className="font-bold text-slate-900">{formatPaiseToInr(l.sellingPricePaise)}</span>
                    <span className="ml-2 text-xs text-slate-500 line-through">{formatPaiseToInr(l.mrpPaise)}</span>
                    <Button
                      size="sm"
                      variant="outline"
                      className="ml-3"
                      onClick={() => {
                        setEditingListingId(l._id);
                        setPriceInr(String(l.sellingPricePaise / 100));
                        setMrpInr(String(l.mrpPaise / 100));
                        setReturnDays(String(l.returnWindowDays ?? 7));
                      }}
                    >
                      Edit Price
                    </Button>
                  </div>
                  {inv ? (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span>Avail: <strong>{inv.availableQuantity}</strong> · Rsv: <strong>{inv.reservedQuantity}</strong> · Low: <strong>{inv.safetyStock}</strong></span>
                      <Button size="sm" variant="outline" onClick={() => adjustStock.mutate({ invId: inv._id, delta: 1 })}>+1</Button>
                      <Button size="sm" variant="outline" onClick={() => adjustStock.mutate({ invId: inv._id, delta: 10 })}>+10</Button>
                      <Button size="sm" variant="outline" disabled={inv.availableQuantity < 1} onClick={() => adjustStock.mutate({ invId: inv._id, delta: -1 })}>−1</Button>
                      <input
                        type="number"
                        placeholder="±qty"
                        value={customDelta}
                        onChange={(e) => setCustomDelta(e.target.value)}
                        className="w-16 rounded border border-slate-300 px-1.5 py-1 text-xs"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!customDelta || Number(customDelta) === 0}
                        onClick={() => {
                          const d = Math.trunc(Number(customDelta));
                          if (d !== 0) {
                            adjustStock.mutate({ invId: inv._id, delta: d });
                            setCustomDelta('');
                          }
                        }}
                      >
                        Apply
                      </Button>
                      <input
                        type="number"
                        min="0"
                        placeholder="Low"
                        defaultValue={inv.safetyStock}
                        onChange={(e) => setEditSafety(e.target.value)}
                        className="w-14 rounded border border-slate-300 px-1.5 py-1 text-xs"
                        aria-label="Low-stock threshold"
                      />
                      <Button size="sm" variant="outline" onClick={() => saveSafety.mutate({ invId: inv._id, safety: Number(editSafety) })}>
                        Set Low
                      </Button>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {(() => {
        const configuredVariantIds = new Set(listings.map((l) => l.variantId).filter((v): v is string => Boolean(v)));
        const unconfiguredVariants = variants.filter((v) => v.isActive !== false && !configuredVariantIds.has(v._id));
        if (unconfiguredVariants.length === 0) return null;
        return (
          <div className="space-y-3 border-t border-slate-200 pt-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Unconfigured Approved Variants ({unconfiguredVariants.length})</h3>
              <p className="text-xs text-slate-600">
                Set up pricing and stock for newly approved variants. SKUs are assigned automatically.
              </p>
            </div>
            <ConfigureListingCard
              productId={productId}
              variants={unconfiguredVariants}
              compact
            />
          </div>
        );
      })()}
    </Card>
  );
}

function RevisionRequestCard({
  product,
  variants,
  revisions,
  categories,
  brands,
}: {
  product: SellerProductRecord;
  variants: WorkspacePayload['variants'];
  revisions: WorkspacePayload['revisions'];
  categories: Array<{ id?: string; _id?: string; name: string }>;
  brands: Array<{ id?: string; _id?: string; name: string }>;
}) {
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const pid = productIdOf(product);
  const initialAttrs = product.attributes ?? {};
  const [nextName, setNextName] = useState(product.name);
  const [nextShortDesc, setNextShortDesc] = useState(product.shortDescription ?? '');
  const [nextDesc, setNextDesc] = useState(product.description ?? '');
  const [nextCategoryId, setNextCategoryId] = useState(product.categoryId ?? '');
  const [nextBrandId, setNextBrandId] = useState(product.brandId ?? '');
  const [nextWarranty, setNextWarranty] = useState(initialAttrs.warranty !== undefined ? String(initialAttrs.warranty) : '');
  const [nextSpecsText, setNextSpecsText] = useState(
    Object.entries(initialAttrs).filter(([k]) => k !== 'warranty').map(([k, v]) => `${k}: ${String(v)}`).join('\n'),
  );
  const [nextSeoTitle, setNextSeoTitle] = useState(product.seoTitle ?? '');
  const [nextSeoDesc, setNextSeoDesc] = useState(product.seoDescription ?? '');
  const [nextImages, setNextImages] = useState<ManagedProductImage[]>(() =>
    (product.imageAssetIds ?? []).map((assetId, idx) => ({
      key: `rev-existing-${assetId}-${idx}`,
      assetId,
      filename: `Product image ${idx + 1}`,
      status: 'ready',
    })),
  );
  const initialRevVariants = variants.map((v) => ({
    variantId: v._id,
    variantCode: v.variantCode,
    colour: v.colour ?? '',
    size: v.size ?? '',
    weightOrVolume: v.weightOrVolume ?? '',
    imageAssetIds: v.imageAssetIds ?? [],
    isActive: v.isActive !== false,
    isNew: false,
  }));
  const [revVariants, setRevVariants] = useState(initialRevVariants);
  const [expandedVarCode, setExpandedVarCode] = useState<string | null>(null);
  const [newColour, setNewColour] = useState('');
  const [newSize, setNewSize] = useState('');
  const [newWeight, setNewWeight] = useState('');
  const [genColours, setGenColours] = useState('');
  const [genSizes, setGenSizes] = useState('');
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const generateRevCombinations = () => {
    const colours = Array.from(new Set(genColours.split(',').map((s) => s.trim()).filter(Boolean)));
    const sizes = Array.from(new Set(genSizes.split(',').map((s) => s.trim()).filter(Boolean)));
    if (colours.length === 0 && sizes.length === 0) {
      setErrMsg('Enter comma-separated colours and/or sizes to generate combinations.');
      return;
    }
    const cList = colours.length ? colours : [''];
    const sList = sizes.length ? sizes : [''];
    const existingCodes = new Set(revVariants.map((v) => v.variantCode.toUpperCase()));
    const added: typeof revVariants = [];
    for (const c of cList) {
      for (const s of sList) {
        const parts = [c, s].filter(Boolean);
        const code = parts.map((p) => p.toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 6) || 'VAR').join('-');
        if (!code || existingCodes.has(code)) continue;
        if (revVariants.length + added.length >= 50) {
          setErrMsg('Maximum 50 variants allowed per product.');
          break;
        }
        existingCodes.add(code);
        added.push({ variantId: '', variantCode: code, colour: c, size: s, weightOrVolume: '', imageAssetIds: [], isActive: true, isNew: true });
      }
    }
    if (added.length === 0) {
      setErrMsg('All generated combinations already exist.');
      return;
    }
    setErrMsg(null);
    setRevVariants((prev) => [...prev, ...added]);
    setGenColours('');
    setGenSizes('');
  };

  const addProposedVariant = () => {
    const parts = [newColour.trim(), newSize.trim(), newWeight.trim()].filter(Boolean);
    if (parts.length === 0) {
      setErrMsg('Enter at least one attribute (colour, size, or weight/volume) for the new variant.');
      return;
    }
    const code = parts
      .map((p) => p.toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 6) || 'VAR')
      .join('-');
    if (revVariants.some((v) => v.variantCode.toUpperCase() === code)) {
      setErrMsg(`Variant "${code}" already exists in the list.`);
      return;
    }
    setErrMsg(null);
    setRevVariants((prev) => [
      ...prev,
      { variantId: '', variantCode: code, colour: newColour.trim(), size: newSize.trim(), weightOrVolume: newWeight.trim(), imageAssetIds: [], isActive: true, isNew: true },
    ]);
    setNewColour('');
    setNewSize('');
    setNewWeight('');
  };

  const submitRev = useMutation({
    mutationFn: async () => {
      if (reason.trim().length < 3) {
        throw new Error('Enter a meaningful revision reason (at least 3 characters).');
      }
      if (nextImages.some((i) => i.status === 'uploading')) {
        throw new Error('Wait for image uploads to finish before submitting the revision.');
      }
      if (nextImages.some((i) => i.status === 'failed')) {
        throw new Error('Remove or retry failed images before submitting the revision.');
      }
      const nextAttrs: Record<string, string> = {};
      if (nextWarranty.trim()) nextAttrs.warranty = nextWarranty.trim();
      for (const line of nextSpecsText.split('\n')) {
        const idx = line.indexOf(':');
        if (idx > 0) {
          const k = line.slice(0, idx).trim();
          const v = line.slice(idx + 1).trim();
          if (k && v) nextAttrs[k] = v;
        }
      }
      const readyImgIds = Array.from(
        new Set(nextImages.filter((i) => i.status === 'ready' && i.assetId).map((i) => i.assetId!)),
      );
      const prevImgIds = product.imageAssetIds ?? [];
      const imgsChanged = JSON.stringify(readyImgIds) !== JSON.stringify(prevImgIds);
      const variantsChanged =
        JSON.stringify(revVariants.map(({ variantCode, colour, size, weightOrVolume, imageAssetIds, isActive }) => ({ variantCode, colour, size, weightOrVolume, imageAssetIds, isActive }))) !==
        JSON.stringify(initialRevVariants.map(({ variantCode, colour, size, weightOrVolume, imageAssetIds, isActive }) => ({ variantCode, colour, size, weightOrVolume, imageAssetIds, isActive })));

      return apiClient.post(
        `/seller/products/${pid}/revisions`,
        {
          ...(nextName.trim() !== product.name ? { name: nextName.trim() } : {}),
          ...(nextShortDesc.trim() !== (product.shortDescription ?? '') ? { shortDescription: nextShortDesc.trim() } : {}),
          ...(nextDesc.trim() !== (product.description ?? '') ? { description: nextDesc.trim() } : {}),
          ...(nextCategoryId && nextCategoryId !== product.categoryId ? { categoryId: nextCategoryId } : {}),
          ...(nextBrandId !== (product.brandId ?? '') ? { brandId: nextBrandId || null } : {}),
          ...(nextSeoTitle.trim() !== (product.seoTitle ?? '') ? { seoTitle: nextSeoTitle.trim() } : {}),
          ...(nextSeoDesc.trim() !== (product.seoDescription ?? '') ? { seoDescription: nextSeoDesc.trim() } : {}),
          ...(JSON.stringify(nextAttrs) !== JSON.stringify(initialAttrs) ? { attributes: nextAttrs } : {}),
          ...(imgsChanged ? { imageAssetIds: readyImgIds } : {}),
          ...(variantsChanged
            ? {
                variants: revVariants.map((v) => ({
                  ...(v.variantId ? { variantId: v.variantId } : {}),
                  variantCode: v.variantCode,
                  ...(v.colour ? { colour: v.colour } : {}),
                  ...(v.size ? { size: v.size } : {}),
                  ...(v.weightOrVolume ? { weightOrVolume: v.weightOrVolume } : {}),
                  imageAssetIds: v.imageAssetIds,
                  isActive: v.isActive,
                })),
              }
            : {}),
          reason: reason.trim(),
        },
        accessToken ?? undefined,
      );
    },
    onSuccess: () => {
      setErrMsg(null);
      setMsg('Revision request submitted for administrator review. Live product stays unchanged until approved.');
      setReason('');
      void qc.invalidateQueries({ queryKey: ['seller', 'product-workspace', pid] });
    },
    onError: (e) => {
      setMsg(null);
      setErrMsg(e instanceof Error ? e.message : 'Unable to submit revision request.');
    },
  });

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Request Catalogue Revision</h2>
        <p className="text-xs text-slate-600">
          Propose updates to name, descriptions, category, brand, warranty, specifications, images, or SEO. Live listings remain unchanged until admin approval.
        </p>
      </div>
      {errMsg ? <ErrorMessage message={errMsg} /> : null}
      {msg ? <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">{msg}</p> : null}
      <Input label="Proposed Product Name" value={nextName} onChange={(e) => setNextName(e.target.value)} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="revCat" className="mb-1 block text-sm font-medium text-slate-700">Category</label>
          <select id="revCat" value={nextCategoryId} onChange={(e) => setNextCategoryId(e.target.value)} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">
            {categories.map((c) => {
              const cid = c.id ?? c._id ?? '';
              return <option key={cid} value={cid}>{c.name}</option>;
            })}
          </select>
        </div>
        <div>
          <label htmlFor="revBrand" className="mb-1 block text-sm font-medium text-slate-700">Brand</label>
          <select id="revBrand" value={nextBrandId} onChange={(e) => setNextBrandId(e.target.value)} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">
            <option value="">Unbranded / No brand</option>
            {brands.map((b) => {
              const bid = b.id ?? b._id ?? '';
              return <option key={bid} value={bid}>{b.name}</option>;
            })}
          </select>
        </div>
      </div>
      <Input label="Short Description" value={nextShortDesc} onChange={(e) => setNextShortDesc(e.target.value)} />
      <div>
        <label htmlFor="revDesc" className="mb-1 block text-sm font-medium text-slate-700">Proposed Full Description</label>
        <textarea id="revDesc" rows={3} value={nextDesc} onChange={(e) => setNextDesc(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Warranty" value={nextWarranty} onChange={(e) => setNextWarranty(e.target.value)} />
        <div>
          <label htmlFor="revSpecs" className="mb-1 block text-sm font-medium text-slate-700">Specifications (Key: Value per line)</label>
          <textarea id="revSpecs" rows={3} value={nextSpecsText} onChange={(e) => setNextSpecsText(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>
      </div>
      <ProductImageManager accessToken={accessToken} value={nextImages} disabled={submitRev.isPending} onChange={setNextImages} />
      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Proposed Variants</h3>
          <p className="text-xs text-slate-600">
            Add new colour/size/weight variants or deactivate obsolete ones. Existing SKUs, orders, and reservations stay protected.
          </p>
        </div>
        {revVariants.length > 0 ? (
          <div className="space-y-2">
            {revVariants.map((rv, idx) => {
              const isExpanded = expandedVarCode === rv.variantCode;
              const varManagedImgs: ManagedProductImage[] = rv.imageAssetIds.map((assetId, i) => ({
                key: `var-${rv.variantCode}-${assetId}-${i}`,
                assetId,
                filename: `${rv.variantCode} image ${i + 1}`,
                status: 'ready',
              }));
              return (
                <div key={rv.variantCode} className="space-y-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-slate-800">{rv.variantCode}</span>
                      <span className="text-slate-600">{[rv.colour, rv.size, rv.weightOrVolume].filter(Boolean).join(' / ') || 'Default'}</span>
                      <span className="text-[11px] text-slate-500">({rv.imageAssetIds.length}/5 imgs)</span>
                      {rv.isNew ? <Badge tone="info">NEW</Badge> : null}
                      {!rv.isActive ? <Badge tone="warning">DEACTIVATE</Badge> : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => setExpandedVarCode(isExpanded ? null : rv.variantCode)}>
                        {isExpanded ? 'Hide Images' : 'Images'}
                      </Button>
                      {rv.colour && rv.imageAssetIds.length > 0 ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setRevVariants((prev) =>
                              prev.map((x) =>
                                x.colour.toLowerCase() === rv.colour.toLowerCase() ? { ...x, imageAssetIds: [...rv.imageAssetIds] } : x,
                              ),
                            )
                          }
                        >
                          Apply to all {rv.colour}
                        </Button>
                      ) : null}
                      {rv.isNew ? (
                        <Button size="sm" variant="outline" onClick={() => setRevVariants((prev) => prev.filter((_, i) => i !== idx))}>
                          Remove
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setRevVariants((prev) => prev.map((x, i) => (i === idx ? { ...x, isActive: !x.isActive } : x)))}
                        >
                          {rv.isActive ? 'Deactivate' : 'Keep Active'}
                        </Button>
                      )}
                    </div>
                  </div>
                  {isExpanded ? (
                    <div className="border-t border-slate-100 pt-2">
                      <ProductImageManager
                        accessToken={accessToken}
                        value={varManagedImgs}
                        disabled={submitRev.isPending}
                        onChange={(next) => {
                          const ready = Array.from(new Set(next.filter((x) => x.status === 'ready' && x.assetId).map((x) => x.assetId!)));
                          setRevVariants((prev) => prev.map((x, i) => (i === idx ? { ...x, imageAssetIds: ready } : x)));
                        }}
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-500">No variants configured yet. Generate combinations or add one below.</p>
        )}
        <div className="grid gap-2 rounded-lg border border-dashed border-slate-300 bg-white p-3 sm:grid-cols-[1fr_1fr_auto]">
          <Input placeholder="Colours (e.g. Black, Blue, White)" value={genColours} onChange={(e) => setGenColours(e.target.value)} />
          <Input placeholder="Sizes (e.g. S, M, L)" value={genSizes} onChange={(e) => setGenSizes(e.target.value)} />
          <Button type="button" onClick={generateRevCombinations}>Generate Combos</Button>
        </div>
        <div className="grid gap-2 sm:grid-cols-4">
          <Input placeholder="Colour (e.g. Blue)" value={newColour} onChange={(e) => setNewColour(e.target.value)} />
          <Input placeholder="Size (e.g. M)" value={newSize} onChange={(e) => setNewSize(e.target.value)} />
          <Input placeholder="Weight/Vol (e.g. 500ml)" value={newWeight} onChange={(e) => setNewWeight(e.target.value)} />
          <Button type="button" variant="outline" onClick={addProposedVariant}>Add Single</Button>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="SEO Title" value={nextSeoTitle} onChange={(e) => setNextSeoTitle(e.target.value)} />
        <Input label="SEO Description" value={nextSeoDesc} onChange={(e) => setNextSeoDesc(e.target.value)} />
      </div>
      <Input label="Reason for Revision (required)" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain what changed and why" required />
      <div className="flex justify-end">
        <Button disabled={submitRev.isPending} onClick={() => submitRev.mutate()}>
          {submitRev.isPending ? 'Submitting...' : 'Submit Revision Request'}
        </Button>
      </div>

      {revisions.length > 0 ? (
        <div className="space-y-2 border-t border-slate-200 pt-3">
          <p className="text-xs font-semibold uppercase text-slate-500">Revision History</p>
          {revisions.map((r) => (
            <div key={r._id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
              <div>
                <Badge tone={statusBadgeTone(r.status)}>{r.status}</Badge>
                {r.reason ? <span className="ml-2 text-slate-700">{r.reason}</span> : null}
                {r.status === 'REJECTED' ? (
                  <p className="mt-0.5 text-rose-700">Reason: {formatRejectionReason(r.rejectionReason)}</p>
                ) : null}
              </div>
              <span className="text-slate-500">{r.createdAt ? new Date(r.createdAt).toLocaleDateString() : ''}</span>
            </div>
          ))}
        </div>
      ) : null}
    </Card>
  );
}

interface EnrichedListing {
  id: string;
  productId: string;
  productName: string;
  primaryImageId?: string | null;
  productApprovalStatus: string;
  variantLabel?: string | null;
  sellerSku: string;
  sellingPricePaise: number;
  mrpPaise: number;
  listingStatus: string;
  availableQuantity: number;
  reservedQuantity: number;
}

export function SellerListingsPage() {
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editMrp, setEditMrp] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['seller', 'listings'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiClient.get<{ success: boolean; data: EnrichedListing[] }>('/seller/listings', accessToken ?? undefined),
  });

  const updatePrice = useMutation({
    mutationFn: ({ id, sellingPricePaise, mrpPaise }: { id: string; sellingPricePaise: number; mrpPaise: number }) =>
      apiClient.patch(`/seller/listings/${id}`, { sellingPricePaise, mrpPaise }, accessToken ?? undefined),
    onSuccess: () => {
      setEditingId(null);
      setErrMsg(null);
      setMsg('Listing pricing updated.');
      void qc.invalidateQueries({ queryKey: ['seller', 'listings'] });
    },
    onError: (e) => setErrMsg(e instanceof Error ? e.message : 'Unable to update price.'),
  });

  const toggle = useMutation({
    mutationFn: ({ id, op }: { id: string; op: 'activate' | 'deactivate' }) =>
      apiClient.post(`/seller/listings/${id}/${op}`, {}, accessToken ?? undefined),
    onSuccess: () => {
      setErrMsg(null);
      void qc.invalidateQueries({ queryKey: ['seller', 'listings'] });
    },
    onError: (e) => setErrMsg(e instanceof Error ? e.message : 'Unable to update listing status.'),
  });

  const listings = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Seller Listings &amp; Pricing</h1>
          <p className="text-sm text-slate-600">Manage your offers, SKUs, prices, and activation status without raw database IDs.</p>
        </div>
        <Link to="/products/new"><Button>Add Product / Sell Existing</Button></Link>
      </div>

      {errMsg ? <ErrorMessage message={errMsg} /> : null}
      {msg ? <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">{msg}</p> : null}

      {isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : listings.length === 0 ? (
        <EmptyState
          title="No listings yet"
          description="Use Add Product to create a new item or sell an existing approved catalogue product."
          action={<Link to="/products/new"><Button>Add Product</Button></Link>}
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Product / Variant</th>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Price / MRP</th>
                <th className="px-4 py-3">Stock</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Listing</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {listings.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{l.productName}</p>
                    {l.variantLabel ? <p className="text-xs text-slate-500">{l.variantLabel}</p> : null}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700"><CopyableReference value={l.sellerSku} /></td>
                  <td className="px-4 py-3">
                    {editingId === l.id ? (
                      <div className="flex items-center gap-1.5">
                        <input type="number" min="0" value={editPrice} onChange={(e) => setEditPrice(e.target.value)} className="w-20 rounded border border-slate-300 px-2 py-1 text-xs" placeholder="Price" />
                        <input type="number" min="0" value={editMrp} onChange={(e) => setEditMrp(e.target.value)} className="w-20 rounded border border-slate-300 px-2 py-1 text-xs" placeholder="MRP" />
                        <Button
                          size="sm"
                          onClick={() =>
                            updatePrice.mutate({
                              id: l.id,
                              sellingPricePaise: Math.round(Number(editPrice) * 100),
                              mrpPaise: Math.round(Number(editMrp) * 100),
                            })
                          }
                        >
                          Save
                        </Button>
                      </div>
                    ) : (
                      <div>
                        <span className="font-semibold text-slate-900">{formatPaiseToInr(l.sellingPricePaise)}</span>
                        <span className="ml-1.5 text-xs text-slate-500 line-through">{formatPaiseToInr(l.mrpPaise)}</span>
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <span className="font-semibold text-slate-900">{l.availableQuantity}</span>
                    {l.reservedQuantity > 0 ? <span className="ml-1 text-slate-500">({l.reservedQuantity} rsv)</span> : null}
                  </td>
                  <td className="px-4 py-3"><Badge tone={statusBadgeTone(l.productApprovalStatus)}>{l.productApprovalStatus}</Badge></td>
                  <td className="px-4 py-3"><Badge tone={l.listingStatus === 'ACTIVE' ? 'success' : 'warning'}>{l.listingStatus}</Badge></td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingId(l.id);
                          setEditPrice(String(l.sellingPricePaise / 100));
                          setEditMrp(String(l.mrpPaise / 100));
                        }}
                      >
                        Price
                      </Button>
                      {l.listingStatus === 'ACTIVE' ? (
                        <Button size="sm" variant="outline" onClick={() => toggle.mutate({ id: l.id, op: 'deactivate' })}>Deactivate</Button>
                      ) : (
                        <Button
                          size="sm"
                          disabled={l.productApprovalStatus !== 'APPROVED'}
                          onClick={() => toggle.mutate({ id: l.id, op: 'activate' })}
                        >
                          Activate
                        </Button>
                      )}
                    </div>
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

interface EnrichedInventory {
  id: string;
  productReferenceCode?: string | null;
  productName: string;
  variantLabel?: string | null;
  sellerSku: string;
  listingStatus: string;
  availableQuantity: number;
  reservedQuantity: number;
  onHandQuantity: number;
  safetyStock: number;
}

interface InventoryMovementRow {
  _id: string;
  movementType: string;
  quantity: number;
  previousQuantity: number;
  newQuantity: number;
  reason?: string;
  createdAt: string;
}

export function SellerInventoryPage() {
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const [reason, setReason] = useState('Manual stock adjustment');
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<'ALL' | 'LOW' | 'OOS' | 'IN'>('ALL');
  const [customDelta, setCustomDelta] = useState<Record<string, string>>({});
  const [thresholdDraft, setThresholdDraft] = useState<Record<string, string>>({});
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['seller', 'inventory'],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: EnrichedInventory[] }>('/seller/inventory', accessToken ?? undefined),
  });

  const historyQuery = useQuery({
    queryKey: ['seller', 'inventory-history', historyId],
    enabled: Boolean(accessToken && historyId),
    queryFn: () => apiClient.get<{ success: boolean; data: InventoryMovementRow[] }>(`/seller/inventory/${historyId}/history`, accessToken ?? undefined),
  });

  const adjust = useMutation({
    mutationFn: ({ id, delta }: { id: string; delta: number }) =>
      apiClient.post(`/seller/inventory/${id}/adjust`, { delta, reason: reason.trim() || 'Manual stock adjustment' }, accessToken ?? undefined),
    onSuccess: (_res, vars) => {
      setErrMsg(null);
      setOkMsg('Stock updated and movement recorded.');
      void qc.invalidateQueries({ queryKey: ['seller', 'inventory'] });
      if (historyId === vars.id) {
        void qc.invalidateQueries({ queryKey: ['seller', 'inventory-history', vars.id] });
      }
    },
    onError: (e) => {
      setOkMsg(null);
      setErrMsg(e instanceof Error ? e.message : 'Unable to adjust stock.');
    },
  });

  const saveThreshold = useMutation({
    mutationFn: ({ id, safetyStock }: { id: string; safetyStock: number }) =>
      apiClient.patch(`/seller/inventory/${id}/settings`, { safetyStock }, accessToken ?? undefined),
    onSuccess: () => {
      setErrMsg(null);
      setOkMsg('Low-stock threshold updated.');
      void qc.invalidateQueries({ queryKey: ['seller', 'inventory'] });
    },
    onError: (e) => {
      setOkMsg(null);
      setErrMsg(e instanceof Error ? e.message : 'Unable to update threshold.');
    },
  });

  const rawItems = data?.data ?? [];
  const items = rawItems.filter((i) => {
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      i.productName.toLowerCase().includes(q) ||
      i.sellerSku.toLowerCase().includes(q) ||
      (i.productReferenceCode?.toLowerCase().includes(q) ?? false);
    if (!matchesQuery) return false;
    if (stockFilter === 'OOS') return i.availableQuantity === 0;
    if (stockFilter === 'LOW') return i.availableQuantity > 0 && i.availableQuantity <= i.safetyStock;
    if (stockFilter === 'IN') return i.availableQuantity > i.safetyStock;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Inventory Management</h1>
          <p className="text-sm text-slate-600">Available stock already excludes reserved units in active orders.</p>
        </div>
        <Input label="Adjustment Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Input
          placeholder="Search by name, SKU, or PRD ref..."
          aria-label="Search inventory"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
        <select
          aria-label="Filter inventory by availability"
          value={stockFilter}
          onChange={(e) => setStockFilter(e.target.value as 'ALL' | 'LOW' | 'OOS' | 'IN')}
          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
        >
          <option value="ALL">All Availability</option>
          <option value="LOW">Low Stock</option>
          <option value="OOS">Out of Stock</option>
          <option value="IN">In Stock</option>
        </select>
        {search || stockFilter !== 'ALL' ? (
          <Button size="sm" variant="outline" onClick={() => { setSearch(''); setStockFilter('ALL'); }}>Clear</Button>
        ) : null}
      </div>

      {errMsg ? <ErrorMessage message={errMsg} /> : null}
      {okMsg ? <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">{okMsg}</div> : null}

      {isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : items.length === 0 ? (
        <EmptyState
          title={rawItems.length === 0 ? 'No inventory records' : 'No matching inventory items'}
          description={rawItems.length === 0 ? 'Inventory records are created automatically when you add a product or listing.' : 'Try clearing your search or availability filter.'}
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Product / Variant</th>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">On Hand</th>
                <th className="px-4 py-3">Reserved</th>
                <th className="px-4 py-3">Available</th>
                <th className="px-4 py-3">Low Threshold</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Adjust / History</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((i) => {
                const isOos = i.availableQuantity === 0;
                const isLow = i.availableQuantity > 0 && i.availableQuantity <= i.safetyStock;
                const deltaVal = customDelta[i.id] ?? '';
                const thVal = thresholdDraft[i.id] ?? String(i.safetyStock);
                return (
                  <tr key={i.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{i.productName}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2">
                        {i.variantLabel ? <span className="text-xs text-slate-500">{i.variantLabel}</span> : null}
                        {i.productReferenceCode ? <CopyableReference label="Ref" value={i.productReferenceCode} /> : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700"><CopyableReference value={i.sellerSku} /></td>
                    <td className="px-4 py-3 text-slate-600">{i.onHandQuantity}</td>
                    <td className="px-4 py-3 text-slate-600">{i.reservedQuantity}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{i.availableQuantity}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="0"
                          inputMode="numeric"
                          aria-label={`Low-stock threshold for ${i.productName}`}
                          value={thVal}
                          onChange={(e) => setThresholdDraft((prev) => ({ ...prev, [i.id]: e.target.value }))}
                          className="h-8 w-14 rounded border border-slate-300 px-1.5 text-xs"
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={saveThreshold.isPending || thVal === '' || Number(thVal) < 0 || Number(thVal) === i.safetyStock}
                          onClick={() => saveThreshold.mutate({ id: i.id, safetyStock: Math.max(0, Math.trunc(Number(thVal))) })}
                        >
                          Save
                        </Button>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={isOos ? 'danger' : isLow ? 'warning' : 'success'}>
                        {isOos ? 'OUT_OF_STOCK' : isLow ? 'LOW_STOCK' : 'IN_STOCK'}
                      </Badge>
                    </td>
                    <td className="flex flex-wrap items-center justify-end gap-1.5 px-4 py-3">
                      <Button size="sm" variant="outline" disabled={adjust.isPending} onClick={() => adjust.mutate({ id: i.id, delta: 1 })}>+1</Button>
                      <Button size="sm" variant="outline" disabled={adjust.isPending} onClick={() => adjust.mutate({ id: i.id, delta: 10 })}>+10</Button>
                      <Button size="sm" variant="outline" disabled={adjust.isPending || i.availableQuantity < 1} onClick={() => adjust.mutate({ id: i.id, delta: -1 })}>−1</Button>
                      <input
                        type="number"
                        inputMode="numeric"
                        aria-label={`Custom quantity adjustment for ${i.productName}`}
                        placeholder="±qty"
                        value={deltaVal}
                        onChange={(e) => setCustomDelta((prev) => ({ ...prev, [i.id]: e.target.value }))}
                        className="h-8 w-16 rounded border border-slate-300 px-1.5 text-xs"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={adjust.isPending || !deltaVal || Number(deltaVal) === 0}
                        onClick={() => {
                          const d = Math.trunc(Number(deltaVal));
                          if (d !== 0) {
                            adjust.mutate({ id: i.id, delta: d });
                            setCustomDelta((prev) => ({ ...prev, [i.id]: '' }));
                          }
                        }}
                      >
                        Apply
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setHistoryId(historyId === i.id ? null : i.id)}
                      >
                        {historyId === i.id ? 'Hide History' : 'History'}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      {historyId ? (
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Inventory Movement History</h2>
            <Button size="sm" variant="outline" onClick={() => setHistoryId(null)}>Close</Button>
          </div>
          {historyQuery.isLoading ? (
            <p className="text-xs text-slate-500">Loading movement history...</p>
          ) : (historyQuery.data?.data ?? []).length === 0 ? (
            <p className="text-xs text-slate-500">No inventory movements recorded yet for this item.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Change</th>
                    <th className="px-3 py-2">Before → After</th>
                    <th className="px-3 py-2">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(historyQuery.data?.data ?? []).map((m) => (
                    <tr key={m._id}>
                      <td className="px-3 py-2 text-slate-500">{new Date(m.createdAt).toLocaleString()}</td>
                      <td className="px-3 py-2"><Badge tone={m.movementType.includes('ADD') ? 'success' : 'neutral'}>{m.movementType}</Badge></td>
                      <td className="px-3 py-2 font-semibold">{m.quantity}</td>
                      <td className="px-3 py-2 text-slate-700">{m.previousQuantity} → {m.newQuantity}</td>
                      <td className="px-3 py-2 text-slate-600">{m.reason ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : null}
    </div>
  );
}

export function SellerSectionPage({
  title,
  badge,
  description,
  emptyTitle,
  emptyDescription,
  actionTo,
  actionLabel,
}: {
  title: string;
  badge?: string;
  description: string;
  emptyTitle: string;
  emptyDescription: string;
  actionTo?: string;
  actionLabel?: string;
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
          <p className="text-sm text-slate-600">{description}</p>
        </div>
        {badge ? <Badge tone="info">{badge}</Badge> : null}
      </div>
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={actionTo && actionLabel ? <Link to={actionTo}><Button>{actionLabel}</Button></Link> : undefined}
      />
    </div>
  );
}
