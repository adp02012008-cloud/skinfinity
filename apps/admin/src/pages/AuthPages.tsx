import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { Button, Card, ErrorMessage, Input } from '@marketplace/ui';
import { loginSchema, type LoginInput } from '@marketplace/validation';
import type { ApiSuccessResponse, AuthSessionResponse } from '@marketplace/shared-types';
import { apiClient } from '../lib/api';
import { useAdminAuthStore } from '../stores/authStore';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const setSession = useAdminAuthStore((state) => state.setSession);
  const [apiError, setApiError] = useState<string | null>(null);
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [manualKey, setManualKey] = useState<string | null>(null);
  const [needsEnrollment, setNeedsEnrollment] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  const onLogin = async (values: LoginInput) => {
    setApiError(null);
    try {
      const res = await apiClient.request<ApiSuccessResponse<AuthSessionResponse>>('/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      if (res.data.mfaChallengeToken) {
        setChallengeToken(res.data.mfaChallengeToken);
        setNeedsEnrollment(Boolean(res.data.mfaEnrollmentRequired));
        if (res.data.mfaEnrollmentRequired) {
          const setup = await apiClient.request<
            ApiSuccessResponse<{ qrCodeDataUrl: string; manualEntryKey: string }>
          >('/admin/auth/mfa/setup', {
            method: 'POST',
            body: JSON.stringify({ challengeToken: res.data.mfaChallengeToken }),
          });
          setQrDataUrl(setup.data.qrCodeDataUrl);
          setManualKey(setup.data.manualEntryKey);
        }
      }
    } catch (error) {
      setApiError(error instanceof Error ? error.message : 'Unable to sign in.');
    }
  };

  const onVerifyMfa = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!challengeToken) return;
    setApiError(null);
    try {
      const endpoint = needsEnrollment ? '/admin/auth/mfa/confirm' : '/admin/auth/mfa/verify';
      const res = await apiClient.request<ApiSuccessResponse<AuthSessionResponse>>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ challengeToken, code: mfaCode.trim() }),
      });
      setSession(res.data.user, res.data.accessToken, true);
      navigate('/dashboard');
    } catch (error) {
      setApiError(error instanceof Error ? error.message : 'Invalid authenticator code.');
    }
  };

  return (
    <Card className="mx-auto max-w-md">
      <div className="flex items-center gap-2 text-slate-900">
        <ShieldCheck className="h-6 w-6 text-indigo-600" />
        <h1 className="text-xl font-bold">Skinfinity Admin Sign In</h1>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        Restricted portal. No public registration. TOTP authenticator MFA required.
      </p>

      {apiError ? <div className="mt-4"><ErrorMessage message={apiError} /></div> : null}

      {!challengeToken ? (
        <form className="mt-6 space-y-4" onSubmit={handleSubmit(onLogin)} noValidate>
          <Input label="Administrator email" type="email" error={errors.email?.message} {...register('email')} />
          <Input label="Password" type="password" error={errors.password?.message} {...register('password')} />
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Verifying...' : 'Continue to MFA'}
          </Button>
        </form>
      ) : (
        <form className="mt-6 space-y-4" onSubmit={onVerifyMfa}>
          {needsEnrollment && qrDataUrl ? (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-center">
              <p className="text-xs font-medium text-slate-700">Scan with your authenticator app</p>
              <img src={qrDataUrl} alt="Admin MFA QR Code" className="mx-auto h-40 w-40 rounded" />
              {manualKey ? (
                <p className="break-all font-mono text-[11px] text-slate-600">Key: {manualKey}</p>
              ) : null}
            </div>
          ) : null}
          <Input
            label="6-digit authenticator code"
            inputMode="numeric"
            maxLength={6}
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value)}
            placeholder="000000"
          />
          <Button type="submit" className="w-full">
            {needsEnrollment ? 'Confirm MFA & Sign in' : 'Verify & Sign in'}
          </Button>
        </form>
      )}
    </Card>
  );
}
