import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, Card, ErrorMessage, Input } from '@marketplace/ui';
import { loginSchema, type LoginInput } from '@marketplace/validation';
import type { ApiSuccessResponse, AuthSessionResponse } from '@marketplace/shared-types';
import { apiClient } from '../lib/api';
import { authTransportHeaders, markWebSessionHint, saveNativeRefreshToken } from '../lib/secureAuth';
import { useSellerAuthStore } from '../stores/authStore';

export function SellerLoginPage() {
  const navigate = useNavigate();
  const setSession = useSellerAuthStore((state) => state.setSession);
  const [apiError, setApiError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (values: LoginInput) => {
    setApiError(null);
    try {
      const res = await apiClient.request<ApiSuccessResponse<AuthSessionResponse & { refreshToken?: string }>>('/seller/auth/login', {
        method: 'POST',
        headers: authTransportHeaders(),
        body: JSON.stringify(values),
      });
      if (res.data.refreshToken) {
        await saveNativeRefreshToken(res.data.refreshToken);
      } else {
        markWebSessionHint();
      }
      setSession(res.data.user, res.data.accessToken);
      navigate('/verification-pending');
    } catch (error) {
      setApiError(error instanceof Error ? error.message : 'Unable to sign in.');
    }
  };

  return (
    <Card className="mx-auto max-w-md">
      <h1 className="text-2xl font-bold text-slate-900">Skinfinity Seller Centre</h1>
      <p className="mt-1 text-sm text-slate-600">Sign in to manage your store and onboarding status.</p>

      {apiError ? <div className="mt-4"><ErrorMessage message={apiError} /></div> : null}

      <form className="mt-6 space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <Input label="Email address" type="email" error={errors.email?.message} {...register('email')} />
        <Input label="Password" type="password" error={errors.password?.message} {...register('password')} />
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in...' : 'Sign in'}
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
  return (
    <Card className="mx-auto max-w-xl">
      <Badge tone="warning">{badge}</Badge>
      <h1 className="mt-3 text-2xl font-bold text-slate-900">{title}</h1>
      <p className="mt-2 text-sm text-slate-600">{description}</p>
    </Card>
  );
}
