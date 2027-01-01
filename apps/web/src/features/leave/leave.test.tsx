import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { failure, fakeApi, json, ORG_ID, signedIn } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const ORG = `/api/v1/orgs/${ORG_ID}`;
const TYPE = '3f0c1c6e-1111-4a2b-9c3d-000000000021';
const balance = {
  leaveTypeId: TYPE,
  leaveTypeName: 'Casual',
  allocatedDays: 12,
  usedDays: 2.5,
  pendingDays: 1,
  remainingDays: 9.5,
};

const base = (permissions: Parameters<typeof signedIn>[0]) => ({
  ...signedIn(permissions),
  [`GET ${ORG}/leave-balances?year=2027`]: () =>
    json(200, { memberId: TYPE, year: 2027, items: [balance] }),
  [`GET ${ORG}/holidays?year=2027`]: () =>
    json(200, {
      year: 2027,
      items: [{ id: TYPE, date: '2027-01-26', name: 'Republic Day' }],
    }),
  [`GET ${ORG}/leave-types`]: () =>
    json(200, { items: [{ id: TYPE, name: 'Casual', annualQuotaDays: 12, isPaid: true }] }),
});

const open = () => renderApp(`/app/${ORG_ID}/leave?year=2027`);

describe('leave page', () => {
  it('is read-only for an employee', async () => {
    fakeApi(base(['leave:apply']));
    open();

    expect(await screen.findByRole('cell', { name: '9.5' })).toBeTruthy();
    expect(await screen.findByRole('cell', { name: 'Republic Day' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add holiday' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'New leave type' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Allocate/ })).toBeNull();
  });

  it('shows a taken holiday date on the date field', async () => {
    const calls = fakeApi({
      ...base(['leave:apply', 'leave:configure']),
      [`POST ${ORG}/holidays`]: () =>
        failure(409, 'HOLIDAY_EXISTS', 'That date already has a holiday'),
    });
    open();

    fireEvent.change(await screen.findByLabelText('Date'), { target: { value: '2027-01-26' } });
    fireEvent.change(screen.getByLabelText('Holiday name'), { target: { value: 'Again' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add holiday' }));

    expect((await screen.findByRole('alert')).textContent).toContain('already has a holiday');
    expect(calls.find((call) => call.key === `POST ${ORG}/holidays`)?.body).toEqual({
      date: '2027-01-26',
      name: 'Again',
    });
  });

  it('sends the quota as a number, and allocates the chosen year', async () => {
    const calls = fakeApi({
      ...base(['leave:apply', 'leave:configure']),
      [`PATCH ${ORG}/leave-types/${TYPE}`]: () =>
        json(200, { id: TYPE, name: 'Casual', annualQuotaDays: 14, isPaid: true }),
      [`POST ${ORG}/leave-balances/allocate`]: () => json(200, { year: 2027, created: 0 }),
    });
    open();

    fireEvent.click(await screen.findByRole('button', { name: 'Edit Casual' }));
    fireEvent.change(await screen.findByLabelText('Days per year'), { target: { value: '14' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save leave type' }));
    await waitFor(() => {
      expect(calls.find((call) => call.key.startsWith('PATCH'))?.body).toEqual({
        name: 'Casual',
        annualQuotaDays: 14,
        isPaid: true,
      });
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Allocate balances for 2027' }));
    expect(await screen.findByText('Everyone already has balances for 2027')).toBeTruthy();
  });
});
