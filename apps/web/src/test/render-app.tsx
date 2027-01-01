import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { AppProviders } from '@/app/AppProviders';
import { createQueryClient } from '@/app/query-client';
import { routes } from '@/app/router';
import { createSessionStore } from '@/features/auth/session-store';
import { api } from '@/lib/api';

/** The whole app at one path, talking to whatever fetch is stubbed with. */
export function renderApp(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const queryClient = createQueryClient();
  // The feature modules use the shared client, so the session must be wired to that one.
  const sessionStore = createSessionStore(api);
  void sessionStore.restore();
  render(
    <AppProviders sessionStore={sessionStore} queryClient={queryClient}>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return { router, queryClient, sessionStore };
}
