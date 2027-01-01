import type { Department, DirectoryResponse, MemberListResponse, Profile } from '@workhub/shared';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { demoEmail } from '../../db/seeds/seed-database';
import { createApiHarness, errorCode } from '../../test/api';
import { createTestDatabase } from '../../test/database';
import { runOverlapping } from '../../test/overlap';

const database = createTestDatabase();
const api = createApiHarness(database);
const { orgs } = api;

beforeEach(() => api.reset());
afterAll(() => database.close());

const owner = demoEmail('owner', 'acme');
const manager = demoEmail('manager', 'acme');
const employee = demoEmail('employee', 'acme');

const departmentsPath = () => `/orgs/${orgs.acme}/departments`;
const profilePath = (id: string) => `/orgs/${orgs.acme}/members/${id}/profile`;

const list = async (as = owner) =>
  ((await api.call('get', departmentsPath(), { as })).body as { items: Department[] }).items;

const departmentId = (name: string, orgId = orgs.acme) =>
  api.value('select id as value from departments where org_id = $1 and name = $2', [orgId, name]);

const readProfile = (id: string, as = owner) => api.call('get', profilePath(id), { as });
const changeProfile = (id: string, body: object, as = owner) =>
  api.call('patch', profilePath(id), { as, body });

describe('departments', () => {
  it('lists name, head and active member count to any member', async () => {
    const items = await list(employee);
    expect(items.map((item) => [item.name, item.headName, item.memberCount])).toEqual([
      ['Engineering', 'Acme Corp manager', 2],
      ['People', 'Acme Corp admin', 1],
    ]);
  });

  it('creates, renames and deletes', async () => {
    const created = await api.call('post', departmentsPath(), {
      as: owner,
      body: { name: 'Sales' },
    });
    expect(created.status).toBe(201);
    const path = `${departmentsPath()}/${(created.body as Department).id}`;

    const renamed = await api.call('patch', path, { as: owner, body: { name: 'Revenue' } });
    expect(renamed.body).toMatchObject({ name: 'Revenue', headMemberId: null });
    expect((await api.call('delete', path, { as: owner })).status).toBe(204);
    expect(await list()).toHaveLength(2);
  });

  it('keeps names unique per organization, ignoring case', async () => {
    const duplicate = await api.call('post', departmentsPath(), {
      as: owner,
      body: { name: 'engineering' },
    });
    expect([duplicate.status, errorCode(duplicate)]).toEqual([409, 'DEPARTMENT_EXISTS']);
    const rename = await api.call('patch', `${departmentsPath()}/${await departmentId('People')}`, {
      as: owner,
      body: { name: 'ENGINEERING' },
    });
    expect(rename.status).toBe(409);
  });

  it.each([manager, employee])('lets %s read but not change', async (as) => {
    const path = `${departmentsPath()}/${await departmentId('People')}`;
    const statuses = [
      await api.call('post', departmentsPath(), { as, body: { name: 'X' } }),
      await api.call('patch', path, { as, body: { name: 'X' } }),
      await api.call('delete', path, { as }),
    ].map((res) => res.status);
    expect(statuses).toEqual([403, 403, 403]);
  });

  it('leaves members without a department when theirs is deleted', async () => {
    const id = await departmentId('Engineering');
    await api.call('delete', `${departmentsPath()}/${id}`, { as: owner });
    const profile = await readProfile(await api.memberId('employee'));
    expect(profile.body).toMatchObject({ departmentId: null, jobTitle: 'Software Engineer' });
  });

  it('clears the head and manager when that member is removed', async () => {
    const id = await api.memberId('manager');
    await api.call('delete', `/orgs/${orgs.acme}/members/${id}`, { as: owner });

    expect((await list()).find((item) => item.name === 'Engineering')?.headMemberId).toBeNull();
    const profile = await readProfile(await api.memberId('employee'));
    expect(profile.body).toMatchObject({ managerMemberId: null });
  });
});

