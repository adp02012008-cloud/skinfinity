import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge, Button, Card, EmptyState, Input } from '@marketplace/ui';

export function SearchPage() {
  const [params] = useSearchParams();
  const query = params.get('q') ?? '';
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {query ? `Search results for "${query}"` : 'Search Products'}
        </h1>
        <p className="text-sm text-slate-600">
          Powered by MongoDB indexed search via <code>GET /api/v1/search</code>.
        </p>
      </div>
      <EmptyState
        title={query ? 'No matching approved products yet' : 'Enter a search term above'}
        description="Once MongoDB Atlas is connected and approved products are listed, live search results will appear here."
      />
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
        {badge ? <Badge tone="warning">{badge}</Badge> : null}
      </div>
      <EmptyState title={emptyTitle} description={emptyDescription} />
    </div>
  );
}

export function ProductDetailPage() {
  const [pinCode, setPinCode] = useState('');
  const [pinStatus, setPinStatus] = useState<string | null>(null);

  const checkPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[1-9][0-9]{5}$/.test(pinCode.trim())) {
      setPinStatus('Enter a valid 6-digit Indian PIN code.');
      return;
    }
    setPinStatus('Delivery availability will be verified against seller serviceability once MongoDB is connected.');
  };

  return (
    <div className="space-y-6">
      <Link to="/products" className="text-sm font-medium text-indigo-600 hover:underline">
        ← Back to products
      </Link>
      <Card className="grid gap-6 md:grid-cols-2">
        <div className="flex aspect-square items-center justify-center rounded-xl bg-slate-100 text-sm text-slate-400">
          Product image gallery (GridFS)
        </div>
        <div className="space-y-4">
          <Badge tone="info">Multi-Seller Ready</Badge>
          <h1 className="text-2xl font-bold text-slate-900">Product Details</h1>
          <p className="text-sm text-slate-600">
            Displays approved product details, variant selector, eligible seller offers, and genuine reviews from MongoDB.
          </p>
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
          <div className="flex gap-3 pt-2">
            <Link to="/cart"><Button>Go to Cart</Button></Link>
            <Button variant="outline" disabled>Save to Wishlist</Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

export function InfoPolicyPage({ title, summary }: { title: string; summary: string }) {
  return (
    <Card className="mx-auto max-w-3xl space-y-3">
      <Badge tone="warning">Draft — Owner Review Required Before Launch</Badge>
      <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
      <p className="text-sm leading-relaxed text-slate-600">{summary}</p>
      <p className="text-xs text-slate-500">
        No legal registration numbers, business addresses, or statutory guarantees are invented here. Review and finalize before commercial launch.
      </p>
    </Card>
  );
}
