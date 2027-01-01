import type { AuditLogResponse } from '@workhub/shared';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { demoEmail, DEMO_PASSWORD } from '../../db/seeds/seed-database';
import { createTenantContext } from '../../db/tenant-context';
import { createApiHarness } from '../../test/api';
import { createTestDatabase } from '../../test/database';

const database = createTestDatabase();
const api = createApiHarness(database);
const { orgs } = api;
const { withTenant } = createTenantContext(database.appDb);

beforeEach(() => api.reset());
afterAll(() => database.close());

const owner = demoEmail('owner', 'acme');

const log = async (query = '', as = owner) => {
  const res = await api.call('get', `/orgs/${orgs.acme}/audit-logs${query}`, { as });
  expect(res.status).toBe(200);
  return res.body as AuditLogResponse;
};

const changeMember = async (body: object, as = owner) =>
  api.call('patch', `/orgs/${orgs.acme}/members/${await api.memberId('employee')}`, { as, body });

const insertEntry = (createdAt: string, orgId = orgs.acme) =>
  database.pool.query(
    `insert into audit_logs (org_id, action, entity_type, created_at)
     values ($1, 'auth.login', 'member', $2)`,
    [orgId, createdAt],
  );

describe('what gets recorded', () => {
  it('records who did what to which record, with where it came from', async () => {
    await request(api.app)
      .patch(`/api/v1/orgs/${orgs.acme}`)
      .set('Authorization', await bearer(owner))
      .set('User-Agent', 'audit-test')
      .send({ name: 'Acme Renamed' })
      .expect(200);

    const [entry] = (await log()).items;
    expect(entry).toMatchObject({
      action: 'organization.updated',
      entityType: 'organization',
      entityId: orgs.acme,
      actorName: 'Acme Corp owner',
      actorMemberId: await api.memberId('owner'),
      metadata: { fields: ['name'] },
      userAgent: 'audit-test',
    });
    expect(entry?.ip).toBeTruthy();
    // The new name is what someone typed, so it stays out of the log.
    expect(JSON.stringify(entry)).not.toContain('Renamed');
  });

  it('records role changes, deactivation and removal, but not a change to the same value', async () => {
    await changeMember({ role: 'manager' });
    await changeMember({ role: 'manager' });
    await changeMember({ status: 'deactivated' });
    await changeMember({ status: 'active' });
    await api.call('delete', `/orgs/${orgs.acme}/members/${await api.memberId('employee')}`, {
      as: owner,
    });

    const { items } = await log('?entity=member');
    expect(items.map((item) => item.action)).toEqual([
      'member.removed',
      'member.reactivated',
      'member.deactivated',
      'member.role_changed',
    ]);
    expect(items.at(-1)?.metadata).toEqual({ from: 'employee', to: 'manager' });
  });

  it('records invitations, departments, profiles and role permissions', async () => {
    const base = `/orgs/${orgs.acme}`;
    const invited = await api.call('post', `${base}/invitations`, {
      as: owner,
      body: { email: 'new@example.com', role: 'employee' },
    });
    await api.call('delete', `${base}/invitations/${(invited.body as { id: string }).id}`, {
      as: owner,
    });
    const created = await api.call('post', `${base}/departments`, {
      as: owner,
      body: { name: 'Sales' },
    });
    const departmentPath = `${base}/departments/${(created.body as { id: string }).id}`;
    await api.call('patch', departmentPath, { as: owner, body: { name: 'Revenue' } });
    await api.call('delete', departmentPath, { as: owner });
    await api.call('patch', `${base}/members/${await api.memberId('employee')}/profile`, {
      as: owner,
      body: { phone: '+91 98765 43210' },
    });
    const roleId = await api.value(
      "select id as value from roles where org_id = $1 and name = 'employee'",
      [orgs.acme],
    );
    await api.call('put', `${base}/roles/${roleId}/permissions`, {
      as: owner,
      body: { permissions: ['members:read'] },
    });

    const { items } = await log('?pageSize=100');
    expect(items.map((item) => item.action).reverse()).toEqual([
      'invitation.created',
      'invitation.revoked',
      'department.created',
      'department.updated',
      'department.deleted',
      'profile.updated',
      'role.permissions_changed',
    ]);
    const all = JSON.stringify(items);
    expect(all).not.toContain('new@example.com');
    expect(all).not.toContain('98765');
  });

  it('records sign-in, registration and an accepted invitation', async () => {
    await request(api.app)
      .post('/api/v1/auth/login')
      .set('X-Requested-With', 'test')
      .send({ email: owner, password: DEMO_PASSWORD })
      .expect(200);
    expect((await log()).items[0]?.action).toBe('auth.login');

    const invited = await api.call('post', `/orgs/${orgs.acme}/invitations`, {
      as: owner,
      body: { email: 'new@example.com', role: 'employee' },
    });
    const token = (invited.body as { inviteUrl: string }).inviteUrl.split('#token=')[1];
    await api.call('post', '/invitations/accept', {
      body: { token, fullName: 'New Person', password: 'a-long-password' },
    });
    expect((await log()).items[0]).toMatchObject({
      action: 'invitation.accepted',
      actorName: 'New Person',
    });

    await request(api.app)
      .post('/api/v1/auth/register-org')
      .set('X-Requested-With', 'test')
      .send({
        organizationName: 'Initech',
        fullName: 'Boss',
        email: 'boss@initech.example',
        password: 'a-long-password',
      })
      .expect(201);
    await expect(
      api.value("select action as value from audit_logs where action = 'organization.created'"),
    ).resolves.toBe('organization.created');
  });

  it('records nothing when the action is refused', async () => {
    const res = await changeMember({ role: 'owner' }, demoEmail('admin', 'acme'));
    expect(res.status).toBe(403);
    expect((await log()).total).toBe(0);
  });

  it('keeps the name of someone who has since been removed', async () => {
    await changeMember({ role: 'manager' }, demoEmail('admin', 'acme'));
    await api.call('delete', `/orgs/${orgs.acme}/members/${await api.memberId('admin')}`, {
      as: owner,
    });
    expect((await log('?action=member.role_changed')).items[0]?.actorName).toBe('Acme Corp admin');
  });
});

