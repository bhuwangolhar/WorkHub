import { hasPermission, type Permission } from '@workhub/shared';
import type { DbExecutor } from '../../common/unit-of-work';
import { createProfileRepository } from '../profiles';
import type { LeaveRequestRow } from './leave-request.repository';

export interface LeaveViewer {
  orgId: string;
  memberId: string;
  userId: string;
  role: string;
  permissions: ReadonlySet<Permission>;
}

/** The facts the rules need, read once per request handled. */
export interface Access {
  viewer: LeaveViewer;
  reports: ReadonlySet<string>;
  today: string;
}

export async function loadAccess(
  db: DbExecutor,
  viewer: LeaveViewer,
  today: string,
): Promise<Access> {
  const reports = await createProfileRepository(db).listDirectReportIds(
    viewer.orgId,
    viewer.memberId,
  );
  return { viewer, reports: new Set(reports), today };
}

const can = (access: Access, permission: Permission) =>
  hasPermission(access.viewer.permissions, permission);

/** Has approval authority over the person who asked. */
function approves(access: Access, memberId: string): boolean {
  if (can(access, 'leave:approve_all')) return true;
  return can(access, 'leave:approve_team') && access.reports.has(memberId);
}

export function canSee(access: Access, row: LeaveRequestRow): boolean {
  return row.memberId === access.viewer.memberId || approves(access, row.memberId);
}

/** Nobody decides their own request, except an owner, who has nobody above them. */
export function canDecide(access: Access, row: LeaveRequestRow): boolean {
  if (row.status !== 'pending') return false;
  if (row.memberId === access.viewer.memberId && access.viewer.role !== 'owner') return false;
  return approves(access, row.memberId);
}

/**
 * You may withdraw your own pending request, or approved leave that hasn't started. Cancelling
 * someone else's approved leave needs leave:approve_all.
 */
export function canCancel(access: Access, row: LeaveRequestRow): boolean {
  const own = row.memberId === access.viewer.memberId;
  if (row.status === 'pending') return own;
  if (row.status !== 'approved') return false;
  return own ? row.startDate > access.today : can(access, 'leave:approve_all');
}
