import type {
  LeaveBalanceListResponse,
  LeaveRequest,
  LeaveRequestDetail,
  LeaveRequestListResponse,
} from '@workhub/shared';
import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { demoEmail } from '../../db/seeds/seed-database';
import { createTenantContext } from '../../db/tenant-context';
import { createApiHarness, errorCode } from '../../test/api';
import { createTestDatabase } from '../../test/database';
import { runOverlapping } from '../../test/overlap';

const database = createTestDatabase();
const api = createApiHarness(database);
const { orgs } = api;
const { withTenant } = createTenantContext(database.appDb);

const owner = demoEmail('owner', 'acme');
const admin = demoEmail('admin', 'acme');
const manager = demoEmail('manager', 'acme');
const employee = demoEmail('employee', 'acme');

// Next year, so every date here is in the future whenever the tests run.
let year = 0;
/** The nth Monday-to-Friday day of the week that starts on the first Monday of March. */
function day(week: number, weekday = 0): string {
  const first = new Date(Date.UTC(year, 2, 1));
  const toMonday = (8 - first.getUTCDay()) % 7;
  const date = new Date(Date.UTC(year, 2, 1 + toMonday + week * 7 + weekday));
  return date.toISOString().slice(0, 10);
}

beforeEach(async () => {
  await api.reset();
  year =
    1 +
    Number(await api.value("select extract(year from now() at time zone 'Asia/Kolkata') as value"));
});
afterAll(() => database.close());

const path = (suffix = '', orgId = orgs.acme) => `/orgs/${orgId}/leave-requests${suffix}`;

const typeId = (name = 'Casual', orgId = orgs.acme) =>
  api.value('select id as value from leave_types where org_id = $1 and name = $2', [orgId, name]);

async function apply(startDate: string, endDate = startDate, as = employee, type = 'Casual') {
  return api.call('post', path(), {
    as,
    body: { leaveTypeId: await typeId(type), startDate, endDate, reason: 'Family visit' },
  });
}

async function requestId(startDate: string, endDate = startDate, as = employee): Promise<string> {
  const res = await apply(startDate, endDate, as);
  expect(res.status).toBe(201);
  return (res.body as LeaveRequest).id;
}

const act = (id: string, action: 'approve' | 'reject' | 'cancel', as = manager, body?: object) =>
  api.call('post', path(`/${id}/${action}`), { as, ...(body ? { body } : {}) });

const casual = async (as = employee) => {
  const res = await api.call('get', `/orgs/${orgs.acme}/leave-balances?year=${String(year)}`, {
    as,
  });
  const found = (res.body as LeaveBalanceListResponse).items.find(
    (item) => item.leaveTypeName === 'Casual',
  );
  return [found?.usedDays, found?.pendingDays, found?.remainingDays];
};

const setUsed = (days: number) =>
  database.pool.query(
    `update leave_balances set used_days = $1
     where member_id = $2 and leave_type_id = $3 and year = $4`,
    [days, employeeId, casualId, year],
  );
let employeeId = '';
let casualId = '';
beforeEach(async () => {
  employeeId = await api.memberId('employee');
  casualId = await typeId();
});

