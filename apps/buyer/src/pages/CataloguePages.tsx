import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Badge, Button, Card, EmptyState, Input, Skeleton } from '@marketplace/ui';
import { formatPaiseToInr } from '@marketplace/utilities';
import { Heart, Package, ShoppingCart, Trash2 } from 'lucide-react';
import { apiClient, appConfig } from '../lib/api';
import { useAuthStore } from '../stores/authStore';

const SAVED_PIN_KEY = 'skinfinity_delivery_pin';

interface ProductSummary {
  id: string;
  name: string;
  slug: string;
  brandName?: string;
  primaryImageId?: string;
  primaryImageUrl?: string | null;
  imageUrls?: string[];
  lowestPricePaise?: number;
  mrpPaise?: number;
  discountPercent?: number;
  inStock?: boolean;
  hasActiveOffer?: boolean;
}

function resolvePublicImageUrl(product: {
  primaryImageUrl?: string | null;
  imageUrls?: string[];
  primaryImageId?: string;
}): string | null {
  const raw = product.primaryImageUrl ?? product.imageUrls?.[0] ?? null;
  const apiOrigin = appConfig.apiBaseUrl.replace(/\/api\/v1\/?$/, '');
  if (raw) {
    if (/^https?:\/\//i.test(raw)) return raw;
    return `${apiOrigin}${raw.startsWith('/') ? raw : `/${raw}`}`;
  }
  if (product.primaryImageId) {
    return `${appConfig.apiBaseUrl}/files/public/${product.primaryImageId}`;
  }
  return null;
}

function resolveAssetUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const apiOrigin = appConfig.apiBaseUrl.replace(/\/api\/v1\/?$/, '');
  return `${apiOrigin}${pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`}`;
}

interface CategoryRecord {
  id: string;
  name: string;
  slug: string;
  description?: string;
}

interface BrandRecord {
  id: string;
  name: string;
  slug: string;
  description?: string;
}

function ProductGrid({ items }: { items: ProductSummary[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((product) => {
        const imageUrl = resolvePublicImageUrl(product);
        return (
        <Link key={product.id} to={`/product/${product.slug}`}>
          <Card className="flex h-full flex-col overflow-hidden p-0 transition-shadow hover:shadow-md">
            <div className="flex aspect-square items-center justify-center bg-slate-100">
              {imageUrl ? (
                <img
                  src={imageUrl}
                  alt={product.name}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
              ) : (
                <Package className="h-10 w-10 text-slate-500" aria-hidden="true" />
              )}
            </div>
            <div className="flex flex-1 flex-col p-4">
              <p className="line-clamp-2 text-sm font-semibold text-slate-900">{product.name}</p>
              {product.brandName ? (
                <p className="mt-0.5 text-xs text-slate-600">{product.brandName}</p>
              ) : null}
              <div className="mt-auto flex flex-wrap items-baseline justify-between gap-2 pt-3">
                {typeof product.lowestPricePaise === 'number' ? (
                  <div className="flex flex-wrap items-baseline gap-1.5">
                    <span className="text-base font-bold text-slate-900">
                      {formatPaiseToInr(product.lowestPricePaise)}
                    </span>
                    {typeof product.mrpPaise === 'number' && product.mrpPaise > product.lowestPricePaise ? (
                      <>
                        <span className="text-xs text-slate-600 line-through">
                          {formatPaiseToInr(product.mrpPaise)}
                        </span>
                        <Badge tone="success">
                          {product.discountPercent || Math.round(((product.mrpPaise - product.lowestPricePaise) / product.mrpPaise) * 100)}% off
                        </Badge>
                      </>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-xs text-slate-600">Check offers</p>
                )}
                {product.hasActiveOffer && product.inStock === false ? <Badge tone="danger">Out of stock</Badge> : null}
              </div>
            </div>
          </Card>
        </Link>
        );
      })}
    </div>
  );
}

export function ProductsPage({ title = 'All Products', description = 'Browse approved products from sellers on Sk infinity.' }: { title?: string; description?: string }) {
  const { slug, sellerSlug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const sort = searchParams.get('sort') || 'newest';
  const category = title === 'Category' && slug ? slug : (searchParams.get('category') || '');
  const brand = title === 'Brand' && slug ? slug : (searchParams.get('brand') || '');
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const inStock = searchParams.get('inStock') === 'true';

  const updateParam = (key: string, value: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    }, { replace: true });
  };

  const clearFilters = () => setSearchParams({}, { replace: true });

  const catsQuery = useQuery({
    queryKey: ['buyer', 'categories'],
    queryFn: () => apiClient.get<{ success: boolean; data: CategoryRecord[] }>('/categories'),
  });
  const brandsQuery = useQuery({
    queryKey: ['buyer', 'brands'],
    queryFn: () => apiClient.get<{ success: boolean; data: BrandRecord[] }>('/brands'),
  });

  const queryKey = ['buyer', 'products', title, slug ?? sellerSlug ?? 'all', sort, category, brand, minPrice, maxPrice, inStock];
  const { data, isLoading, isError } = useQuery({
    queryKey,
    queryFn: () => {
      if (sellerSlug) {
        return apiClient.get<{ success: boolean; data: { products?: ProductSummary[] } | ProductSummary[] }>(
          `/sellers/${encodeURIComponent(sellerSlug)}`,
        );
      }
      const qs = new URLSearchParams({ sort, limit: '24' });
      if (category) qs.set('category', category);
      if (brand) qs.set('brand', brand);
      if (minPrice) qs.set('minPrice', minPrice);
      if (maxPrice) qs.set('maxPrice', maxPrice);
      if (inStock) qs.set('inStock', 'true');
      return apiClient.get<{ success: boolean; data: ProductSummary[] }>(`/products?${qs.toString()}`);
    },
  });

  const rawData = data?.data;
  const items: ProductSummary[] = Array.isArray(rawData)
    ? rawData
    : (rawData?.products ?? []);

  const hasFilters = Boolean(
    (title !== 'Category' && category) ||
    (title !== 'Brand' && brand) ||
    minPrice ||
    maxPrice ||
    inStock ||
    sort !== 'newest',
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{slug ? slug.replace(/-/g, ' ') : title}</h1>
          <p className="text-sm text-slate-600">{description}</p>
        </div>
        <select
          aria-label="Sort products"
          value={sort}
          onChange={(e) => updateParam('sort', e.target.value)}
          className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700"
        >
          <option value="newest">Newest</option>
          <option value="price_asc">Price: Low to High</option>
          <option value="price_desc">Price: High to Low</option>
        </select>
      </div>

      {!sellerSlug ? (
        <Card className="flex flex-wrap items-end gap-3 p-4">
          {title !== 'Category' ? (
            <div>
              <label htmlFor="filterCat" className="mb-1 block text-xs font-medium text-slate-700">Category</label>
              <select
                id="filterCat"
                value={category}
                onChange={(e) => updateParam('category', e.target.value)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-800"
              >
                <option value="">All Categories</option>
                {(catsQuery.data?.data ?? []).map((c) => (
                  <option key={c.id} value={c.slug}>{c.name}</option>
                ))}
              </select>
            </div>
          ) : null}
          {title !== 'Brand' ? (
            <div>
              <label htmlFor="filterBrand" className="mb-1 block text-xs font-medium text-slate-700">Brand</label>
              <select
                id="filterBrand"
                value={brand}
                onChange={(e) => updateParam('brand', e.target.value)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-800"
              >
                <option value="">All Brands</option>
                {(brandsQuery.data?.data ?? []).map((b) => (
                  <option key={b.id} value={b.slug}>{b.name}</option>
                ))}
              </select>
            </div>
          ) : null}
          <div>
            <label htmlFor="filterMinPrice" className="mb-1 block text-xs font-medium text-slate-700">Min ₹</label>
            <input
              id="filterMinPrice"
              type="number"
              min="0"
              inputMode="numeric"
              placeholder="0"
              value={minPrice}
              onChange={(e) => updateParam('minPrice', e.target.value)}
              className="h-9 w-24 rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="filterMaxPrice" className="mb-1 block text-xs font-medium text-slate-700">Max ₹</label>
            <input
              id="filterMaxPrice"
              type="number"
              min="0"
              inputMode="numeric"
              placeholder="Any"
              value={maxPrice}
              onChange={(e) => updateParam('maxPrice', e.target.value)}
              className="h-9 w-24 rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
            />
          </div>
          <label className="flex h-9 cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={inStock}
              onChange={(e) => updateParam('inStock', e.target.checked ? 'true' : '')}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            In stock only
          </label>
          {hasFilters ? (
            <Button size="sm" variant="outline" onClick={clearFilters}>Clear Filters</Button>
          ) : null}
        </Card>
      ) : null}

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-64 w-full" />)}
        </div>
      ) : isError ? (
        <Card className="p-4 text-sm text-rose-700">Unable to load products right now.</Card>
      ) : items.length > 0 ? (
        <ProductGrid items={items} />
      ) : (
        <EmptyState
          title="No matching products"
          description="Try adjusting your filters or browse all approved products."
          action={hasFilters ? <Button variant="outline" onClick={clearFilters}>Clear Filters</Button> : undefined}
        />
      )}
    </div>
  );
}

export function CategoriesPage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['buyer', 'categories'],
    queryFn: () => apiClient.get<{ success: boolean; data: CategoryRecord[] }>('/categories'),
  });
  const items = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Categories</h1>
        <p className="text-sm text-slate-600">Explore products organized by category on Sk infinity.</p>
      </div>
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-24 w-full" />)}
        </div>
      ) : isError ? (
        <Card className="p-4 text-sm text-rose-700">Unable to load categories right now.</Card>
      ) : items.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((cat) => (
            <Link key={cat.id} to={`/category/${cat.slug}`}>
              <Card className="h-full transition-shadow hover:shadow-md">
                <h2 className="text-base font-semibold text-slate-900">{cat.name}</h2>
                {cat.description ? <p className="mt-1 text-sm text-slate-600">{cat.description}</p> : null}
              </Card>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No categories available yet"
          description="Categories added by the marketplace team will appear here soon."
        />
      )}
    </div>
  );
}

export function BrandsPage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['buyer', 'brands'],
    queryFn: () => apiClient.get<{ success: boolean; data: BrandRecord[] }>('/brands'),
  });
  const items = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Brands</h1>
        <p className="text-sm text-slate-600">Discover verified brands available on Sk infinity.</p>
      </div>
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-24 w-full" />)}
        </div>
      ) : isError ? (
        <Card className="p-4 text-sm text-rose-700">Unable to load brands right now.</Card>
      ) : items.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((brand) => (
            <Link key={brand.id} to={`/brand/${brand.slug}`}>
              <Card className="h-full transition-shadow hover:shadow-md">
                <h2 className="text-base font-semibold text-slate-900">{brand.name}</h2>
                {brand.description ? <p className="mt-1 text-sm text-slate-600">{brand.description}</p> : null}
              </Card>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No brands available yet"
          description="Approved brands will appear here once added to the catalogue."
        />
      )}
    </div>
  );
}

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const sort = params.get('sort') || 'newest';
  const inStock = params.get('inStock') === 'true';
  const [draftQ, setDraftQ] = useState(query);

  useEffect(() => {
    setDraftQ(query);
  }, [query]);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['buyer', 'search', query, sort, inStock],
    queryFn: () => {
      const qs = new URLSearchParams({ sort, limit: '24' });
      if (query.trim()) qs.set('q', query.trim());
      if (inStock) qs.set('inStock', 'true');
      return apiClient.get<{ success: boolean; data: ProductSummary[] }>(`/search?${qs.toString()}`);
    },
  });
  const items = data?.data ?? [];

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams(params);
    if (draftQ.trim()) next.set('q', draftQ.trim());
    else next.delete('q');
    setParams(next, { replace: true });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {query ? `Results for "${query}"` : 'Search Products'}
        </h1>
        <p className="text-sm text-slate-600">Search by product name or brand across approved listings on Sk infinity.</p>
      </div>
      <form onSubmit={submitSearch} className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="Search products"
          placeholder="Search products or brands..."
          value={draftQ}
          onChange={(e) => setDraftQ(e.target.value)}
          className="max-w-sm"
        />
        <Button type="submit">Search</Button>
        {query || inStock || sort !== 'newest' ? (
          <Button type="button" variant="outline" onClick={() => { setDraftQ(''); setParams({}, { replace: true }); }}>
            Clear
          </Button>
        ) : null}
        <select
          aria-label="Sort search results"
          value={sort}
          onChange={(e) => {
            const next = new URLSearchParams(params);
            next.set('sort', e.target.value);
            setParams(next, { replace: true });
          }}
          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700"
        >
          <option value="newest">Newest</option>
          <option value="price_asc">Price: Low to High</option>
          <option value="price_desc">Price: High to Low</option>
        </select>
        <label className="flex h-10 cursor-pointer items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={inStock}
            onChange={(e) => {
              const next = new URLSearchParams(params);
              if (e.target.checked) next.set('inStock', 'true');
              else next.delete('inStock');
              setParams(next, { replace: true });
            }}
            className="h-4 w-4 rounded border-slate-300 text-indigo-600"
          />
          In stock only
        </label>
      </form>
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-64 w-full" />)}
        </div>
      ) : isError ? (
        <Card className="p-4 text-sm text-rose-700">Search is temporarily unavailable. Please try again.</Card>
      ) : items.length > 0 ? (
        <ProductGrid items={items} />
      ) : (
        <EmptyState
          title={query ? 'No matching products found' : 'Try searching for a product or brand'}
          description="Check the spelling or clear filters to explore available products."
          action={query ? <Button variant="outline" onClick={() => { setDraftQ(''); setParams({}, { replace: true }); }}>Clear Search</Button> : undefined}
        />
      )}
    </div>
  );
}

export function WishlistPage() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const queryClient = useQueryClient();
  const { data, isLoading, isError } = useQuery({
    queryKey: ['buyer', 'wishlist'],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: Array<{ id: string; product?: ProductSummary; productId?: string }> }>('/wishlist', accessToken ?? undefined),
  });
  const removeMutation = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/wishlist/items/${id}`, accessToken ?? undefined),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['buyer', 'wishlist'] }),
  });

  const items = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Wishlist</h1>
        <p className="text-sm text-slate-600">Your saved items on Sk infinity.</p>
      </div>
      {isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : isError ? (
        <Card className="p-4 text-sm text-rose-700">Unable to load your wishlist right now.</Card>
      ) : items.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <Card key={item.id} className="flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-slate-900">{item.product?.name ?? 'Saved product'}</p>
                {item.product?.slug ? (
                  <Link to={`/product/${item.product.slug}`} className="text-xs text-indigo-600 hover:underline">
                    View product
                  </Link>
                ) : null}
              </div>
              <Button variant="outline" size="sm" onClick={() => removeMutation.mutate(item.id)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          title="Your wishlist is empty"
          description="Save products you love to revisit them anytime."
          action={<Link to="/products"><Button>Browse Products</Button></Link>}
        />
      )}
    </div>
  );
}

