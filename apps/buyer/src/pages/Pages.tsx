import { Link } from 'react-router-dom';
import { Badge, Button, Card, EmptyState } from '@marketplace/ui';
import { formatPaiseToInr } from '@marketplace/utilities';

export function HomePage() {
  return (
    <div className="space-y-8">
      <Card className="bg-gradient-to-br from-indigo-600 to-slate-900 p-8 text-white">
        <Badge tone="info" className="border-white/20 bg-white/10 text-white">
          Phase 2 Foundation
        </Badge>
        <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
          Sk infinity — Multi-Vendor Marketplace Storefront
        </h1>
        <p className="mt-3 max-w-2xl text-sm text-indigo-100 sm:text-base">
          This is the buyer storefront foundation built with React, Vite, TypeScript, Tailwind CSS,
          and shared workspace packages. Product catalog, search, authentication, and multi-seller
          checkout will be added in upcoming phases.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/products">
            <Button className="bg-white text-slate-900 hover:bg-slate-100">
              Explore Products Placeholder
            </Button>
          </Link>
          <Link to="/register">
            <Button
              variant="outline"
              className="border-white/40 bg-transparent text-white hover:bg-white/10"
            >
              Create Account Placeholder
            </Button>
          </Link>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <h2 className="text-base font-semibold text-slate-900">Shared Utilities Check</h2>
          <p className="mt-1 text-sm text-slate-600">
            Indian rupee formatting from <code>@marketplace/utilities</code>:
          </p>
          <p className="mt-3 text-lg font-bold text-indigo-600">{formatPaiseToInr(100000)}</p>
        </Card>
        <Card>
          <h2 className="text-base font-semibold text-slate-900">Multi-Seller Ready</h2>
          <p className="mt-1 text-sm text-slate-600">
            Designed to communicate exclusively with the central NestJS API on port 3000.
          </p>
        </Card>
        <Card>
          <h2 className="text-base font-semibold text-slate-900">Capacitor Android Ready</h2>
          <p className="mt-1 text-sm text-slate-600">
            Mobile-responsive layout structured for later Android packaging with Capacitor.
          </p>
        </Card>
      </div>

      <EmptyState
        title="No products listed yet"
        description="This is a clean Phase 2 foundation state. Real MongoDB-backed products will appear after Phase 3 and Phase 9."
      />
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
      <Badge tone="warning">Foundation Placeholder</Badge>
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
