import api, { API_BASE_URL } from '@/services/api';
import type { TokenPair, User } from '@/types';

export interface RegisterPayload {
  email: string;
  password: string;
  full_name?: string | null;
}

export interface UpdateProfilePayload {
  full_name: string | null;
}

export interface AuthProviders {
  google: boolean;
}

/** Thin wrappers around the /auth endpoints. Callers handle errors. */
export const authService = {
  async register(payload: RegisterPayload): Promise<User> {
    const { data } = await api.post<User>('/auth/register', payload);
    return data;
  },

  /** OAuth2 password flow: form-urlencoded `username` + `password`. */
  async login(email: string, password: string): Promise<TokenPair> {
    const form = new URLSearchParams();
    form.append('username', email);
    form.append('password', password);
    const { data } = await api.post<TokenPair>('/auth/login', form, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    return data;
  },

  async logout(refreshToken: string): Promise<void> {
    await api.post('/auth/logout', { refresh_token: refreshToken });
  },

  async getMe(): Promise<User> {
    const { data } = await api.get<User>('/auth/me');
    return data;
  },

  async updateMe(payload: UpdateProfilePayload): Promise<User> {
    const { data } = await api.put<User>('/auth/me', payload);
    return data;
  },

  async getProviders(): Promise<AuthProviders> {
    const { data } = await api.get<AuthProviders>('/auth/providers');
    return data;
  },

  /** Full-page URL that starts the Google OAuth flow on the backend. */
  googleLoginUrl(): string {
    return `${API_BASE_URL}/auth/google`;
  },
};
