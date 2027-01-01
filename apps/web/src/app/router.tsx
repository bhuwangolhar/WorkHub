import type { RouteObject } from 'react-router';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { RegisterPage } from '@/features/auth/pages/RegisterPage';
import { DashboardPage } from '@/features/dashboard/pages/DashboardPage';
import { StatusPage } from '@/features/health/pages/StatusPage';
import { SettingsPage } from '@/features/organizations/pages/SettingsPage';
import { AppShell } from './layouts/AppShell';
import { OrgRedirect } from './layouts/OrgRedirect';
import { PublicLayout } from './layouts/PublicLayout';
import { RequireAnonymous } from './layouts/RequireAnonymous';
import { RequireSession } from './layouts/RequireSession';
import { NotFoundPage } from './NotFoundPage';
import { RouteErrorPage } from './RouteErrorPage';

export const routes: RouteObject[] = [
  {
    element: <PublicLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <StatusPage /> },
      {
        element: <RequireAnonymous />,
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'register', element: <RegisterPage /> },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  {
    path: 'app',
    element: <RequireSession />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <OrgRedirect /> },
      {
        path: ':orgId',
        element: <AppShell />,
        children: [
          { index: true, element: <DashboardPage /> },
          { path: 'settings', element: <SettingsPage /> },
        ],
      },
    ],
  },
];
