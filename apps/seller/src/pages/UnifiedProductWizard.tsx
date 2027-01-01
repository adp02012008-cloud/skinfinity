import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Package, Plus, Search, Trash2, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Card, ErrorMessage, Input } from '@marketplace/ui';
import { formatPaiseToInr } from '@marketplace/utilities';
import {
  MAX_PRODUCT_IMAGES,
  ProductImageManager,
  type ManagedProductImage,
} from '../components/ProductImageManager';
import { apiClient, appConfig } from '../lib/api';
import { useSellerAuthStore } from '../stores/authStore';

interface CatalogueMatch {
  id: string;
  name: string;
  slug: string;
  categoryName: string;
  primaryImageId: string | null;
  variants: Array<{
    id: string;
    variantCode: string;
    colour: string | null;
    size: string | null;
    weightOrVolume: string | null;
  }>;
}

interface VariantDraftRow {
  key: string;
  variantCode: string;
  label: string;
  colour?: string;
  size?: string;
  weightOrVolume?: string;
  attributes: Record<string, string>;
  sellerSku: string;
  mrpInr: string;
  priceInr: string;
  stock: string;
  enabled: boolean;
  selected: boolean;
}

const PRESETS = [
  { label: 'Fashion (Colour + Size)', attrs: [{ name: 'Colour', values: 'Black, White' }, { name: 'Size', values: 'S, M, L' }] },
  { label: 'Electronics (Colour + Storage)', attrs: [{ name: 'Colour', values: 'Black, Silver' }, { name: 'Storage', values: '128GB, 256GB' }] },
  { label: 'Footwear (Colour + Size)', attrs: [{ name: 'Colour', values: 'Black, Navy' }, { name: 'Size', values: '7, 8, 9' }] },
  { label: 'Home (Colour + Material)', attrs: [{ name: 'Colour', values: 'White, Beige' }, { name: 'Material', values: 'Cotton, Linen' }] },
];

function slugSkuPart(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 6) || 'SKU';
}

function discountPct(priceInr: string, mrpInr: string): number {
  const p = Number(priceInr);
  const m = Number(mrpInr);
  if (!Number.isFinite(p) || !Number.isFinite(m) || m <= 0 || p >= m) return 0;
  return Math.round(((m - p) / m) * 100);
}

