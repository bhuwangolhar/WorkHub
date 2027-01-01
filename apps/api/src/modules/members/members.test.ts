import {
  SYSTEM_ROLES,
  type Member,
  type MemberListResponse,
  type SystemRole,
} from '@workhub/shared';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { demoEmail } from '../../db/seeds/seed-database';
import { createApiHarness, errorCode, type Method } from '../../test/api';
import { createTestDatabase } from '../../test/database';
import { runOverlapping } from '../../test/overlap';

const database = createTestDatabase();
const api = createApiHarness(database);
const { orgs } = api;

beforeEach(() => api.reset());
afterAll(() => database.close());

const owner = demoEmail('owner', 'acme');
const admin = demoEmail('admin', 'acme');

const list = async (query = '', as = owner) => {
  const res = await api.call('get', `/orgs/${orgs.acme}/members${query}`, { as });
  expect(res.status).toBe(200);
  return res.body as MemberListResponse;
};

const patch = async (as: string, memberId: string, body: object) =>
  api.call('patch', `/orgs/${orgs.acme}/members/${memberId}`, { as, body });

const remove = async (as: string, memberId: string) =>
  api.call('delete', `/orgs/${orgs.acme}/members/${memberId}`, { as });

const activeOwners = async () =>
  Number(
    await api.value(
      `select count(*) as value from org_members m join roles r on r.id = m.role_id
       where m.org_id = $1 and r.name = 'owner' and m.status = 'active'`,
      [orgs.acme],
    ),
  );

describe('member list', () => {
  it('returns one organization with totals', async () => {
    const body = await list();
    expect(body).toMatchObject({ page: 1, pageSize: 20, total: 4 });
    expect(body.items.every((member) => member.email.endsWith('@acme.example'))).toBe(true);
  });

  it('searches name and email, ignoring case', async () => {
    expect((await list('?search=MANAGER')).items.map((m) => m.role)).toEqual(['manager']);
    expect((await list('?search=admin@acme')).total).toBe(1);
  });

  it('treats % and _ as ordinary characters', async () => {
    expect((await list('?search=%25')).total).toBe(0);
    expect((await list('?search=_')).total).toBe(0);
  });

  it('filters by role and status together', async () => {
    await patch(owner, await api.memberId('employee'), { status: 'deactivated' });
    expect((await list('?status=deactivated')).items.map((m) => m.role)).toEqual(['employee']);
    expect((await list('?status=deactivated&role=admin')).total).toBe(0);
  });

  it('sorts both ways and pages without gaps or repeats', async () => {
    const ascending = (await list('?sort=email')).items.map((m) => m.email);
    const descending = (await list('?sort=-email')).items.map((m) => m.email);
    expect(descending).toEqual(ascending.toReversed());

    const first = await list('?sort=email&pageSize=3');
    const second = await list('?sort=email&pageSize=3&page=2');
    expect([...first.items, ...second.items].map((m) => m.email)).toEqual(ascending);
    expect([first.total, second.total, second.items.length]).toEqual([4, 4, 1]);
  });

  it.each(['?sort=password_hash', '?pageSize=101', '?page=0', '?role=root'])(
    'rejects %s',
    async (query) => {
      const res = await api.call('get', `/orgs/${orgs.acme}/members${query}`, { as: owner });
      expect(res.status).toBe(400);
    },
  );
});

describe('role × endpoint', () => {
  const cases: [Method, string, object | undefined, Record<SystemRole, number>][] = [
    ['get', '', undefined, { owner: 200, admin: 200, manager: 200, employee: 403 }],
    ['patch', '/:id', { role: 'manager' }, { owner: 200, admin: 200, manager: 403, employee: 403 }],
    [
      'patch',
      '/:id',
      { status: 'deactivated' },
      { owner: 200, admin: 200, manager: 403, employee: 403 },
    ],
    ['delete', '/:id', undefined, { owner: 204, admin: 204, manager: 403, employee: 403 }],
  ];

  describe.each(cases)('%s members%s %o', (method, path, body, expected) => {
    it.each(SYSTEM_ROLES)('%s', async (role) => {
      // A target that is none of the four callers and not an owner.
      const invite = await api.call('post', `/orgs/${orgs.acme}/invitations`, {
        as: owner,
        body: { email: 'target@acme.example', role: 'employee' },
      });
      const token = (invite.body as { inviteUrl: string }).inviteUrl.split('#token=')[1];
      await api.call('post', '/invitations/accept', {
        body: { token, fullName: 'Target', password: 'a-long-password' },
      });
      const target = await api.value(
        `select m.id as value from org_members m join users u on u.id = m.user_id
         where u.email = 'target@acme.example'`,
      );

      const res = await api.call(
        method,
        `/orgs/${orgs.acme}/members${path.replace(':id', target)}`,
        { as: demoEmail(role, 'acme'), ...(body ? { body } : {}) },
      );
      expect(res.status).toBe(expected[role]);
    });
  });
});

