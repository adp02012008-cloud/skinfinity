import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Card, CopyableReference, EmptyState, Input, Skeleton } from '@marketplace/ui';
import { formatPaiseToInr } from '@marketplace/utilities';
import { Download } from 'lucide-react';
import { apiClient, appConfig } from '../lib/api';
import { useAdminAuthStore } from '../stores/authStore';

interface AdminUserRow {
  id?: string;
  _id?: string;
  fullName: string;
  email: string;
  roles: string[];
  accountStatus: string;
  createdAt?: string;
}

interface AdminSellerRow {
  id?: string;
  _id?: string;
  storeName: string;
  businessName: string;
  verificationStatus: string;
  accountStatus: string;
  createdAt?: string;
}

interface SellerDetailsResponse {
  seller: {
    _id: string;
    storeName: string;
    businessName: string;
    referenceCode?: string | null;
    businessType?: string;
    description?: string;
    contactEmail?: string;
    contactPhone?: string;
    verificationStatus: string;
    accountStatus: string;
    createdAt?: string;
    businessAddress?: {
      line1?: string;
      city?: string;
      state?: string;
      pinCode?: string;
      country?: string;
    };
  };
  documents: Array<{
    _id: string;
    documentType: string;
    originalFilename?: string;
    verificationStatus?: string;
    fileAssetId: string;
    rejectionReason?: string;
    createdAt?: string;
  }>;
  serviceability: Array<{
    _id: string;
    pinCodes: string[];
    shippingChargePaise: number;
    estimatedMinDays: number;
    estimatedMaxDays: number;
  }>;
  metrics: {
    totalProducts: number;
    approvedProducts: number;
    totalListings: number;
  };
}

