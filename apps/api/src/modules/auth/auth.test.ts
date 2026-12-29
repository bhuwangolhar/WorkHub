import type { AuthSession, MeResponse } from '@workhub/shared';
import jwt from 'jsonwebtoken';
import request, { type Response } from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import type { Env } from '../../config/env';
import { createTestDatabase } from '../../test/database';
import { buildSilentLogger, buildTestEnv } from '../../test/helpers';

const database = createTestDatabase();
beforeEach(() => database.reset());
afterAll(() => database.close());

// A new app per test, so rate-limit counters don't leak between tests.
function buildApp(overrides: Partial<Env> = {}) {
  return createApp({
    env: buildTestEnv(overrides),
    logger: buildSilentLogger(),
    db: database.appDb,
  });
}

const account = {
  organizationName: 'Acme Corp',
  fullName: 'Asha Rao',
  email: 'asha@example.com',
  password: 'correct horse battery',
};

const post = (app: ReturnType<typeof buildApp>, path: string) =>
  request(app).post(`/api/v1/auth/${path}`).set('X-Requested-With', 'test');

/** The `name=value` part of the refresh cookie. */
function refreshCookie(res: Response): string {
  const header = res.headers['set-cookie'] as unknown as string[] | undefined;
  const cookie = header?.find((value) => value.startsWith('wh_refresh='));
  if (!cookie) throw new Error('No refresh cookie');
  return cookie.split(';')[0] ?? '';
}

async function count(table: string): Promise<number> {
  const { rows } = await database.pool.query<{ count: number }>(
    `select count(*)::int as count from ${table}`,
  );
  return rows[0]?.count ?? 0;
}

