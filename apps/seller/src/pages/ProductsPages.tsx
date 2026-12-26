import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, EmptyState, FileUploader, Input } from '@marketplace/ui';

export function AddProductPage() {
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [priceInr, setPriceInr] = useState('');
  const [mrpInr, setMrpInr] = useState('');
  const [selectedImages, setSelectedImages] = useState<string[]>([]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Add New Product</h1>
          <p className="text-sm text-slate-600">
            New products save as <strong>DRAFT</strong> and require admin approval before appearing on Sk infinity.
          </p>
        </div>
        <Link to="/products">
          <Button variant="outline">Back</Button>
        </Link>
      </div>

      <Card className="space-y-4">
        <Input label="Product Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Example Face Cleanser 100 ml" />
        <div className="grid gap-4 sm:grid-cols-3">
          <Input label="Seller SKU" value={sku} onChange={(e) => setSku(e.target.value)} placeholder="SKU-001" />
          <Input label="Selling Price (₹)" type="number" min="0" value={priceInr} onChange={(e) => setPriceInr(e.target.value)} />
          <Input label="MRP (₹)" type="number" min="0" value={mrpInr} onChange={(e) => setMrpInr(e.target.value)} />
        </div>
        <FileUploader
          label="Product Images (up to 5, JPEG/PNG/WebP)"
          accept="image/jpeg,image/png,image/webp"
          maxSizeBytes={2 * 1024 * 1024}
          multiple
          maxFiles={5}
          onFilesSelected={(files) => setSelectedImages(files.map((f) => f.name))}
        />
        {selectedImages.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {selectedImages.map((img) => (
              <Badge key={img} tone="info">{img}</Badge>
            ))}
          </div>
        ) : null}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" disabled>Save Draft (requires DB)</Button>
          <Button disabled>Submit for Approval (requires DB)</Button>
        </div>
      </Card>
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
        {badge ? <Badge tone="warning">{badge}</Badge> : null}
      </div>

      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={
          actionTo && actionLabel ? (
            <Link to={actionTo}>
              <Button>{actionLabel}</Button>
            </Link>
          ) : undefined
        }
      />
    </div>
  );
}
