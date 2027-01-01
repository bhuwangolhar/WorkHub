import type { InvitationPreview } from '@workhub/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  failure,
  fakeApi,
  json,
  ORG_ID,
  session,
  signedIn,
  signedOut,
  user,
} from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const TOKEN = 'a'.repeat(43);
const PREVIEW = 'POST /api/v1/invitations/preview';
const ACCEPT = 'POST /api/v1/invitations/accept';

const preview =
  (extra: Partial<InvitationPreview> = {}) =>
  () =>
    json(200, {
      orgName: 'Acme Corp',
      email: 'new@example.com',
      role: 'employee',
      expiresAt: '2027-01-05T10:00:00.000Z',
      accountExists: false,
      ...extra,
    });

const open = () => renderApp(`/accept-invite#token=${TOKEN}`);
const type = (label: string, value: string) => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};
const click = async (name: string) => {
  fireEvent.click(await screen.findByRole('button', { name }));
};

describe('accepting an invitation', () => {
  it('creates an account and opens the organization', async () => {
    const app = signedIn(['leave:apply']);
    const calls = fakeApi({
      ...app,
      ...signedOut,
      [PREVIEW]: preview(),
      [ACCEPT]: () => json(200, { orgId: ORG_ID, session }),
    });
    const { router } = open();

    await screen.findByRole('button', { name: 'Create account and join' });
    type('Your name', 'New Person');
    type('Choose a password', 'a-long-password');
    await click('Create account and join');

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeTruthy();
    expect(router.state.location.pathname).toBe(`/app/${ORG_ID}`);
    expect(calls.find((call) => call.key === ACCEPT)?.body).toEqual({
      token: TOKEN,
      fullName: 'New Person',
      password: 'a-long-password',
    });
  });

  it('lets the matching signed-in user join with the token alone', async () => {
    const calls = fakeApi({
      ...signedIn(),
      [PREVIEW]: preview({ email: user.email, accountExists: true }),
      [ACCEPT]: () => json(200, { orgId: ORG_ID, session: null }),
    });
    const { router } = open();

    await click('Join Acme Corp');

    await waitFor(() => expect(router.state.location.pathname).toBe(`/app/${ORG_ID}`));
    expect(calls.find((call) => call.key === ACCEPT)?.body).toEqual({ token: TOKEN });
  });

  it('asks an existing account to sign in, then offers to join', async () => {
    fakeApi({
      ...signedOut,
      'POST /api/v1/auth/login': () => json(200, session),
      [PREVIEW]: preview({ email: user.email, accountExists: true }),
    });
    open();

    await screen.findByText(/already have an account/);
    type('Password', 'workhub-demo-2026');
    await click('Sign in');

    expect(await screen.findByRole('button', { name: 'Join Acme Corp' })).toBeTruthy();
  });

  it('stops a different account, and works after signing out', async () => {
    fakeApi({
      ...signedIn(),
      'POST /api/v1/auth/logout': () => json(204),
      [PREVIEW]: preview(),
    });
    open();
    expect(await screen.findByText(/this invitation is for/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Join Acme Corp' })).toBeNull();

    await click('Sign out');

    expect(await screen.findByRole('button', { name: 'Create account and join' })).toBeTruthy();
  });

  it('explains a link that can no longer be used', async () => {
    fakeApi({
      ...signedOut,
      [PREVIEW]: () => failure(422, 'INVITATION_EXPIRED', 'This invitation has expired'),
    });
    open();
    expect((await screen.findByRole('alert')).textContent).toBe('This invitation has expired');
  });

  it('asks for the whole link when the token is missing', async () => {
    fakeApi(signedOut);
    renderApp('/accept-invite');
    expect(await screen.findByText(/link is incomplete/)).toBeTruthy();
  });
});
