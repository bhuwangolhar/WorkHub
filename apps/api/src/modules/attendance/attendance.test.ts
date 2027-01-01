import type {
  AttendanceListResponse,
  AttendanceRecord,
  AttendanceReportResponse,
  TodayAttendanceResponse,
} from '@workhub/shared';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { demoEmail } from '../../db/seeds/seed-database';
import { createApiHarness, errorCode } from '../../test/api';
import { createTestDatabase } from '../../test/database';
import { createAttendanceRepository } from './attendance.repository';

const database = createTestDatabase();
const api = createApiHarness(database);
const { orgs } = api;

beforeEach(() => api.reset());
afterAll(() => database.close());

const owner = demoEmail('owner', 'acme');
const admin = demoEmail('admin', 'acme');
const manager = demoEmail('manager', 'acme');
const employee = demoEmail('employee', 'acme');

const path = (suffix = '', orgId = orgs.acme) => `/orgs/${orgId}/attendance${suffix}`;
const checkIn = (as = employee) => api.call('post', path('/check-in'), { as });
const checkOut = (as = employee) => api.call('post', path('/check-out'), { as });

const list = async (query = '', as = employee) =>
  (await api.call('get', path(query), { as })).body as AttendanceListResponse;

/** A finished day written directly, so tests can choose the date and the times. */
async function insertDay(
  role: 'owner' | 'admin' | 'manager' | 'employee',
  day: string,
  from = '04:00:00Z',
  to: string | null = '12:30:00Z',
  orgSlug = 'acme',
): Promise<string> {
  const orgId = orgSlug === 'acme' ? orgs.acme : orgs.globex;
  return api.value(
    `insert into attendance_records (org_id, member_id, work_date, check_in_at, check_out_at)
     values ($1, $2, $3, $4, $5) returning id as value`,
    [orgId, await api.memberId(role, orgSlug), day, `${day}T${from}`, to ? `${day}T${to}` : null],
  );
}

const setTimeZone = (zone: string) =>
  database.pool.query('update organizations set timezone = $1 where id = $2', [zone, orgs.acme]);

describe('check-in and check-out', () => {
  it('uses the server clock and opens then closes one session', async () => {
    const before = Date.now();
    const started = await checkIn();
    const record = started.body as AttendanceRecord;
    expect(started.status).toBe(201);
    expect(record).toMatchObject({ source: 'web', checkOutAt: null, minutes: null });
    expect(Math.abs(Date.parse(record.checkInAt) - before)).toBeLessThan(10_000);

    const ended = (await checkOut()).body as AttendanceRecord;
    expect(ended.id).toBe(record.id);
    expect(ended.minutes).toBe(0);
  });

  it('refuses a second check-in, a second day record and a stray check-out', async () => {
    expect(errorCode(await checkOut())).toBe('NOT_CHECKED_IN');
    await checkIn();
    expect(errorCode(await checkIn())).toBe('ALREADY_CHECKED_IN');
    await checkOut();
    expect(errorCode(await checkIn())).toBe('ATTENDANCE_COMPLETE');
    expect(errorCode(await checkOut())).toBe('NOT_CHECKED_IN');
  });

  it('creates one session when two check-ins arrive together', async () => {
    const results = await Promise.all([checkIn(), checkIn()]);
    expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
    expect((await list()).total).toBe(1);
  });

  it('keeps one open session across days, and lets the old one be closed', async () => {
    await insertDay('employee', '2026-03-02', '04:00:00Z', null);
    expect(errorCode(await checkIn())).toBe('ALREADY_CHECKED_IN');

    const today = await api.call('get', path('/today'), { as: employee });
    expect((today.body as TodayAttendanceResponse).record?.workDate).toBe('2026-03-02');

    expect((await checkOut()).status).toBe(200);
    expect((await checkIn()).status).toBe(201);
  });

  // Kiritimati (UTC+14) and Pago Pago (UTC-11) are never on the same date.
  it.each(['Pacific/Kiritimati', 'Pacific/Pago_Pago'])(
    'dates the session by the organization clock in %s',
    async (zone) => {
      await setTimeZone(zone);
      const record = (await checkIn()).body as AttendanceRecord;
      const expected = await api.value('select (now() at time zone $1)::date::text as value', [
        zone,
      ]);
      expect(record.workDate).toBe(expected);
    },
  );

  it('turns over at midnight IST, not midnight UTC', async () => {
    const repository = createAttendanceRepository(database.db);
    const day = (instant: string) => repository.dateIn('Asia/Kolkata', new Date(instant));
    await expect(day('2026-03-01T18:29:59Z')).resolves.toBe('2026-03-01');
    await expect(day('2026-03-01T18:30:00Z')).resolves.toBe('2026-03-02');
  });
});

