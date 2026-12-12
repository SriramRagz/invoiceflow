import axios, { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import type { ApiError, TokenPair } from '@/types';
import { tokenStorage } from '@/services/tokenStorage';

export const API_BASE_URL = `${import.meta.env.VITE_API_URL ?? 'http://localhost:8000'}/api/v1`;

interface RetriableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

/** Endpoints that must never trigger a token refresh on 401. */
const NO_REFRESH_PATHS = ['/auth/login', '/auth/refresh'];

function isNoRefreshRequest(url: string | undefined): boolean {
  if (!url) return false;
  return NO_REFRESH_PATHS.some((path) => url.includes(path));
}

const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
});

api.interceptors.request.use((config) => {
  const token = tokenStorage.getAccessToken();
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  return config;
});

/** Single in-flight refresh shared by all concurrent 401 responses in this tab. */
let refreshPromise: Promise<string> | null = null;

const REFRESH_LOCK_NAME = 'invoiceflow-token-refresh';

/** Run `fn` while holding a lock shared by every open tab (falls back to no lock). */
async function withCrossTabLock<T>(fn: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request(REFRESH_LOCK_NAME, fn);
  }
  return fn();
}

/**
 * Get a fresh access token. Refresh tokens are single-use (the server treats reuse
 * as theft and logs the user out everywhere), so tabs take turns: inside the lock,
 * if another tab already refreshed (the stored token differs from the one that just
 * failed), reuse its new token instead of spending the refresh token again.
 */
async function refreshAccessToken(failedAccessToken: string | null): Promise<string> {
  return withCrossTabLock(async () => {
    const current = tokenStorage.getAccessToken();
    if (current && current !== failedAccessToken) {
      return current;
    }
    const refreshToken = tokenStorage.getRefreshToken();
    if (!refreshToken) {
      throw new Error('No refresh token');
    }
    // Plain axios (not `api`) so this call bypasses our interceptors.
    const { data } = await axios.post<TokenPair>(`${API_BASE_URL}/auth/refresh`, {
      refresh_token: refreshToken,
    });
    tokenStorage.setTokens(data);
    return data.access_token;
  });
}

function bearerToken(header: unknown): string | null {
  return typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : null;
}

function handleRefreshFailure(): void {
  tokenStorage.clear();
  if (window.location.pathname !== '/login') {
    window.location.assign('/login');
  }
}

api.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!axios.isAxiosError(error) || !error.config) {
      return Promise.reject(error);
    }
    const original = error.config as RetriableRequestConfig;

    if (error.response?.status !== 401 || original._retry || isNoRefreshRequest(original.url)) {
      return Promise.reject(error);
    }
    original._retry = true;

    try {
      if (!refreshPromise) {
        const failedToken = bearerToken(original.headers.get('Authorization'));
        refreshPromise = refreshAccessToken(failedToken).finally(() => {
          refreshPromise = null;
        });
      }
      const newAccessToken = await refreshPromise;
      original.headers.set('Authorization', `Bearer ${newAccessToken}`);
      return api(original);
    } catch (refreshError: unknown) {
      handleRefreshFailure();
      return Promise.reject(refreshError);
    }
  },
);

function isApiErrorBody(data: unknown): data is ApiError {
  if (typeof data !== 'object' || data === null || !('error' in data)) return false;
  const inner: unknown = (data as { error: unknown }).error;
  return (
    typeof inner === 'object' &&
    inner !== null &&
    'message' in inner &&
    typeof (inner as { message: unknown }).message === 'string'
  );
}

/**
 * Extract a user-facing message from any thrown value.
 * Reads the backend `{error: {message}}` body when present.
 */
export function getApiErrorMessage(err: unknown): string {
  if (err instanceof AxiosError) {
    const data: unknown = err.response?.data;
    if (isApiErrorBody(data)) return data.error.message;
    if (!err.response) return 'Network error: unable to reach the server.';
    return err.message || 'Something went wrong. Please try again.';
  }
  if (err instanceof Error && err.message) return err.message;
  return 'Something went wrong. Please try again.';
}

export default api;
