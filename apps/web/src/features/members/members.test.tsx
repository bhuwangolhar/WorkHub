import type { Member, MemberListResponse } from '@workhub/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { failure, fakeApi, json, ORG_ID, signedIn, user } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const member = (n: number, fullName: string, extra: Partial<Member> = {}): Member => ({
  id: `3f0c1c6e-1111-4a2b-9c3d-0000000000${String(n).padStart(2, '0')}`,
  userId: `3f0c1c6e-1111-4a2b-9c3d-0000000001${String(n).padStart(2, '0')}`,
  fullName,
  email: `${fullName.toLowerCase()}@acme.example`,
  role: 'employee',
  status: 'active',
  joinedAt: '2026-01-05T10:00:00.000Z',
  ...extra,
});

const asha = member(1, 'Asha', { userId: user.id, role: 'owner' });
const ravi = member(2, 'Ravi');

const page = (items: Member[], total = items.length): MemberListResponse => ({
  items,
  total,
  page: 1,
  pageSize: 20,
});

const MEMBERS = `/api/v1/orgs/${ORG_ID}/members`;
const INVITATIONS = `/api/v1/orgs/${ORG_ID}/invitations`;
const list = (query = 'sort=name&page=1&pageSize=20') => `GET ${MEMBERS}?${query}`;

const base = (permissions?: Parameters<typeof signedIn>[0]) => ({
  ...signedIn(permissions),
  [list()]: () => json(200, page([asha, ravi])),
  [`GET ${INVITATIONS}`]: () => json(200, { items: [] }),
  [`GET /api/v1/orgs/${ORG_ID}/departments`]: () => json(200, { items: [] }),
});

const roleOf = (name: string) => screen.getByLabelText<HTMLSelectElement>(`Role of ${name}`);
const open = async () => {
  renderApp(`/app/${ORG_ID}/members`);
  expect(await screen.findByText('ravi@acme.example')).toBeTruthy();
};

describe('members table', () => {
  it('offers no actions on your own row', async () => {
    fakeApi(base());
    await open();
    expect(roleOf('Ravi').value).toBe('employee');
    expect(screen.queryByLabelText('Role of Asha')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove Asha' })).toBeNull();
  });

  it('is read-only for someone who can only read members', async () => {
    fakeApi(base(['members:read']));
    await open();
    expect(screen.queryByLabelText('Role of Ravi')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Invite member' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Pending invitations' })).toBeNull();
  });

  it('asks the server to sort, search and page', async () => {
    const calls = fakeApi({
      ...base(),
      [list()]: () => json(200, page([asha, ravi], 45)),
      [list('sort=-name&page=1&pageSize=20')]: () => json(200, page([ravi, asha], 45)),
      [list('sort=-name&page=2&pageSize=20')]: () => json(200, page([ravi], 45)),
      [list('search=ra&sort=-name&page=1&pageSize=20')]: () => json(200, page([ravi])),
    });
    await open();
    const asked = () => calls.map((call) => call.key);

    fireEvent.click(screen.getByRole('button', { name: 'Name' }));
    await waitFor(() => expect(asked()).toContain(list('sort=-name&page=1&pageSize=20')));

    fireEvent.click(await screen.findByRole('button', { name: 'Next' }));
    await waitFor(() => expect(asked()).toContain(list('sort=-name&page=2&pageSize=20')));

    // Searching from page 2 starts again at page 1.
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'ra' } });
    await waitFor(() => expect(asked()).toContain(list('search=ra&sort=-name&page=1&pageSize=20')));
    expect(await screen.findByText(/1 member · Page 1 of 1/)).toBeTruthy();
  });

  it('reads the view from the URL, and clears the search box when the URL is cleared', async () => {
    fakeApi({
      ...base(),
      [list('search=ravi&role=employee&sort=name&page=1&pageSize=20')]: () =>
        json(200, page([ravi])),
    });
    renderApp(`/app/${ORG_ID}/members?search=ravi&role=employee`);
    expect(await screen.findByText('ravi@acme.example')).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Search').value).toBe('ravi');

    fireEvent.click(screen.getByRole('link', { name: 'Members' }));

    await waitFor(() => {
      expect(screen.getByLabelText<HTMLInputElement>('Search').value).toBe('');
    });
  });
});

describe('optimistic role change', () => {
  const patch = `PATCH ${MEMBERS}/${ravi.id}`;

  it('shows the new role before the server answers', async () => {
    fakeApi({ ...base(), [patch]: () => new Promise<Response>(() => undefined) });
    await open();

    fireEvent.change(roleOf('Ravi'), { target: { value: 'manager' } });

    await waitFor(() => expect(roleOf('Ravi').value).toBe('manager'));
  });

  it('takes it back and says why when the server refuses', async () => {
    let answer: (response: Response) => void = () => undefined;
    fakeApi({
      ...base(),
      [patch]: () => new Promise<Response>((resolve) => (answer = resolve)),
    });
    await open();
    fireEvent.change(roleOf('Ravi'), { target: { value: 'admin' } });
    await waitFor(() => expect(roleOf('Ravi').value).toBe('admin'));

    answer(failure(403, 'FORBIDDEN', 'You are not allowed to do this'));

    await waitFor(() => expect(roleOf('Ravi').value).toBe('employee'));
    expect(await screen.findByText('You are not allowed to do this')).toBeTruthy();
  });
});

describe('member actions', () => {
  it('removes a member only after confirmation', async () => {
    const calls = fakeApi({ ...base(), [`DELETE ${MEMBERS}/${ravi.id}`]: () => json(204) });
    await open();

    fireEvent.click(screen.getByRole('button', { name: 'Remove Ravi' }));
    expect(calls.some((call) => call.key.startsWith('DELETE'))).toBe(false);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove member' }));

    await waitFor(() => expect(calls.some((call) => call.key.startsWith('DELETE'))).toBe(true));
  });

  it('shows the link after inviting', async () => {
    const inviteUrl = 'http://localhost:5173/accept-invite#token=abc';
    fakeApi({
      ...base(),
      [`POST ${INVITATIONS}`]: () =>
        json(201, {
          id: ravi.id,
          email: 'new@example.com',
          role: 'employee',
          status: 'pending',
          expiresAt: '2027-01-05T10:00:00.000Z',
          createdAt: '2026-12-29T10:00:00.000Z',
          inviteUrl,
          emailSent: false,
        }),
    });
    await open();

    fireEvent.click(screen.getByRole('button', { name: 'Invite member' }));
    fireEvent.change(await screen.findByLabelText('Email'), {
      target: { value: 'new@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create invitation' }));

    expect((await screen.findByLabelText<HTMLInputElement>('Invitation link')).value).toBe(
      inviteUrl,
    );
    expect(screen.getByText(/No email was sent/)).toBeTruthy();
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe('Copy link');
    });
  });
});