describe('who sees what', () => {
  beforeEach(async () => {
    for (const role of ['owner', 'admin', 'manager', 'employee'] as const) {
      await insertDay(role, '2026-03-02');
    }
  });

  const names = async (query: string, as: string) =>
    (await list(query, as)).items.map((item) => item.memberName.split(' ').pop()).sort();

  it('shows own, direct reports or everyone, by scope', async () => {
    expect(await names('', employee)).toEqual(['employee']);
    expect(await names('?scope=team', manager)).toEqual(['employee']);
    expect(await names('?scope=team', owner)).toEqual(['admin', 'manager']);
    expect(await names('?scope=all', admin)).toEqual(['admin', 'employee', 'manager', 'owner']);
  });

  it.each([
    ['employee', 'team'],
    ['employee', 'all'],
    ['manager', 'all'],
  ])('refuses %s the %s scope, in lists and reports', async (role, scope) => {
    const as = demoEmail(role, 'acme');
    const listed = await api.call('get', path(`?scope=${scope}`), { as });
    const report = await api.call('get', path(`/report?month=2026-03&scope=${scope}`), { as });
    expect([listed.status, report.status]).toEqual([403, 403]);
  });

  it('never lets memberId reach outside the scope', async () => {
    const adminId = await api.memberId('admin');
    expect((await list(`?memberId=${adminId}`)).total).toBe(0);
    expect((await list(`?scope=team&memberId=${adminId}`, manager)).total).toBe(0);
    expect((await list(`?scope=all&memberId=${adminId}`, owner)).total).toBe(1);
  });

  it('filters by date and pages newest first', async () => {
    await insertDay('employee', '2026-03-03');
    expect((await list('?from=2026-03-03')).total).toBe(1);
    const second = await list('?pageSize=1&page=2');
    expect([second.total, second.items[0]?.workDate]).toEqual([2, '2026-03-02']);
  });

  it('totals a month per member', async () => {
    await insertDay('employee', '2026-03-03', '01:00:00Z', '18:00:00Z');
    await insertDay('employee', '2026-04-01');
    const res = await api.call('get', path('/report?month=2026-03'), { as: employee });
    const [summary] = (res.body as AttendanceReportResponse).items;

    expect(summary).toMatchObject({
      daysPresent: 2,
      daysCompleted: 2,
      totalMinutes: 510 + 1020,
      longSessions: 1,
    });
  });

  it.each(['?month=2026-13', '?month=2026', ''])('rejects report%s', async (query) => {
    expect((await api.call('get', path(`/report${query}`), { as: employee })).status).toBe(400);
  });
});

describe('CSV export', () => {
  const download = (query: string, as: string) =>
    api.call('get', path(`/report.csv${query}`), { as });

  it('sends one row per member in scope, as an attachment', async () => {
    await insertDay('employee', '2026-03-02');
    await insertDay('admin', '2026-03-02');
    const res = await download('?month=2026-03&scope=all', owner);

    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(res.headers['content-disposition']).toBe('attachment; filename=attendance-2026-03.csv');
    expect(res.text.charCodeAt(0)).toBe(0xfeff);
    const lines = res.text.slice(1).trim().split('\n');
    expect(lines).toEqual([
      'Member,Days present,Days completed,Total hours,Sessions over 16 hours',
      'Acme Corp admin,1,1,8.50,0',
      'Acme Corp employee,1,1,8.50,0',
    ]);
  });

  it('neutralises a name that a spreadsheet would run as a formula', async () => {
    await database.pool.query('update users set full_name = $1 where email = $2', [
      '=HYPERLINK("http://evil.example")',
      employee,
    ]);
    await insertDay('employee', '2026-03-02');
    const res = await download('?month=2026-03', employee);
    expect(res.text).toContain("'=HYPERLINK");
    expect(res.text).not.toContain('\n=HYPERLINK');
  });

  it('applies the same scope rules as the report', async () => {
    const res = await download('?month=2026-03&scope=all', employee);
    expect(res.status).toBe(403);
    expect(res.headers['content-type']).toContain('application/json');
  });
});