export function AdminCustomersPage() {
  const accessToken = useAdminAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin', 'users', status, search],
    enabled: Boolean(accessToken),
    queryFn: () => {
      const qs = new URLSearchParams();
      if (status) qs.set('status', status);
      if (search.trim()) qs.set('search', search.trim());
      return apiClient.get<{ success: boolean; data: AdminUserRow[] }>(`/admin/users?${qs.toString()}`, accessToken ?? undefined);
    },
  });

  const action = useMutation({
    mutationFn: ({ id, op, reason }: { id: string; op: 'suspend' | 'reactivate'; reason: string }) =>
      apiClient.post(`/admin/users/${id}/${op}`, { reason }, accessToken ?? undefined),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  });

  const users = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Customer Management</h1>
          <p className="text-sm text-slate-600">Search, filter, suspend, and reactivate buyer accounts.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Input placeholder="Search name or email..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-56" />
          <select aria-label="Filter account status" value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : isError ? (
        <Card className="p-4 text-sm text-rose-700">Unable to load customer accounts.</Card>
      ) : users.length === 0 ? (
        <EmptyState title="No users found" description="No accounts match the current filter." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Roles</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {users.map((u) => {
                const uid = u.id ?? u._id ?? '';
                return (
                  <tr key={uid}>
                    <td className="px-4 py-3 font-medium text-slate-900">{u.fullName}</td>
                    <td className="px-4 py-3 text-slate-600">{u.email}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{u.roles.join(', ')}</td>
                    <td className="px-4 py-3">
                      <Badge tone={u.accountStatus === 'ACTIVE' ? 'success' : 'danger'}>{u.accountStatus}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {u.roles.includes('SUPER_ADMIN') ? (
                        <span className="text-xs text-slate-400">Protected</span>
                      ) : u.accountStatus === 'ACTIVE' ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            const reason = window.prompt('Enter reason for suspending this customer:');
                            if (reason && reason.trim().length >= 3) {
                              action.mutate({ id: uid, op: 'suspend', reason: reason.trim() });
                            }
                          }}
                        >
                          Suspend
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            const reason = window.prompt('Enter reason for reactivating this customer:');
                            if (reason && reason.trim().length >= 3) {
                              action.mutate({ id: uid, op: 'reactivate', reason: reason.trim() });
                            }
                          }}
                        >
                          Reactivate
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export function AdminSellersPage({ pendingOnly = false }: { pendingOnly?: boolean }) {
  const accessToken = useAdminAuthStore((s) => s.accessToken);
  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin', 'sellers', pendingOnly],
    enabled: Boolean(accessToken),
    queryFn: () => {
      const qs = pendingOnly ? '?verificationStatus=PENDING' : '';
      return apiClient.get<{ success: boolean; data: AdminSellerRow[] }>(`/admin/sellers${qs}`, accessToken ?? undefined);
    },
  });

  const sellers = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {pendingOnly ? 'Pending Seller Verification' : 'Seller Management'}
        </h1>
        <p className="text-sm text-slate-600">
          Click <strong>Review Application</strong> to inspect submitted business info, address, documents, and delivery rules before approving or rejecting.
        </p>
      </div>

      {isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : isError ? (
        <Card className="p-4 text-sm text-rose-700">Unable to load sellers.</Card>
      ) : sellers.length === 0 ? (
        <EmptyState
          title={pendingOnly ? 'No pending seller applications' : 'No sellers registered yet'}
          description="Seller records will appear here once submitted."
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Store</th>
                <th className="px-4 py-3">Business</th>
                <th className="px-4 py-3">Verification</th>
                <th className="px-4 py-3">Account</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {sellers.map((s) => {
                const sid = s.id ?? s._id ?? '';
                return (
                  <tr key={sid}>
                    <td className="px-4 py-3 font-medium text-slate-900">{s.storeName}</td>
                    <td className="px-4 py-3 text-slate-600">{s.businessName}</td>
                    <td className="px-4 py-3">
                      <Badge tone={s.verificationStatus === 'APPROVED' ? 'success' : s.verificationStatus === 'REJECTED' ? 'danger' : 'warning'}>
                        {s.verificationStatus}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={s.accountStatus === 'ACTIVE' ? 'success' : 'danger'}>
                        {s.accountStatus}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link to={`/sellers/${sid}`}>
                        <Button size="sm" variant={s.verificationStatus === 'PENDING' ? 'primary' : 'outline'}>
                          {s.verificationStatus === 'PENDING' ? 'Review Application' : 'View Details'}
                        </Button>
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export function AdminSellerDetailPage() {
  const { id } = useParams();
  const accessToken = useAdminAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin', 'seller-details', id],
    enabled: Boolean(accessToken && id),
    queryFn: () => apiClient.get<{ success: boolean; data: SellerDetailsResponse }>(`/admin/sellers/${id}`, accessToken ?? undefined),
  });

  const sellerAction = useMutation({
    mutationFn: (op: 'approve' | 'reject' | 'suspend' | 'reactivate') =>
      apiClient.post(`/admin/sellers/${id}/${op}`, op === 'approve' ? {} : { reason: reason.trim() }, accessToken ?? undefined),
    onSuccess: (_res, op) => {
      setFeedback(`Seller ${op} action completed and logged.`);
      setReason('');
      void qc.invalidateQueries({ queryKey: ['admin', 'seller-details', id] });
      void qc.invalidateQueries({ queryKey: ['admin', 'sellers'] });
    },
    onError: (err) => setFeedback(err instanceof Error ? err.message : 'Action failed.'),
  });

  const docAction = useMutation({
    mutationFn: ({ docId, op }: { docId: string; op: 'accept' | 'reject' }) =>
      apiClient.post(
        `/admin/sellers/${id}/documents/${docId}/${op}`,
        op === 'reject' ? { reason: reason.trim() || 'Document review rejected' } : {},
        accessToken ?? undefined,
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin', 'seller-details', id] }),
  });

  const downloadPrivateFile = async (docId: string, filename: string) => {
    if (!accessToken || !id) return;
    setFeedback(null);
    try {
      const res = await fetch(`${appConfig.apiBaseUrl}/admin/sellers/${id}/documents/${docId}/download`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) {
        const msg = res.status === 403
          ? 'Access denied: missing seller.approve permission.'
          : `Download failed (HTTP ${res.status}).`;
        throw new Error(msg);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not download private document.');
    }
  };

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (isError || !data?.data) {
    return <Card className="p-4 text-sm text-rose-700">Unable to load seller details.</Card>;
  }

  const { seller, documents, serviceability, metrics } = data.data;
  const addr = seller.businessAddress;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/sellers/pending" className="text-sm font-medium text-indigo-600 hover:underline">
            ← Back to Sellers
          </Link>
          <div className="flex flex-wrap items-center gap-2">
        <h1 className="mt-1 text-2xl font-bold text-slate-900">{seller.storeName}</h1>
        <CopyableReference label="Ref" value={seller.referenceCode} />
      </div>
          <p className="text-sm text-slate-600">{seller.businessName}</p>
        </div>
        <div className="flex gap-2">
          <Badge tone={seller.verificationStatus === 'APPROVED' ? 'success' : 'warning'}>
            {seller.verificationStatus}
          </Badge>
          <Badge tone={seller.accountStatus === 'ACTIVE' ? 'success' : 'danger'}>
            {seller.accountStatus}
          </Badge>
        </div>
      </div>

      {feedback ? <Card className="border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-900">{feedback}</Card> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card><p className="text-xs uppercase text-slate-500">Total Products</p><p className="mt-1 text-2xl font-bold">{metrics.totalProducts}</p></Card>
        <Card><p className="text-xs uppercase text-slate-500">Approved Products</p><p className="mt-1 text-2xl font-bold">{metrics.approvedProducts}</p></Card>
        <Card><p className="text-xs uppercase text-slate-500">Listings</p><p className="mt-1 text-2xl font-bold">{metrics.totalListings}</p></Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-2 text-sm">
          <h2 className="text-base font-semibold text-slate-900">Business Information</h2>
          <p><span className="text-slate-500">Business Name:</span> <strong>{seller.businessName}</strong></p>
          <p><span className="text-slate-500">Store Name:</span> <strong>{seller.storeName}</strong></p>
          <p><span className="text-slate-500">Type:</span> {seller.businessType ?? '—'}</p>
          <p><span className="text-slate-500">Contact Email:</span> {seller.contactEmail ?? '—'}</p>
          <p><span className="text-slate-500">Contact Phone:</span> {seller.contactPhone ?? '—'}</p>
          <p><span className="text-slate-500">Description:</span> {seller.description ?? '—'}</p>
          <p><span className="text-slate-500">Created:</span> {seller.createdAt ? new Date(seller.createdAt).toLocaleString() : '—'}</p>
        </Card>

        <Card className="space-y-2 text-sm">
          <h2 className="text-base font-semibold text-slate-900">Business Address</h2>
          {addr ? (
            <>
              <p>{addr.line1}</p>
              <p>{addr.city}, {addr.state} - {addr.pinCode}</p>
              <p>{addr.country ?? 'IN'}</p>
            </>
          ) : (
            <p className="text-slate-500">No address saved yet.</p>
          )}
          <div className="pt-3">
            <h3 className="font-semibold text-slate-900">Settlement Status</h3>
            <p className="text-xs text-slate-600">
              Staging mode: live bank details, transfers, and payouts remain disabled.
            </p>
          </div>
        </Card>
      </div>

      <Card className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Verification Documents (Private GridFS)</h2>
        <p className="text-xs text-amber-800">Staging warning: fictional sample files only. Files are treated as untrusted and downloaded via role-protected API.</p>
        {documents.length === 0 ? (
          <p className="text-sm text-slate-500">No documents uploaded.</p>
        ) : (
          <div className="space-y-2">
            {documents.map((d) => (
              <div key={d._id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-sm">
                <div>
                  <p className="font-semibold text-slate-900">{d.documentType}</p>
                  <p className="text-xs text-slate-600">{d.originalFilename ?? d.fileAssetId}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={d.verificationStatus === 'APPROVED' ? 'success' : d.verificationStatus === 'REJECTED' ? 'danger' : 'warning'}>
                    {d.verificationStatus ?? 'PENDING'}
                  </Badge>
                  <Button size="sm" variant="outline" onClick={() => downloadPrivateFile(d._id, d.originalFilename ?? 'document')}>
                    <Download className="h-3.5 w-3.5" /> Download
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => docAction.mutate({ docId: d._id, op: 'accept' })}>Accept</Button>
                  <Button size="sm" variant="danger" onClick={() => docAction.mutate({ docId: d._id, op: 'reject' })}>Reject</Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Delivery Settings</h2>
        {serviceability.length === 0 ? (
          <p className="text-sm text-slate-500">No serviceable PIN codes configured.</p>
        ) : (
          serviceability.map((srv) => (
            <div key={srv._id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-sm">
              <span className="font-mono text-xs">{srv.pinCodes.join(', ')}</span>
              <span className="font-semibold">{formatPaiseToInr(srv.shippingChargePaise)} · {srv.estimatedMinDays}–{srv.estimatedMaxDays} days</span>
            </div>
          ))
        )}
      </Card>

      <Card className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Review &amp; Moderation Actions</h2>
        <Input
          label="Reason (required for Reject, Suspend, or Reactivate)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Enter a specific audit reason..."
        />
        <div className="flex flex-wrap gap-2">
          {seller.verificationStatus !== 'APPROVED' ? (
            <>
              <Button disabled={sellerAction.isPending} onClick={() => sellerAction.mutate('approve')}>
                Approve Fictional Staging Seller
              </Button>
              <Button
                variant="outline"
                disabled={sellerAction.isPending || reason.trim().length < 3}
                onClick={() => sellerAction.mutate('reject')}
              >
                Reject Application
              </Button>
            </>
          ) : null}
          {seller.accountStatus === 'ACTIVE' ? (
            <Button
              variant="danger"
              disabled={sellerAction.isPending || reason.trim().length < 3}
              onClick={() => sellerAction.mutate('suspend')}
            >
              Suspend Store
            </Button>
          ) : (
            <Button
              variant="outline"
              disabled={sellerAction.isPending || reason.trim().length < 3}
              onClick={() => sellerAction.mutate('reactivate')}
            >
              Reactivate Store
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
