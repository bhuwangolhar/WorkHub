import {
  countWorkingDays,
  hasPermission,
  type CreateLeaveRequest,
  type LeaveRequest,
  type LeaveRequestDetail,
  type LeaveRequestListResponse,
  type LeaveStatus,
  type ListLeaveRequestsQuery,
  type Permission,
} from '@workhub/shared';
import { isExclusionViolation } from '../../common/errors/db-errors';
import { ForbiddenError, NotFoundError } from '../../common/errors/app-error';
import type { ClientInfo } from '../../common/http/client-info';
import type { DbExecutor } from '../../common/unit-of-work';
import { audit } from '../audit';
import { createOrganizationRepository } from '../organizations';
import {
  canCancel,
  canDecide,
  canSee,
  loadAccess,
  type Access,
  type LeaveViewer,
} from './leave-request.access';
import { toDetail, toRequest, toRequests } from './leave-request.dto';
import {
  createLeaveRequestRepository,
  type BalanceKey,
  type LeaveRequestRow,
} from './leave-request.repository';
import {
  insufficientBalance,
  noWorkingDays,
  notPending,
  overlapping,
  spansYears,
  unknownType,
} from './leave.errors';
import { createLeaveRepository } from './leave.repository';

type Actor = LeaveViewer & { client: ClientInfo };

async function organizationOf(db: DbExecutor, orgId: string) {
  const organization = await createOrganizationRepository(db).findById(orgId);
  if (!organization) throw new NotFoundError('Organization not found');
  return organization;
}

async function accessFor(db: DbExecutor, viewer: LeaveViewer): Promise<Access> {
  const { timezone } = await organizationOf(db, viewer.orgId);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(
    await createLeaveRepository(db).now(),
  );
  return loadAccess(db, viewer, today);
}

const balanceKey = (row: LeaveRequestRow): BalanceKey => ({
  orgId: row.orgId,
  memberId: row.memberId,
  leaveTypeId: row.leaveTypeId,
  year: Number(row.startDate.slice(0, 4)),
});

export async function applyForLeave(
  db: DbExecutor,
  viewer: LeaveViewer,
  input: CreateLeaveRequest,
): Promise<LeaveRequest> {
  const { orgId, memberId } = viewer;
  const config = createLeaveRepository(db);
  const repository = createLeaveRequestRepository(db);

  if (!(await config.findType(orgId, input.leaveTypeId))) throw unknownType();
  const year = input.startDate.slice(0, 4);
  if (input.endDate.slice(0, 4) !== year) throw spansYears();

  const organization = await organizationOf(db, orgId);
  const holidays = await config.listHolidays(orgId, input.startDate, input.endDate);
  const days = countWorkingDays(input.startDate, input.endDate, {
    workingDays: organization.workingDays,
    holidays: new Set(holidays.map((holiday) => holiday.holidayDate)),
  });
  if (days === 0) throw noWorkingDays();

  // Locked before counting what is pending, so two applications can't both take the last days.
  const key = { orgId, memberId, leaveTypeId: input.leaveTypeId, year: Number(year) };
  const balance = await repository.lockBalance(key);
  if (!balance) throw insufficientBalance(0);
  const available = balance.allocatedDays - balance.usedDays - (await repository.pendingDays(key));
  if (days > available) throw insufficientBalance(available);

  let row: LeaveRequestRow;
  try {
    row = await repository.create({ orgId, memberId, ...input, days });
  } catch (error) {
    // The database refuses overlaps itself, which also covers two requests arriving together.
    if (isExclusionViolation(error)) throw overlapping();
    throw error;
  }
  await repository.addEvent({
    orgId,
    requestId: row.id,
    status: 'pending',
    actorMemberId: memberId,
    actorUserId: viewer.userId,
  });
  return toRequest(db, await accessFor(db, viewer), row);
}

