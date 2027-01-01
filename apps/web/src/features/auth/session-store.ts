import {
  authSessionSchema,
  type AuthSession,
  type AuthUser,
  type LoginRequest,
  type RegisterOrgRequest,
} from '@workhub/shared';
import { z } from 'zod';
import { ApiError, type createApiClient } from '@/lib/api-client';
import { retryDelay, shouldRetry } from '@/lib/retry';

export type SessionState =
  | { status: 'loading' }
  /** `signedOut` marks a deliberate sign-out, as opposed to a session that ran out. */
  | { status: 'anonymous'; signedOut?: true }
  | { status: 'authenticated'; user: AuthUser }
  /** The server could not be asked, so we don't know whether the user is signed in. */
  | { status: 'error' };

type ApiClient = ReturnType<typeof createApiClient>;

/**
 * Tabs share one refresh cookie, and each refresh replaces it. The lock makes them take turns, so
 * that the second tab sends the new cookie, not the one the first tab just used up.
 */
function withRefreshLock<T>(work: () => Promise<T>): Promise<T> {
  if (!('locks' in navigator)) return work();
  return navigator.locks.request('workhub-refresh', work);
}

const sleepFor = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createSessionStore(api: ApiClient, sleep = sleepFor) {
  let state: SessionState = { status: 'loading' };
  // Memory only: scripts from another origin and a copied disk can't read it.
  let accessToken: string | null = null;
  let restoring: Promise<void> | null = null;
  const listeners = new Set<() => void>();

  function setState(next: SessionState): void {
    state = next;
    listeners.forEach((listener) => {
      listener();
    });
  }

  function start(session: AuthSession): void {
    accessToken = session.accessToken;
    setState({ status: 'authenticated', user: session.user });
  }

  function end(signedOut?: true): void {
    accessToken = null;
    setState({ status: 'anonymous', ...(signedOut && { signedOut }) });
  }

  /** False when the server says the session is over. Throws when it can't be asked. */
  async function refresh(): Promise<boolean> {
    try {
      const session = await withRefreshLock(() =>
        api.request('/v1/auth/refresh', {
          method: 'POST',
          schema: authSessionSchema,
          skipAuthRefresh: true,
        }),
      );
      start(session);
      return true;
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        end();
        return false;
      }
      throw error;
    }
  }

  async function restoreOnce(): Promise<void> {
    setState({ status: 'loading' });
    for (let attempt = 0; ; attempt += 1) {
      try {
        await refresh();
        return;
      } catch (error) {
        // Retry while a sleeping server wakes.
        if (!shouldRetry(attempt, error)) {
          setState({ status: 'error' });
          return;
        }
        await sleep(retryDelay(attempt));
      }
    }
  }

  api.setAuth({ getAccessToken: () => accessToken, refresh });

  return {
    getState: (): SessionState => state,
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    /** Takes over a session the server issued elsewhere, as when accepting an invitation. */
    adopt: start,

    /** Turns the refresh cookie, if any, into a session. Safe to call more than once. */
    restore(): Promise<void> {
      restoring ??= restoreOnce().finally(() => {
        restoring = null;
      });
      return restoring;
    },

    async login(input: LoginRequest): Promise<void> {
      start(
        await api.request('/v1/auth/login', {
          method: 'POST',
          body: input,
          schema: authSessionSchema,
          skipAuthRefresh: true,
        }),
      );
    },

    async register(input: RegisterOrgRequest): Promise<void> {
      start(
        await api.request('/v1/auth/register-org', {
          method: 'POST',
          body: input,
          schema: authSessionSchema,
          skipAuthRefresh: true,
        }),
      );
    },

    /** Only forgets the session once the server has revoked it. */
    async logout(): Promise<void> {
      await api.request('/v1/auth/logout', {
        method: 'POST',
        schema: z.undefined(),
        skipAuthRefresh: true,
      });
      end(true);
    },
  };
}

export type SessionStore = ReturnType<typeof createSessionStore>;
