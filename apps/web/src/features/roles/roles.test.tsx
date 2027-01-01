import { PERMISSIONS, type Permission, type Role } from '@workhub/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeApi, json, ORG_ID, signedIn } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const ROLES = `/api/v1/orgs/${ORG_ID}/roles`;

const role = (n: number, name: Role['name'], permissions: Permission[], locked = false): Role => ({
  id: `3f0c1c6e-1111-4a2b-9c3d-00000000000${n}`,
  name,
  permissions,
  changeable: locked ? [] : PERMISSIONS.filter((p) => p !== 'org:delete'),
});

const owner = role(1, 'owner', [...PERMISSIONS], true);
const employee = role(4, 'employee', ['leave:apply']);

const box = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const open = () => renderApp(`/app/${ORG_ID}/roles`);

describe('permission matrix', () => {
  const api = () => ({
    ...signedIn(['roles:manage']),
    [`GET ${ROLES}`]: () => json(200, { items: [owner, employee] }),
  });

  it('disables what cannot be changed', async () => {
    fakeApi(api());
    open();
    expect((await screen.findByLabelText<HTMLInputElement>('owner: View members')).disabled).toBe(
      true,
    );
    expect(box('employee: View members').disabled).toBe(false);
    expect(box('employee: Delete the organization').disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Save owner' })).toBeNull();
  });

  it('saves the whole set for one role', async () => {
    const path = `PUT ${ROLES}/${employee.id}/permissions`;
    let stored = employee;
    const calls = fakeApi({
      ...api(),
      // Stateful, because the screen reads the roles again after saving.
      [`GET ${ROLES}`]: () => json(200, { items: [owner, stored] }),
      [path]: () => {
        stored = { ...employee, permissions: ['members:read', 'leave:apply'] };
        return json(200, stored);
      },
    });
    open();
    await screen.findByLabelText('employee: View members');
    expect(button('Save employee').disabled).toBe(true);

    fireEvent.click(box('employee: View members'));
    fireEvent.click(button('Save employee'));

    await waitFor(() => expect(button('Save employee').disabled).toBe(true));
    expect(calls.find((call) => call.key === path)?.body).toEqual({
      permissions: ['members:read', 'leave:apply'],
    });
    expect(box('employee: View members').checked).toBe(true);
  });

  it('has nothing to save once a change is undone', async () => {
    fakeApi(api());
    open();
    await screen.findByLabelText('employee: View members');

    fireEvent.click(box('employee: View members'));
    expect(button('Save employee').disabled).toBe(false);
    fireEvent.click(box('employee: View members'));
    expect(button('Save employee').disabled).toBe(true);
  });

  it('is closed to people without roles:manage', async () => {
    const calls = fakeApi(signedIn(['members:read']));
    open();
    expect(await screen.findByText(/don’t have permission to manage roles/)).toBeTruthy();
    expect(calls.some((call) => call.key === `GET ${ROLES}`)).toBe(false);
  });
});
