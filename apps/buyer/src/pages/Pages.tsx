import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, EmptyState, Skeleton } from '@marketplace/ui';
import { formatPaiseToInr } from '@marketplace/utilities';
import { FolderTree, Package, Search, ShieldCheck, ShoppingBag, Truck } from 'lucide-react';
import { apiClient, appConfig } from '../lib/api';

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  description?: string;
}

interface ProductItem {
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

interface PromotionBannerItem {
  _id: string;
  name: string;
  description?: string;
  promotionType?: string;
  bannerImageAssetId?: string | null;
  ctaLabel?: string;
  targetCategorySlug?: string;
}

interface HomepageData {
  categories?: CategoryItem[];
  newArrivals?: ProductItem[];
  featuredProducts?: ProductItem[];
  brands?: Array<{ id: string; name: string; slug: string }>;
  promotions?: PromotionBannerItem[];
}

function resolveHomeImageUrl(product: ProductItem): string | null {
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

export function HomePage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['buyer', 'homepage'],
    queryFn: () => apiClient.get<{ success: boolean; data: HomepageData }>('/homepage'),
    staleTime: 60_000,
  });

  const categories = data?.data?.categories ?? [];
  const products = data?.data?.newArrivals ?? data?.data?.featuredProducts ?? [];
  const promotions = data?.data?.promotions ?? [];
  const apiOrigin = appConfig.apiBaseUrl.replace(/\/api\/v1\/?$/, '');

  return (
    <div className="space-y-6 pb-8">
      <Card className="bg-gradient-to-br from-indigo-600 to-slate-900 p-6 text-white sm:p-10">
        <Badge tone="info" className="border-white/25 bg-white/15 text-white">
          Sk infinity Marketplace
        </Badge>
        <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
          Discover independent sellers &amp; everyday essentials
        </h1>
        <p className="mt-3 max-w-2xl text-sm text-indigo-100 sm:text-base">
          Browse verified products from multiple sellers, track your deliveries, manage returns,
          and shop confidently on Sk infinity.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/products">
            <Button variant="inverse">
              <ShoppingBag className="h-4 w-4" />
              <span>Browse Products</span>
            </Button>
          </Link>
          <Link to="/search">
            <Button variant="outlineInverse">
              <Search className="h-4 w-4" />
              <span>Search Store</span>
            </Button>
          </Link>
          <Link to="/register">
            <Button variant="outlineInverse">
              <span>Create Account</span>
            </Button>
          </Link>
        </div>
      </Card>

      {promotions.length > 0 ? (
        <section className="grid gap-4 md:grid-cols-2">
          {promotions.slice(0, 4).map((promo) => (
            <Card key={promo._id} className="overflow-hidden p-0">
              {promo.bannerImageAssetId ? (
                <img
                  src={`${apiOrigin}/api/v1/files/public/${promo.bannerImageAssetId}`}
                  alt={promo.name}
                  className="h-36 w-full object-cover"
                  loading="lazy"
                />
              ) : null}
              <div className="flex items-center justify-between gap-3 p-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">{promo.name}</h2>
                  {promo.description ? <p className="mt-0.5 text-xs text-slate-600">{promo.description}</p> : null}
                </div>
                <Link to={promo.targetCategorySlug ? `/category/${promo.targetCategorySlug}` : '/offers'}>
                  <Button size="sm" variant="outline">{promo.ctaLabel || 'Shop Now'}</Button>
                </Link>
              </div>
            </Card>
          ))}
        </section>
      ) : null}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">Shop by Category</h2>
          <Link to="/categories" className="text-sm font-medium text-indigo-600 hover:underline">
            View all
          </Link>
        </div>
        {isLoading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[1, 2, 3, 4, 5, 6].map((i) => <Skeleton key={i} className="h-20 w-full" />)}
          </div>
        ) : categories.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {categories.slice(0, 6).map((cat) => (
              <Link key={cat.id} to={`/category/${cat.slug}`}>
                <Card className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center transition-shadow hover:shadow-md">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                    <FolderTree className="h-4 w-4" />
                  </span>
                  <span className="text-xs font-semibold text-slate-900 sm:text-sm">{cat.name}</span>
                </Card>
              </Link>
            ))}
          </div>
        ) : (
          <Card className="p-4 text-sm text-slate-600">
            Categories are being set up by the marketplace team. Check back soon.
          </Card>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">Featured Products</h2>
          <Link to="/products" className="text-sm font-medium text-indigo-600 hover:underline">
            Browse all
          </Link>
        </div>
        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-64 w-full" />)}
          </div>
        ) : isError ? (
          <Card className="p-4 text-sm text-rose-700">
            Unable to load catalogue right now. Please try again shortly.
          </Card>
        ) : products.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {products.slice(0, 8).map((product) => {
              const imgUrl = resolveHomeImageUrl(product);
              return (
              <Link key={product.id} to={`/product/${product.slug}`}>
                <Card className="flex h-full flex-col overflow-hidden p-0 transition-shadow hover:shadow-md">
                  <div className="flex aspect-square items-center justify-center bg-slate-100">
                    {imgUrl ? (
                      <img
                        src={imgUrl}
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
                    <div className="mt-auto flex flex-wrap items-baseline justify-between gap-1 pt-3">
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
                        <p className="text-xs text-slate-600">View offers</p>
                      )}
                      {product.hasActiveOffer && product.inStock === false ? <Badge tone="danger">Out of stock</Badge> : null}
                    </div>
                  </div>
                </Card>
              </Link>
              );
            })}
          </div>
        ) : (
          <EmptyState
            title="New products arriving soon"
            description="Approved products from independent sellers will appear here automatically."
          />
        )}
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <Package className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-slate-900">Multi-Seller Catalogue</h2>
            <p className="mt-1 text-sm text-slate-600">
              Compare offers, variants, and pricing from approved independent sellers.
            </p>
          </div>
        </Card>
        <Card className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <Truck className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-slate-900">Seller-Managed Delivery</h2>
            <p className="mt-1 text-sm text-slate-600">
              Check PIN-code serviceability and track shipment progress from dispatch to delivery.
            </p>
          </div>
        </Card>
        <Card className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-slate-900">Protected Returns &amp; Support</h2>
            <p className="mt-1 text-sm text-slate-600">
              Request item-level returns and reach marketplace support right from your account.
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}

export function PlaceholderPage({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <Card className="mx-auto max-w-2xl">
      <Badge tone="info">Sk infinity Account</Badge>
      <h1 className="mt-3 text-2xl font-bold text-slate-900">{title}</h1>
      <p className="mt-2 text-sm text-slate-600">{description}</p>
      <div className="mt-6">
        <Link to="/">
          <Button variant="outline">Back to Home</Button>
        </Link>
      </div>
    </Card>
  );
}
