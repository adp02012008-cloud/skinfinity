import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Badge, Button, Card, EmptyState, Input, Skeleton } from '@marketplace/ui';
import { formatPaiseToInr } from '@marketplace/utilities';
import { Heart, Package, ShoppingCart, Trash2 } from 'lucide-react';
import { apiClient, appConfig } from '../lib/api';
import { useAuthStore } from '../stores/authStore';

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
  inStock?: boolean;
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
                <Package className="h-10 w-10 text-slate-300" />
              )}
            </div>
            <div className="flex flex-1 flex-col p-4">
              <p className="line-clamp-2 text-sm font-semibold text-slate-900">{product.name}</p>
              {product.brandName ? (
                <p className="mt-0.5 text-xs text-slate-500">{product.brandName}</p>
              ) : null}
              <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                {typeof product.lowestPricePaise === 'number' ? (
                  <p className="text-base font-bold text-slate-900">
                    {formatPaiseToInr(product.lowestPricePaise)}
                  </p>
                ) : (
                  <p className="text-xs text-slate-500">Check offers</p>
                )}
                {product.inStock === false ? <Badge tone="danger">Out of stock</Badge> : null}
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
  const [sort, setSort] = useState('newest');
  const queryKey = ['buyer', 'products', title, slug ?? sellerSlug ?? 'all', sort];
  const { data, isLoading, isError } = useQuery({
    queryKey,
    queryFn: () => {
      if (sellerSlug) {
        return apiClient.get<{ success: boolean; data: { products?: ProductSummary[] } | ProductSummary[] }>(
          `/sellers/${encodeURIComponent(sellerSlug)}`,
        );
      }
      const qs = new URLSearchParams({ sort, limit: '24' });
      if (slug && title === 'Category') qs.set('category', slug);
      if (slug && title === 'Brand') qs.set('brand', slug);
      return apiClient.get<{ success: boolean; data: ProductSummary[] }>(`/products?${qs.toString()}`);
    },
  });

  const rawData = data?.data;
  const items: ProductSummary[] = Array.isArray(rawData)
    ? rawData
    : (rawData?.products ?? []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{slug ? slug.replace(/-/g, ' ') : title}</h1>
          <p className="text-sm text-slate-600">{description}</p>
        </div>
        <select
          aria-label="Sort products"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700"
        >
          <option value="newest">Newest</option>
          <option value="price_asc">Price: Low to High</option>
          <option value="price_desc">Price: High to Low</option>
        </select>
      </div>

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
          title="No products available yet"
          description="Approved products from independent sellers will appear here automatically."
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
  const [params] = useSearchParams();
  const query = params.get('q') ?? '';
  const { data, isLoading, isError } = useQuery({
    queryKey: ['buyer', 'search', query],
    queryFn: () => apiClient.get<{ success: boolean; data: ProductSummary[] }>(`/search?q=${encodeURIComponent(query)}`),
  });
  const items = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {query ? `Results for "${query}"` : 'Search Products'}
        </h1>
        <p className="text-sm text-slate-600">Browse matching approved products across Sk infinity.</p>
      </div>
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
          description="Use the search bar above to explore available products."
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
    inStock?: boolean;
    availableQuantity?: number;
  }>;
  defaultListingId?: string | null;
}

export function ProductDetailPage() {
  const { slug } = useParams();
  const accessToken = useAuthStore((s) => s.accessToken);
  const [pinCode, setPinCode] = useState('');
  const [pinStatus, setPinStatus] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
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

  const checkPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[1-9][0-9]{5}$/.test(pinCode.trim())) {
      setPinStatus('Enter a valid 6-digit Indian PIN code.');
      return;
    }
    if (!activeOffer) {
      setPinStatus('No active seller offer available to check delivery.');
      return;
    }
    try {
      const res = await apiClient.get<{ success: boolean; data: { serviceable: boolean; estimatedDays?: number; shippingChargePaise?: number } }>(
        `/listings/${activeOffer.listingId}/serviceability?pincode=${encodeURIComponent(pinCode.trim())}`,
      );
      setPinStatus(
        res.data.serviceable
          ? `Deliverable in ~${res.data.estimatedDays ?? 5} days${typeof res.data.shippingChargePaise === 'number' ? ` (${formatPaiseToInr(res.data.shippingChargePaise)} shipping)` : ''}.`
          : 'This seller does not currently deliver to this PIN code.',
      );
    } catch {
      setPinStatus('Unable to check delivery right now.');
    }
  };

  const addToCart = async () => {
    if (!accessToken) {
      setActionMsg('Please sign in first to add items to your cart.');
      return;
    }
    if (!activeOffer) return;
    try {
      await apiClient.post('/cart/items', { listingId: activeOffer.listingId, quantity: 1 }, accessToken);
      setActionMsg('Added to your cart.');
    } catch {
      setActionMsg('Could not add item to cart. Please try again.');
    }
  };

  const addToWishlist = async () => {
    if (!accessToken || !product) {
      setActionMsg('Please sign in first to save items to your wishlist.');
      return;
    }
    try {
      await apiClient.post('/wishlist/items', { productId: product.id, listingId: activeOffer?.listingId }, accessToken);
      setActionMsg('Saved to your wishlist.');
    } catch {
      setActionMsg('Could not update wishlist.');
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
              <Package className="h-16 w-16 text-slate-300" />
            )}
          </div>
          {galleryUrls.length > 1 ? (
            <div className="grid grid-cols-5 gap-2">
              {galleryUrls.map((url, idx) => (
                <button
                  key={url}
                  type="button"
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
          {product.description ? <p className="text-sm text-slate-600">{product.description}</p> : null}

          {variants.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Select Variant</p>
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
                      }}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        isSelected
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                          : vHasOffer
                            ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                            : 'border-slate-200 bg-slate-50 text-slate-400'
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
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900">{formatPaiseToInr(activeOffer.sellingPricePaise)}</span>
              {activeOffer.mrpPaise > activeOffer.sellingPricePaise ? (
                <>
                  <span className="text-sm text-slate-500 line-through">{formatPaiseToInr(activeOffer.mrpPaise)}</span>
                  <Badge tone="success">
                    {Math.round(((activeOffer.mrpPaise - activeOffer.sellingPricePaise) / activeOffer.mrpPaise) * 100)}% off
                  </Badge>
                </>
              ) : null}
            </div>
          ) : null}

          {offers.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Select Seller Offer</p>
              {offers.map((offer) => (
                <button
                  key={offer.listingId}
                  type="button"
                  onClick={() => setSelectedListingId(offer.listingId)}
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
                    <span className="ml-2 text-xs text-slate-500">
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
              placeholder="Enter 6-digit PIN code"
              maxLength={6}
              value={pinCode}
              onChange={(e) => setPinCode(e.target.value)}
            />
            <Button type="submit" variant="outline">Check</Button>
          </form>
          {pinStatus ? <p className="text-xs text-slate-600">{pinStatus}</p> : null}
          {actionMsg ? <p className="text-xs font-medium text-indigo-700">{actionMsg}</p> : null}

          <div className="flex flex-wrap gap-3 pt-2">
            <Button onClick={addToCart} disabled={!activeOffer || !offerInStock}>
              <ShoppingCart className="h-4 w-4" />
              <span>Add to Cart</span>
            </Button>
            <Button variant="outline" onClick={addToWishlist}>
              <Heart className="h-4 w-4" />
              <span>Save to Wishlist</span>
            </Button>
          </div>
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
