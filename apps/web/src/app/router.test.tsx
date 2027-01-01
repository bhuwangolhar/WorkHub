import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  failure,
  fakeApi,
  json,
  ORG_ID,
  organization,
  session,
  signedIn,
  signedOut,
} from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const type = (label: string, value: string) => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};
const click = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
};
const heading = (name: string) => screen.findByRole('heading', { name });

describe('routing', () => {
  it('redirects a signed-out visitor from the app to sign-in', async () => {
    fakeApi(signedOut);
    const { router } = renderApp('/app');
    expect(await heading('Sign in')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('opens the first organization of a signed-in user', async () => {
    fakeApi(signedIn());
    const { router } = renderApp('/app');
    expect(await heading('Dashboard')).toBeTruthy();
    expect(router.state.location.pathname).toBe(`/app/${ORG_ID}`);
  });

  it('sends a signed-in visitor away from the sign-in page', async () => {
    fakeApi(signedIn());
    renderApp('/login');
    expect(await heading('Dashboard')).toBeTruthy();
  });

  it('shows a not-found page for unknown paths', async () => {
    fakeApi(signedOut);
    renderApp('/nope');
    expect(await heading('Page not found')).toBeTruthy();
  });
});

describe('sign-in', () => {
  it('validates before calling the server', async () => {
    const calls = fakeApi(signedOut);
    renderApp('/login');
    await heading('Sign in');

    click('Sign in');

    expect(await screen.findByText('Enter a valid email address')).toBeTruthy();
    expect(calls.filter((call) => call.key.endsWith('/login'))).toHaveLength(0);
  });

  it('shows the server message for wrong credentials', async () => {
    fakeApi({
      ...signedOut,
      'POST /api/v1/auth/login': () =>
        failure(401, 'INVALID_CREDENTIALS', 'Invalid email or password'),
    });
    renderApp('/login');
    await heading('Sign in');

    type('Email', 'owner@acme.example');
    type('Password', 'wrong');
    click('Sign in');

    expect((await screen.findByRole('alert')).textContent).toBe('Invalid email or password');
  });

  it('returns to the page the visitor asked for', async () => {
    fakeApi({
      ...signedIn(),
      ...signedOut,
      'POST /api/v1/auth/login': () => json(200, session),
    });
    const { router } = renderApp(`/app/${ORG_ID}/settings`);
    await heading('Sign in');

    type('Email', 'owner@acme.example');
    type('Password', 'workhub-demo-2026');
    click('Sign in');

    expect(await heading('Settings')).toBeTruthy();
    expect(router.state.location.pathname).toBe(`/app/${ORG_ID}/settings`);
  });

  it('puts a taken email next to the email field', async () => {
    fakeApi({
      ...signedOut,
      'POST /api/v1/auth/register-org': () =>
        failure(409, 'EMAIL_TAKEN', 'An account with this email already exists'),
    });
    renderApp('/register');
    await heading('Create an organization');

    type('Organization name', 'Acme');
    type('Your name', 'Asha');
    type('Email', 'asha@example.com');
    type('Password', 'long enough password');
    click('Create organization');

    expect(await screen.findByText('An account with this email already exists')).toBeTruthy();
    expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBe('true');
  });
});

describe('app shell', () => {
  it('shows only the navigation the role allows', async () => {
    fakeApi(signedIn(['leave:apply']));
    renderApp(`/app/${ORG_ID}`);
    await heading('Dashboard');
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull();
  });

  it('refuses the settings screen without the permission', async () => {
    fakeApi(signedIn(['leave:apply']));
    renderApp(`/app/${ORG_ID}/settings`);
    expect(await screen.findByText(/don’t have permission/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
  });

  it('saves settings', async () => {
    const calls = fakeApi({
      ...signedIn(),
      [`PATCH /api/v1/orgs/${ORG_ID}`]: () => json(200, organization()),
    });
    renderApp(`/app/${ORG_ID}/settings`);
    await heading('Settings');

    type('Organization name', 'Acme Ltd');
    fireEvent.click(screen.getByLabelText('Saturday'));
    click('Save changes');

    await waitFor(() => {
      expect(calls.find((call) => call.key.startsWith('PATCH'))?.body).toEqual({
        name: 'Acme Ltd',
        timezone: 'Asia/Kolkata',
        workingDays: [1, 2, 3, 4, 5, 6],
      });
    });
  });

  it('shows an organization the user is not in as not found', async () => {
    fakeApi(signedIn());
    renderApp('/app/3f0c1c6e-1111-4a2b-9c3d-0000000000ff');
    expect((await screen.findByRole('alert')).textContent).toBe('Route not found');
  });

  it('signs out and drops cached data', async () => {
    fakeApi({ ...signedIn(), 'POST /api/v1/auth/logout': () => json(204) });
    const { router, queryClient } = renderApp(`/app/${ORG_ID}`);
    await heading('Dashboard');

    click('Sign out');

    expect(await heading('Sign in')).toBeTruthy();
    expect(queryClient.getQueryData(['organizations', ORG_ID])).toBeUndefined();
    // The next person to sign in must not be sent to this organization.
    expect(router.state.location.state).toBeNull();
  });
});
