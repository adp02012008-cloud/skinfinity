import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, Card, Input } from '@marketplace/ui';
import { Bell, HelpCircle, LogOut, MapPin, Package, RotateCcw, Shield, Trash2, User } from 'lucide-react';
import { apiClient, appConfig } from '../lib/api';
import { clearStoredAuth } from '../lib/secureAuth';
import { useAuthStore } from '../stores/authStore';

interface AddressRecord {
  id: string;
  recipientName: string;
  phone: string;
  addressLine1: string;
  city: string;
  state: string;
  pinCode: string;
  addressType: string;
  isDefault?: boolean;
}

interface SessionRecord {
  id: string;
  userAgent?: string;
  createdAt?: string;
  current?: boolean;
}

export function BuyerAccountHomePage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const clearSession = useAuthStore((s) => s.clearSession);

  const handleLogout = async () => {
    try {
      await fetch(`${appConfig.apiBaseUrl}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
    } finally {
      await clearStoredAuth();
      clearSession();
      navigate('/login');
    }
  };

  const links = [
    { to: '/account/orders', label: 'My Orders', desc: 'Track orders and deliveries', icon: Package },
    { to: '/account/returns', label: 'Returns & Refunds', desc: 'Manage returns and refund status', icon: RotateCcw },
    { to: '/account/profile', label: 'Profile', desc: 'Update your name and phone', icon: User },
    { to: '/account/addresses', label: 'Saved Addresses', desc: 'Add or remove delivery addresses', icon: MapPin },
    { to: '/account/security', label: 'Security', desc: 'Change password and account controls', icon: Shield },
    { to: '/account/sessions', label: 'Active Sessions', desc: 'View or revoke signed-in devices', icon: Shield },
    { to: '/notifications', label: 'Notifications', desc: 'Order and account updates', icon: Bell },
    { to: '/account/support', label: 'Support', desc: 'Get help with your orders', icon: HelpCircle },
  ];

  return (
    <div className="space-y-6">
      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{user?.fullName ?? 'My Account'}</h1>
          <p className="text-sm text-slate-600">{user?.email}</p>
        </div>
        <Button variant="outline" onClick={handleLogout}>
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </Button>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {links.map(({ to, label, desc, icon: Icon }) => (
          <Link key={to} to={to}>
            <Card className="flex h-full items-start gap-3 transition-shadow hover:shadow-md">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">{label}</h2>
                <p className="mt-0.5 text-xs text-slate-600">{desc}</p>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function BuyerProfilePage() {
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const setSession = useAuthStore((s) => s.setSession);
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const { data: meData } = useQuery({
    queryKey: ['buyer', 'me'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiClient.get<{ success: boolean; data: { user?: { fullName?: string; phone?: string }; fullName?: string; phone?: string } }>(
        '/users/me',
        accessToken ?? undefined,
      ),
  });

  useEffect(() => {
    const me = meData?.data?.user ?? meData?.data;
    if (me) {
      if (me.fullName) setFullName(me.fullName);
      if (me.phone) setPhone(me.phone);
    }
  }, [meData]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    try {
      const res = await apiClient.patch<{ success: boolean; data: { user?: { fullName: string } } }>(
        '/users/me',
        { fullName: fullName.trim(), phone: phone.trim() || undefined },
        accessToken,
      );
      if (user) {
        setSession({ ...user, fullName: res.data?.user?.fullName ?? fullName.trim() }, accessToken);
      }
      setMsg('Profile updated successfully.');
    } catch {
      setMsg('Failed to update profile.');
    }
  };

  return (
    <Card className="mx-auto max-w-xl space-y-4">
      <Link to="/account" className="text-sm font-medium text-indigo-600 hover:underline">← Back to Account</Link>
      <h1 className="text-xl font-bold text-slate-900">Profile Settings</h1>
      <form onSubmit={save} className="space-y-4">
        <Input label="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
        <Input label="Email" value={user?.email ?? ''} disabled />
        <Input label="Phone (optional)" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 ..." />
        {msg ? <p className="text-sm text-indigo-700">{msg}</p> : null}
        <Button type="submit">Save Changes</Button>
      </form>
    </Card>
  );
}

export function BuyerAddressesPage() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const [form, setForm] = useState({ recipientName: '', phone: '', addressLine1: '', city: '', state: '', pinCode: '' });
  const [msg, setMsg] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ['buyer', 'addresses'],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: AddressRecord[] }>('/users/me/addresses', accessToken ?? undefined),
  });
  const addMutation = useMutation({
    mutationFn: () => apiClient.post('/users/me/addresses', { ...form, country: 'IN', addressType: 'HOME', isDefault: true }, accessToken ?? undefined),
    onSuccess: () => {
      setForm({ recipientName: '', phone: '', addressLine1: '', city: '', state: '', pinCode: '' });
      setMsg('Address saved.');
      void qc.invalidateQueries({ queryKey: ['buyer', 'addresses'] });
    },
    onError: () => setMsg('Please check all fields (6-digit Indian PIN required).'),
  });
  const delMutation = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/users/me/addresses/${id}`, accessToken ?? undefined),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['buyer', 'addresses'] }),
  });

  const addresses = data?.data ?? [];

  return (
    <div className="space-y-6">
      <Link to="/account" className="text-sm font-medium text-indigo-600 hover:underline">← Back to Account</Link>
      <h1 className="text-2xl font-bold text-slate-900">Saved Addresses</h1>

      <div className="grid gap-4 md:grid-cols-2">
        {addresses.map((a) => (
          <Card key={a.id} className="flex items-start justify-between gap-3">
            <div className="text-sm">
              <p className="font-semibold text-slate-900">{a.recipientName}</p>
              <p className="text-slate-600">{a.addressLine1}</p>
              <p className="text-slate-600">{a.city}, {a.state} - {a.pinCode}</p>
              <p className="text-xs text-slate-500">{a.phone}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => delMutation.mutate(a.id)}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </Card>
        ))}
      </div>

      <Card className="max-w-xl space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Add New Address</h2>
        <form onSubmit={(e) => { e.preventDefault(); addMutation.mutate(); }} className="space-y-3">
          <Input label="Recipient Name" value={form.recipientName} onChange={(e) => setForm({ ...form, recipientName: e.target.value })} required />
          <Input label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
          <Input label="Address Line" value={form.addressLine1} onChange={(e) => setForm({ ...form, addressLine1: e.target.value })} required />
          <div className="grid gap-3 sm:grid-cols-3">
            <Input label="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} required />
            <Input label="State" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} required />
            <Input label="PIN Code" maxLength={6} value={form.pinCode} onChange={(e) => setForm({ ...form, pinCode: e.target.value })} required />
          </div>
          {msg ? <p className="text-xs text-indigo-700">{msg}</p> : null}
          <Button type="submit" disabled={addMutation.isPending}>Save Address</Button>
        </form>
      </Card>
    </div>
  );
}

