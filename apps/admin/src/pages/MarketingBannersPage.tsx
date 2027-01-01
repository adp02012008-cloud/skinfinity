import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge, Button, Card, EmptyState, ErrorMessage, Input, Skeleton } from '@marketplace/ui';
import { apiClient, appConfig } from '../lib/api';
import { useAdminAuthStore } from '../stores/authStore';

interface PromotionRow {
  _id: string;
  name: string;
  description?: string;
  promotionType: 'BANNER' | 'FLASH_DEAL' | 'CATEGORY_SALE' | 'SELLER_CAMPAIGN';
  bannerImageAssetId?: string | null;
  ctaLabel?: string;
  displayOrder?: number;
  eligibleCategoryIds?: string[];
  eligibleProductIds?: string[];
  startsAt: string;
  endsAt: string;
  isActive: boolean;
}

interface SimpleOption {
  _id?: string;
  id?: string;
  name: string;
}

export function AdminMarketingBannersPage() {
  const token = useAdminAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const apiOrigin = appConfig.apiBaseUrl.replace(/\/api\/v1\/?$/, '');

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [promotionType, setPromotionType] = useState<PromotionRow['promotionType']>('BANNER');
  const [ctaLabel, setCtaLabel] = useState('Shop Now');
  const [displayOrder, setDisplayOrder] = useState('0');
  const [startsAt, setStartsAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [endsAt, setEndsAt] = useState(() => new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 16));
  const [categoryId, setCategoryId] = useState('');
  const [bannerAssetId, setBannerAssetId] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const { data: promoRes, isLoading } = useQuery({
    queryKey: ['admin-promotions'],
    enabled: Boolean(token),
    queryFn: () =>
      apiClient.get<{ success: boolean; data: PromotionRow[] }>('/admin/promotions', token ?? undefined),
  });
  const { data: catRes } = useQuery({
    queryKey: ['admin-categories'],
    enabled: Boolean(token),
    queryFn: () =>
      apiClient.get<{ success: boolean; data: SimpleOption[] }>('/admin/categories', token ?? undefined),
  });

  const handleUploadImage = async (file: File | undefined) => {
    if (!file || !token) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Banner image must be JPEG, PNG, or WebP.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Banner image must be under 2 MB.');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', 'BRAND_LOGO');
      const res = await fetch(`${appConfig.apiBaseUrl}/files/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'X-Portal-Context': 'ADMIN' },
        credentials: 'include',
        body: fd,
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(body?.error?.message ?? 'Banner image upload failed.');
      }
      const json = (await res.json()) as { data?: { id?: string } };
      if (json.data?.id) {
        setBannerAssetId(json.data.id);
        setOkMsg('Banner image uploaded to GridFS.');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to upload banner image.');
    } finally {
      setUploading(false);
    }
  };

  const createPromo = useMutation({
    mutationFn: () =>
      apiClient.post(
        '/admin/promotions',
        {
          name: name.trim(),
          description: description.trim() || undefined,
          promotionType,
          ctaLabel: ctaLabel.trim() || 'Shop Now',
          displayOrder: Math.max(0, Math.floor(Number(displayOrder || 0))),
          ...(bannerAssetId ? { bannerImageAssetId: bannerAssetId } : {}),
          ...(categoryId ? { eligibleCategoryIds: [categoryId] } : {}),
          startsAt: new Date(startsAt).toISOString(),
          endsAt: new Date(endsAt).toISOString(),
          isActive: true,
        },
        token ?? undefined,
      ),
    onSuccess: () => {
      setError(null);
      setOkMsg('Banner created and scheduled.');
      setName('');
      setDescription('');
      setBannerAssetId('');
      setCategoryId('');
      void qc.invalidateQueries({ queryKey: ['admin-promotions'] });
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Unable to create banner.'),
  });

  const toggleActive = useMutation({
    mutationFn: (row: PromotionRow) =>
      apiClient.patch(`/admin/promotions/${row._id}`, { isActive: !row.isActive }, token ?? undefined),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-promotions'] }),
  });

  const removePromo = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/admin/promotions/${id}`, token ?? undefined),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-promotions'] }),
  });

  const banners = promoRes?.data ?? [];
  const categories = catRes?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Marketing &amp; Banners</h1>
          <p className="text-sm text-slate-600">
            Create, schedule, preview, and manage homepage banners stored in MongoDB and GridFS (₹0 external cost).
          </p>
        </div>
        <Badge tone="info">MongoDB + GridFS</Badge>
      </div>

      {error ? <ErrorMessage message={error} /> : null}
      {okMsg ? <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">{okMsg}</div> : null}

      <Card className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Create Banner / Campaign</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Banner Title" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Festive Essentials Sale" required />
          <div>
            <label htmlFor="promoType" className="mb-1 block text-sm font-medium text-slate-700">Campaign Type</label>
            <select id="promoType" value={promotionType} onChange={(e) => setPromotionType(e.target.value as PromotionRow['promotionType'])} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">
              <option value="BANNER">Homepage Banner</option>
              <option value="FLASH_DEAL">Flash Deal</option>
              <option value="CATEGORY_SALE">Category Sale</option>
              <option value="SELLER_CAMPAIGN">Seller Campaign</option>
            </select>
          </div>
          <Input label="Description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short subtitle displayed on the banner" />
          <Input label="Button Label" value={ctaLabel} onChange={(e) => setCtaLabel(e.target.value)} placeholder="Shop Now" />
          <div>
            <label htmlFor="promoCat" className="mb-1 block text-sm font-medium text-slate-700">Link to Category (optional)</label>
            <select id="promoCat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">
              <option value="">All Products</option>
              {categories.map((c) => {
                const cid = c.id ?? c._id ?? '';
                return <option key={cid} value={cid}>{c.name}</option>;
              })}
            </select>
          </div>
          <Input label="Display Order" type="number" min="0" value={displayOrder} onChange={(e) => setDisplayOrder(e.target.value)} />
          <Input label="Start Date & Time" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
          <Input label="End Date & Time" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <span>{uploading ? 'Uploading...' : bannerAssetId ? 'Replace Banner Image' : 'Upload Banner Image (JPEG/PNG/WebP, max 2 MB)'}</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploading} onChange={(e) => void handleUploadImage(e.target.files?.[0])} />
          </label>
          {bannerAssetId ? <Badge tone="success">Image ready</Badge> : null}
        </div>
        <div className="flex justify-end">
          <Button disabled={createPromo.isPending || uploading || name.trim().length < 2} onClick={() => createPromo.mutate()}>
            {createPromo.isPending ? 'Saving...' : 'Create Banner'}
          </Button>
        </div>
      </Card>

      {isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : banners.length === 0 ? (
        <EmptyState title="No banners yet" description="Create your first homepage promotional banner above." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {banners.map((b) => {
            const now = Date.now();
            const isExpired = new Date(b.endsAt).getTime() < now;
            const isScheduled = new Date(b.startsAt).getTime() > now;
            const stateLabel = !b.isActive ? 'DISABLED' : isExpired ? 'EXPIRED' : isScheduled ? 'SCHEDULED' : 'LIVE';
            const tone = stateLabel === 'LIVE' ? 'success' : stateLabel === 'SCHEDULED' ? 'info' : 'warning';
            return (
              <Card key={b._id} className="space-y-3">
                {b.bannerImageAssetId ? (
                  <img
                    src={`${apiOrigin}/api/v1/files/public/${b.bannerImageAssetId}`}
                    alt={b.name}
                    className="h-32 w-full rounded-lg object-cover"
                  />
                ) : null}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-slate-900">{b.name}</h3>
                    {b.description ? <p className="text-xs text-slate-600">{b.description}</p> : null}
                    <p className="mt-1 text-[11px] text-slate-500">
                      {new Date(b.startsAt).toLocaleDateString()} – {new Date(b.endsAt).toLocaleDateString()} · Order: {b.displayOrder ?? 0}
                    </p>
                  </div>
                  <Badge tone={tone}>{stateLabel}</Badge>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => toggleActive.mutate(b)}>
                    {b.isActive ? 'Disable' : 'Enable'}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => removePromo.mutate(b._id)}>
                    Delete
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
