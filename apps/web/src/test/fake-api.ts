import { PERMISSIONS, type Organization, type Permission } from '@workhub/shared';
import { vi } from 'vitest';

export const user = {
  id: '3f0c1c6e-1111-4a2b-9c3d-000000000001',
  email: 'owner@acme.example',
  fullName: 'Acme owner',
};
export const session = { accessToken: 'token-1', expiresInSeconds: 900, user };
export const ORG_ID = '3f0c1c6e-1111-4a2b-9c3d-00000000000a';

export function organization(permissions: readonly Permission[] = PERMISSIONS): Organization {
  return {
    id: ORG_ID,
    name: 'Acme Corp',
    slug: 'acme',
    plan: 'free',
    timezone: 'Asia/Kolkata',
    workingDays: [1, 2, 3, 4, 5],
    role: permissions.includes('org:update') ? 'owner' : 'employee',
    permissions: [...permissions],
  };
}

export const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status });
export const failure = (status: number, code: string, message: string) =>
  json(status, { error: { code, message } });

/** Replaces fetch. Keys look like "GET /api/v1/me/orgs"; anything else answers 404. */
export function fakeApi(handlers: Record<string, () => Response | Promise<Response>>) {
  const calls: { key: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init: RequestInit = {}) => {
      const key = `${init.method ?? 'GET'} ${url}`;
      calls.push({ key, body: init.body ? JSON.parse(init.body as string) : undefined });
      return Promise.resolve(handlers[key]?.() ?? failure(404, 'NOT_FOUND', 'Route not found'));
    }),
  );
  return calls;
}

export const signedIn = (permissions?: readonly Permission[]) => ({
  'POST /api/v1/auth/refresh': () => json(200, session),
  'GET /api/v1/me/orgs': () =>
    json(200, {
      organizations: [{ orgId: ORG_ID, orgName: 'Acme Corp', orgSlug: 'acme', role: 'owner' }],
    }),
  [`GET /api/v1/orgs/${ORG_ID}`]: () => json(200, organization(permissions)),
});

export const signedOut = {
  'POST /api/v1/auth/refresh': () => failure(401, 'UNAUTHORIZED', 'Your session has ended'),
};
