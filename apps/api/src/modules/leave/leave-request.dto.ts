import type { LeaveRequest, LeaveRequestDetail } from '@workhub/shared';
import type { DbExecutor } from '../../common/unit-of-work';
import { createMemberRepository } from '../members';
import { createUserRepository } from '../users';
import { canCancel, canDecide, type Access } from './leave-request.access';
import { createLeaveRequestRepository, type LeaveRequestRow } from './leave-request.repository';
import { createLeaveRepository } from './leave.repository';

export async function toRequests(
  db: DbExecutor,
  access: Access,
  rows: LeaveRequestRow[],
): Promise<LeaveRequest[]> {
  const { orgId } = access.viewer;
  const names = await createMemberRepository(db).findNames(orgId, [
    ...new Set(
      rows.flatMap((row) =>
        row.decidedByMemberId ? [row.memberId, row.decidedByMemberId] : [row.memberId],
      ),
    ),
  ]);
  const types = new Map(
    (await createLeaveRepository(db).listTypes(orgId)).map((type) => [type.id, type.name]),
  );
  return rows.map((row) => ({
    id: row.id,
    memberId: row.memberId,
    memberName: names.get(row.memberId) ?? 'Unknown',
    leaveTypeId: row.leaveTypeId,
    leaveTypeName: types.get(row.leaveTypeId) ?? 'Unknown',
    startDate: row.startDate,
    endDate: row.endDate,
    days: row.days,
    reason: row.reason,
    status: row.status,
    decidedByName: row.decidedByMemberId ? (names.get(row.decidedByMemberId) ?? null) : null,
    decidedAt: row.decidedAt?.toISOString() ?? null,
    decisionNote: row.decisionNote,
    createdAt: row.createdAt.toISOString(),
    canDecide: canDecide(access, row),
    canCancel: canCancel(access, row),
  }));
}

export async function toRequest(db: DbExecutor, access: Access, row: LeaveRequestRow) {
  const [request] = await toRequests(db, access, [row]);
  if (!request) throw new Error('No request to convert');
  return request;
}

export async function toDetail(
  db: DbExecutor,
  access: Access,
  row: LeaveRequestRow,
): Promise<LeaveRequestDetail> {
  const events = await createLeaveRequestRepository(db).listEvents(row.orgId, row.id);
  // By user, so people who have since been removed still have a name.
  const actors = await createUserRepository(db).findNamesByIds(
    events.map((event) => event.actorUserId),
  );
  return {
    ...(await toRequest(db, access, row)),
    history: events.map((event) => ({
      status: event.status,
      actorName: actors.get(event.actorUserId) ?? 'Unknown',
      note: event.note,
      createdAt: event.createdAt.toISOString(),
    })),
  };
}
