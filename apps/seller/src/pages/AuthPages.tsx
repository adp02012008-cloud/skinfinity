import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, Card, ErrorMessage, Input } from '@marketplace/ui';
import { loginSchema, type LoginInput } from '@marketplace/validation';
import type { ApiSuccessResponse, AuthSessionResponse, SellerMembershipSummary } from '@marketplace/shared-types';
import { apiClient, appConfig } from '../lib/api';
import { authTransportHeaders, clearStoredAuth, markWebSessionHint, saveNativeRefreshToken } from '../lib/secureAuth';
import { resolveSellerLandingPath, useSellerAuthStore } from '../stores/authStore';

interface SellerProfileStatusResponse {
  _id?: string;
  id?: string;
  storeName?: string;
  storeSlug?: string;
  verificationStatus?: string;
  accountStatus?: string;
  verificationNotes?: string;
  updatedAt?: string;
  createdAt?: string;
}

async function fetchAuthoritativeSellerProfile(accessToken: string): Promise<SellerProfileStatusResponse> {
  const res = await apiClient.get<{ success: boolean; data: SellerProfileStatusResponse }>(
    '/seller/profile',
    accessToken,
  );
  return res.data;
}

export function SellerLoginPage() {
  const navigate = useNavigate();
  const setSession = useSellerAuthStore((state) => state.setSession);
  const updateActiveSeller = useSellerAuthStore((state) => state.updateActiveSeller);
  const [apiError, setApiError] = useState<string | null>(null);
  const [statusRetryToken, setStatusRetryToken] = useState<string | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  const routeByAuthoritativeStatus = async (
    accessToken: string,
    fallbackMembership?: SellerMembershipSummary | null,
  ) => {
    setCheckingStatus(true);
    setApiError(null);
    setStatusRetryToken(null);
    try {
      const profile = await fetchAuthoritativeSellerProfile(accessToken);
      const mergedSeller = {
        ...(fallbackMembership ?? {}),
        sellerId: profile.id ?? profile._id ?? fallbackMembership?.sellerId ?? '',
        storeName: profile.storeName ?? fallbackMembership?.storeName ?? '',
        storeSlug: profile.storeSlug ?? fallbackMembership?.storeSlug ?? '',
        verificationStatus: (profile.verificationStatus ?? fallbackMembership?.verificationStatus) as SellerMembershipSummary['verificationStatus'],
        accountStatus: (profile.accountStatus ?? fallbackMembership?.accountStatus) as SellerMembershipSummary['accountStatus'],
      } as SellerMembershipSummary;
      updateActiveSeller(mergedSeller);

      const target = resolveSellerLandingPath(mergedSeller);
      if (target) {
        navigate(target, { replace: true });
      } else {
        setStatusRetryToken(accessToken);
        setApiError('Unable to determine your seller account status right now. Please retry.');
      }
    } catch {
      const fallbackTarget = resolveSellerLandingPath(fallbackMembership);
      if (fallbackTarget) {
        navigate(fallbackTarget, { replace: true });
      } else {
        setStatusRetryToken(accessToken);
        setApiError('Signed in, but could not load your seller verification status. Please retry.');
      }
    } finally {
      setCheckingStatus(false);
    }
  };

  const onSubmit = async (values: LoginInput) => {
    setApiError(null);
    setStatusRetryToken(null);
    try {
      const res = await apiClient.request<
        ApiSuccessResponse<AuthSessionResponse & { refreshToken?: string; sellerMemberships?: SellerMembershipSummary[] }>
      >('/seller/auth/login', {
        method: 'POST',
        headers: authTransportHeaders(),
        body: JSON.stringify(values),
      });
      if (res.data.refreshToken) {
        await saveNativeRefreshToken(res.data.refreshToken);
      } else {
        markWebSessionHint();
      }
      const primaryMembership = res.data.sellerMemberships?.[0] ?? res.data.user.sellerMemberships?.[0] ?? null;
      setSession(res.data.user, res.data.accessToken, primaryMembership);
      await routeByAuthoritativeStatus(res.data.accessToken, primaryMembership);
    } catch (error) {
      setApiError(error instanceof Error ? error.message : 'Unable to sign in.');
    }
  };

  return (
    <Card className="mx-auto max-w-md">
      <h1 className="text-2xl font-bold text-slate-900">Skinfinity Seller Centre</h1>
      <p className="mt-1 text-sm text-slate-600">Sign in to manage your store and onboarding status.</p>

      {apiError ? (
        <div className="mt-4 space-y-2">
          <ErrorMessage message={apiError} />
          {statusRetryToken ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={checkingStatus}
              onClick={() => void routeByAuthoritativeStatus(statusRetryToken, useSellerAuthStore.getState().activeSeller)}
            >
              {checkingStatus ? 'Checking status...' : 'Retry Status Check'}
            </Button>
          ) : null}
        </div>
      ) : null}

      <form className="mt-6 space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <Input label="Email address" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        <div className="relative">
          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            error={errors.password?.message}
            {...register('password')}
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-3 top-8 text-xs font-medium text-indigo-700 hover:underline focus:outline-none focus:ring-2 focus:ring-indigo-500 rounded"
          >
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </div>
        <Button type="submit" className="w-full" disabled={isSubmitting || checkingStatus}>
          {isSubmitting ? 'Signing in...' : checkingStatus ? 'Checking account status...' : 'Sign in'}
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-slate-600">
        Want to sell on Sk infinity?{' '}
        <Link to="/register" className="font-medium text-emerald-700 hover:underline">
          Register as a seller
        </Link>
      </p>
    </Card>
  );
}

