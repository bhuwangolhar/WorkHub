import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createApiClient } from '@/lib/api-client';
import { failure, fakeApi, json, session, signedOut } from '@/test/fake-api';
import { createSessionStore } from './session-store';

const noWait = () => Promise.resolve();

function setup(handlers: Parameters<typeof fakeApi>[0]) {
  const calls = fakeApi(handlers);
  const api = createApiClient({ baseUrl: '/api' });
  return { calls, api, store: createSessionStore(api, noWait) };
}

describe('session store', () => {
  it('restores a session from the refresh cookie, once for concurrent calls', async () => {
    const { store, calls } = setup({ 'POST /api/v1/auth/refresh': () => json(200, session) });

    await Promise.all([store.restore(), store.restore()]);

    expect(store.getState()).toEqual({ status: 'authenticated', user: session.user });
    expect(calls).toHaveLength(1);
  });

  it('is anonymous when there is no session', async () => {
    const { store } = setup(signedOut);
    await store.restore();
    expect(store.getState()).toEqual({ status: 'anonymous' });
  });

  it('keeps trying while the server wakes up', async () => {
    const answers = [json(502), json(503), json(200, session)];
    const { store, calls } = setup({
      'POST /api/v1/auth/refresh': () => answers.shift() ?? json(500),
    });

    await store.restore();

    expect(store.getState().status).toBe('authenticated');
    expect(calls).toHaveLength(3);
  });

  it('does not treat an unreachable server as signed out', async () => {
    const { store } = setup({ 'POST /api/v1/auth/refresh': () => json(500) });
    await store.restore();
    expect(store.getState()).toEqual({ status: 'error' });
  });

  it('refreshes after a 401 and retries with the new token', async () => {
    const seen: (string | null)[] = [];
    let token = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init: RequestInit) => {
        if (url.endsWith('/refresh')) {
          token += 1;
          return Promise.resolve(json(200, { ...session, accessToken: `token-${String(token)}` }));
        }
        seen.push(new Headers(init.headers).get('Authorization'));
        return Promise.resolve(
          seen.length === 1 ? failure(401, 'UNAUTHORIZED', 'Expired') : json(200, {}),
        );
      }),
    );
    const api = createApiClient({ baseUrl: '/api' });
    const store = createSessionStore(api, noWait);
    await store.restore();

    await api.request('/v1/anything', { schema: z.object({}) });

    expect(seen).toEqual(['Bearer token-1', 'Bearer token-2']);
  });

  it('forgets the session only when the server confirms sign-out', async () => {
    let online = false;
    const { store } = setup({
      'POST /api/v1/auth/refresh': () => json(200, session),
      'POST /api/v1/auth/logout': () => (online ? json(204) : json(500)),
    });
    await store.restore();

    await expect(store.logout()).rejects.toThrow();
    expect(store.getState().status).toBe('authenticated');

    online = true;
    await store.logout();
    expect(store.getState().status).toBe('anonymous');
  });
});
