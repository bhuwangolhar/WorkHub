import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { AppProviders } from './app/AppProviders';
import { createQueryClient } from './app/query-client';
import { routes } from './app/router';
import { createSessionStore } from './features/auth/session-store';
import { api } from './lib/api';
import './index.css';

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element');

const router = createBrowserRouter(routes);
const queryClient = createQueryClient();
const sessionStore = createSessionStore(api);
// Outside React, so that StrictMode can't run it twice.
void sessionStore.restore();

createRoot(container).render(
  <StrictMode>
    <AppProviders sessionStore={sessionStore} queryClient={queryClient}>
      <RouterProvider router={router} />
    </AppProviders>
  </StrictMode>,
);
