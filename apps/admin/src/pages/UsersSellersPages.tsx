import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge, Button, Card, EmptyState, Input, Skeleton } from '@marketplace/ui';
import { apiClient } from '../lib/api';
import { useAdminAuthStore } from '../stores/authStore';

interface AdminUserRow {
  id: string;
  fullName: string;
  email: string;
  roles: string[];
  accountStatus: string;
  createdAt?: string;
}

interface AdminSellerRow {
  id: string;
  storeName: string;
  businessName: string;
  verificationStatus: string;
  accountStatus: string;
  createdAt?: string;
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
    mutationFn: ({ id, op }: { id: string; op: 'suspend' | 'reactivate' }) =>
      apiClient.post(`/admin/users/${id}/${op}`, { reason: `Admin ${op} via portal` }, accessToken ?? undefined),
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
              {users.map((u) => (
                <tr key={u.id}>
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
                      <Button variant="outline" size="sm" onClick={() => action.mutate({ id: u.id, op: 'suspend' })}>Suspend</Button>
                    ) : (
                      <Button variant="outline" size="sm" onClick={() => action.mutate({ id: u.id, op: 'reactivate' })}>Reactivate</Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export function AdminSellersPage({ pendingOnly = false }: { pendingOnly?: boolean }) {
  const accessToken = useAdminAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const [reason, setReason] = useState('Needs clearer fictional verification details');

  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin', 'sellers', pendingOnly],
    enabled: Boolean(accessToken),
    queryFn: () => {
      const qs = pendingOnly ? '?verificationStatus=SUBMITTED' : '';
      return apiClient.get<{ success: boolean; data: AdminSellerRow[] }>(`/admin/sellers${qs}`, accessToken ?? undefined);
    },
  });

  const action = useMutation({
    mutationFn: ({ id, op }: { id: string; op: 'approve' | 'reject' | 'suspend' | 'reactivate' }) =>
      apiClient.post(`/admin/sellers/${id}/${op}`, op === 'approve' ? {} : { reason }, accessToken ?? undefined),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin', 'sellers'] }),
  });

  const sellers = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {pendingOnly ? 'Pending Seller Verification' : 'Seller Management'}
        </h1>
        <p className="text-sm text-slate-600">
          Review onboarding status, approve/reject applications, or suspend seller stores. (Staging fictional data only.)
        </p>
      </div>

      <Card className="max-w-lg p-4">
        <Input label="Default moderation / rejection reason" value={reason} onChange={(e) => setReason(e.target.value)} />
      </Card>

      {isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : isError ? (
        <Card className="p-4 text-sm text-rose-700">Unable to load sellers.</Card>
      ) : sellers.length === 0 ? (
        <EmptyState title={pendingOnly ? 'No pending seller applications' : 'No sellers registered yet'} description="Seller records will appear here once submitted." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[680px] text-left text-sm">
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
              {sellers.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{s.storeName}</td>
                  <td className="px-4 py-3 text-slate-600">{s.businessName}</td>
                  <td className="px-4 py-3"><Badge tone={s.verificationStatus === 'APPROVED' ? 'success' : 'warning'}>{s.verificationStatus}</Badge></td>
                  <td className="px-4 py-3"><Badge tone={s.accountStatus === 'ACTIVE' ? 'success' : 'danger'}>{s.accountStatus}</Badge></td>
                  <td className="flex justify-end gap-2 px-4 py-3">
                    {s.verificationStatus !== 'APPROVED' ? (
                      <>
                        <Button size="sm" onClick={() => action.mutate({ id: s.id, op: 'approve' })}>Approve</Button>
                        <Button size="sm" variant="outline" onClick={() => action.mutate({ id: s.id, op: 'reject' })}>Reject</Button>
                      </>
                    ) : null}
                    {s.accountStatus === 'ACTIVE' ? (
                      <Button size="sm" variant="danger" onClick={() => action.mutate({ id: s.id, op: 'suspend' })}>Suspend</Button>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => action.mutate({ id: s.id, op: 'reactivate' })}>Reactivate</Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
