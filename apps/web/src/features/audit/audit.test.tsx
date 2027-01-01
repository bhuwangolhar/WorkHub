import type { AuditLogEntry } from '@workhub/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeApi, json, ORG_ID, signedIn } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const ORG = `/api/v1/orgs/${ORG_ID}`;
const ACTOR = '3f0c1c6e-1111-4a2b-9c3d-000000000002';

const entry: AuditLogEntry = {
  id: 7,
  action: 'member.role_changed',
  entityType: 'member',
  entityId: '3f0c1c6e-1111-4a2b-9c3d-000000000009',
  actorMemberId: ACTOR,
  actorName: 'Asha',
  // The order the database returns, not the order it was written in.
  metadata: { to: 'manager', from: 'employee' },
  ip: '203.0.113.9',
  userAgent: 'test',
  createdAt: '2026-03-01T19:00:00.000Z',
};

const page =
  (items: AuditLogEntry[], total = items.length) =>
  () =>
    json(200, { items, total, page: 1, pageSize: 25 });

const list = (query = 'page=1&pageSize=25') => `GET ${ORG}/audit-logs?${query}`;

const base = () => ({
  ...signedIn(['audit:read']),
  [`GET ${ORG}/directory?page=1&pageSize=20`]: () =>
    json(200, { items: [], total: 0, page: 1, pageSize: 20 }),
  [list()]: page([entry], 40),
});

const open = () => renderApp(`/app/${ORG_ID}/audit`);

describe('audit log', () => {
  it('shows who did what, in the organization time zone', async () => {
    fakeApi(base());
    open();

    expect(await screen.findByRole('button', { name: 'Asha' })).toBeTruthy();
    expect(screen.getByRole('cell', { name: 'Changed a member’s role' })).toBeTruthy();
    expect(screen.getByText('from: employee · to: manager')).toBeTruthy();
    // 19:00 UTC is already the next day in Kolkata.
    expect(screen.getByText(/2 Mar 2026/)).toBeTruthy();
  });

  it('filters by action and by clicking a name, then pages', async () => {
    const action = 'action=member.role_changed&page=1&pageSize=25';
    const both = `actor=${ACTOR}&action=member.role_changed&page=1&pageSize=25`;
    const calls = fakeApi({
      ...base(),
      [list(action)]: page([entry]),
      [list(both)]: page([entry], 40),
      [list(both.replace('page=1&', 'page=2&'))]: page([entry], 40),
    });
    open();
    const asked = () => calls.map((call) => call.key);
    await screen.findByRole('button', { name: 'Asha' });

    fireEvent.change(screen.getByLabelText('Action'), {
      target: { value: 'member.role_changed' },
    });
    await waitFor(() => expect(asked()).toContain(list(action)));

    fireEvent.click(await screen.findByRole('button', { name: 'Asha' }));
    await waitFor(() => expect(asked()).toContain(list(both)));

    fireEvent.click(await screen.findByRole('button', { name: 'Next' }));
    await waitFor(() => expect(asked()).toContain(list(both.replace('page=1&', 'page=2&'))));
  });

  it('is closed to people without audit:read', async () => {
    const calls = fakeApi(signedIn(['members:read']));
    open();
    expect(await screen.findByText(/don’t have permission to view the audit log/)).toBeTruthy();
    expect(calls.some((call) => call.key.includes('audit-logs'))).toBe(false);
  });
});
