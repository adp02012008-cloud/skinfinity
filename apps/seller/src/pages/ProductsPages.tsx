import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, Card, EmptyState, ErrorMessage, FileUploader, Input, Skeleton } from '@marketplace/ui';
import { formatPaiseToInr } from '@marketplace/utilities';
import { apiClient, appConfig } from '../lib/api';
import { useSellerAuthStore } from '../stores/authStore';

export function SellerProductsPage() {
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const { data, isLoading, isError } = useQuery({
    queryKey: ['seller', 'products'],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: Array<{ id: string; name: string; approvalStatus: string; slug: string }> }>('/seller/products', accessToken ?? undefined),
  });
  const submit = useMutation({
    mutationFn: (id: string) => apiClient.post(`/seller/products/${id}/submit`, {}, accessToken ?? undefined),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['seller', 'products'] }),
  });

  const products = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Products</h1>
          <p className="text-sm text-slate-600">Manage your draft, pending, approved, and rejected product submissions.</p>
        </div>
        <Link to="/products/new"><Button>Add Product</Button></Link>
      </div>

      {isLoading ? <Skeleton className="h-40 w-full" /> : isError ? (
        <Card className="p-4 text-sm text-rose-700">Unable to load products.</Card>
      ) : products.length === 0 ? (
        <EmptyState
          title="No products yet"
          description="Submit your first product for administrator approval."
          action={<Link to="/products/new"><Button>Add Product</Button></Link>}
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {products.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{p.name}</td>
                  <td className="px-4 py-3"><Badge tone={p.approvalStatus === 'APPROVED' ? 'success' : 'warning'}>{p.approvalStatus}</Badge></td>
                  <td className="px-4 py-3 text-right">
                    {p.approvalStatus === 'DRAFT' ? (
                      <Button size="sm" onClick={() => submit.mutate(p.id)}>Submit for Approval</Button>
                    ) : (
                      <span className="text-xs text-slate-500">—</span>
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

export function AddProductPage() {
  const navigate = useNavigate();
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [imageIds, setImageIds] = useState<string[]>([]);
  const [imageNames, setImageNames] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: catData } = useQuery({
    queryKey: ['seller', 'categories'],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: Array<{ id?: string; _id?: string; name: string }> }>('/seller/categories', accessToken ?? undefined),
  });
  const { data: brandData } = useQuery({
    queryKey: ['seller', 'brands'],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: Array<{ id?: string; _id?: string; name: string }> }>('/seller/brands', accessToken ?? undefined),
  });

  const categories = catData?.data ?? [];
  const brands = brandData?.data ?? [];

  const handleImageUpload = async (files: File[]) => {
    if (!accessToken || files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const ids: string[] = [];
      const names: string[] = [];
      for (const file of files.slice(0, 5)) {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('category', 'PRODUCT_IMAGE');
        const res = await fetch(`${appConfig.apiBaseUrl}/files/upload`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
          body: fd,
        });
        if (!res.ok) throw new Error('Image upload failed (JPEG/PNG/WebP max 2 MB).');
        const json = (await res.json()) as { data?: { id?: string } };
        if (json.data?.id) {
          ids.push(json.data.id);
          names.push(file.name);
        }
      }
      setImageIds((prev) => [...prev, ...ids]);
      setImageNames((prev) => [...prev, ...names]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload images.');
    } finally {
      setBusy(false);
    }
  };

  const saveProduct = async (submitNow: boolean) => {
    if (!accessToken) return setError('Please sign in first.');
    if (name.trim().length < 2) return setError('Enter a product name.');
    if (description.trim().length < 10) return setError('Enter a description (at least 10 characters).');
    if (!categoryId) return setError('Select a category.');
    setBusy(true);
    setError(null);
    try {
      const res = await apiClient.post<{ success: boolean; data: { id: string } }>(
        '/seller/products',
        {
          name: name.trim(),
          description: description.trim(),
          categoryId,
          brandId: brandId || undefined,
          imageAssetIds: imageIds.length > 0 ? imageIds : undefined,
        },
        accessToken,
      );
      if (submitNow && res.data?.id) {
        await apiClient.post(`/seller/products/${res.data.id}/submit`, {}, accessToken);
      }
      navigate('/products');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Add New Product</h1>
          <p className="text-sm text-slate-600">Products are saved as drafts and reviewed before appearing on Sk infinity.</p>
        </div>
        <Link to="/products"><Button variant="outline">Back</Button></Link>
      </div>

      {error ? <ErrorMessage message={error} /> : null}

      <Card className="space-y-4">
        <Input label="Product Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Example Wireless Earbuds" required />
        <div>
          <label htmlFor="prodDesc" className="mb-1 block text-sm font-medium text-slate-700">Description</label>
          <textarea
            id="prodDesc"
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe key features, material, and contents..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="prodCat" className="mb-1 block text-sm font-medium text-slate-700">Category</label>
            <select id="prodCat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">
              <option value="">Select category...</option>
              {categories.map((c) => {
                const cid = c.id ?? c._id ?? '';
                return <option key={cid} value={cid}>{c.name}</option>;
              })}
            </select>
          </div>
          <div>
            <label htmlFor="prodBrand" className="mb-1 block text-sm font-medium text-slate-700">Brand (optional)</label>
            <select id="prodBrand" value={brandId} onChange={(e) => setBrandId(e.target.value)} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">
              <option value="">No brand</option>
              {brands.map((b) => {
                const bid = b.id ?? b._id ?? '';
                return <option key={bid} value={bid}>{b.name}</option>;
              })}
            </select>
          </div>
        </div>
        <FileUploader
          label="Product Images (JPEG/PNG/WebP, max 2 MB each)"
          accept="image/jpeg,image/png,image/webp"
          maxSizeBytes={2 * 1024 * 1024}
          multiple
          maxFiles={5}
          onFilesSelected={handleImageUpload}
        />
        {imageNames.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {imageNames.map((img) => <Badge key={img} tone="success">{img}</Badge>)}
          </div>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="outline" disabled={busy} onClick={() => saveProduct(false)}>Save Draft</Button>
          <Button disabled={busy} onClick={() => saveProduct(true)}>Submit for Approval</Button>
        </div>
      </Card>
    </div>
  );
}

export function SellerListingsPage() {
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const [productId, setProductId] = useState('');
  const [sellerSku, setSellerSku] = useState('');
  const [priceInr, setPriceInr] = useState('');
  const [mrpInr, setMrpInr] = useState('');
  const [initialStock, setInitialStock] = useState('10');
  const [msg, setMsg] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['seller', 'listings'],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: Array<{ id: string; sellerSku: string; sellingPricePaise: number; mrpPaise: number; listingStatus: string }> }>('/seller/listings', accessToken ?? undefined),
  });

  const create = useMutation({
    mutationFn: () =>
      apiClient.post(
        '/seller/listings',
        {
          productId: productId.trim(),
          sellerSku: sellerSku.trim().toUpperCase(),
          sellingPricePaise: Math.round(Number(priceInr || 0) * 100),
          mrpPaise: Math.round(Number(mrpInr || 0) * 100),
          initialStock: Math.max(0, Number(initialStock || 0)),
        },
        accessToken ?? undefined,
      ),
    onSuccess: () => {
      setProductId(''); setSellerSku(''); setPriceInr(''); setMrpInr(''); setMsg('Listing created.');
      void qc.invalidateQueries({ queryKey: ['seller', 'listings'] });
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : 'Unable to create listing.'),
  });

  const toggle = useMutation({
    mutationFn: ({ id, op }: { id: string; op: 'activate' | 'deactivate' }) =>
      apiClient.post(`/seller/listings/${id}/${op}`, {}, accessToken ?? undefined),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['seller', 'listings'] }),
  });

  const listings = data?.data ?? [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Seller Listings</h1>
      <Card className="max-w-2xl space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Create Offer Listing</h2>
        <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="grid gap-3 sm:grid-cols-2">
          <Input label="Approved Product ID" value={productId} onChange={(e) => setProductId(e.target.value)} required />
          <Input label="Seller SKU" value={sellerSku} onChange={(e) => setSellerSku(e.target.value)} required />
          <Input label="Selling Price (₹)" type="number" min="0" value={priceInr} onChange={(e) => setPriceInr(e.target.value)} required />
          <Input label="MRP (₹)" type="number" min="0" value={mrpInr} onChange={(e) => setMrpInr(e.target.value)} required />
          <Input label="Initial Stock" type="number" min="0" value={initialStock} onChange={(e) => setInitialStock(e.target.value)} />
          {msg ? <p className="text-xs text-emerald-700 sm:col-span-2">{msg}</p> : null}
          <div><Button type="submit" disabled={create.isPending}>Create Listing</Button></div>
        </form>
      </Card>
      {isLoading ? <Skeleton className="h-32 w-full" /> : listings.length === 0 ? (
        <EmptyState title="No listings yet" description="Create a listing for an approved product above." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">SKU</th><th className="px-4 py-3">Price</th><th className="px-4 py-3">MRP</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {listings.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3 font-medium">{l.sellerSku}</td>
                  <td className="px-4 py-3">{formatPaiseToInr(l.sellingPricePaise)}</td>
                  <td className="px-4 py-3 text-slate-500">{formatPaiseToInr(l.mrpPaise)}</td>
                  <td className="px-4 py-3"><Badge tone={l.listingStatus === 'ACTIVE' ? 'success' : 'warning'}>{l.listingStatus}</Badge></td>
                  <td className="px-4 py-3 text-right">
                    {l.listingStatus === 'ACTIVE' ? (
                      <Button size="sm" variant="outline" onClick={() => toggle.mutate({ id: l.id, op: 'deactivate' })}>Deactivate</Button>
                    ) : (
                      <Button size="sm" onClick={() => toggle.mutate({ id: l.id, op: 'activate' })}>Activate</Button>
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

export function SellerInventoryPage() {
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['seller', 'inventory'],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: Array<{ id: string; availableQuantity: number; reservedQuantity: number }> }>('/seller/inventory', accessToken ?? undefined),
  });
  const adjust = useMutation({
    mutationFn: ({ id, delta }: { id: string; delta: number }) =>
      apiClient.post(`/seller/inventory/${id}/adjust`, { delta, reason: 'Manual stock adjustment' }, accessToken ?? undefined),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['seller', 'inventory'] }),
  });

  const items = data?.data ?? [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Inventory Management</h1>
      {isLoading ? <Skeleton className="h-32 w-full" /> : items.length === 0 ? (
        <EmptyState title="No inventory records" description="Inventory records are created automatically with your listings." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Record</th><th className="px-4 py-3">Available</th><th className="px-4 py-3">Reserved</th><th className="px-4 py-3 text-right">Adjust</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((i) => (
                <tr key={i.id}>
                  <td className="px-4 py-3 font-mono text-xs">{i.id}</td>
                  <td className="px-4 py-3 font-semibold">{i.availableQuantity}</td>
                  <td className="px-4 py-3">{i.reservedQuantity}</td>
                  <td className="flex justify-end gap-2 px-4 py-3">
                    <Button size="sm" variant="outline" onClick={() => adjust.mutate({ id: i.id, delta: 1 })}>+1</Button>
                    <Button size="sm" variant="outline" onClick={() => adjust.mutate({ id: i.id, delta: 10 })}>+10</Button>
                    <Button size="sm" variant="outline" disabled={i.availableQuantity < 1} onClick={() => adjust.mutate({ id: i.id, delta: -1 })}>−1</Button>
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