describe('POST /register-org', () => {
  it('creates the user, organization, roles and owner membership', async () => {
    const app = buildApp();
    const res = await post(app, 'register-org').send(account).expect(201);
    const session = res.body as AuthSession;

    const me = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .expect(200);
    expect((me.body as MeResponse).memberships).toMatchObject([
      { orgName: 'Acme Corp', orgSlug: 'acme-corp', role: 'owner' },
    ]);
    expect(await count('roles')).toBe(4);
  });

  it('sets a protected cookie and stores only hashes', async () => {
    const res = await post(buildApp(), 'register-org').send(account).expect(201);
    const header = (res.headers['set-cookie'] as unknown as string[]).join(';');
    expect(header).toContain('HttpOnly');
    expect(header).toContain('Secure');
    expect(header).toContain('SameSite=Lax');
    expect(header).toContain('Path=/api/v1/auth');

    const token = refreshCookie(res).split('=')[1];
    const { rows } = await database.pool.query<{ password_hash: string; token_hash: string }>(
      'select u.password_hash, t.token_hash from users u join refresh_tokens t on t.user_id = u.id',
    );
    expect(rows[0]?.password_hash).toMatch(/^\$argon2id\$/);
    expect(rows[0]?.token_hash).not.toBe(token);
    expect(JSON.stringify(res.body)).not.toContain(token);
  });

  it('gives a second organization with the same name a different slug', async () => {
    const app = buildApp();
    await post(app, 'register-org').send(account).expect(201);
    await post(app, 'register-org')
      .send({ ...account, email: 'other@example.com' })
      .expect(201);

    const { rows } = await database.pool.query<{ slug: string }>('select slug from organizations');
    expect(new Set(rows.map((row) => row.slug)).size).toBe(2);
  });

  it('rejects an email that is already registered, in any letter case', async () => {
    const app = buildApp();
    await post(app, 'register-org').send(account).expect(201);
    const res = await post(app, 'register-org')
      .send({ ...account, email: 'ASHA@example.com' })
      .expect(409);
    expect(res.body).toMatchObject({ error: { code: 'EMAIL_TAKEN' } });
    expect(await count('organizations')).toBe(1);
  });

  it('rolls everything back when a later insert fails', async () => {
    await database.pool.query(`
      create function fail_insert() returns trigger language plpgsql as
        $$ begin raise exception 'forced failure'; end $$;
      create trigger trg_fail before insert on org_members
        for each row execute function fail_insert();`);
    try {
      await post(buildApp(), 'register-org').send(account).expect(500);
      expect(await count('users')).toBe(0);
      expect(await count('organizations')).toBe(0);
      expect(await count('roles')).toBe(0);
    } finally {
      await database.pool.query(
        'drop trigger trg_fail on org_members; drop function fail_insert();',
      );
    }
  });

  it('validates the password length', async () => {
    const res = await post(buildApp(), 'register-org')
      .send({ ...account, password: 'short' })
      .expect(400);
    expect(res.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
  });

  it('requires the CSRF header', async () => {
    const res = await request(buildApp())
      .post('/api/v1/auth/register-org')
      .send(account)
      .expect(403);
    expect(res.body).toMatchObject({ error: { code: 'FORBIDDEN' } });
  });
});

describe('POST /login', () => {
  it('signs in with the right password', async () => {
    const app = buildApp();
    await post(app, 'register-org').send(account).expect(201);
    const res = await post(app, 'login')
      .send({ email: 'Asha@Example.com', password: account.password })
      .expect(200);
    expect(refreshCookie(res)).toMatch(/^wh_refresh=.{40,}/);
  });

  it('answers a wrong password and an unknown email identically', async () => {
    const app = buildApp();
    await post(app, 'register-org').send(account).expect(201);
    const attempt = async (email: string) => {
      const res = await post(app, 'login').send({ email, password: 'wrong' }).expect(401);
      const { code, message } = (res.body as { error: { code: string; message: string } }).error;
      return { code, message, cookie: res.headers['set-cookie'] };
    };
    expect(await attempt(account.email)).toEqual(await attempt('nobody@example.com'));
  });

  it('refuses a disabled account', async () => {
    const app = buildApp();
    await post(app, 'register-org').send(account).expect(201);
    await database.pool.query('update users set is_active = false');
    await post(app, 'login').send({ email: account.email, password: account.password }).expect(401);
  });

  it('limits repeated failures for one email', async () => {
    const app = buildApp({ AUTH_RATE_LIMIT_MAX: 2 });
    const guess = () => post(app, 'login').send({ email: account.email, password: 'wrong' });
    await guess().expect(401);
    await guess().expect(401);
    const res = await guess().expect(429);
    expect(res.body).toMatchObject({ error: { code: 'RATE_LIMITED' } });
  });
});

describe('POST /refresh and /logout', () => {
  it('rotates the token, keeps the family and rejects the old one', async () => {
    const app = buildApp();
    const first = refreshCookie(await post(app, 'register-org').send(account).expect(201));
    const second = refreshCookie(await post(app, 'refresh').set('Cookie', first).expect(200));

    expect(second).not.toBe(first);
    await post(app, 'refresh').set('Cookie', first).expect(401);
    const { rows } = await database.pool.query<{ families: number; replaced: number }>(
      `select count(distinct family_id)::int as families,
              count(replaced_by_id)::int as replaced from refresh_tokens`,
    );
    expect(rows[0]).toEqual({ families: 1, replaced: 1 });
  });

  it('lets only one of two concurrent refreshes win', async () => {
    const app = buildApp();
    const cookie = refreshCookie(await post(app, 'register-org').send(account).expect(201));

    const results = await Promise.all([
      post(app, 'refresh').set('Cookie', cookie),
      post(app, 'refresh').set('Cookie', cookie),
    ]);

    expect(results.map((res) => res.status).sort()).toEqual([200, 401]);
  });

  it('rejects an expired token and a missing cookie', async () => {
    const app = buildApp();
    const cookie = refreshCookie(await post(app, 'register-org').send(account).expect(201));
    await database.pool.query(
      `update refresh_tokens set created_at = now() - interval '2 days',
                                 expires_at = now() - interval '1 day'`,
    );
    await post(app, 'refresh').set('Cookie', cookie).expect(401);
    await post(app, 'refresh').expect(401);
  });

  it('revokes the session on logout and clears the cookie', async () => {
    const app = buildApp();
    const cookie = refreshCookie(await post(app, 'register-org').send(account).expect(201));
    const res = await post(app, 'logout').set('Cookie', cookie).expect(204);

    expect(refreshCookie(res)).toBe('wh_refresh=');
    await post(app, 'refresh').set('Cookie', cookie).expect(401);
  });
});

describe('GET /me', () => {
  it.each([
    ['no token', undefined],
    ['garbage', 'Bearer nonsense'],
    [
      'a token signed with another secret',
      `Bearer ${jwt.sign({}, 'x'.repeat(32), { subject: 'someone' })}`,
    ],
    ['an unsigned token', `Bearer ${jwt.sign({ sub: 'someone' }, '', { algorithm: 'none' })}`],
  ])('returns 401 for %s', async (_label, authorization) => {
    const call = request(buildApp()).get('/api/v1/auth/me');
    if (authorization) void call.set('Authorization', authorization);
    await call.expect(401);
  });
});
