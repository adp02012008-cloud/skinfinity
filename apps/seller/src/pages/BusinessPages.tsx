import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Badge, Button, Card, EmptyState, Input, Skeleton } from '@marketplace/ui';
import { formatPaiseToInr } from '@marketplace/utilities';
import { apiClient } from '../lib/api';
import { useSellerAuthStore } from '../stores/authStore';

export function SellerProfilePage() {
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const [storeName, setStoreName] = useState('');
  const [description, setDescription] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['seller', 'profile'],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: { storeName?: string; businessName?: string; description?: string; verificationStatus?: string } }>('/seller/profile', accessToken ?? undefined),
  });
  const profile = data?.data;

  useEffect(() => {
    if (profile) {
      setStoreName(profile.storeName ?? '');
      setDescription(profile.description ?? '');
    }
  }, [profile]);

  const save = useMutation({
    mutationFn: () =>
      apiClient.patch(
        '/seller/profile',
        { storeName: storeName.trim(), description: description.trim() },
        accessToken ?? undefined,
      ),
    onSuccess: () => {
      setMsg('Store profile updated.');
      void qc.invalidateQueries({ queryKey: ['seller', 'profile'] });
    },
    onError: () => setMsg('Could not update profile.'),
  });

  if (isLoading) return <Skeleton className="h-48 w-full" />;

  return (
    <Card className="mx-auto max-w-xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-slate-900">Business Profile</h1>
        <Badge tone={profile?.verificationStatus === 'APPROVED' ? 'success' : 'warning'}>
          {profile?.verificationStatus ?? 'DRAFT'}
        </Badge>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-3">
        <Input label="Store Name" value={storeName} onChange={(e) => setStoreName(e.target.value)} required />
        <Input label="Business Name" value={profile?.businessName ?? ''} disabled />
        <Input label="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
        {msg ? <p className="text-xs text-emerald-700">{msg}</p> : null}
        <Button type="submit" disabled={save.isPending}>Save Changes</Button>
      </form>
    </Card>
  );
}