describe('changing members', () => {
  it('changes a role, and the new permissions apply on the next request', async () => {
    const id = await api.memberId('employee');
    const res = await patch(owner, id, { role: 'manager' });
    expect((res.body as Member).role).toBe('manager');
    await list('', demoEmail('employee', 'acme'));
  });

  it('locks a deactivated member out until reactivated', async () => {
    const id = await api.memberId('manager');
    const read = () => api.call('get', `/orgs/${orgs.acme}`, { as: demoEmail('manager', 'acme') });

    await patch(admin, id, { status: 'deactivated' });
    expect((await read()).status).toBe(404);
    await patch(admin, id, { status: 'active' });
    expect((await read()).status).toBe(200);
  });

  it('removes the membership but keeps the account', async () => {
    const id = await api.memberId('employee');
    expect((await remove(admin, id)).status).toBe(204);
    expect((await list()).total).toBe(3);
    expect(await api.userId(demoEmail('employee', 'acme'))).not.toBe('');
  });

  it.each([{}, { role: 'admin', status: 'active' }, { role: 'root' }])(
    'rejects the body %o',
    async (body) => {
      expect((await patch(owner, await api.memberId('employee'), body)).status).toBe(400);
    },
  );
});

describe('privilege escalation', () => {
  it.each(['owner', 'admin'] as const)('%s cannot change or remove themselves', async (role) => {
    const as = demoEmail(role, 'acme');
    const id = await api.memberId(role);
    expect((await patch(as, id, { role: 'employee' })).status).toBe(403);
    expect((await patch(as, id, { status: 'deactivated' })).status).toBe(403);
    expect((await remove(as, id)).status).toBe(403);
  });

  it('lets only an owner grant the owner role', async () => {
    const id = await api.memberId('employee');
    expect((await patch(admin, id, { role: 'owner' })).status).toBe(403);
    expect((await patch(owner, id, { role: 'owner' })).status).toBe(200);
  });

  it('lets only an owner touch an owner', async () => {
    const id = await api.memberId('owner');
    expect((await patch(admin, id, { role: 'employee' })).status).toBe(403);
    expect((await patch(admin, id, { status: 'deactivated' })).status).toBe(403);
    expect((await remove(admin, id)).status).toBe(403);
    expect(await activeOwners()).toBe(1);
  });

  it('keeps one owner when two owners demote each other at once', async () => {
    await patch(owner, await api.memberId('admin'), { role: 'owner' });
    const [first, second] = [await api.memberId('owner'), await api.memberId('admin')];

    const results = await runOverlapping(database.pool, () => [
      patch(owner, second, { role: 'employee' }),
      patch(admin, first, { role: 'employee' }),
    ]);

    expect(results.map((res) => res.status).sort()).toEqual([200, 403]);
    expect(await activeOwners()).toBe(1);
  });
});

describe('cross-tenant ids', () => {
  it("cannot read, change or remove another organization's members", async () => {
    const foreign = await api.memberId('employee', 'globex');
    const listed = await api.call('get', `/orgs/${orgs.globex}/members`, { as: owner });
    const changed = await patch(owner, foreign, { role: 'manager' });
    const removed = await remove(owner, foreign);

    expect([listed.status, changed.status, removed.status]).toEqual([404, 404, 404]);
    expect(errorCode(changed)).toBe('NOT_FOUND');
    expect(await api.memberId('employee', 'globex')).toBe(foreign);
  });
});
