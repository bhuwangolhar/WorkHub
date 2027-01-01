import { isPermission, type AuditAction, type AuditEntityType } from '@workhub/shared';
import { PERMISSION_LABELS } from '@/features/roles/permission-labels';

export const ACTION_LABELS: Record<AuditAction, string> = {
  'auth.login': 'Signed in',
  'organization.created': 'Created the organization',
  'organization.updated': 'Changed organization settings',
  'member.role_changed': 'Changed a member’s role',
  'member.deactivated': 'Deactivated a member',
  'member.reactivated': 'Reactivated a member',
  'member.removed': 'Removed a member',
  'invitation.created': 'Invited someone',
  'invitation.revoked': 'Revoked an invitation',
  'invitation.accepted': 'Accepted an invitation',
  'role.permissions_changed': 'Changed role permissions',
  'department.created': 'Created a department',
  'department.updated': 'Changed a department',
  'department.deleted': 'Deleted a department',
  'profile.updated': 'Changed a profile',
  'attendance.corrected': 'Corrected attendance',
  'leave.type_created': 'Added a leave type',
  'leave.type_updated': 'Changed a leave type',
  'leave.holiday_added': 'Added a holiday',
  'leave.holiday_removed': 'Removed a holiday',
  'leave.balances_allocated': 'Allocated leave balances',
  'leave.request_approved': 'Approved leave',
  'leave.request_rejected': 'Rejected leave',
  'leave.request_cancelled': 'Cancelled leave',
};

export const ENTITY_LABELS: Record<AuditEntityType, string> = {
  organization: 'Organization',
  member: 'Member',
  invitation: 'Invitation',
  role: 'Role',
  department: 'Department',
  attendance: 'Attendance',
  leave_type: 'Leave type',
  holiday: 'Holiday',
  leave_request: 'Leave request',
};

/** An action this build doesn't know yet is shown as the server sent it. */
export const actionLabel = (action: string) =>
  (ACTION_LABELS as Record<string, string | undefined>)[action] ?? action;

const readable = (value: unknown) =>
  typeof value === 'string' && isPermission(value) ? PERMISSION_LABELS[value] : String(value);

export function describeMetadata(metadata: Record<string, unknown>): string {
  // jsonb doesn't keep key order, so sort: "from" then reads before "to".
  return Object.entries(metadata)
    .sort(([a], [b]) => a.localeCompare(b))
    .filter(([, value]) => !Array.isArray(value) || value.length > 0)
    .map(([key, value]) => {
      const values = Array.isArray(value) ? value : [value];
      return `${key}: ${values.map(readable).join(', ')}`;
    })
    .join(' · ');
}