describe('append-only', () => {
  it.each([
    ['update', sql`update audit_logs set action = 'auth.login'`],
    ['delete', sql`delete from audit_logs`],
    ['truncate', sql`truncate audit_logs`],
  ])('refuses %s to the app role', async (_name, statement) => {
    const attempt = withTenant(
      { orgId: orgs.acme, userId: await api.userId(owner) },
      async (tx) => {
        await tx.execute(statement);
      },
    );
    await expect(attempt).rejects.toMatchObject({ cause: { code: '42501' } });
  });
});

describe('reading', () => {
  it('filters by actor, action and entity, and pages newest first', async () => {
    await changeMember({ role: 'manager' });
    await changeMember({ status: 'deactivated' }, demoEmail('admin', 'acme'));

    expect((await log(`?actor=${await api.memberId('admin')}`)).total).toBe(1);
    expect((await log('?action=member.role_changed')).total).toBe(1);
    expect((await log('?entity=role')).total).toBe(0);
    const second = await log('?pageSize=1&page=2');
    expect([second.total, second.items[0]?.action]).toEqual([2, 'member.role_changed']);
  });

  it('reads dates in the organization time zone', async () => {
    // 00:30 on 2 March in Kolkata is still 1 March in UTC.
    await insertEntry('2026-03-01T19:00:00Z');

    expect((await log('?from=2026-03-02&to=2026-03-02')).total).toBe(1);
    expect((await log('?to=2026-03-01')).total).toBe(0);
  });

  it.each(['?from=2026-03-02&to=2026-03-01', '?from=yesterday', '?action=x.y'])(
    'rejects %s',
    async (query) => {
      const res = await api.call('get', `/orgs/${orgs.acme}/audit-logs${query}`, { as: owner });
      expect(res.status).toBe(400);
    },
  );

  it('needs audit:read and stays inside the organization', async () => {
    await insertEntry('2026-03-01T00:00:00Z', orgs.globex);
    const path = (orgId: string) => `/orgs/${orgId}/audit-logs`;
    const manager = await api.call('get', path(orgs.acme), { as: demoEmail('manager', 'acme') });
    const foreign = await api.call('get', path(orgs.globex), { as: owner });

    expect([manager.status, foreign.status]).toEqual([403, 404]);
    expect((await log()).total).toBe(0);
  });
});

async function bearer(email: string): Promise<string> {
  const res = await request(api.app)
    .post('/api/v1/auth/login')
    .set('X-Requested-With', 'test')
    .send({ email, password: DEMO_PASSWORD });
  return `Bearer ${(res.body as { accessToken: string }).accessToken}`;
}
