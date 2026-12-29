import type { MyOrganizationsResponse, Organization, SystemRole } from '@workhub/shared';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { createAccessTokens } from '../../common/auth/access-token';
import { demoEmail, seedDatabase } from '../../db/seeds/seed-database';
import { createTestDatabase } from '../../test/database';
import { buildSilentLogger, buildTestEnv } from '../../test/helpers';

const database = createTestDatabase();
const env = buildTestEnv();
const app = createApp({ env, logger: buildSilentLogger(), db: database.appDb });
const tokens = createAccessTokens({ secret: env.JWT_ACCESS_SECRET, ttlSeconds: 600 });

let acme = '';
let globex = '';

beforeEach(async () => {
  await database.reset();
  await seedDatabase(database.appDb);
  const { rows } = await database.pool.query<{ id: string }>(
    'select id from organizations order by slug',
  );
  [acme = '', globex = ''] = rows.map((row) => row.id);
});
afterAll(() => database.close());

async function userId(email: string): Promise<string> {
  const { rows } = await database.pool.query<{ id: string }>(
    'select id from users where email = $1',
    [email],
  );
  return rows[0]?.id ?? '';
}

async function bearer(role: SystemRole, slug = 'acme'): Promise<string> {
  return `Bearer ${tokens.sign(await userId(demoEmail(role, slug)))}`;
}

const getOrg = async (orgId: string, role: SystemRole = 'owner') =>
  request(app)
    .get(`/api/v1/orgs/${orgId}`)
    .set('Authorization', await bearer(role));

const patchOrg = async (orgId: string, role: SystemRole, body: object) =>
  request(app)
    .patch(`/api/v1/orgs/${orgId}`)
    .set('Authorization', await bearer(role))
    .send(body);

async function orgName(id: string): Promise<string | undefined> {
  const { rows } = await database.pool.query<{ name: string }>(
    'select name from organizations where id = $1',
    [id],
  );
  return rows[0]?.name;
}

describe('membership', () => {
  it('requires an access token', async () => {
    await request(app).get(`/api/v1/orgs/${acme}`).expect(401);
  });

  it('gives each member their own role and permissions', async () => {
    const owner = (await getOrg(acme, 'owner')).body as Organization;
    const employee = (await getOrg(acme, 'employee')).body as Organization;

    expect(owner).toMatchObject({ slug: 'acme', role: 'owner' });
    expect(owner.permissions).toContain('org:delete');
    expect(employee.role).toBe('employee');
    expect(employee.permissions).toEqual(['attendance:read_own', 'documents:read', 'leave:apply']);
  });

  it("answers another tenant's id exactly like an id that does not exist", async () => {
    const strip = (body: unknown) => {
      const { code, message } = (body as { error: { code: string; message: string } }).error;
      return { code, message };
    };
    const foreign = await getOrg(globex);
    const missing = await getOrg('00000000-0000-4000-8000-000000000000');
    const malformed = await getOrg('not-a-uuid');

    expect([foreign.status, missing.status, malformed.status]).toEqual([404, 404, 404]);
    expect(strip(foreign.body)).toEqual(strip(missing.body));
    expect(strip(foreign.body)).toEqual(strip(malformed.body));
  });

  it('shuts out a deactivated member and a disabled account at once', async () => {
    await database.pool.query(`update org_members set status = 'deactivated'
      where user_id = (select id from users where email = 'admin@acme.example')`);
    await database.pool.query(
      `update users set is_active = false where email = 'manager@acme.example'`,
    );

    expect((await getOrg(acme, 'admin')).status).toBe(404);
    expect((await getOrg(acme, 'manager')).status).toBe(404);
  });
});

describe('permissions', () => {
  it.each(['owner', 'admin'] as const)('lets the %s change settings', async (role) => {
    const res = await patchOrg(acme, role, {
      name: 'Acme Ltd',
      timezone: 'Europe/London',
      workingDays: [5, 1, 3],
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      name: 'Acme Ltd',
      timezone: 'Europe/London',
      workingDays: [1, 3, 5],
    });
    expect(await orgName(acme)).toBe('Acme Ltd');
  });

  it.each(['manager', 'employee'] as const)('forbids the %s', async (role) => {
    const res = await patchOrg(acme, role, { name: 'Taken over' });
    expect(res.status).toBe(403);
    expect(await orgName(acme)).toBe('Acme Corp');
  });

  it('reads permissions from the database on every request', async () => {
    await database.pool.query(`delete from role_permissions where permission = 'org:update'
      and role_id in (select id from roles where name = 'admin')`);
    expect((await patchOrg(acme, 'admin', { name: 'Acme Ltd' })).status).toBe(403);
  });

  it('cannot reach another tenant through the URL or the body', async () => {
    expect((await patchOrg(globex, 'owner', { name: 'Hijacked' })).status).toBe(404);
    await patchOrg(acme, 'owner', { name: 'Acme Ltd', orgId: globex, id: globex });
    expect(await orgName(globex)).toBe('Globex');
  });

  it.each([
    ['nothing', {}],
    ['only a field that cannot be changed', { plan: 'pro' }],
    ['an unknown time zone', { timezone: 'Mars/Olympus' }],
    ['a repeated working day', { workingDays: [1, 1] }],
    ['a day outside the week', { workingDays: [8] }],
  ])('rejects %s', async (_label, body) => {
    expect((await patchOrg(acme, 'owner', body)).status).toBe(400);
  });
});

describe('GET /me/orgs', () => {
  const mine = async (authorization: string) => {
    const res = await request(app)
      .get('/api/v1/me/orgs')
      .set('Authorization', authorization)
      .expect(200);
    return (res.body as MyOrganizationsResponse).organizations.map(
      (organization) => `${organization.orgSlug}:${organization.role}`,
    );
  };

  it("lists only the caller's organizations", async () => {
    await expect(mine(await bearer('manager'))).resolves.toEqual(['acme:manager']);
  });

  it('lists every organization of an account that belongs to two', async () => {
    await database.pool.query(
      `insert into org_members (org_id, user_id, role_id)
       select $1, $2, id from roles where org_id = $1 and name = 'employee'`,
      [globex, await userId('admin@acme.example')],
    );
    await expect(mine(await bearer('admin'))).resolves.toEqual(['acme:admin', 'globex:employee']);
  });
});
