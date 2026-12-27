import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { Button, Card, ErrorMessage, Input } from '@marketplace/ui';
import { loginSchema, registerSchema, type LoginInput, type RegisterInput } from '@marketplace/validation';
import type { ApiSuccessResponse, AuthSessionResponse } from '@marketplace/shared-types';
import { apiClient } from '../lib/api';
import { authTransportHeaders, markWebSessionHint, saveNativeRefreshToken } from '../lib/secureAuth';
import { useAuthStore } from '../stores/authStore';

export function BuyerLoginPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((state) => state.setSession);
  const [showPassword, setShowPassword] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (values: LoginInput) => {
    setApiError(null);
    try {
      const res = await apiClient.request<ApiSuccessResponse<AuthSessionResponse & { refreshToken?: string }>>('/auth/login', {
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
      navigate('/account');
    } catch (error) {
      setApiError(error instanceof Error ? error.message : 'Unable to sign in.');
    }
  };

  return (
    <Card className="mx-auto max-w-md">
      <h1 className="text-2xl font-bold text-slate-900">Sign in to Sk infinity</h1>
      <p className="mt-1 text-sm text-slate-600">Access your profile, addresses, and orders.</p>

      {apiError ? <div className="mt-4"><ErrorMessage message={apiError} /></div> : null}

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
            className="absolute right-3 top-8 text-slate-400 hover:text-slate-600"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in...' : 'Sign in'}
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-slate-600">
        New to Sk infinity?{' '}
        <Link to="/register" className="font-medium text-indigo-600 hover:underline">
          Create an account
        </Link>
      </p>
    </Card>
  );
}

export function BuyerRegisterPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((state) => state.setSession);
  const [showPassword, setShowPassword] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({ resolver: zodResolver(registerSchema) });

  const onSubmit = async (values: RegisterInput) => {
    setApiError(null);
    try {
      const res = await apiClient.request<ApiSuccessResponse<AuthSessionResponse & { refreshToken?: string }>>('/auth/register', {
        method: 'POST',
        headers: authTransportHeaders(),
        body: JSON.stringify({
          fullName: values.fullName,
          email: values.email,
          phone: values.phone || undefined,
          password: values.password,
          acceptTerms: values.acceptTerms,
        }),
      });
      if (res.data.refreshToken) {
        await saveNativeRefreshToken(res.data.refreshToken);
      } else {
        markWebSessionHint();
      }
      setSession(res.data.user, res.data.accessToken);
      navigate('/account');
    } catch (error) {
      setApiError(error instanceof Error ? error.message : 'Unable to register.');
    }
  };

  return (
    <Card className="mx-auto max-w-md">
      <h1 className="text-2xl font-bold text-slate-900">Create your account</h1>
      <p className="mt-1 text-sm text-slate-600">Use a passphrase of at least 15 characters.</p>

      {apiError ? <div className="mt-4"><ErrorMessage message={apiError} /></div> : null}

      <form className="mt-6 space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <Input label="Full name" autoComplete="name" error={errors.fullName?.message} {...register('fullName')} />
        <Input label="Email address" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        <Input label="Phone (optional)" type="tel" autoComplete="tel" error={errors.phone?.message} {...register('phone')} />
        <div className="relative">
          <Input
            label="Password (min 15 characters)"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            error={errors.password?.message}
            {...register('password')}
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            className="absolute right-3 top-8 text-slate-400 hover:text-slate-600"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <Input
          label="Confirm password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <label className="flex items-start gap-2 text-sm text-slate-600">
          <input type="checkbox" className="mt-1 rounded border-slate-300" {...register('acceptTerms')} />
          <span>I accept the Sk infinity terms and conditions.</span>
        </label>
        {errors.acceptTerms ? <p className="text-xs text-rose-600">{errors.acceptTerms.message}</p> : null}
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Creating account...' : 'Create account'}
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-slate-600">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-indigo-600 hover:underline">
          Sign in
        </Link>
      </p>
    </Card>
  );
}