describe('applying', () => {
  it('counts working days only, and holds them as pending', async () => {
    await api.call('post', `/orgs/${orgs.acme}/holidays`, {
      as: owner,
      body: { date: day(0, 2), name: 'Holi' },
    });
    // Monday to the next Monday: six weekdays, one of them a holiday.
    const res = await apply(day(0), day(1));

    expect(res.body).toMatchObject({ days: 5, status: 'pending', canCancel: true });
    expect(await casual()).toEqual([0, 5, 12]);
  });

  it('notifies the manager without putting the reason in the email', async () => {
    await requestId(day(0));
    expect(api.outbox).toHaveLength(1);
    expect(api.outbox[0]).toMatchObject({ to: manager });
    expect(api.outbox[0]?.text).not.toContain('Family');
  });

  it.each([
    ['a weekend', () => [day(0, 5), day(0, 6)], 'NO_WORKING_DAYS'],
    [
      'dates in two years',
      () => [`${String(year)}-12-31`, `${String(year + 1)}-01-01`],
      'LEAVE_SPANS_YEARS',
    ],
    ['more than is left', () => [day(0), day(2, 2)], 'INSUFFICIENT_BALANCE'],
    [
      'a year with no balance',
      () => [`${String(year + 3)}-03-04`, `${String(year + 3)}-03-08`],
      'INSUFFICIENT_BALANCE',
    ],
  ])('refuses %s', async (_name, dates, code) => {
    const [start = '', end = ''] = dates();
    const res = await apply(start, end);
    expect([res.status, errorCode(res)]).toEqual([422, code]);
  });

  it('counts pending requests against the balance', async () => {
    await requestId(day(0), day(1, 4));
    const res = await apply(day(2), day(2, 2));
    expect(errorCode(res)).toBe('INSUFFICIENT_BALANCE');
    expect((await apply(day(2), day(2, 1))).status).toBe(201);
  });

  it('refuses dates that overlap a live request, whatever the type', async () => {
    const id = await requestId(day(0), day(0, 2));
    const res = await apply(day(0, 2), day(0, 4), employee, 'Sick');
    expect([res.status, errorCode(res)]).toEqual([409, 'LEAVE_OVERLAP']);

    await act(id, 'cancel', employee);
    expect((await apply(day(0, 2), day(0, 4))).status).toBe(201);
  });

  it('lets only one of two overlapping applications through', async () => {
    const results = await Promise.all([
      apply(day(0), day(0, 2), employee, 'Casual'),
      apply(day(0, 1), day(0, 3), employee, 'Sick'),
    ]);
    expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
  });

  it.each([
    { startDate: '2030-03-05', endDate: '2030-03-04', reason: 'Backwards' },
    { startDate: '2030-02-30', endDate: '2030-03-04', reason: 'Impossible' },
    { startDate: '2030-03-04', endDate: '2030-03-04' },
  ])('rejects %o', async (body) => {
    const res = await api.call('post', path(), {
      as: employee,
      body: { leaveTypeId: casualId, ...body },
    });
    expect(res.status).toBe(400);
  });
});

describe('deciding', () => {
  it('deducts on approval, records history and audit, and emails the requester', async () => {
    const id = await requestId(day(0), day(0, 1));
    api.outbox.length = 0;
    const res = await act(id, 'approve', manager, { note: 'Enjoy' });

    expect(res.body).toMatchObject({
      status: 'approved',
      decidedByName: 'Acme Corp manager',
      decisionNote: 'Enjoy',
    });
    expect(await casual()).toEqual([2, 0, 10]);
    expect(api.outbox[0]).toMatchObject({ to: employee, subject: 'Your leave was approved' });

    const detail = (await api.call('get', path(`/${id}`), { as: employee }))
      .body as LeaveRequestDetail;
    expect(detail.history.map((item) => [item.status, item.actorName])).toEqual([
      ['pending', 'Acme Corp employee'],
      ['approved', 'Acme Corp manager'],
    ]);
    await expect(
      api.value("select action as value from audit_logs where entity_type = 'leave_request'"),
    ).resolves.toBe('leave.request_approved');
  });

  it('deducts nothing on rejection, and cannot be decided again', async () => {
    const id = await requestId(day(0));
    expect((await act(id, 'reject')).body).toMatchObject({ status: 'rejected' });
    expect(await casual()).toEqual([0, 0, 12]);
    expect(errorCode(await act(id, 'approve'))).toBe('LEAVE_NOT_PENDING');
    expect(errorCode(await act(id, 'cancel', employee))).toBe('LEAVE_NOT_PENDING');
  });

  it('refuses an approval the balance no longer covers', async () => {
    const id = await requestId(day(0), day(0, 1));
    await setUsed(11);
    const res = await act(id, 'approve');
    expect(errorCode(res)).toBe('INSUFFICIENT_BALANCE');
    expect(await casual()).toEqual([11, 2, 1]);
  });

  it('allows the direct manager or approve_all, never yourself', async () => {
    const own = await requestId(day(0), day(0), manager);
    expect((await act(own, 'approve', manager)).status).toBe(403);
    expect((await act(own, 'approve', employee)).status).toBe(404);
    expect((await act(own, 'approve', admin)).status).toBe(200);

    const admins = await requestId(day(1), day(1), admin);
    expect((await act(admins, 'approve', manager)).status).toBe(404);
    expect((await act(admins, 'approve', admin)).status).toBe(403);
  });

  it('lets an owner, who has nobody above, decide their own', async () => {
    const id = await requestId(day(0), day(0), owner);
    expect((await act(id, 'approve', owner)).status).toBe(200);
  });
});