export async function listRequests(
  db: DbExecutor,
  viewer: LeaveViewer,
  query: ListLeaveRequestsQuery,
): Promise<LeaveRequestListResponse> {
  const required: Record<typeof query.scope, Permission> = {
    mine: 'leave:apply',
    team: 'leave:approve_team',
    all: 'leave:approve_all',
  };
  if (!hasPermission(viewer.permissions, required[query.scope])) throw new ForbiddenError();

  const access = await accessFor(db, viewer);
  const memberIds = {
    mine: [viewer.memberId],
    team: [...access.reports],
    all: undefined,
  }[query.scope];
  const { rows, total } = await createLeaveRequestRepository(db).search(
    viewer.orgId,
    { memberIds, status: query.status, from: query.from, to: query.to },
    query,
  );
  return {
    items: await toRequests(db, access, rows),
    page: query.page,
    pageSize: query.pageSize,
    total,
  };
}

/** A request you may not see is reported as missing, so its existence isn't revealed. */
function visible(access: Access, row: LeaveRequestRow | undefined): LeaveRequestRow {
  if (!row || !canSee(access, row)) throw new NotFoundError('Leave request not found');
  return row;
}

export async function readRequest(
  db: DbExecutor,
  viewer: LeaveViewer,
  id: string,
): Promise<LeaveRequestDetail> {
  const access = await accessFor(db, viewer);
  const row = await createLeaveRequestRepository(db).findById(viewer.orgId, id);
  return toDetail(db, access, visible(access, row));
}

/**
 * Records the outcome: the new status, its history entry and the audit entry, all in the
 * caller's transaction.
 */
async function transition(
  db: DbExecutor,
  actor: Actor,
  row: LeaveRequestRow,
  status: Exclude<LeaveStatus, 'pending'>,
  note: string | undefined,
): Promise<LeaveRequestRow> {
  const repository = createLeaveRequestRepository(db);
  const updated = await repository.update(actor.orgId, row.id, {
    status,
    // A cancellation keeps who approved it; the history says who cancelled.
    ...(status !== 'cancelled' && {
      decidedByMemberId: actor.memberId,
      decidedAt: await createLeaveRepository(db).now(),
      decisionNote: note ?? null,
    }),
  });
  await repository.addEvent({
    orgId: actor.orgId,
    requestId: row.id,
    status,
    actorMemberId: actor.memberId,
    actorUserId: actor.userId,
    note: note ?? null,
  });
  await audit.record(db, actor, {
    action: `leave.request_${status}`,
    entityType: 'leave_request',
    entityId: row.id,
    metadata: { memberId: row.memberId },
  });
  return updated;
}

/** Locks the request, so a second decision on it waits and then sees the first. */
async function lockRequest(db: DbExecutor, access: Access, id: string) {
  const row = await createLeaveRequestRepository(db).lockById(access.viewer.orgId, id);
  return visible(access, row);
}

export async function decideRequest(
  db: DbExecutor,
  actor: Actor,
  id: string,
  decision: 'approved' | 'rejected',
  note: string | undefined,
): Promise<LeaveRequest> {
  const access = await accessFor(db, actor);
  const row = await lockRequest(db, access, id);
  if (row.status !== 'pending') throw notPending(row.status);
  if (!canDecide(access, row)) throw new ForbiddenError('You cannot decide this request');

  if (decision === 'approved') {
    const repository = createLeaveRequestRepository(db);
    const key = balanceKey(row);
    // The lock is what stops two approvals from both spending the same days.
    const balance = await repository.lockBalance(key);
    const available = balance ? balance.allocatedDays - balance.usedDays : 0;
    if (row.days > available) throw insufficientBalance(available);
    await repository.addUsedDays(key, row.days);
  }
  return toRequest(db, access, await transition(db, actor, row, decision, note));
}

export async function cancelRequest(
  db: DbExecutor,
  actor: Actor,
  id: string,
  note: string | undefined,
): Promise<LeaveRequest> {
  const access = await accessFor(db, actor);
  const row = await lockRequest(db, access, id);
  if (row.status !== 'pending' && row.status !== 'approved') throw notPending(row.status);
  if (!canCancel(access, row)) throw new ForbiddenError('You cannot cancel this request');

  if (row.status === 'approved') {
    const repository = createLeaveRequestRepository(db);
    const key = balanceKey(row);
    await repository.lockBalance(key);
    await repository.addUsedDays(key, -row.days);
  }
  return toRequest(db, access, await transition(db, actor, row, 'cancelled', note));
}
