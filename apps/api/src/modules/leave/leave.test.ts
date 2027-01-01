import type { HolidayListResponse, LeaveBalanceListResponse, LeaveType } from '@workhub/shared';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { demoEmail, seedDatabase } from '../../db/seeds/seed-database';
import { createApiHarness, errorCode } from '../../test/api';
import { createTestDatabase } from '../../test/database';

const database = createTestDatabase();
const api = createApiHarness(database);
const { orgs } = api;

beforeEach(() => api.reset());
afterAll(() => database.close());

const owner = demoEmail('owner', 'acme');
const manager = demoEmail('manager', 'acme');
const employee = demoEmail('employee', 'acme');

const path = (suffix: string, orgId = orgs.acme) => `/orgs/${orgId}/${suffix}`;
const thisYear = async () =>
  Number(await api.value("select extract(year from now() at time zone 'Asia/Kolkata') as value"));

const balances = async (query = '', as = employee) =>
  (await api.call('get', path(`leave-balances${query}`), { as })).body as LeaveBalanceListResponse;

const addType = (name: string, quota = 5, as = owner) =>
  api.call('post', path('leave-types'), {
    as,
    body: { name, annualQuotaDays: quota, isPaid: true },
  });

describe('leave types', () => {
  it('adds a type and gives every active member this year’s quota', async () => {
    const res = await addType('Comp off', 2.5);
    expect(res.status).toBe(201);

    const mine = await balances();
    expect(mine.items.find((item) => item.leaveTypeName === 'Comp off')).toMatchObject({
      allocatedDays: 2.5,
      usedDays: 0,
      remainingDays: 2.5,
    });
  });

  it('keeps existing balances when the quota changes', async () => {
    const created = (await addType('Comp off', 5)).body as LeaveType;
    const res = await api.call('patch', path(`leave-types/${created.id}`), {
      as: owner,
      body: { annualQuotaDays: 8 },
    });
    expect((res.body as LeaveType).annualQuotaDays).toBe(8);
    expect((await balances()).items.find((i) => i.leaveTypeId === created.id)?.allocatedDays).toBe(
      5,
    );
  });

  it('keeps names unique, ignoring case', async () => {
    expect(errorCode(await addType('sick'))).toBe('LEAVE_TYPE_EXISTS');
  });

  it.each([-1, 0.25, 367])('rejects a quota of %s', async (quota) => {
    expect((await addType('X', quota)).status).toBe(400);
  });

  it('lets any member read them but only leave:configure change them', async () => {
    expect((await api.call('get', path('leave-types'), { as: employee })).status).toBe(200);
    expect((await addType('X', 1, manager)).status).toBe(403);
  });
});

describe('balances', () => {
  it('allocates a year once, however often it is asked', async () => {
    const year = (await thisYear()) + 2;
    const allocate = () =>
      api.call('post', path('leave-balances/allocate'), { as: owner, body: { year } });

    expect((await allocate()).body).toEqual({ year, created: 12 });
    expect((await allocate()).body).toEqual({ year, created: 0 });
    expect((await balances(`?year=${String(year)}`)).items).toHaveLength(3);
  });

  it('gives a new member balances when they accept an invitation', async () => {
    const invited = await api.call('post', path('invitations'), {
      as: owner,
      body: { email: 'new@example.com', role: 'employee' },
    });
    const token = (invited.body as { inviteUrl: string }).inviteUrl.split('#token=')[1];
    await api.call('post', '/invitations/accept', {
      body: { token, fullName: 'New', password: 'a-long-password' },
    });
    expect((await balances('', 'new@example.com')).items).toHaveLength(3);
  });

  it('shows your own, your reports’, or anyone’s by permission', async () => {
    const read = async (memberRole: 'admin' | 'employee', as: string) =>
      (
        await api.call('get', path(`leave-balances?memberId=${await api.memberId(memberRole)}`), {
          as,
        })
      ).status;

    expect(await read('employee', employee)).toBe(200);
    expect(await read('admin', employee)).toBe(403);
    expect(await read('employee', manager)).toBe(200);
    expect(await read('admin', manager)).toBe(403);
    expect(await read('admin', owner)).toBe(200);
  });

  it('stops nobody from being removed', async () => {
    const id = await api.memberId('employee');
    expect((await api.call('delete', path(`members/${id}`), { as: owner })).status).toBe(204);
  });
});

describe('holidays', () => {
  it('lists a year, adds and removes', async () => {
    const year = await thisYear();
    const list = async () =>
      (await api.call('get', path('holidays'), { as: employee })).body as HolidayListResponse;
    expect((await list()).items.map((item) => item.name)).toEqual([
      'Republic Day',
      'Independence Day',
      'Gandhi Jayanti',
    ]);

    const body = { date: `${String(year)}-03-04`, name: 'Holi' };
    const added = await api.call('post', path('holidays'), { as: owner, body });
    expect(added.status).toBe(201);
    expect(errorCode(await api.call('post', path('holidays'), { as: owner, body }))).toBe(
      'HOLIDAY_EXISTS',
    );
    const id = (added.body as { id: string }).id;
    expect((await api.call('delete', path(`holidays/${id}`), { as: owner })).status).toBe(204);
    expect((await list()).items).toHaveLength(3);
  });

  it('rejects an impossible date and people without leave:configure', async () => {
    const add = (date: string, as: string) =>
      api.call('post', path('holidays'), { as, body: { date, name: 'X' } });
    expect((await add('2026-02-30', owner)).status).toBe(400);
    expect((await add('2026-03-04', employee)).status).toBe(403);
  });
});

describe('seed and isolation', () => {
  it('can be seeded again without duplicates', async () => {
    await seedDatabase(database.appDb);
    expect((await balances()).items).toHaveLength(3);
  });

  it("cannot reach another organization's leave setup", async () => {
    const foreignType = await api.value(
      "select id as value from leave_types where org_id = $1 and name = 'Sick'",
      [orgs.globex],
    );
    const statuses = [
      await api.call('get', path('leave-types', orgs.globex), { as: owner }),
      await api.call('patch', path(`leave-types/${foreignType}`), {
        as: owner,
        body: { annualQuotaDays: 0 },
      }),
      await api.call(
        'get',
        path(`leave-balances?memberId=${await api.memberId('employee', 'globex')}`),
        { as: owner },
      ),
    ].map((res) => res.status);
    expect(statuses).toEqual([404, 404, 404]);
  });
});
