import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge, Button, Card, EmptyState, ErrorMessage, Input, Skeleton } from '@marketplace/ui';
import { formatPaiseToInr } from '@marketplace/utilities';
import {
  MAX_PRODUCT_IMAGES,
  ProductImageManager,
  type ManagedProductImage,
} from '../components/ProductImageManager';
import { apiClient } from '../lib/api';
import { useSellerAuthStore } from '../stores/authStore';

interface SellerProductRecord {
  id?: string;
  _id?: string;
  name: string;
  description?: string;
  shortDescription?: string;
  slug: string;
  categoryId?: string;
  brandId?: string;
  approvalStatus: string;
  rejectionReason?: string;
  imageAssetIds?: string[];
  seoTitle?: string;
  seoDescription?: string;
}

function statusBadgeTone(status: string): 'success' | 'warning' | 'danger' | 'info' {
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

function productIdOf(p: { id?: string; _id?: string }): string {
  return p.id ?? p._id ?? '';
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
            Manage your draft, pending, approved, and rejected product submissions.
          </p>
        </div>
        <Link to="/products/new">
          <Button>Add Product</Button>
        </Link>
      </div>

      {actionError ? <ErrorMessage message={actionError} /> : null}

      <div className="flex flex-wrap items-center gap-2">
        <Input
          placeholder="Search products by name..."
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
        {(search || statusFilter) ? (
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
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Images</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {products.map((p) => {
                const pid = productIdOf(p);
                const imgCount = p.imageAssetIds?.length ?? 0;
                const canEdit = p.approvalStatus !== 'ARCHIVED';
                const canSubmit = p.approvalStatus === 'DRAFT' || p.approvalStatus === 'REJECTED';
                return (
                  <tr key={pid}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{p.name}</p>
                      {p.approvalStatus === 'REJECTED' && p.rejectionReason ? (
                        <p className="mt-0.5 text-xs text-rose-700">
                          Reason: {p.rejectionReason}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {imgCount} / {MAX_PRODUCT_IMAGES}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={statusBadgeTone(p.approvalStatus)}>{p.approvalStatus}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-2">
                        {canEdit ? (
                          <Link to={`/products/${pid}/edit`}>
                            <Button size="sm" variant="outline">
                              {p.approvalStatus === 'APPROVED' ? 'View' : 'Edit'}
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

interface ProductFormProps {
  mode: 'create' | 'edit';
  initialProduct?: SellerProductRecord;
}

function ProductForm({ mode, initialProduct }: ProductFormProps) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const accessToken = useSellerAuthStore((s) => s.accessToken);

  const [name, setName] = useState(initialProduct?.name ?? '');
  const [shortDescription, setShortDescription] = useState(initialProduct?.shortDescription ?? '');
  const [description, setDescription] = useState(initialProduct?.description ?? '');
  const [categoryId, setCategoryId] = useState(initialProduct?.categoryId ?? '');
  const [brandId, setBrandId] = useState(initialProduct?.brandId ?? '');
  const [seoTitle, setSeoTitle] = useState(initialProduct?.seoTitle ?? '');
  const [seoDescription, setSeoDescription] = useState(initialProduct?.seoDescription ?? '');
  const [images, setImages] = useState<ManagedProductImage[]>(() =>
    (initialProduct?.imageAssetIds ?? []).map((assetId, idx) => ({
      key: `existing-${assetId}-${idx}`,
      assetId,
      filename: `Product image ${idx + 1}`,
      status: 'ready',
    })),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);

  const isReadOnly =
    mode === 'edit' &&
    (initialProduct?.approvalStatus === 'APPROVED' ||
      initialProduct?.approvalStatus === 'ARCHIVED');

  useEffect(() => {
    if (!dirty || isReadOnly) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty, isReadOnly]);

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

  const categories = catData?.data ?? [];
  const brands = brandData?.data ?? [];

  const handleBack = () => {
    if (dirty && !isReadOnly) {
      const leave = window.confirm('You have unsaved changes. Leave without saving?');
      if (!leave) return;
    }
    navigate('/products');
  };

  const validateForm = (): boolean => {
    const nextFieldErrors: Record<string, string> = {};
    if (name.trim().length < 2) nextFieldErrors.name = 'Enter a product name (at least 2 characters).';
    if (description.trim().length < 10) {
      nextFieldErrors.description = 'Enter a description (at least 10 characters).';
    }
    if (!categoryId) nextFieldErrors.categoryId = 'Select a category.';

    const uploading = images.some((i) => i.status === 'uploading');
    const failed = images.some((i) => i.status === 'failed');
    if (uploading) {
      setError('Please wait for all image uploads to finish before saving.');
      setFieldErrors(nextFieldErrors);
      return false;
    }
    if (failed) {
      setError('One or more images failed to upload. Please retry or remove them before saving.');
      setFieldErrors(nextFieldErrors);
      return false;
    }
    if (images.length > MAX_PRODUCT_IMAGES) {
      setError(
        `A product can contain a maximum of ${MAX_PRODUCT_IMAGES} images. Please remove ${images.length - MAX_PRODUCT_IMAGES} image(s).`,
      );
      setFieldErrors(nextFieldErrors);
      return false;
    }

    setFieldErrors(nextFieldErrors);
    return Object.keys(nextFieldErrors).length === 0;
  };

  const saveProduct = async (submitNow: boolean) => {
    if (busy || isReadOnly) return;
    if (!accessToken) {
      setError('Please sign in first.');
      return;
    }
    setError(null);
    if (!validateForm()) return;

    const readyAssetIds = images
      .filter((img) => img.status === 'ready' && Boolean(img.assetId))
      .map((img) => img.assetId as string);

    const uniqueAssetIds = Array.from(new Set(readyAssetIds));
    if (uniqueAssetIds.length !== readyAssetIds.length) {
      setError('Duplicate product images detected. Please remove duplicate images before saving.');
      return;
    }

    setBusy(true);
    try {
      let targetId = initialProduct ? productIdOf(initialProduct) : '';
      if (mode === 'create') {
        const res = await apiClient.post<{ success: boolean; data: SellerProductRecord }>(
          '/seller/products',
          {
            name: name.trim(),
            shortDescription: shortDescription.trim() || undefined,
            description: description.trim(),
            categoryId,
            brandId: brandId || undefined,
            seoTitle: seoTitle.trim() || undefined,
            seoDescription: seoDescription.trim() || undefined,
            imageAssetIds: uniqueAssetIds,
          },
          accessToken,
        );
        targetId = res.data ? productIdOf(res.data) : '';
      } else {
        await apiClient.patch<{ success: boolean; data: SellerProductRecord }>(
          `/seller/products/${targetId}`,
          {
            name: name.trim(),
            shortDescription: shortDescription.trim() || undefined,
            description: description.trim(),
            categoryId,
            brandId: brandId || null,
            seoTitle: seoTitle.trim() || undefined,
            seoDescription: seoDescription.trim() || undefined,
            imageAssetIds: uniqueAssetIds,
          },
          accessToken,
        );
      }

      if (submitNow && targetId) {
        await apiClient.post(`/seller/products/${targetId}/submit`, {}, accessToken);
      }

      setDirty(false);
      await qc.invalidateQueries({ queryKey: ['seller', 'products'] });
      navigate('/products');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setBusy(false);
    }
  };

  const canSubmitForApproval =
    mode === 'create' ||
    initialProduct?.approvalStatus === 'DRAFT' ||
    initialProduct?.approvalStatus === 'REJECTED';

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">
              {mode === 'create'
                ? 'Add New Product'
                : isReadOnly
                  ? 'Product Details'
                  : 'Edit Product'}
            </h1>
            {initialProduct ? (
              <Badge tone={statusBadgeTone(initialProduct.approvalStatus)}>
                {initialProduct.approvalStatus}
              </Badge>
            ) : null}
          </div>
          <p className="text-sm text-slate-600">
            {isReadOnly
              ? 'Approved master products cannot be edited directly to protect storefront moderation.'
              : 'Products are saved as drafts and reviewed before appearing on Sk infinity.'}
          </p>
        </div>
        <Button type="button" variant="outline" onClick={handleBack}>
          Back
        </Button>
      </div>

      {initialProduct?.approvalStatus === 'REJECTED' && initialProduct.rejectionReason ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          <p className="font-semibold">Previous submission rejected</p>
          <p className="mt-0.5">{initialProduct.rejectionReason}</p>
        </div>
      ) : null}

      {error ? <ErrorMessage message={error} /> : null}

      <Card className="space-y-5">
        <div>
          <Input
            label="Product Name"
            value={name}
            disabled={isReadOnly}
            onChange={(e) => {
              setName(e.target.value);
              setDirty(true);
            }}
            placeholder="Example Wireless Earbuds"
            required
          />
          {fieldErrors.name ? (
            <p className="mt-1 text-xs text-rose-600">{fieldErrors.name}</p>
          ) : null}
        </div>

        <Input
          label="Short Description (optional)"
          value={shortDescription}
          disabled={isReadOnly}
          onChange={(e) => {
            setShortDescription(e.target.value);
            setDirty(true);
          }}
          placeholder="Concise summary shown in product listings"
        />

        <div>
          <label htmlFor="prodDesc" className="mb-1 block text-sm font-medium text-slate-700">
            Description
          </label>
          <textarea
            id="prodDesc"
            rows={4}
            disabled={isReadOnly}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setDirty(true);
            }}
            placeholder="Describe key features, material, and contents..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
          />
          {fieldErrors.description ? (
            <p className="mt-1 text-xs text-rose-600">{fieldErrors.description}</p>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="prodCat" className="mb-1 block text-sm font-medium text-slate-700">
              Category
            </label>
            <select
              id="prodCat"
              disabled={isReadOnly}
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setDirty(true);
              }}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm disabled:bg-slate-50"
            >
              <option value="">Select category...</option>
              {categories.map((c) => {
                const cid = c.id ?? c._id ?? '';
                return (
                  <option key={cid} value={cid}>
                    {c.name}
                  </option>
                );
              })}
            </select>
            {fieldErrors.categoryId ? (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.categoryId}</p>
            ) : null}
          </div>
          <div>
            <label htmlFor="prodBrand" className="mb-1 block text-sm font-medium text-slate-700">
              Brand (optional)
            </label>
            <select
              id="prodBrand"
              disabled={isReadOnly}
              value={brandId}
              onChange={(e) => {
                setBrandId(e.target.value);
                setDirty(true);
              }}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm disabled:bg-slate-50"
            >
              <option value="">No brand</option>
              {brands.map((b) => {
                const bid = b.id ?? b._id ?? '';
                return (
                  <option key={bid} value={bid}>
                    {b.name}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        <ProductImageManager
          accessToken={accessToken}
          value={images}
          disabled={isReadOnly || busy}
          onChange={(next) => {
            setImages(next);
            setDirty(true);
          }}
        />

        <div className="grid gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2">
          <Input
            label="SEO Title (optional)"
            value={seoTitle}
            disabled={isReadOnly}
            onChange={(e) => {
              setSeoTitle(e.target.value);
              setDirty(true);
            }}
          />
          <Input
            label="SEO Description (optional)"
            value={seoDescription}
            disabled={isReadOnly}
            onChange={(e) => {
              setSeoDescription(e.target.value);
              setDirty(true);
            }}
          />
        </div>

        {!isReadOnly ? (
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button variant="outline" disabled={busy} onClick={() => saveProduct(false)}>
              {busy ? 'Saving...' : mode === 'create' ? 'Save Draft' : 'Save Changes'}
            </Button>
            {canSubmitForApproval ? (
              <Button disabled={busy} onClick={() => saveProduct(true)}>
                {busy
                  ? 'Submitting...'
                  : initialProduct?.approvalStatus === 'REJECTED'
                    ? 'Resubmit for Approval'
                    : 'Submit for Approval'}
              </Button>
            ) : null}
          </div>
        ) : null}
      </Card>
    </div>
  );
}

export function AddProductPage() {
  return <ProductForm mode="create" />;
}

export function EditProductPage() {
  const { id } = useParams<{ id: string }>();
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const { data, isLoading, isError } = useQuery({
    queryKey: ['seller', 'product', id],
    enabled: Boolean(accessToken && id),
    queryFn: () =>
      apiClient.get<{ success: boolean; data: SellerProductRecord }>(
        `/seller/products/${id}`,
        accessToken ?? undefined,
      ),
  });

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (isError || !data?.data) {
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

  return (
    <div className="space-y-6">
      <ProductForm mode="edit" initialProduct={data.data} />
      {data.data.approvalStatus === 'APPROVED' ? (
        <RevisionRequestCard product={data.data} />
      ) : null}
    </div>
  );
}

function RevisionRequestCard({ product }: { product: SellerProductRecord }) {
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const pid = productIdOf(product);
  const [nextName, setNextName] = useState(product.name);
  const [nextDesc, setNextDesc] = useState(product.description ?? '');
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const submitRev = useMutation({
    mutationFn: () =>
      apiClient.post(
        `/seller/products/${pid}/revisions`,
        {
          ...(nextName.trim() !== product.name ? { name: nextName.trim() } : {}),
          ...(nextDesc.trim() !== (product.description ?? '') ? { description: nextDesc.trim() } : {}),
          reason: reason.trim() || undefined,
        },
        accessToken ?? undefined,
      ),
    onSuccess: () => {
      setErrMsg(null);
      setMsg('Revision request submitted for administrator review. Live product stays unchanged until approved.');
      setReason('');
      void qc.invalidateQueries({ queryKey: ['seller', 'products'] });
    },
    onError: (e) => {
      setMsg(null);
      setErrMsg(e instanceof Error ? e.message : 'Unable to submit revision request.');
    },
  });

  return (
    <Card className="mx-auto max-w-4xl space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Request Catalogue Revision</h2>
        <p className="text-xs text-slate-600">
          Updates to approved shared product details require admin approval. The live listing remains active while reviewed.
        </p>
      </div>
      {errMsg ? <ErrorMessage message={errMsg} /> : null}
      {msg ? <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">{msg}</p> : null}
      <Input label="Proposed Product Name" value={nextName} onChange={(e) => setNextName(e.target.value)} />
      <div>
        <label htmlFor="revDesc" className="mb-1 block text-sm font-medium text-slate-700">Proposed Description</label>
        <textarea id="revDesc" rows={3} value={nextDesc} onChange={(e) => setNextDesc(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      </div>
      <Input label="Reason for Revision" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain what changed and why" />
      <div className="flex justify-end">
        <Button disabled={submitRev.isPending} onClick={() => submitRev.mutate()}>
          {submitRev.isPending ? 'Submitting...' : 'Submit Revision Request'}
        </Button>
      </div>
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
          <p className="text-sm text-slate-600">Manage your offers, SKUs, prices, and activation status without touching raw database IDs.</p>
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
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">{l.sellerSku}</td>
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
  productName: string;
  variantLabel?: string | null;
  sellerSku: string;
  listingStatus: string;
  availableQuantity: number;
  reservedQuantity: number;
  onHandQuantity: number;
  safetyStock: number;
}

export function SellerInventoryPage() {
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const [reason, setReason] = useState('Manual stock adjustment');
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['seller', 'inventory'],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: EnrichedInventory[] }>('/seller/inventory', accessToken ?? undefined),
  });
  const adjust = useMutation({
    mutationFn: ({ id, delta }: { id: string; delta: number }) =>
      apiClient.post(`/seller/inventory/${id}/adjust`, { delta, reason: reason.trim() || 'Manual stock adjustment' }, accessToken ?? undefined),
    onSuccess: () => {
      setErrMsg(null);
      void qc.invalidateQueries({ queryKey: ['seller', 'inventory'] });
    },
    onError: (e) => setErrMsg(e instanceof Error ? e.message : 'Unable to adjust stock.'),
  });

  const items = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Inventory Management</h1>
          <p className="text-sm text-slate-600">Available stock already excludes reserved units in active orders.</p>
        </div>
        <Input label="Adjustment Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>

      {errMsg ? <ErrorMessage message={errMsg} /> : null}

      {isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : items.length === 0 ? (
        <EmptyState title="No inventory records" description="Inventory records are created automatically when you add a product or listing." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Product / Variant</th>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">On Hand</th>
                <th className="px-4 py-3">Reserved</th>
                <th className="px-4 py-3">Available</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Adjust</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((i) => {
                const isOos = i.availableQuantity === 0;
                const isLow = i.availableQuantity > 0 && i.availableQuantity <= i.safetyStock;
                return (
                  <tr key={i.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{i.productName}</p>
                      {i.variantLabel ? <p className="text-xs text-slate-500">{i.variantLabel}</p> : null}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">{i.sellerSku}</td>
                    <td className="px-4 py-3 text-slate-600">{i.onHandQuantity}</td>
                    <td className="px-4 py-3 text-slate-600">{i.reservedQuantity}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{i.availableQuantity}</td>
                    <td className="px-4 py-3">
                      <Badge tone={isOos ? 'danger' : isLow ? 'warning' : 'success'}>
                        {isOos ? 'OUT_OF_STOCK' : isLow ? 'LOW_STOCK' : 'IN_STOCK'}
                      </Badge>
                    </td>
                    <td className="flex justify-end gap-1.5 px-4 py-3">
                      <Button size="sm" variant="outline" onClick={() => adjust.mutate({ id: i.id, delta: 1 })}>+1</Button>
                      <Button size="sm" variant="outline" onClick={() => adjust.mutate({ id: i.id, delta: 10 })}>+10</Button>
                      <Button size="sm" variant="outline" disabled={i.availableQuantity < 1} onClick={() => adjust.mutate({ id: i.id, delta: -1 })}>−1</Button>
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