export function BuyerSecurityPage() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const clearSession = useAuthStore((s) => s.clearSession);
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const changePwd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    try {
      await apiClient.post('/auth/change-password', { currentPassword, newPassword }, accessToken);
      setCurrentPassword('');
      setNewPassword('');
      setMsg('Password updated successfully.');
    } catch {
      setMsg('Could not change password. Check your current password and use 15+ characters.');
    }
  };

  const requestDeletion = async () => {
    if (!accessToken) return;
    if (!window.confirm('Are you sure you want to request account deletion? This action will begin account closure.')) {
      return;
    }
    try {
      await apiClient.post('/users/me/deletion-request', {}, accessToken);
      setMsg('Account deletion request recorded.');
    } catch {
      setMsg('Unable to submit deletion request.');
    }
  };

  const logoutAll = async () => {
    try {
      await fetch(`${appConfig.apiBaseUrl}/auth/logout-all`, {
        method: 'POST',
        credentials: 'include',
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
    } finally {
      await clearStoredAuth();
      clearSession();
      navigate('/login');
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Link to="/account" className="text-sm font-medium text-indigo-600 hover:underline">← Back to Account</Link>
      <Card className="space-y-4">
        <h1 className="text-xl font-bold text-slate-900">Change Password</h1>
        <form onSubmit={changePwd} className="space-y-3">
          <Input type="password" label="Current Password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
          <Input type="password" label="New Password (min 15 chars)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
          {msg ? <p className="text-sm text-indigo-700">{msg}</p> : null}
          <Button type="submit">Update Password</Button>
        </form>
      </Card>
      <Card className="flex flex-wrap gap-3">
        <Button variant="outline" onClick={logoutAll}>Sign out all devices</Button>
        <Button variant="danger" onClick={requestDeletion}>Request account deletion</Button>
      </Card>
    </div>
  );
}

export function BuyerSessionsPage() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['buyer', 'sessions'],
    enabled: Boolean(accessToken),
    queryFn: () => apiClient.get<{ success: boolean; data: SessionRecord[] }>('/auth/sessions', accessToken ?? undefined),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/auth/sessions/${id}`, accessToken ?? undefined),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['buyer', 'sessions'] }),
  });

  const sessions = data?.data ?? [];

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link to="/account" className="text-sm font-medium text-indigo-600 hover:underline">← Back to Account</Link>
      <h1 className="text-2xl font-bold text-slate-900">Active Sessions</h1>
      {sessions.map((s) => (
        <Card key={s.id} className="flex items-center justify-between gap-3">
          <div className="min-w-0 text-sm">
            <p className="truncate font-semibold text-slate-900">{s.userAgent || 'Browser session'}</p>
            <p className="text-xs text-slate-500">{s.createdAt ? new Date(s.createdAt).toLocaleString() : ''}</p>
          </div>
          {s.current ? (
            <Badge tone="success">Current</Badge>
          ) : (
            <Button variant="outline" size="sm" onClick={() => revoke.mutate(s.id)}>Revoke</Button>
          )}
        </Card>
      ))}
    </div>
  );
}
