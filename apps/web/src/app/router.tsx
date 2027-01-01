import type { RouteObject } from 'react-router';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { RegisterPage } from '@/features/auth/pages/RegisterPage';
import { AttendancePage } from '@/features/attendance/pages/AttendancePage';
import { AuditLogPage } from '@/features/audit/pages/AuditLogPage';
import { DashboardPage } from '@/features/dashboard/pages/DashboardPage';
import { DepartmentsPage } from '@/features/departments/pages/DepartmentsPage';
import { DirectoryPage } from '@/features/directory/pages/DirectoryPage';
import { ProfilePage } from '@/features/directory/pages/ProfilePage';
import { StatusPage } from '@/features/health/pages/StatusPage';
import { AcceptInvitationPage } from '@/features/invitations/pages/AcceptInvitationPage';
import { LeavePage } from '@/features/leave/pages/LeavePage';
import { MembersPage } from '@/features/members/pages/MembersPage';
import { RolesPage } from '@/features/roles/pages/RolesPage';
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
      // Open to visitors and signed-in users alike.
      { path: 'accept-invite', element: <AcceptInvitationPage /> },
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
          { path: 'attendance', element: <AttendancePage /> },
          { path: 'leave', element: <LeavePage /> },
          { path: 'members', element: <MembersPage /> },
          { path: 'directory', element: <DirectoryPage /> },
          { path: 'directory/:memberId', element: <ProfilePage /> },
          { path: 'departments', element: <DepartmentsPage /> },
          { path: 'roles', element: <RolesPage /> },
          { path: 'audit', element: <AuditLogPage /> },
          { path: 'settings', element: <SettingsPage /> },
        ],
      },
    ],
  },
];
