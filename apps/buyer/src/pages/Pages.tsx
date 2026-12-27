import { Link } from 'react-router-dom';
import { Badge, Button, Card } from '@marketplace/ui';
import { Package, Search, ShieldCheck, ShoppingBag, Truck } from 'lucide-react';

export function HomePage() {
  return (
    <div className="space-y-6 pb-8">
      <Card className="bg-gradient-to-br from-indigo-600 to-slate-900 p-6 text-white sm:p-10">
        <Badge tone="info" className="border-white/20 bg-white/10 text-white">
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
            <Button className="bg-white text-slate-900 hover:bg-slate-100">
              <ShoppingBag className="mr-1.5 h-4 w-4" />
              Browse Products
            </Button>
          </Link>
          <Link to="/search">
            <Button
              variant="outline"
              className="border-white/40 bg-transparent text-white hover:bg-white/10"
            >
              <Search className="mr-1.5 h-4 w-4" />
              Search Store
            </Button>
          </Link>
          <Link to="/register">
            <Button
              variant="outline"
              className="border-white/40 bg-transparent text-white hover:bg-white/10"
            >
              Create Account
            </Button>
          </Link>
        </div>
      </Card>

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

      <Card className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Ready to explore?</h2>
          <p className="mt-1 text-sm text-slate-600">
            Browse categories, brands, and live approved listings across the marketplace.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/categories">
            <Button variant="outline">Categories</Button>
          </Link>
          <Link to="/brands">
            <Button variant="outline">Brands</Button>
          </Link>
          <Link to="/cart">
            <Button>View Cart</Button>
          </Link>
        </div>
      </Card>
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