export function SellerStatusPage({
  title,
  badge,
  description,
}: {
  title: string;
  badge: string;
  description: string;
}) {
  const navigate = useNavigate();
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const activeSeller = useSellerAuthStore((s) => s.activeSeller);
  const updateActiveSeller = useSellerAuthStore((s) => s.updateActiveSeller);
  const clearSession = useSellerAuthStore((s) => s.clearSession);

  const [checking, setChecking] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [notes, setNotes] = useState<string | null>(null);
  const [submittedAt, setSubmittedAt] = useState<string | null>(null);

  const refreshStatus = async (autoRedirect = true) => {
    if (!accessToken) {
      navigate('/login', { replace: true });
      return;
    }
    setChecking(true);
    setStatusError(null);
    try {
      const profile = await fetchAuthoritativeSellerProfile(accessToken);
      updateActiveSeller({
        storeName: profile.storeName,
        storeSlug: profile.storeSlug,
        verificationStatus: profile.verificationStatus as SellerMembershipSummary['verificationStatus'],
        accountStatus: profile.accountStatus as SellerMembershipSummary['accountStatus'],
      });
      setNotes(profile.verificationNotes ?? null);
      setSubmittedAt(profile.updatedAt ?? profile.createdAt ?? null);

      const target = resolveSellerLandingPath(profile);
      if (autoRedirect && target === '/dashboard') {
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to refresh seller status.');
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    const immediateTarget = resolveSellerLandingPath(activeSeller);
    if (immediateTarget === '/dashboard') {
      navigate('/dashboard', { replace: true });
      return;
    }
    if (accessToken) {
      void refreshStatus(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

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
      navigate('/login', { replace: true });
    }
  };

  return (
    <Card className="mx-auto max-w-xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone={activeSeller?.verificationStatus === 'REJECTED' || activeSeller?.accountStatus === 'SUSPENDED' ? 'danger' : 'warning'}>
          {activeSeller?.verificationStatus ?? badge}
        </Badge>
        {submittedAt ? (
          <span className="text-xs text-slate-500">Updated: {new Date(submittedAt).toLocaleString()}</span>
        ) : null}
      </div>

      <div>
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        <p className="mt-2 text-sm text-slate-600">{description}</p>
      </div>

      {notes ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
          <p className="font-semibold">Administrator note</p>
          <p className="mt-0.5">{notes}</p>
        </div>
      ) : null}

      {statusError ? <ErrorMessage message={statusError} /> : null}

      <div className="flex flex-wrap gap-2 pt-2">
        <Button onClick={() => void refreshStatus(true)} disabled={checking}>
          {checking ? 'Checking status...' : 'Refresh Status'}
        </Button>
        {activeSeller?.verificationStatus === 'REJECTED' || activeSeller?.verificationStatus === 'DRAFT' ? (
          <Link to="/onboarding">
            <Button variant="outline">Resume Onboarding</Button>
          </Link>
        ) : null}
        <Button variant="outline" onClick={() => void handleLogout()}>
          Logout
        </Button>
      </div>
    </Card>
  );
}