export function SellerDocumentsPage() {
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const { data, isLoading } = useQuery({
    queryKey: ['seller', 'documents'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiClient.get<{
        success: boolean;
        data: Array<{ id?: string; _id?: string; documentType: string; originalFilename?: string; verificationStatus?: string; rejectionReason?: string }>;
      }>('/seller/documents', accessToken ?? undefined),
  });
  const docs = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Verification Documents</h1>
        <p className="text-sm text-slate-600">Staging mode: fictional sample documents only — never upload real government IDs.</p>
      </div>
      {isLoading ? <Skeleton className="h-32 w-full" /> : docs.length === 0 ? (
        <EmptyState title="No documents uploaded yet" description="You can upload a fictional sample document during onboarding." />
      ) : (
        <div className="space-y-2">
          {docs.map((d) => {
            const st = d.verificationStatus ?? 'PENDING';
            return (
              <Card key={d.id ?? d._id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <p className="font-semibold text-slate-900">{d.documentType}</p>
                  <p className="text-xs text-slate-500">{d.originalFilename}</p>
                  {d.rejectionReason ? <p className="mt-0.5 text-xs text-rose-700">Reason: {d.rejectionReason}</p> : null}
                </div>
                <Badge tone={st === 'APPROVED' ? 'success' : st === 'REJECTED' ? 'danger' : 'warning'}>{st}</Badge>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function SellerDeliverySettingsPage() {
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const [pinList, setPinList] = useState('');
  const [shippingInr, setShippingInr] = useState('49');
  const [msg, setMsg] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['seller', 'serviceability'],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: Array<{ id: string; pinCodes: string[]; shippingChargePaise: number; estimatedMinDays: number; estimatedMaxDays: number }> }>('/seller/serviceability', accessToken ?? undefined),
  });

  const addRule = useMutation({
    mutationFn: () =>
      apiClient.post(
        '/seller/serviceability',
        {
          pinCodes: pinList.split(/[\s,]+/).map((p) => p.trim()).filter((p) => /^[1-9][0-9]{5}$/.test(p)),
          shippingChargePaise: Math.max(0, Math.round(Number(shippingInr || 0) * 100)),
          estimatedMinDays: 3,
          estimatedMaxDays: 7,
          isActive: true,
        },
        accessToken ?? undefined,
      ),
    onSuccess: () => { setPinList(''); setMsg('Delivery rule saved.'); void qc.invalidateQueries({ queryKey: ['seller', 'serviceability'] }); },
    onError: () => setMsg('Enter valid 6-digit Indian PIN codes.'),
  });

  const delRule = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/seller/serviceability/${id}`, accessToken ?? undefined),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['seller', 'serviceability'] }),
  });

  const rules = data?.data ?? [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Delivery Settings</h1>
      <Card className="max-w-xl">
        <form onSubmit={(e) => { e.preventDefault(); addRule.mutate(); }} className="space-y-3">
          <Input label="PIN Codes (comma-separated)" value={pinList} onChange={(e) => setPinList(e.target.value)} placeholder="560001, 400001" required />
          <Input label="Shipping Charge (₹)" type="number" min="0" value={shippingInr} onChange={(e) => setShippingInr(e.target.value)} />
          {msg ? <p className="text-xs text-emerald-700">{msg}</p> : null}
          <Button type="submit" disabled={addRule.isPending}>Add Delivery Rule</Button>
        </form>
      </Card>
      {isLoading ? <Skeleton className="h-24 w-full" /> : rules.length === 0 ? (
        <EmptyState title="No delivery rules configured" description="Add serviceable PIN codes above." />
      ) : (
        <div className="space-y-2">
          {rules.map((r) => (
            <Card key={r.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-mono text-xs text-slate-700">{r.pinCodes.join(', ')}</span>
              <div className="flex items-center gap-3">
                <span className="font-semibold">{formatPaiseToInr(r.shippingChargePaise)} · {r.estimatedMinDays}–{r.estimatedMaxDays} days</span>
                <Button size="sm" variant="outline" onClick={() => { if (window.confirm('Delete this delivery rule?')) delRule.mutate(r.id); }}>Delete</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function SellerStaffPage() {
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const [msg, setMsg] = useState<string | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ['seller', 'staff'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiClient.get<{
        success: boolean;
        data: Array<{ id: string; sellerRole: string; email?: string | null; fullName?: string | null }>;
      }>('/seller/staff', accessToken ?? undefined),
  });
  const updateRole = useMutation({
    mutationFn: ({ id, sellerRole }: { id: string; sellerRole: 'SELLER_MANAGER' | 'SELLER_STAFF' }) =>
      apiClient.patch(`/seller/staff/${id}`, { sellerRole }, accessToken ?? undefined),
    onSuccess: () => { setMsg('Staff role updated.'); void qc.invalidateQueries({ queryKey: ['seller', 'staff'] }); },
    onError: (e) => setMsg(e instanceof Error ? e.message : 'Unable to update role.'),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/seller/staff/${id}`, accessToken ?? undefined),
    onSuccess: () => { setMsg('Staff member removed.'); void qc.invalidateQueries({ queryKey: ['seller', 'staff'] }); },
    onError: (e) => setMsg(e instanceof Error ? e.message : 'Unable to remove staff member.'),
  });
  const staff = data?.data ?? [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Staff Management</h1>
      {msg ? <p className="rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-800">{msg}</p> : null}
      {isLoading ? <Skeleton className="h-24 w-full" /> : staff.length === 0 ? (
        <EmptyState title="No additional staff members" description="Only your store owner account currently has access." />
      ) : (
        <div className="space-y-2">
          {staff.map((m) => (
            <Card key={m.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <div>
                <p className="font-semibold text-slate-900">{m.fullName || 'Store Member'}</p>
                {m.email ? <p className="text-xs text-slate-500">{m.email}</p> : null}
              </div>
              <div className="flex items-center gap-2">
                <Badge tone="info">{m.sellerRole}</Badge>
                {m.sellerRole !== 'SELLER_OWNER' ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        updateRole.mutate({
                          id: m.id,
                          sellerRole: m.sellerRole === 'SELLER_MANAGER' ? 'SELLER_STAFF' : 'SELLER_MANAGER',
                        })
                      }
                    >
                      {m.sellerRole === 'SELLER_MANAGER' ? 'Set Staff' : 'Set Manager'}
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        if (window.confirm('Remove this staff member from your store?')) revoke.mutate(m.id);
                      }}
                    >
                      Remove
                    </Button>
                  </>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
