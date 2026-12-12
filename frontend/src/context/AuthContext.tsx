import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { authService } from '@/services/authService';
import { tokenStorage } from '@/services/tokenStorage';
import type { TokenPair, User } from '@/types';

export interface RegisterInput {
  email: string;
  password: string;
  full_name?: string | null;
}

export interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (data: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  /** Store a token pair (e.g. from the Google OAuth callback) and load the user. */
  setTokens: (tokens: Pick<TokenPair, 'access_token' | 'refresh_token'>) => Promise<void>;
  /** Re-fetch the current user from GET /auth/me (e.g. after a profile update). */
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  // Only "loading" when there is a stored session to restore.
  const [isLoading, setIsLoading] = useState<boolean>(() => tokenStorage.getAccessToken() !== null);

  useEffect(() => {
    if (tokenStorage.getAccessToken() === null) return;
    let cancelled = false;
    authService
      .getMe()
      .then((me) => {
        if (!cancelled) setUser(me);
      })
      .catch(() => {
        // Invalid or expired session: drop it and continue as a guest.
        tokenStorage.clear();
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadUserWithTokens = useCallback(
    async (tokens: Pick<TokenPair, 'access_token' | 'refresh_token'>): Promise<void> => {
      tokenStorage.setTokens(tokens);
      try {
        const me = await authService.getMe();
        setUser(me);
      } catch (err: unknown) {
        tokenStorage.clear();
        setUser(null);
        throw err;
      }
    },
    [],
  );

  const login = useCallback(
    async (email: string, password: string): Promise<void> => {
      const tokens = await authService.login(email, password);
      await loadUserWithTokens(tokens);
    },
    [loadUserWithTokens],
  );

  const register = useCallback(
    async (data: RegisterInput): Promise<void> => {
      await authService.register(data);
      await login(data.email, data.password);
    },
    [login],
  );

  const logout = useCallback(async (): Promise<void> => {
    const refreshToken = tokenStorage.getRefreshToken();
    if (refreshToken) {
      try {
        await authService.logout(refreshToken);
      } catch {
        // Best effort: the local session is cleared regardless.
      }
    }
    tokenStorage.clear();
    queryClient.clear();
    setUser(null);
  }, [queryClient]);

  const refreshUser = useCallback(async (): Promise<void> => {
    const me = await authService.getMe();
    setUser(me);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, isLoading, login, register, logout, setTokens: loadUserWithTokens, refreshUser }),
    [user, isLoading, login, register, logout, loadUserWithTokens, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
