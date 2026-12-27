import { Capacitor, registerPlugin } from '@capacitor/core';
import type { AuthenticatedUser } from '@marketplace/shared-types';
import { appConfig } from './api';
import { useAuthStore } from '../stores/authStore';

interface SecureStorageNative {
  setItem(options: { key: string; value: string }): Promise<void>;
  getItem(options: { key: string }): Promise<{ value: string | null }>;
  removeItem(options: { key: string }): Promise<void>;
}

const SecureStorage = registerPlugin<SecureStorageNative>('SecureStorage');
const REFRESH_KEY = 'buyer_refresh_token';
const SESSION_HINT_KEY = 'sk_buyer_has_session';

export function isNativeAuth(): boolean {
  return Capacitor.isNativePlatform();
}

export function authTransportHeaders(): Record<string, string> {
  return isNativeAuth() ? { 'X-Auth-Transport': 'native-keystore' } : {};
}

export async function saveNativeRefreshToken(token?: string): Promise<void> {
  if (!token) return;
  if (isNativeAuth()) {
    await SecureStorage.setItem({ key: REFRESH_KEY, value: token });
  }
  try {
    window.localStorage.setItem(SESSION_HINT_KEY, '1');
  } catch {
    // Non-sensitive hint only.
  }
}

export function markWebSessionHint(): void {
  try {
    window.localStorage.setItem(SESSION_HINT_KEY, '1');
  } catch {
    // Ignore storage errors.
  }
}

export function hasSessionHint(): boolean {
  try {
    return window.localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

export async function clearStoredAuth(): Promise<void> {
  if (isNativeAuth()) {
    try {
      await SecureStorage.removeItem({ key: REFRESH_KEY });
    } catch {
      // Ignore cleanup errors.
    }
  }
  try {
    window.localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    // Ignore storage errors.
  }
}

let refreshInFlight: Promise<boolean> | null = null;

export function restoreBuyerSession(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const native = isNativeAuth();
      let refreshToken: string | null = null;
      if (native) {
        const res = await SecureStorage.getItem({ key: REFRESH_KEY });
        refreshToken = res.value;
        if (!refreshToken) return false;
      } else if (!hasSessionHint()) {
        // Avoid noisy unauthenticated 401 console errors on first visit.
        return false;
      }

      const response = await fetch(`${appConfig.apiBaseUrl}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Portal-Context': 'BUYER',
          ...(native ? { 'X-Auth-Transport': 'native-keystore' } : {}),
        },
        body: native && refreshToken ? JSON.stringify({ refreshToken }) : undefined,
      });

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          await clearStoredAuth();
          useAuthStore.getState().clearSession();
        }
        return false;
      }

      const json = (await response.json()) as {
        success?: boolean;
        data?: { user?: AuthenticatedUser; accessToken?: string; refreshToken?: string };
      };
      if (!json.success || !json.data?.user || !json.data?.accessToken) {
        return false;
      }
      if (native && json.data.refreshToken) {
        await saveNativeRefreshToken(json.data.refreshToken);
      } else {
        markWebSessionHint();
      }
      useAuthStore.getState().setSession(json.data.user, json.data.accessToken);
      return true;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}
