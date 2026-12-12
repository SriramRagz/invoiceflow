import axios, { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '@/services/api';
import { tokenStorage } from '@/services/tokenStorage';

/** Fake transport: 200 only for the currently valid access token, otherwise 401. */
let validToken = 'new-access';
const seenTokens: (string | null)[] = [];

function fakeAdapter(config: InternalAxiosRequestConfig): Promise<AxiosResponse> {
  const auth = config.headers.get('Authorization');
  const token = typeof auth === 'string' ? auth.replace('Bearer ', '') : null;
  seenTokens.push(token);
  const response: AxiosResponse = {
    data: token === validToken ? { ok: true } : { error: { code: 'UNAUTHORIZED', message: 'x' } },
    status: token === validToken ? 200 : 401,
    statusText: '',
    headers: {},
    config,
  };
  if (response.status === 200) return Promise.resolve(response);
  return Promise.reject(new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, null, response));
}

describe('api token refresh', () => {
  const originalAdapter = api.defaults.adapter;

  beforeEach(() => {
    validToken = 'new-access';
    seenTokens.length = 0;
    api.defaults.adapter = fakeAdapter;
    tokenStorage.setTokens({ access_token: 'old-access', refresh_token: 'old-refresh' });
  });

  afterEach(() => {
    api.defaults.adapter = originalAdapter;
    vi.restoreAllMocks();
  });

  it('runs a single refresh for concurrent 401s and retries both requests', async () => {
    const post = vi.spyOn(axios, 'post').mockResolvedValue({
      data: { access_token: 'new-access', refresh_token: 'new-refresh', token_type: 'bearer' },
    });

    const [a, b] = await Promise.all([api.get('/clients'), api.get('/invoices')]);

    expect(a.data).toEqual({ ok: true });
    expect(b.data).toEqual({ ok: true });
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0]?.[1]).toEqual({ refresh_token: 'old-refresh' });
    expect(tokenStorage.getRefreshToken()).toBe('new-refresh');
  });

  it('reuses a token another tab already refreshed instead of spending the refresh token', async () => {
    const post = vi.spyOn(axios, 'post');
    api.defaults.adapter = (config) => {
      // Simulate another tab finishing a refresh while this request was in flight.
      tokenStorage.setTokens({ access_token: 'new-access', refresh_token: 'new-refresh' });
      api.defaults.adapter = fakeAdapter;
      return fakeAdapter(config);
    };

    const res = await api.get('/clients');

    expect(res.data).toEqual({ ok: true });
    expect(post).not.toHaveBeenCalled();
    expect(seenTokens).toEqual(['old-access', 'new-access']);
  });

  it('clears tokens when the refresh itself fails', async () => {
    vi.spyOn(axios, 'post').mockRejectedValue(new Error('refresh rejected'));
    const assign = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({
      ...window.location,
      pathname: '/dashboard',
      assign,
    });

    await expect(api.get('/clients')).rejects.toThrow('refresh rejected');
    expect(tokenStorage.getAccessToken()).toBeNull();
    expect(tokenStorage.getRefreshToken()).toBeNull();
    expect(assign).toHaveBeenCalledWith('/login');
  });
});
