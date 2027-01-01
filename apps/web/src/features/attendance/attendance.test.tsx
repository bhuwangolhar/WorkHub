import type { AttendanceRecord } from '@workhub/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeApi, json, ORG_ID, signedIn } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const BASE = `/api/v1/orgs/${ORG_ID}/attendance`;

const record: AttendanceRecord = {
  id: '3f0c1c6e-1111-4a2b-9c3d-000000000011',
  memberId: '3f0c1c6e-1111-4a2b-9c3d-000000000012',
  memberName: 'Ravi',
  workDate: '2026-03-02',
  checkInAt: '2026-03-02T04:00:00.000Z',
  checkOutAt: null,
  minutes: null,
  source: 'web',
  note: null,
};

const records = (scope: string, month = '2026-03') =>
  `GET ${BASE}?scope=${scope}&from=${month}-01&to=${month}-31&page=1&pageSize=31`;
const report = (scope: string) => `GET ${BASE}/report?month=2026-03&scope=${scope}`;
const page = (items: AttendanceRecord[]) => () =>
  json(200, { items, total: items.length, page: 1, pageSize: 31 });
const summary = () =>
  json(200, {
    month: '2026-03',
    items: [
      {
        memberId: record.memberId,
        memberName: 'Ravi',
        daysPresent: 1,
        daysCompleted: 0,
        totalMinutes: 0,
        longSessions: 0,
      },
    ],
  });
const today = (value: AttendanceRecord | null) => () =>
  json(200, { workDate: '2026-03-02', record: value });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('dashboard widget', () => {
  it('checks in, then offers check-out', async () => {
    let current: AttendanceRecord | null = null;
    fakeApi({
      ...signedIn(['attendance:read_own']),
      [`GET ${BASE}/today`]: () => today(current)(),
      [`POST ${BASE}/check-in`]: () => {
        current = record;
        return json(201, record);
      },
    });
    renderApp(`/app/${ORG_ID}`);

    fireEvent.click(await screen.findByRole('button', { name: 'Check in' }));

    expect(await screen.findByRole('button', { name: 'Check out' })).toBeTruthy();
    // 04:00 UTC is 9:30 in the organization's zone.
    expect(screen.getByText(/Checked in at 9:30/)).toBeTruthy();
  });
});

describe('attendance page', () => {
  const open = (query = 'month=2026-03') => renderApp(`/app/${ORG_ID}/attendance?${query}`);

  it('shows only your own to someone with no team permission', async () => {
    fakeApi({
      ...signedIn(['attendance:read_own']),
      [`GET ${BASE}/today`]: today(null),
      [records('mine')]: page([record]),
      [report('mine')]: summary,
    });
    open('view=all&month=2026-03');

    expect(await screen.findByRole('cell', { name: 'Open' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Everyone' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Correct / })).toBeNull();
  });

  it('corrects a record with times in the organization time zone', async () => {
    const path = `PATCH ${BASE}/${record.id}`;
    const calls = fakeApi({
      ...signedIn(['attendance:read_all', 'attendance:correct']),
      [records('all')]: page([record]),
      [report('all')]: summary,
      [path]: () => json(200, record),
    });
    open();

    fireEvent.click(await screen.findByRole('button', { name: /^Correct Ravi/ }));
    fireEvent.change(await screen.findByLabelText('Check-out time'), {
      target: { value: '18:30' },
    });
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Forgot' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save correction' }));

    await waitFor(() => {
      expect(calls.find((call) => call.key === path)?.body).toEqual({
        reason: 'Forgot',
        checkOutAt: '2026-03-02T18:30:00.000+05:30',
      });
    });
  });

  it('downloads the report with the access token', async () => {
    const path = `GET ${BASE}/report.csv?month=2026-03&scope=all`;
    const calls = fakeApi({
      ...signedIn(['attendance:read_all']),
      [records('all')]: page([record]),
      [report('all')]: summary,
      [path]: () => new Response('csv', { status: 200 }),
    });
    URL.createObjectURL = vi.fn(() => 'blob:test');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    open();

    const button = await screen.findByRole<HTMLButtonElement>('button', { name: 'Export CSV' });
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);

    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(calls.some((call) => call.key === path)).toBe(true);
  });
});
