import type { Permission } from '@workhub/shared';

// A Record over Permission: adding a permission without a label fails the typecheck.
export const PERMISSION_LABELS: Record<Permission, string> = {
  'members:read': 'View members',
  'members:invite': 'Invite members',
  'members:update_role': 'Change member roles',
  'members:deactivate': 'Deactivate and remove members',
  'roles:manage': 'Manage role permissions',
  'departments:manage': 'Manage departments',
  'profiles:read_all': 'View all profiles',
  'profiles:update_all': 'Edit all profiles',
  'attendance:read_own': 'View own attendance',
  'attendance:read_team': 'View team attendance',
  'attendance:read_all': 'View all attendance',
  'attendance:correct': 'Correct attendance',
  'leave:apply': 'Apply for leave',
  'leave:approve_team': 'Approve team leave',
  'leave:approve_all': 'Approve all leave',
  'leave:configure': 'Configure leave',
  'documents:read': 'View documents',
  'documents:manage': 'Manage documents',
  'audit:read': 'View the audit log',
  'org:update': 'Change organization settings',
  'org:delete': 'Delete the organization',
  'billing:manage': 'Manage plan and billing',
};
