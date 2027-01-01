import { PERMISSIONS, SYSTEM_ROLES, type Permission, type Role } from '@workhub/shared';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { demoEmail } from '../../db/seeds/seed-database';
import { createApiHarness, errorCode } from '../../test/api';
import { createTestDatabase } from '../../test/database';

const database = createTestDatabase();
const api = createApiHarness(database);
const { orgs } = api;

beforeEach(() => api.reset());
afterAll(() => database.close());

const owner = demoEmail('owner', 'acme');
const admin = demoEmail('admin', 'acme');
const manager = demoEmail('manager', 'acme');
const employee = demoEmail('employee', 'acme');

const listRoles = async (as = owner) =>
  ((await api.call('get', `/orgs/${orgs.acme}/roles`, { as })).body as { items: Role[] }).items;

const role = async (name: string, as = owner) => {
  const found = (await listRoles(as)).find((item) => item.name === name);
  if (!found) throw new Error(`No role ${name}`);
  return found;
};

const roleId = (name: string, orgId = orgs.acme) =>
  api.value('select id as value from roles where org_id = $1 and name = $2', [orgId, name]);

const save = async (as: string, name: string, permissions: readonly string[], orgId = orgs.acme) =>
  api.call('put', `/orgs/${orgId}/roles/${await roleId(name)}/permissions`, {
    as,
    body: { permissions },
  });

/** Adds permissions to what a role already has, as the owner. */
const grant = async (name: string, ...extra: Permission[]) => {
  const res = await save(owner, name, [...(await role(name)).permissions, ...extra]);
  expect(res.status).toBe(200);
};

describe('reading roles', () => {
  it('lists the four roles with what the caller may change', async () => {
    const forOwner = await listRoles();
    expect(forOwner.map((item) => item.name)).toEqual([...SYSTEM_ROLES]);
    expect(forOwner[0]?.permissions).toHaveLength(PERMISSIONS.length);
    expect(forOwner.map((item) => item.changeable.length > 0)).toEqual([false, true, true, true]);

    const forAdmin = await listRoles(admin);
    expect(forAdmin.map((item) => item.changeable.length > 0)).toEqual([false, false, true, true]);
  });

  it.each([manager, employee])('is refused to %s', async (as) => {
    expect((await api.call('get', `/orgs/${orgs.acme}/roles`, { as })).status).toBe(403);
    expect((await save(as, 'employee', [])).status).toBe(403);
  });
});

describe('changing permissions', () => {
  it('takes effect on the next request, both ways', async () => {
    const members = () => api.call('get', `/orgs/${orgs.acme}/members`, { as: employee });
    expect((await members()).status).toBe(403);
    await grant('employee', 'members:read');
    expect((await members()).status).toBe(200);
    await save(owner, 'employee', ['leave:apply']);
    expect((await members()).status).toBe(403);
  });

  it('accepts an empty set and ignores repeats', async () => {
    const repeated = await save(owner, 'employee', ['leave:apply', 'leave:apply']);
    expect((repeated.body as Role).permissions).toEqual(['leave:apply']);
    expect(((await save(owner, 'employee', [])).body as Role).permissions).toEqual([]);
  });

  it('rejects a permission that does not exist', async () => {
    expect((await save(owner, 'employee', ['root:all'])).status).toBe(400);
  });
});

describe('guard rails', () => {
  it('never changes the owner role', async () => {
    for (const as of [owner, admin]) {
      expect((await save(as, 'owner', [])).status).toBe(403);
    }
    expect((await role('owner')).permissions).toHaveLength(PERMISSIONS.length);
  });

  it('stops people editing their own role', async () => {
    expect((await save(admin, 'admin', [])).status).toBe(403);
  });

  it.each(['org:delete', 'billing:manage'] as const)('keeps %s with the owner', async (p) => {
    expect((await save(owner, 'admin', [...(await role('admin')).permissions, p])).status).toBe(
      403,
    );
  });

  it('does not let anyone grant what they lack', async () => {
    await grant('manager', 'roles:manage');
    const current = (await role('employee')).permissions;
    const res = await save(manager, 'employee', [...current, 'audit:read']);
    expect(res.status).toBe(403);
  });

  it('does not let a lesser role edit a greater one', async () => {
    await grant('manager', 'roles:manage');
    expect((await role('admin', manager)).changeable).toEqual([]);
    expect((await save(manager, 'admin', [])).status).toBe(403);
  });
});

describe('managing members after permissions change', () => {
  beforeEach(() => grant('manager', 'members:update_role', 'members:deactivate', 'members:invite'));

  const patch = async (target: 'admin' | 'employee', body: object) =>
    api.call('patch', `/orgs/${orgs.acme}/members/${await api.memberId(target)}`, {
      as: manager,
      body,
    });

  it('cannot promote anyone above yourself', async () => {
    expect((await patch('employee', { role: 'admin' })).status).toBe(403);
    expect((await patch('employee', { role: 'manager' })).status).toBe(200);
  });

  it('cannot change or remove someone who can do more', async () => {
    expect((await patch('admin', { role: 'employee' })).status).toBe(403);
    expect((await patch('admin', { status: 'deactivated' })).status).toBe(403);
    const removed = await api.call(
      'delete',
      `/orgs/${orgs.acme}/members/${await api.memberId('admin')}`,
      { as: manager },
    );
    expect(removed.status).toBe(403);
  });

  it('cannot invite above yourself, and a link dies if its role outgrows the sender', async () => {
    const invite = (invited: string) =>
      api.call('post', `/orgs/${orgs.acme}/invitations`, {
        as: manager,
        body: { email: 'new@example.com', role: invited },
      });
    expect((await invite('admin')).status).toBe(403);

    const created = await invite('employee');
    const token = (created.body as { inviteUrl: string }).inviteUrl.split('#token=')[1];
    await grant('employee', 'audit:read');
    const res = await api.call('post', '/invitations/accept', {
      body: { token, fullName: 'New', password: 'a-long-password' },
    });
    expect(errorCode(res)).toBe('INVITATION_REVOKED');
  });
});

describe('cross-tenant ids', () => {
  it("cannot read or change another organization's roles", async () => {
    const read = await api.call('get', `/orgs/${orgs.globex}/roles`, { as: owner });
    const throughForeign = await api.call(
      'put',
      `/orgs/${orgs.globex}/roles/${await roleId('employee', orgs.globex)}/permissions`,
      { as: owner, body: { permissions: [] } },
    );
    const throughOwn = await api.call(
      'put',
      `/orgs/${orgs.acme}/roles/${await roleId('employee', orgs.globex)}/permissions`,
      { as: owner, body: { permissions: [] } },
    );
    expect([read.status, throughForeign.status, throughOwn.status]).toEqual([404, 404, 404]);
  });
});