export function OffersPage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['buyer', 'homepage'],
    queryFn: () =>
      apiClient.get<{
        success: boolean;
        data: {
          promotions?: Array<{ _id?: string; id?: string; title?: string; name?: string; description?: string }>;
          newArrivals?: ProductSummary[];
        };
      }>('/homepage'),
  });
  const promotions = data?.data?.promotions ?? [];
  const arrivals = data?.data?.newArrivals ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Offers &amp; Promotions</h1>
        <p className="text-sm text-slate-600">Live promotions and latest approved products on Sk infinity.</p>
      </div>
      {isLoading ? <Skeleton className="h-40 w-full" /> : isError ? (
        <Card className="p-4 text-sm text-rose-700">Unable to load offers right now.</Card>
      ) : (
        <>
          {promotions.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2">
              {promotions.map((promo, i) => (
                <Card key={promo.id ?? promo._id ?? i} className="space-y-1">
                  <Badge tone="success">Active Promotion</Badge>
                  <h2 className="text-lg font-semibold text-slate-900">{promo.title ?? promo.name ?? 'Special Offer'}</h2>
                  {promo.description ? <p className="text-sm text-slate-600">{promo.description}</p> : null}
                </Card>
              ))}
            </div>
          ) : (
            <EmptyState title="No active promotions right now" description="Explore our latest approved products below." />
          )}
          {arrivals.length > 0 ? (
            <div className="space-y-3">
              <h2 className="text-lg font-bold text-slate-900">Latest Arrivals</h2>
              <ProductGrid items={arrivals} />
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

export function CatalogueSectionPage({
  title,
  description,
  emptyTitle,
  emptyDescription,
  badge,
}: {
  title: string;
  description: string;
  emptyTitle: string;
  emptyDescription: string;
  badge?: string;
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
      <EmptyState title={emptyTitle} description={emptyDescription} />
    </div>
  );
}

interface ProductVariantOption {
  id: string;
  variantCode: string;
  size?: string | null;
  colour?: string | null;
  weightOrVolume?: string | null;
  attributes?: Record<string, string | number>;
  imageUrls?: string[];
  isActive?: boolean;
}

interface ProductDetailResponse {
  product: {
    id: string;
    name: string;
    slug: string;
    description?: string;
    shortDescription?: string;
    attributes?: Record<string, string | number | boolean>;
    primaryImageUrl?: string | null;
    imageUrls?: string[];
  };
  variants?: ProductVariantOption[];
  offers?: Array<{
    listingId: string;
    variantId?: string | null;
    sellerStoreName?: string;
    sellerName?: string;
    sellingPricePaise: number;
    mrpPaise: number;
    discountPercent?: number;
    returnWindowDays?: number;
    inStock?: boolean;
    availableQuantity?: number;
  }>;
  defaultListingId?: string | null;
}

export function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const accessToken = useAuthStore((s) => s.accessToken);
  const [pinCode, setPinCode] = useState(() => {
    try {
      return localStorage.getItem(SAVED_PIN_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [pinStatus, setPinStatus] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [isSavingWish, setIsSavingWish] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [selectedListingId, setSelectedListingId] = useState<string>('');
  const [activeImageIdx, setActiveImageIdx] = useState(0);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['buyer', 'product', slug],
    enabled: Boolean(slug),
    queryFn: () => apiClient.get<{ success: boolean; data: ProductDetailResponse }>(`/products/slug/${slug}`),
  });

  const payload = data?.data;
  const product = payload?.product;
  const variants = (payload?.variants ?? []).filter((v) => v.isActive !== false);
  const allOffers = payload?.offers ?? [];
  const activeVariant =
    variants.find((v) => v.id === selectedVariantId) ??
    (variants.length > 0 ? variants[0] : undefined);
  const offers = activeVariant
    ? allOffers.filter((o) => o.variantId === activeVariant.id)
    : allOffers;
  const activeOffer =
    offers.find((o) => o.listingId === selectedListingId) ??
    offers.find((o) => o.listingId === payload?.defaultListingId) ??
    offers[0];
  const variantGallery = (activeVariant?.imageUrls ?? []).map(resolveAssetUrl);
  const baseGallery = (product?.imageUrls ?? []).map(resolveAssetUrl);
  const galleryUrls = variantGallery.length > 0 ? variantGallery : baseGallery;
  const activeImageUrl =
    galleryUrls[activeImageIdx] ??
    galleryUrls[0] ??
    (product?.primaryImageUrl ? resolveAssetUrl(product.primaryImageUrl) : null);

  const runPinCheck = useCallback(
    async (pin: string, listingId: string) => {
      try {
        const res = await apiClient.get<{
          success: boolean;
          data: {
            serviceable: boolean;
            estimatedMinDays?: number;
            estimatedMaxDays?: number;
            shippingChargePaise?: number;
            freeShippingThresholdPaise?: number | null;
          };
        }>(
          `/listings/${listingId}/serviceability?pincode=${encodeURIComponent(pin)}`,
        );
        if (res.data.serviceable) {
          const daysLabel =
            typeof res.data.estimatedMinDays === 'number' && typeof res.data.estimatedMaxDays === 'number'
              ? `${res.data.estimatedMinDays}–${res.data.estimatedMaxDays} days`
              : `${res.data.estimatedMaxDays ?? res.data.estimatedMinDays ?? 5} days`;
          const shipLabel =
            typeof res.data.shippingChargePaise === 'number'
              ? res.data.shippingChargePaise === 0
                ? ' (Free shipping)'
                : ` (${formatPaiseToInr(res.data.shippingChargePaise)} shipping)`
              : '';
          setPinStatus(`Deliverable in ${daysLabel}${shipLabel}.`);
        } else {
          setPinStatus('This seller does not currently deliver to this PIN code.');
        }
      } catch {
        setPinStatus('Unable to check delivery right now.');
      }
    },
    [],
  );

  // Auto-revalidate saved PIN when the active seller offer changes
  useEffect(() => {
    const clean = pinCode.trim();
    if (activeOffer?.listingId && /^[1-9][0-9]{5}$/.test(clean)) {
      void runPinCheck(clean, activeOffer.listingId);
    }
  }, [activeOffer?.listingId, pinCode, runPinCheck]);

  const checkPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pinCode.trim();
    if (!/^[1-9][0-9]{5}$/.test(clean)) {
      setPinStatus('Enter a valid 6-digit Indian PIN code.');
      return;
    }
    try {
      localStorage.setItem(SAVED_PIN_KEY, clean);
    } catch {
      // ignore storage errors
    }
    if (!activeOffer) {
      setPinStatus('No active seller offer available to check delivery.');
      return;
    }
    await runPinCheck(clean, activeOffer.listingId);
  };

  const addToCart = async (goToCart = false) => {
    if (!accessToken) {
      setActionMsg('Please sign in first to add items to your cart.');
      return;
    }
    if (!activeOffer || isAdding) return;
    setIsAdding(true);
    try {
      await apiClient.post('/cart/items', { listingId: activeOffer.listingId, quantity }, accessToken);
      if (goToCart) {
        navigate('/cart');
      } else {
        setActionMsg(`Added ${quantity} item(s) to your cart.`);
      }
    } catch {
      setActionMsg('Could not add item to cart. Please try again.');
    } finally {
      setIsAdding(false);
    }
  };

  const addToWishlist = async () => {
    if (!accessToken || !product) {
      setActionMsg('Please sign in first to save items to your wishlist.');
      return;
    }
    if (isSavingWish) return;
    setIsSavingWish(true);
    try {
      await apiClient.post('/wishlist/items', { productId: product.id, listingId: activeOffer?.listingId }, accessToken);
      setActionMsg('Saved to your wishlist.');
    } catch {
      setActionMsg('Could not update wishlist.');
    } finally {
      setIsSavingWish(false);
    }
  };

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (isError || !product) {
    return (
      <EmptyState
        title="Product unavailable"
        description="This product could not be found or is no longer available."
        action={<Link to="/products"><Button variant="outline">Browse Products</Button></Link>}
      />
    );
  }

  const offerInStock = activeOffer
    ? activeOffer.inStock ?? (typeof activeOffer.availableQuantity === 'number' ? activeOffer.availableQuantity > 0 : false)
    : false;
  const maxQty = activeOffer && typeof activeOffer.availableQuantity === 'number'
    ? Math.max(1, Math.min(10, activeOffer.availableQuantity))
    : 10;
  const specEntries = Object.entries(product.attributes ?? {}).filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '');

  return (
    <div className="space-y-6">
      <Link to="/products" className="text-sm font-medium text-indigo-600 hover:underline">
        ← Back to products
      </Link>
      <Card className="grid gap-6 md:grid-cols-2">
        <div className="space-y-3">
          <div className="flex aspect-square items-center justify-center overflow-hidden rounded-xl bg-slate-100">
            {activeImageUrl ? (
              <img
                src={activeImageUrl}
                alt={product.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <Package className="h-16 w-16 text-slate-500" aria-hidden="true" />
            )}
          </div>
          {galleryUrls.length > 1 ? (
            <div className="grid grid-cols-5 gap-2">
              {galleryUrls.map((url, idx) => (
                <button
                  key={url}
                  type="button"
                  aria-label={`View image ${idx + 1} of ${product.name}`}
                  onClick={() => setActiveImageIdx(idx)}
                  className={`aspect-square overflow-hidden rounded-lg border-2 ${
                    idx === activeImageIdx ? 'border-indigo-600' : 'border-slate-200'
                  }`}
                >
                  <img src={url} alt={`${product.name} ${idx + 1}`} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="space-y-4">
          <h1 className="text-2xl font-bold text-slate-900">{product.name}</h1>
          {product.shortDescription ? <p className="text-sm font-medium text-slate-700">{product.shortDescription}</p> : null}
          {product.description ? <p className="text-sm text-slate-600">{product.description}</p> : null}

          {variants.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Select Variant</p>
              <div className="flex flex-wrap gap-2">
                {variants.map((v) => {
                  const vLabel = [v.colour, v.size, v.weightOrVolume].filter(Boolean).join(' / ') || v.variantCode;
                  const vHasOffer = allOffers.some((o) => o.variantId === v.id && o.inStock !== false);
                  const isSelected = activeVariant?.id === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setSelectedVariantId(v.id);
                        setSelectedListingId('');
                        setActiveImageIdx(0);
                        setQuantity(1);
                      }}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        isSelected
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                          : vHasOffer
                            ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                            : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      {vLabel}{!vHasOffer ? ' (OOS)' : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {activeOffer ? (
            <div className="space-y-1">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900">{formatPaiseToInr(activeOffer.sellingPricePaise)}</span>
                {activeOffer.mrpPaise > activeOffer.sellingPricePaise ? (
                  <>
                    <span className="text-sm text-slate-600 line-through">{formatPaiseToInr(activeOffer.mrpPaise)}</span>
                    <Badge tone="success">
                      {Math.round(((activeOffer.mrpPaise - activeOffer.sellingPricePaise) / activeOffer.mrpPaise) * 100)}% off
                    </Badge>
                  </>
                ) : null}
              </div>
              <p className="text-xs text-slate-600">
                {typeof activeOffer.returnWindowDays === 'number'
                  ? activeOffer.returnWindowDays > 0
                    ? `${activeOffer.returnWindowDays}-day return policy`
                    : 'Non-returnable item'
                  : '7-day return policy'}
                {typeof activeOffer.availableQuantity === 'number' && offerInStock
                  ? ` · ${activeOffer.availableQuantity} in stock`
                  : ''}
              </p>
            </div>
          ) : null}

          {offers.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Select Seller Offer</p>
              {offers.map((offer) => (
                <button
                  key={offer.listingId}
                  type="button"
                  onClick={() => {
                    setSelectedListingId(offer.listingId);
                    setQuantity(1);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg border p-3 text-left text-sm ${
                    activeOffer?.listingId === offer.listingId
                      ? 'border-indigo-600 bg-indigo-50'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span>
                    <span className="font-semibold text-slate-900">
                      {offer.sellerStoreName ?? offer.sellerName ?? 'Verified Seller'}
                    </span>
                    <span className="ml-2 text-xs text-slate-600">
                      {offer.inStock === false ? '(Out of stock)' : '(In stock)'}
                    </span>
                  </span>
                  <span className="font-bold text-slate-900">{formatPaiseToInr(offer.sellingPricePaise)}</span>
                </button>
              ))}
            </div>
          ) : (
            <Badge tone="warning">Currently out of stock</Badge>
          )}

          <form onSubmit={checkPin} className="flex gap-2">
            <Input
              aria-label="Delivery PIN code"
              inputMode="numeric"
              placeholder="Enter 6-digit PIN code"
              maxLength={6}
              value={pinCode}
              onChange={(e) => setPinCode(e.target.value)}
            />
            <Button type="submit" variant="outline">Check</Button>
          </form>
          {pinStatus ? <p className="text-xs text-slate-700">{pinStatus}</p> : null}
          {actionMsg ? <p className="text-xs font-medium text-indigo-700">{actionMsg}</p> : null}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {offerInStock ? (
              <div className="flex items-center gap-2">
                <label htmlFor="pdpQty" className="text-xs font-medium text-slate-700">Qty</label>
                <select
                  id="pdpQty"
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
                >
                  {Array.from({ length: maxQty }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </div>
            ) : null}
            <Button onClick={() => void addToCart(false)} disabled={!activeOffer || !offerInStock || isAdding}>
              <ShoppingCart className="h-4 w-4" />
              <span>{isAdding ? 'Adding...' : 'Add to Cart'}</span>
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                if (!accessToken) {
                  setActionMsg('Please sign in first to buy this item.');
                  return;
                }
                if (!activeOffer) return;
                navigate(`/checkout?buyNowListingId=${encodeURIComponent(activeOffer.listingId)}&qty=${quantity}`);
              }}
              disabled={!activeOffer || !offerInStock}
            >
              Buy Now
            </Button>
            <Button variant="outline" onClick={() => void addToWishlist()} disabled={isSavingWish}>
              <Heart className="h-4 w-4" />
              <span>{isSavingWish ? 'Saving...' : 'Save to Wishlist'}</span>
            </Button>
          </div>

          {specEntries.length > 0 ? (
            <div className="border-t border-slate-200 pt-4">
              <h2 className="mb-2 text-sm font-semibold text-slate-900">Specifications</h2>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                {specEntries.map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-slate-600">{k}</dt>
                    <dd className="font-medium text-slate-900">{String(v)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}
        </div>
      </Card>
    </div>
  );
}

export function InfoPolicyPage({ title, summary }: { title: string; summary: string }) {
  return (
    <Card className="mx-auto max-w-3xl space-y-3">
      <Badge tone="info">Policy Draft</Badge>
      <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
      <p className="text-sm leading-relaxed text-slate-600">{summary}</p>
    </Card>
  );
}