export function UnifiedAddProductPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const currentUser = useSellerAuthStore((s) => s.user);
  const activeSeller = useSellerAuthStore((s) => s.activeSeller);
  const draftStorageKey =
    currentUser?.id && activeSeller?.sellerId
      ? `sk_seller_product_draft:${activeSeller.sellerId}:${currentUser.id}`
      : null;

  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [catSearch, setCatSearch] = useState('');
  const [selectedExisting, setSelectedExisting] = useState<CatalogueMatch | null>(null);
  const [selectedExistingVariantId, setSelectedExistingVariantId] = useState<string>('');

  // Section 2 — Basics
  const [name, setName] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [warranty, setWarranty] = useState('');
  const [specsText, setSpecsText] = useState('');

  // Section 3 — Images
  const [images, setImages] = useState<ManagedProductImage[]>([]);

  // Section 4 & 5 — Variations
  const [hasVariations, setHasVariations] = useState(false);
  const [attrRows, setAttrRows] = useState<Array<{ name: string; values: string }>>([
    { name: 'Colour', values: 'Black, Blue' },
    { name: 'Size', values: 'M, L' },
  ]);
  const [variants, setVariants] = useState<VariantDraftRow[]>([]);
  const [bulkPrice, setBulkPrice] = useState('');
  const [bulkMrp, setBulkMrp] = useState('');
  const [bulkStock, setBulkStock] = useState('');

  // Section 6 — Simple pricing & stock (also reused for "Sell existing")
  const [simpleSku, setSimpleSku] = useState('');
  const [simpleMrp, setSimpleMrp] = useState('');
  const [simplePrice, setSimplePrice] = useState('');
  const [simpleStock, setSimpleStock] = useState('10');
  const [safetyStock, setSafetyStock] = useState('5');
  const [returnWindowDays, setReturnWindowDays] = useState('7');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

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
  const { data: existingCatData, isFetching: searchingCat } = useQuery({
    queryKey: ['seller', 'catalogue-search', catSearch],
    enabled: Boolean(accessToken && mode === 'existing'),
    queryFn: () =>
      apiClient.get<{ success: boolean; data: CatalogueMatch[] }>(
        `/seller/catalogue/search?q=${encodeURIComponent(catSearch)}&limit=12`,
        accessToken ?? undefined,
      ),
  });

  const categories = catData?.data ?? [];
  const brands = brandData?.data ?? [];
  const deliveryRules = deliveryData?.data ?? [];
  const existingResults = existingCatData?.data ?? [];

  // Restore seller-scoped unsaved draft safely (never across different seller accounts)
  useEffect(() => {
    if (!draftStorageKey) return;
    try {
      const raw = window.sessionStorage.getItem(draftStorageKey);
      if (!raw) return;
      const d = JSON.parse(raw) as Record<string, unknown>;
      if (typeof d.name === 'string' && d.name) setName(d.name);
      if (typeof d.shortDescription === 'string') setShortDescription(d.shortDescription);
      if (typeof d.description === 'string') setDescription(d.description);
      if (typeof d.categoryId === 'string') setCategoryId(d.categoryId);
      if (typeof d.brandId === 'string') setBrandId(d.brandId);
      if (typeof d.warranty === 'string') setWarranty(d.warranty);
      if (typeof d.specsText === 'string') setSpecsText(d.specsText);
      if (typeof d.simpleSku === 'string') setSimpleSku(d.simpleSku);
      if (typeof d.simpleMrp === 'string') setSimpleMrp(d.simpleMrp);
      if (typeof d.simplePrice === 'string') setSimplePrice(d.simplePrice);
      if (typeof d.simpleStock === 'string') setSimpleStock(d.simpleStock);
      if (typeof d.safetyStock === 'string') setSafetyStock(d.safetyStock);
      if (typeof d.returnWindowDays === 'string') setReturnWindowDays(d.returnWindowDays);
    } catch {
      // Ignore corrupt session draft safely.
    }
  }, [draftStorageKey]);

  useEffect(() => {
    if (!draftStorageKey || !dirty) return;
    try {
      window.sessionStorage.setItem(
        draftStorageKey,
        JSON.stringify({
          name,
          shortDescription,
          description,
          categoryId,
          brandId,
          warranty,
          specsText,
          simpleSku,
          simpleMrp,
          simplePrice,
          simpleStock,
          safetyStock,
          returnWindowDays,
        }),
      );
    } catch {
      // Ignore storage quota errors.
    }
  }, [
    draftStorageKey,
    dirty,
    name,
    shortDescription,
    description,
    categoryId,
    brandId,
    warranty,
    specsText,
    simpleSku,
    simpleMrp,
    simplePrice,
    simpleStock,
    safetyStock,
    returnWindowDays,
  ]);

  const clearDraftStorage = () => {
    if (!draftStorageKey) return;
    try {
      window.sessionStorage.removeItem(draftStorageKey);
    } catch {
      // Ignore cleanup errors.
    }
  };

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  // Auto-suggest SKU when product name changes (only if empty)
  const suggestedSku = useMemo(() => `${slugSkuPart(name)}-01`, [name]);

  const generateCombinations = () => {
    setError(null);
    const parsed = attrRows
      .map((r) => ({
        name: r.name.trim(),
        values: Array.from(new Set(r.values.split(',').map((v) => v.trim()).filter(Boolean))),
      }))
      .filter((r) => r.name && r.values.length > 0);

    if (parsed.length === 0) {
      setError('Add at least one attribute name and comma-separated values before generating.');
      return;
    }

    let combos: Array<Record<string, string>> = [{}];
    for (const attr of parsed) {
      const next: Array<Record<string, string>> = [];
      for (const c of combos) {
        for (const val of attr.values) {
          next.push({ ...c, [attr.name]: val });
          if (next.length > 50) {
            setError('Maximum 50 variant combinations allowed per product. Please reduce attribute values.');
            return;
          }
        }
      }
      combos = next;
    }

    const base = slugSkuPart(name);
    const rows: VariantDraftRow[] = combos.map((attrs, idx) => {
      const parts = Object.values(attrs);
      const label = parts.join(' / ');
      const code = parts.map(slugSkuPart).join('-');
      const colourEntry = Object.entries(attrs).find(([k]) => /colour|color/i.test(k));
      const sizeEntry = Object.entries(attrs).find(([k]) => /size/i.test(k));
      const volEntry = Object.entries(attrs).find(([k]) => /storage|weight|volume|capacity|ram/i.test(k));
      return {
        key: `${code}-${idx}`,
        variantCode: code,
        label,
        colour: colourEntry?.[1],
        size: sizeEntry?.[1],
        weightOrVolume: volEntry?.[1],
        attributes: attrs,
        sellerSku: `${base}-${code}-${String(idx + 1).padStart(2, '0')}`,
        mrpInr: simpleMrp || '',
        priceInr: simplePrice || '',
        stock: simpleStock || '10',
        enabled: true,
        selected: true,
      };
    });

    setVariants(rows);
    setDirty(true);
  };

  const applyBulkToSelected = () => {
    setVariants((prev) =>
      prev.map((row) =>
        row.selected
          ? {
              ...row,
              ...(bulkPrice ? { priceInr: bulkPrice } : {}),
              ...(bulkMrp ? { mrpInr: bulkMrp } : {}),
              ...(bulkStock ? { stock: bulkStock } : {}),
            }
          : row,
      ),
    );
    setDirty(true);
  };

  const handleCreateExistingListing = async () => {
    if (!accessToken || !selectedExisting) return;
    const price = Number(simplePrice);
    const mrp = Number(simpleMrp);
    if (!simpleSku.trim()) return setError('Enter a unique Seller SKU.');
    if (!Number.isFinite(mrp) || mrp <= 0) return setError('Enter a valid MRP.');
    if (!Number.isFinite(price) || price <= 0 || price > mrp) return setError('Selling price must be positive and cannot exceed MRP.');

    setBusy(true);
    setError(null);
    try {
      await apiClient.post(
        '/seller/listings',
        {
          productId: selectedExisting.id,
          variantId: selectedExistingVariantId || undefined,
          sellerSku: simpleSku.trim().toUpperCase(),
          sellingPricePaise: Math.round(price * 100),
          mrpPaise: Math.round(mrp * 100),
          initialStock: Math.max(0, Math.floor(Number(simpleStock || 0))),
          returnWindowDays: Math.max(0, Math.min(60, Math.floor(Number(returnWindowDays || 7)))),
        },
        accessToken,
      );
      setDirty(false);
      await qc.invalidateQueries({ queryKey: ['seller', 'listings'] });
      navigate('/listings');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create listing.');
    } finally {
      setBusy(false);
    }
  };

  const handleUnifiedSubmit = async (submitForApproval: boolean) => {
    if (!accessToken || busy) return;
    setError(null);

    if (name.trim().length < 2) return setError('Enter a product name (at least 2 characters).');
    if (description.trim().length < 10) return setError('Enter a full description (at least 10 characters).');
    if (!categoryId) return setError('Select a category.');
    if (images.some((i) => i.status === 'uploading')) return setError('Please wait for all image uploads to finish.');
    if (images.some((i) => i.status === 'failed')) return setError('Remove or retry failed image uploads before saving.');
    if (images.length > MAX_PRODUCT_IMAGES) return setError(`A product can have at most ${MAX_PRODUCT_IMAGES} images.`);

    const readyIds = Array.from(new Set(images.filter((i) => i.status === 'ready' && i.assetId).map((i) => i.assetId!)));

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

    const enabledVariants = variants.filter((v) => v.enabled);
    if (hasVariations) {
      if (enabledVariants.length === 0) return setError('Generate and enable at least one variant combination.');
      for (const v of enabledVariants) {
        const p = Number(v.priceInr);
        const m = Number(v.mrpInr);
        if (!v.sellerSku.trim()) return setError(`Enter a SKU for variant "${v.label}".`);
        if (!Number.isFinite(m) || m <= 0) return setError(`Enter a valid MRP for variant "${v.label}".`);
        if (!Number.isFinite(p) || p <= 0 || p > m) return setError(`Selling price for "${v.label}" cannot exceed MRP.`);
      }
    } else {
      const p = Number(simplePrice);
      const m = Number(simpleMrp);
      if (!simpleSku.trim() && !suggestedSku) return setError('Enter a Seller SKU.');
      if (!Number.isFinite(m) || m <= 0) return setError('Enter a valid MRP.');
      if (!Number.isFinite(p) || p <= 0 || p > m) return setError('Selling price must be positive and cannot exceed MRP.');
    }

    setBusy(true);
    try {
      await apiClient.post(
        '/seller/products/unified',
        {
          name: name.trim(),
          shortDescription: shortDescription.trim() || undefined,
          description: description.trim(),
          categoryId,
          brandId: brandId || undefined,
          attributes,
          imageAssetIds: readyIds,
          hasVariations,
          submitForApproval,
          simpleOffer: !hasVariations
            ? {
                sellerSku: (simpleSku.trim() || suggestedSku).toUpperCase(),
                sellingPricePaise: Math.round(Number(simplePrice) * 100),
                mrpPaise: Math.round(Number(simpleMrp) * 100),
                initialStock: Math.max(0, Math.floor(Number(simpleStock || 0))),
                safetyStock: Math.max(0, Math.floor(Number(safetyStock || 5))),
                returnWindowDays: Math.max(0, Math.min(60, Math.floor(Number(returnWindowDays || 7)))),
              }
            : undefined,
          variants: hasVariations
            ? enabledVariants.map((v) => ({
                variantCode: v.variantCode,
                size: v.size,
                colour: v.colour,
                weightOrVolume: v.weightOrVolume,
                attributes: v.attributes,
                sellerSku: v.sellerSku.trim().toUpperCase(),
                sellingPricePaise: Math.round(Number(v.priceInr) * 100),
                mrpPaise: Math.round(Number(v.mrpInr) * 100),
                initialStock: Math.max(0, Math.floor(Number(v.stock || 0))),
                safetyStock: Math.max(0, Math.floor(Number(safetyStock || 5))),
                returnWindowDays: Math.max(0, Math.min(60, Math.floor(Number(returnWindowDays || 7)))),
                isActive: true,
              }))
            : undefined,
        },
        accessToken,
      );
      clearDraftStorage();
      setDirty(false);
      await qc.invalidateQueries({ queryKey: ['seller', 'products'] });
      await qc.invalidateQueries({ queryKey: ['seller', 'listings'] });
      await qc.invalidateQueries({ queryKey: ['seller', 'inventory'] });
      navigate('/products');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setBusy(false);
    }
  };

  const apiOrigin = appConfig.apiBaseUrl.replace(/\/api\/v1\/?$/, '');

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Add Product</h1>
          <p className="text-sm text-slate-600">
            Configure product details, images, variations, pricing, and stock in one unified workflow.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            if (!dirty || window.confirm('Discard unsaved changes and go back?')) {
              clearDraftStorage();
              navigate('/products');
            }
          }}
        >
          Cancel
        </Button>
      </div>

      {error ? <ErrorMessage message={error} /> : null}

      {/* Section 1 — Catalogue selection */}
      <Card className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">1. Catalogue Selection</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => { setMode('new'); setSelectedExisting(null); }}
            className={`rounded-xl border-2 p-4 text-left transition ${mode === 'new' ? 'border-indigo-600 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50'}`}
          >
            <p className="font-semibold text-slate-900">Create a new product</p>
            <p className="mt-0.5 text-xs text-slate-600">Submit a new item with optional Colour/Size variants, pricing, and stock.</p>
          </button>
          <button
            type="button"
            onClick={() => setMode('existing')}
            className={`rounded-xl border-2 p-4 text-left transition ${mode === 'existing' ? 'border-indigo-600 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50'}`}
          >
            <p className="font-semibold text-slate-900">Sell an existing catalogue product</p>
            <p className="mt-0.5 text-xs text-slate-600">Search approved Skinfinity products and add your offer without duplicates.</p>
          </button>
        </div>

        {mode === 'existing' ? (
          <div className="space-y-4 pt-2">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  value={catSearch}
                  onChange={(e) => setCatSearch(e.target.value)}
                  placeholder="Search approved products by name..."
                  className="h-10 w-full rounded-lg border border-slate-300 pl-9 pr-3 text-sm"
                />
              </div>
            </div>
            {searchingCat ? <p className="text-xs text-slate-500">Searching catalogue...</p> : null}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {existingResults.map((p) => {
                const picked = selectedExisting?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedExisting(p);
                      setSelectedExistingVariantId(p.variants[0]?.id ?? '');
                      setSimpleSku(`${slugSkuPart(p.name)}-OFFER`);
                      setDirty(true);
                    }}
                    className={`flex items-center gap-3 rounded-xl border-2 p-3 text-left ${picked ? 'border-indigo-600 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50'}`}
                  >
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                      {p.primaryImageId ? (
                        <img src={`${apiOrigin}/api/v1/files/public/${p.primaryImageId}`} alt={p.name} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full items-center justify-center"><Package className="h-5 w-5 text-slate-300" /></div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900">{p.name}</p>
                      <p className="text-xs text-slate-500">{p.categoryName} · {p.variants.length} variant{p.variants.length === 1 ? '' : 's'}</p>
                    </div>
                    {picked ? <Check className="h-4 w-4 text-indigo-600" /> : null}
                  </button>
                );
              })}
            </div>

            {selectedExisting ? (
              <Card className="space-y-4 bg-slate-50">
                <h3 className="text-sm font-semibold text-slate-900">Your Offer for {selectedExisting.name}</h3>
                {selectedExisting.variants.length > 0 ? (
                  <div>
                    <label htmlFor="exVar" className="mb-1 block text-xs font-medium text-slate-700">Select Variant</label>
                    <select
                      id="exVar"
                      value={selectedExistingVariantId}
                      onChange={(e) => setSelectedExistingVariantId(e.target.value)}
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    >
                      {selectedExisting.variants.map((v) => (
                        <option key={v.id} value={v.id}>
                          {[v.colour, v.size, v.weightOrVolume].filter(Boolean).join(' / ') || v.variantCode}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
                <div className="grid gap-3 sm:grid-cols-4">
                  <Input label="Seller SKU" value={simpleSku} onChange={(e) => setSimpleSku(e.target.value)} required />
                  <Input label="MRP (₹)" type="number" min="0" value={simpleMrp} onChange={(e) => setSimpleMrp(e.target.value)} required />
                  <Input label="Selling Price (₹)" type="number" min="0" value={simplePrice} onChange={(e) => setSimplePrice(e.target.value)} required />
                  <Input label="Initial Stock" type="number" min="0" value={simpleStock} onChange={(e) => setSimpleStock(e.target.value)} />
                </div>
                <div className="flex justify-end">
                  <Button disabled={busy} onClick={handleCreateExistingListing}>
                    {busy ? 'Creating Offer...' : 'Create Offer Listing'}
                  </Button>
                </div>
              </Card>
            ) : null}
          </div>
        ) : null}
      </Card>

      {mode === 'new' ? (
        <>
          {/* Section 2 — Basic Information */}
          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-slate-900">2. Basic Information</h2>
            <Input
              label="Product Name"
              value={name}
              onChange={(e) => { setName(e.target.value); setDirty(true); }}
              placeholder="e.g. Classic Cotton T-Shirt"
              required
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="uCat" className="mb-1 block text-sm font-medium text-slate-700">Category</label>
                <select id="uCat" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setDirty(true); }} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">
                  <option value="">Select category...</option>
                  {categories.map((c) => {
                    const cid = c.id ?? c._id ?? '';
                    return <option key={cid} value={cid}>{c.name}</option>;
                  })}
                </select>
              </div>
              <div>
                <label htmlFor="uBrand" className="mb-1 block text-sm font-medium text-slate-700">Brand (optional)</label>
                <select id="uBrand" value={brandId} onChange={(e) => { setBrandId(e.target.value); setDirty(true); }} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">
                  <option value="">Unbranded / No brand</option>
                  {brands.map((b) => {
                    const bid = b.id ?? b._id ?? '';
                    return <option key={bid} value={bid}>{b.name}</option>;
                  })}
                </select>
              </div>
            </div>
            <Input label="Short Description" value={shortDescription} onChange={(e) => { setShortDescription(e.target.value); setDirty(true); }} placeholder="One-line highlight shown on product cards" />
            <div>
              <label htmlFor="uDesc" className="mb-1 block text-sm font-medium text-slate-700">Full Description</label>
              <textarea
                id="uDesc"
                rows={4}
                value={description}
                onChange={(e) => { setDescription(e.target.value); setDirty(true); }}
                placeholder="Describe features, materials, fit, box contents..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Warranty (optional)" value={warranty} onChange={(e) => { setWarranty(e.target.value); setDirty(true); }} placeholder="e.g. 6 months seller warranty" />
              <div>
                <label htmlFor="uSpecs" className="mb-1 block text-sm font-medium text-slate-700">Specifications (optional, Key: Value per line)</label>
                <textarea id="uSpecs" rows={2} value={specsText} onChange={(e) => { setSpecsText(e.target.value); setDirty(true); }} placeholder={'Material: 100% Cotton\nFit: Regular'} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>
          </Card>

          {/* Section 3 — Product Images */}
          <Card>
            <h2 className="mb-3 text-base font-semibold text-slate-900">3. Product Images</h2>
            <ProductImageManager
              accessToken={accessToken}
              value={images}
              disabled={busy}
              onChange={(next) => { setImages(next); setDirty(true); }}
            />
          </Card>

          {/* Section 4 — Variations */}
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">4. Product Variations</h2>
                <p className="text-xs text-slate-600">Does this product come in multiple colours, sizes, storage capacities, or weights?</p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={hasVariations}
                  onChange={(e) => { setHasVariations(e.target.checked); setDirty(true); }}
                  className="h-4 w-4 accent-indigo-600"
                />
                <span>This product has variations</span>
              </label>
            </div>

            {hasVariations ? (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => { setAttrRows(preset.attrs); setDirty(true); }}
                      className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="space-y-2">
                  {attrRows.map((row, idx) => (
                    <div key={idx} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
                      <Input
                        placeholder="Attribute (e.g. Colour)"
                        value={row.name}
                        onChange={(e) => setAttrRows((prev) => prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r)))}
                      />
                      <Input
                        placeholder="Values comma-separated (e.g. Black, Blue)"
                        value={row.values}
                        onChange={(e) => setAttrRows((prev) => prev.map((r, i) => (i === idx ? { ...r, values: e.target.value } : r)))}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setAttrRows((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setAttrRows((prev) => [...prev, { name: '', values: '' }])}>
                    <Plus className="h-4 w-4" /> Add Attribute
                  </Button>
                  <Button type="button" size="sm" onClick={generateCombinations}>
                    <Wand2 className="h-4 w-4" /> Generate Combinations
                  </Button>
                </div>

                {/* Section 5 — Variant Management Table */}
                {variants.length > 0 ? (
                  <div className="space-y-3 border-t border-slate-200 pt-4">
                    <div className="flex flex-wrap items-end gap-2 rounded-lg bg-slate-50 p-3">
                      <Input label="Bulk MRP (₹)" type="number" min="0" value={bulkMrp} onChange={(e) => setBulkMrp(e.target.value)} />
                      <Input label="Bulk Price (₹)" type="number" min="0" value={bulkPrice} onChange={(e) => setBulkPrice(e.target.value)} />
                      <Input label="Bulk Stock" type="number" min="0" value={bulkStock} onChange={(e) => setBulkStock(e.target.value)} />
                      <Button type="button" size="sm" variant="outline" onClick={applyBulkToSelected}>
                        Apply to Selected
                      </Button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[760px] text-left text-xs">
                        <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                          <tr>
                            <th className="px-2 py-2">Sel</th>
                            <th className="px-2 py-2">Variant</th>
                            <th className="px-2 py-2">Seller SKU</th>
                            <th className="px-2 py-2">MRP (₹)</th>
                            <th className="px-2 py-2">Selling Price (₹)</th>
                            <th className="px-2 py-2">Off</th>
                            <th className="px-2 py-2">Stock</th>
                            <th className="px-2 py-2">Enabled</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {variants.map((v, idx) => (
                            <tr key={v.key} className={!v.enabled ? 'opacity-50' : ''}>
                              <td className="px-2 py-2">
                                <input
                                  type="checkbox"
                                  checked={v.selected}
                                  onChange={() => setVariants((prev) => prev.map((r, i) => (i === idx ? { ...r, selected: !r.selected } : r)))}
                                />
                              </td>
                              <td className="px-2 py-2 font-medium text-slate-900">{v.label}</td>
                              <td className="px-2 py-2">
                                <input value={v.sellerSku} onChange={(e) => setVariants((prev) => prev.map((r, i) => (i === idx ? { ...r, sellerSku: e.target.value } : r)))} className="w-36 rounded border border-slate-300 px-2 py-1" />
                              </td>
                              <td className="px-2 py-2">
                                <input type="number" min="0" value={v.mrpInr} onChange={(e) => setVariants((prev) => prev.map((r, i) => (i === idx ? { ...r, mrpInr: e.target.value } : r)))} className="w-24 rounded border border-slate-300 px-2 py-1" />
                              </td>
                              <td className="px-2 py-2">
                                <input type="number" min="0" value={v.priceInr} onChange={(e) => setVariants((prev) => prev.map((r, i) => (i === idx ? { ...r, priceInr: e.target.value } : r)))} className="w-24 rounded border border-slate-300 px-2 py-1" />
                              </td>
                              <td className="px-2 py-2 text-emerald-700 font-semibold">{discountPct(v.priceInr, v.mrpInr)}%</td>
                              <td className="px-2 py-2">
                                <input type="number" min="0" value={v.stock} onChange={(e) => setVariants((prev) => prev.map((r, i) => (i === idx ? { ...r, stock: e.target.value } : r)))} className="w-20 rounded border border-slate-300 px-2 py-1" />
                              </td>
                              <td className="px-2 py-2">
                                <input
                                  type="checkbox"
                                  checked={v.enabled}
                                  onChange={() => setVariants((prev) => prev.map((r, i) => (i === idx ? { ...r, enabled: !r.enabled } : r)))}
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              /* Section 4 (Simple) — Pricing & Inventory */
              <div className="grid gap-4 border-t border-slate-200 pt-4 sm:grid-cols-3">
                <div className="space-y-1">
                  <Input label="Seller SKU" value={simpleSku} placeholder={suggestedSku} onChange={(e) => { setSimpleSku(e.target.value); setDirty(true); }} />
                  <button
                    type="button"
                    onClick={() => { setSimpleSku(suggestedSku); setDirty(true); }}
                    className="text-[11px] font-medium text-indigo-600 hover:underline"
                  >
                    Auto-generate SKU ({suggestedSku})
                  </button>
                </div>
                <Input label="MRP (₹)" type="number" min="0" value={simpleMrp} onChange={(e) => { setSimpleMrp(e.target.value); setDirty(true); }} required />
                <Input label={`Selling Price (₹)${discountPct(simplePrice, simpleMrp) > 0 ? ` — ${discountPct(simplePrice, simpleMrp)}% off` : ''}`} type="number" min="0" value={simplePrice} onChange={(e) => { setSimplePrice(e.target.value); setDirty(true); }} required />
                <Input label="Initial Stock" type="number" min="0" value={simpleStock} onChange={(e) => { setSimpleStock(e.target.value); setDirty(true); }} />
                <Input label="Low-Stock Alert Threshold" type="number" min="0" value={safetyStock} onChange={(e) => { setSafetyStock(e.target.value); setDirty(true); }} />
                <Input label="Return Window (Days)" type="number" min="0" max="60" value={returnWindowDays} onChange={(e) => { setReturnWindowDays(e.target.value); setDirty(true); }} />
              </div>
            )}
          </Card>

          {/* Delivery & Return Policy (Section 5) */}
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">5. Delivery &amp; Return Policy</h2>
              <Link to="/settings/delivery" className="text-xs font-medium text-indigo-600 hover:underline">Manage PIN Rules</Link>
            </div>
            {deliveryRules.length === 0 ? (
              <p className="text-sm text-amber-700">No delivery rules configured yet. Add serviceable PIN codes in Delivery Settings so buyers can check delivery.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {deliveryRules.map((r) => (
                  <div key={r.id} className="flex flex-wrap justify-between rounded-lg bg-slate-50 px-3 py-2">
                    <span className="font-mono text-slate-700">PINs: {r.pinCodes.join(', ')}</span>
                    <span className="font-semibold text-slate-900">{formatPaiseToInr(r.shippingChargePaise)} · {r.estimatedMinDays}–{r.estimatedMaxDays} days</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Review & Submit (Section 6) */}
          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-slate-900">6. Review &amp; Submit</h2>
            <div className="grid gap-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700 sm:grid-cols-4">
              <div><span className="text-[11px] uppercase text-slate-500">Product</span><p className="font-semibold text-slate-900">{name || '—'}</p></div>
              <div><span className="text-[11px] uppercase text-slate-500">Images</span><p className="font-semibold text-slate-900">{images.filter((i) => i.status === 'ready').length} / {MAX_PRODUCT_IMAGES}</p></div>
              <div><span className="text-[11px] uppercase text-slate-500">Configuration</span><p className="font-semibold text-slate-900">{hasVariations ? `${variants.filter((v) => v.enabled).length} variants` : 'Simple product'}</p></div>
              <div><span className="text-[11px] uppercase text-slate-500">Return Window</span><p className="font-semibold text-slate-900">{returnWindowDays || '7'} days</p></div>
              {!hasVariations ? (
                <>
                  <div><span className="text-[11px] uppercase text-slate-500">SKU</span><p className="font-mono text-xs font-semibold text-slate-900">{(simpleSku.trim() || suggestedSku).toUpperCase()}</p></div>
                  <div><span className="text-[11px] uppercase text-slate-500">MRP</span><p className="font-semibold text-slate-900">{simpleMrp ? `₹${simpleMrp}` : '—'}</p></div>
                  <div><span className="text-[11px] uppercase text-slate-500">Selling Price</span><p className="font-semibold text-slate-900">{simplePrice ? `₹${simplePrice}` : '—'}{discountPct(simplePrice, simpleMrp) > 0 ? ` (${discountPct(simplePrice, simpleMrp)}% off)` : ''}</p></div>
                  <div><span className="text-[11px] uppercase text-slate-500">Initial Stock</span><p className="font-semibold text-slate-900">{simpleStock || '0'} units</p></div>
                </>
              ) : null}
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button variant="outline" disabled={busy} onClick={() => handleUnifiedSubmit(false)}>
                {busy ? 'Saving...' : 'Save Draft'}
              </Button>
              <Button disabled={busy} onClick={() => handleUnifiedSubmit(true)}>
                {busy ? 'Submitting...' : 'Submit for Approval'}
              </Button>
            </div>
            <p className="text-right text-[11px] text-slate-500">
              Prepared listings remain safely inactive until administrator approval — no manual Product ID copy-paste required.
            </p>
          </Card>
        </>
      ) : null}
    </div>
  );
}