describe('profiles', () => {
  it('is readable by the person, their manager and people with profiles:read_all', async () => {
    const target = await api.memberId('employee');
    for (const as of [employee, manager, owner]) {
      expect((await readProfile(target, as)).status).toBe(200);
    }
    expect((await readProfile(await api.memberId('admin'), manager)).status).toBe(403);
    expect((await readProfile(await api.memberId('manager'), employee)).status).toBe(403);
  });

  it('lets people change their own phone and nothing else', async () => {
    const id = await api.memberId('employee');
    const ok = await changeProfile(id, { phone: '+91 98765 43210' }, employee);
    expect(ok.body as Profile).toMatchObject({ phone: '+91 98765 43210', editable: 'phone' });

    const more = await changeProfile(id, { phone: null, jobTitle: 'CEO' }, employee);
    expect(more.status).toBe(403);
    const other = await changeProfile(await api.memberId('manager'), { phone: null }, employee);
    expect(other.status).toBe(403);
  });

  it('changes only the fields sent, and null clears one', async () => {
    const id = await api.memberId('employee');
    const res = await changeProfile(id, { jobTitle: null, dateOfJoining: '2026-02-01' });
    expect(res.body).toMatchObject({
      jobTitle: null,
      dateOfJoining: '2026-02-01',
      departmentName: 'Engineering',
      editable: 'all',
    });
  });

  it.each([{}, { dateOfJoining: '2026-02-30' }, { employmentType: 'gig' }, { phone: 'abc' }])(
    'rejects %o',
    async (body) => {
      expect((await changeProfile(await api.memberId('employee'), body)).status).toBe(400);
    },
  );

  it('refuses a reporting loop, direct or indirect', async () => {
    const ownerId = await api.memberId('owner');
    const employeeId = await api.memberId('employee');

    const self = await changeProfile(ownerId, { managerMemberId: ownerId });
    const indirect = await changeProfile(ownerId, { managerMemberId: employeeId });

    expect([errorCode(self), errorCode(indirect)]).toEqual(['MANAGER_CYCLE', 'MANAGER_CYCLE']);
  });

  it('cannot be made into a loop by two changes at once', async () => {
    const admin = await api.memberId('admin');
    const ownerId = await api.memberId('owner');
    await database.pool.query('update member_profiles set manager_member_id = null');

    const results = await runOverlapping(
      database.pool,
      () => [
        changeProfile(admin, { managerMemberId: ownerId }),
        changeProfile(ownerId, { managerMemberId: admin }),
      ],
      'member_profiles',
    );

    expect(results.map((res) => res.status).sort()).toEqual([200, 422]);
  });
});

describe('directory', () => {
  const directory = async (query = '', as = employee) =>
    (await api.call('get', `/orgs/${orgs.acme}/directory${query}`, { as }))
      .body as DirectoryResponse;

  it('shows active colleagues without private fields', async () => {
    const body = await directory();
    expect(body.total).toBe(4);
    expect(Object.keys(body.items[0] ?? {}).sort()).toEqual([
      'canViewProfile',
      'departmentName',
      'email',
      'fullName',
      'jobTitle',
      'managerName',
      'memberId',
    ]);
  });

  it('marks only the profiles the caller may open', async () => {
    const openable = async (as: string) =>
      (await directory('', as)).items.filter((item) => item.canViewProfile).length;
    expect([await openable(employee), await openable(manager), await openable(owner)]).toEqual([
      1, 2, 4,
    ]);
  });

  it('searches job titles and filters by department', async () => {
    expect((await directory('?search=software')).total).toBe(1);
    const people = await departmentId('People');
    expect((await directory(`?department=${people}`)).items.map((item) => item.jobTitle)).toEqual([
      'HR Lead',
    ]);
  });

  it('hides deactivated members', async () => {
    await database.pool.query("update org_members set status = 'deactivated' where id = $1", [
      await api.memberId('manager'),
    ]);
    expect((await directory()).total).toBe(3);
  });

  it('also filters the member list by department', async () => {
    const res = await api.call(
      'get',
      `/orgs/${orgs.acme}/members?department=${await departmentId('Engineering')}`,
      { as: owner },
    );
    expect((res.body as MemberListResponse).total).toBe(2);
  });
});

describe('cross-tenant references', () => {
  it("rejects another organization's department, manager and head through the API", async () => {
    const target = await api.memberId('employee');
    const foreignMember = await api.memberId('manager', 'globex');
    const foreignDepartment = await departmentId('People', orgs.globex);

    const responses = [
      await changeProfile(target, { departmentId: foreignDepartment }),
      await changeProfile(target, { managerMemberId: foreignMember }),
      await api.call('post', departmentsPath(), {
        as: owner,
        body: { name: 'Sales', headMemberId: foreignMember },
      }),
    ];
    expect(responses.map(errorCode)).toEqual([
      'INVALID_REFERENCE',
      'INVALID_REFERENCE',
      'INVALID_REFERENCE',
    ]);
  });

  it("answers 404 for another organization's ids in the URL", async () => {
    const statuses = [
      await api.call('get', `/orgs/${orgs.globex}/directory`, { as: owner }),
      await readProfile(await api.memberId('employee', 'globex')),
      await changeProfile(await api.memberId('employee', 'globex'), { jobTitle: 'x' }),
      await api.call(
        'delete',
        `${departmentsPath()}/${await departmentId('People', orgs.globex)}`,
        { as: owner },
      ),
    ].map((res) => res.status);
    expect(statuses).toEqual([404, 404, 404, 404]);
  });

  // The superuser skips Row-Level Security, so only the composite foreign keys are left.
  it.each([
    ['department', 'update member_profiles set department_id = $2 where member_id = $1'],
    ['manager', 'update member_profiles set manager_member_id = $2 where member_id = $1'],
    ['head', 'update departments set head_member_id = $2 where id = $1'],
  ])('is refused by the database for a foreign %s', async (kind, statement) => {
    const subject = kind === 'head' ? await departmentId('People') : await api.memberId('employee');
    const foreign =
      kind === 'department'
        ? await departmentId('People', orgs.globex)
        : await api.memberId('manager', 'globex');

    await expect(database.pool.query(statement, [subject, foreign])).rejects.toMatchObject({
      code: '23503',
    });
  });
});