describe('cancelling', () => {
  it('returns the days of approved leave', async () => {
    const id = await requestId(day(0), day(0, 1));
    await act(id, 'approve');
    const res = await act(id, 'cancel', employee);

    expect(res.body).toMatchObject({ status: 'cancelled', decidedByName: 'Acme Corp manager' });
    expect(await casual()).toEqual([0, 0, 12]);
  });

  it('needs approve_all for leave that has started, or that is someone else’s', async () => {
    const id = await requestId(day(0));
    await act(id, 'approve');
    expect((await act(id, 'cancel', manager)).status).toBe(403);

    await database.pool.query(
      "update leave_requests set start_date = '2020-01-06', end_date = '2020-01-06' where id = $1",
      [id],
    );
    expect((await act(id, 'cancel', employee)).status).toBe(403);
    expect((await act(id, 'cancel', admin)).status).toBe(200);
  });
});

describe('concurrency', () => {
  it('never deducts one request twice when approved twice at once', async () => {
    const id = await requestId(day(0), day(0, 1));
    const results = await runOverlapping(
      database.pool,
      () => [act(id, 'approve', manager), act(id, 'approve', admin)],
      'leave_balances',
    );

    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
    expect(await casual()).toEqual([2, 0, 10]);
  });

  it('never overspends when two requests are approved at once', async () => {
    const first = await requestId(day(0), day(0, 1));
    const second = await requestId(day(1), day(1, 1));
    await setUsed(9); // three days left, two requests of two days each

    const results = await runOverlapping(
      database.pool,
      () => [act(first, 'approve', manager), act(second, 'approve', admin)],
      'leave_balances',
    );

    expect(results.map((res) => res.status).sort()).toEqual([200, 422]);
    expect(await casual()).toEqual([11, 2, 1]);
  });

  it('is backed by a constraint even if the code were wrong', async () => {
    await expect(setUsed(13)).rejects.toMatchObject({
      constraint: 'ck_leave_balances_used_within_allocated',
    });
  });
});

describe('listing and visibility', () => {
  beforeEach(async () => {
    await requestId(day(0), day(0), employee);
    await requestId(day(1), day(1), admin);
  });

  const names = async (query: string, as: string) =>
    ((await api.call('get', path(query), { as })).body as LeaveRequestListResponse).items
      .map((item) => item.memberName.split(' ').pop())
      .sort();

  it('lists mine, my reports’ or everyone’s', async () => {
    expect(await names('', employee)).toEqual(['employee']);
    expect(await names('?scope=team', manager)).toEqual(['employee']);
    expect(await names('?scope=all', admin)).toEqual(['admin', 'employee']);
    expect((await api.call('get', path('?scope=all'), { as: manager })).status).toBe(403);
    expect((await api.call('get', path('?scope=team'), { as: employee })).status).toBe(403);
  });

  it('filters by status and by overlap with a period', async () => {
    expect(await names(`?scope=all&from=${day(1)}&to=${day(1, 4)}`, admin)).toEqual(['admin']);
    expect(await names('?scope=all&status=approved', admin)).toEqual([]);
  });

  it('keeps a member with leave history', async () => {
    const res = await api.call('delete', `/orgs/${orgs.acme}/members/${employeeId}`, {
      as: owner,
    });
    expect(errorCode(res)).toBe('MEMBER_HAS_HISTORY');
  });

  it.each([
    sql`update leave_request_events set note = 'edited'`,
    sql`delete from leave_request_events`,
  ])('refuses to rewrite history', async (statement) => {
    const attempt = withTenant(
      { orgId: orgs.acme, userId: await api.userId(owner) },
      async (tx) => {
        await tx.execute(statement);
      },
    );
    await expect(attempt).rejects.toMatchObject({ cause: { code: '42501' } });
  });
});

describe('cross-tenant ids', () => {
  it("cannot use another organization's type or request", async () => {
    const foreignType = await api.call('post', path(), {
      as: employee,
      body: {
        leaveTypeId: await typeId('Casual', orgs.globex),
        startDate: day(0),
        endDate: day(0),
        reason: 'Intruding',
      },
    });
    expect(errorCode(foreignType)).toBe('INVALID_REFERENCE');

    const theirs = await api.call('post', path('', orgs.globex), {
      as: demoEmail('employee', 'globex'),
      body: {
        leaveTypeId: await typeId('Casual', orgs.globex),
        startDate: day(0),
        endDate: day(0),
        reason: 'Theirs',
      },
    });
    const id = (theirs.body as LeaveRequest).id;
    const statuses = [
      await api.call('get', path(`/${id}`), { as: owner }),
      await act(id, 'approve', owner),
      await act(id, 'cancel', owner),
      await api.call('get', path(`/${id}`, orgs.globex), { as: owner }),
    ].map((res) => res.status);
    expect(statuses).toEqual([404, 404, 404, 404]);
  });
});
