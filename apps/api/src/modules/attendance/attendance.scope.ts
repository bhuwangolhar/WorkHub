import { hasPermission, type AttendanceScope, type Permission } from '@workhub/shared';
import { ForbiddenError } from '../../common/errors/app-error';
import type { DbExecutor } from '../../common/unit-of-work';
import { createProfileRepository } from '../profiles';

export interface Viewer {
  orgId: string;
  memberId: string;
  permissions: ReadonlySet<Permission>;
}

const REQUIRED: Record<AttendanceScope, Permission> = {
  mine: 'attendance:read_own',
  team: 'attendance:read_team',
  all: 'attendance:read_all',
};

/**
 * Which members' records the viewer is asking for, after checking they may. Undefined means
 * everyone. A memberId only ever narrows the scope, so it can't be used to reach outside it.
 */
export async function membersInScope(
  db: DbExecutor,
  viewer: Viewer,
  scope: AttendanceScope,
  memberId: string | undefined,
): Promise<string[] | undefined> {
  if (!hasPermission(viewer.permissions, REQUIRED[scope])) throw new ForbiddenError();

  let ids: string[] | undefined;
  if (scope === 'mine') ids = [viewer.memberId];
  if (scope === 'team') {
    ids = await createProfileRepository(db).listDirectReportIds(viewer.orgId, viewer.memberId);
  }
  if (!memberId) return ids;
  return !ids || ids.includes(memberId) ? [memberId] : [];
}