describe('admin correction', () => {
  const correct = (id: string, body: object, as = admin) =>
    api.call('patch', path(`/${id}`), { as, body });
  const fix = { checkOutAt: '2026-03-02T13:00:00Z', reason: 'Forgot to check out' };

  it('changes the times, marks the record and audits what was replaced', async () => {
    const id = await insertDay('employee', '2026-03-02', '04:00:00Z', null);
    const res = await correct(id, fix);
    expect(res.body).toMatchObject({
      source: 'admin_correction',
      note: 'Forgot to check out',
      minutes: 540,
    });

    const metadata = await api.value(
      "select metadata::text as value from audit_logs where action = 'attendance.corrected'",
    );
    expect(JSON.parse(metadata)).toMatchObject({
      previousCheckOutAt: 'open',
      checkOutAt: '2026-03-02T13:00:00.000Z',
    });
    expect(metadata).not.toContain('Forgot');
  });

  it('requires a reason and a time', async () => {
    const id = await insertDay('employee', '2026-03-02');
    expect((await correct(id, { checkOutAt: fix.checkOutAt })).status).toBe(400);
    expect((await correct(id, { reason: 'No time given' })).status).toBe(400);
  });

  it.each([
    ['check-out before check-in', { checkOutAt: '2026-03-02T03:00:00Z' }],
    ['a session over 24 hours', { checkOutAt: '2026-03-03T05:00:00Z' }],
    ['a time in the future', { checkOutAt: '2099-01-01T00:00:00Z' }],
    ['a different work date', { checkInAt: '2026-03-01T04:00:00Z' }],
  ])('refuses %s and audits nothing', async (_name, times) => {
    const id = await insertDay('employee', '2026-03-02');
    const res = await correct(id, { ...times, reason: 'Testing' });
    expect([res.status, errorCode(res)]).toEqual([422, 'INVALID_TIMES']);
    await expect(api.value('select count(*) as value from audit_logs')).resolves.toBe('0');
  });

  it('needs attendance:correct, and without read_all reaches only your reports', async () => {
    const report = await insertDay('employee', '2026-03-02');
    const other = await insertDay('admin', '2026-03-02');
    expect((await correct(report, fix, manager)).status).toBe(403);

    await database.pool.query(
      `insert into role_permissions (org_id, role_id, permission)
       select org_id, id, 'attendance:correct' from roles where org_id = $1 and name = 'manager'`,
      [orgs.acme],
    );
    expect((await correct(report, fix, manager)).status).toBe(200);
    expect((await correct(other, fix, manager)).status).toBe(403);
  });
});

describe('records and membership', () => {
  it('keeps a member who has attendance: deactivate instead of remove', async () => {
    await insertDay('employee', '2026-03-02');
    const id = await api.memberId('employee');
    const res = await api.call('delete', `/orgs/${orgs.acme}/members/${id}`, { as: owner });

    expect([res.status, errorCode(res)]).toEqual([409, 'MEMBER_HAS_HISTORY']);
    expect((await list('?scope=all', owner)).total).toBe(1);
  });
});

describe('cross-tenant ids', () => {
  it("cannot see or correct another organization's attendance", async () => {
    const foreign = await insertDay('employee', '2026-03-02', '04:00:00Z', '12:00:00Z', 'globex');
    const statuses = [
      await api.call('get', path('?scope=all', orgs.globex), { as: owner }),
      await api.call('post', path('/check-in', orgs.globex), { as: owner }),
      await api.call('patch', path(`/${foreign}`), {
        as: owner,
        body: { checkOutAt: '2026-03-02T13:00:00Z', reason: 'Intruding' },
      }),
    ].map((res) => res.status);

    expect(statuses).toEqual([404, 404, 404]);
    const globexMember = await api.memberId('employee', 'globex');
    expect((await list(`?scope=all&memberId=${globexMember}`, owner)).total).toBe(0);
  });
});
