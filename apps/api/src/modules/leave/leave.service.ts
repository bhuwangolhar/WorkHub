import {
  ERROR_CODES,
  hasPermission,
  type CreateHolidayRequest,
  type CreateLeaveTypeRequest,
  type ErrorCode,
  type Holiday,
  type HolidayListResponse,
  type LeaveBalanceListResponse,
  type LeaveType,
  type Permission,
  type UpdateLeaveTypeRequest,
} from '@workhub/shared';
import { AppError, ForbiddenError, NotFoundError } from '../../common/errors/app-error';
import type { DbExecutor } from '../../common/unit-of-work';
import { audit, type AuditActor } from '../audit';
import { createMemberRepository } from '../members';
import { createOrganizationRepository } from '../organizations';
import { createProfileRepository } from '../profiles';
import { createLeaveRepository } from './leave.repository';

interface Viewer {
  orgId: string;
  memberId: string;
  permissions: ReadonlySet<Permission>;
}

const conflict = (code: ErrorCode, message: string) =>
  new AppError({ statusCode: 409, code, message });
const typeTaken = () =>
  conflict(ERROR_CODES.LEAVE_TYPE_EXISTS, 'A leave type with this name already exists');

type TypeRow = NonNullable<
  Awaited<ReturnType<ReturnType<typeof createLeaveRepository>['findType']>>
>;

const toType = (row: TypeRow): LeaveType => ({
  id: row.id,
  name: row.name,
  annualQuotaDays: row.annualQuotaDays,
  isPaid: row.isPaid,
});

async function currentYear(db: DbExecutor, orgId: string): Promise<number> {
  const organization = await createOrganizationRepository(db).findById(orgId);
  if (!organization) throw new NotFoundError('Organization not found');
  return createLeaveRepository(db).currentYear(organization.timezone);
}

async function allocateToActiveMembers(db: DbExecutor, orgId: string, year: number) {
  const memberIds = await createMemberRepository(db).listActiveIds(orgId);
  return createLeaveRepository(db).allocate(orgId, memberIds, year);
}

/** For someone who has just joined. */
export async function allocateForMember(db: DbExecutor, orgId: string, memberId: string) {
  await createLeaveRepository(db).allocate(orgId, [memberId], await currentYear(db, orgId));
}

export async function listLeaveTypes(db: DbExecutor, orgId: string) {
  return { items: (await createLeaveRepository(db).listTypes(orgId)).map(toType) };
}

export async function createLeaveType(
  db: DbExecutor,
  actor: AuditActor,
  input: CreateLeaveTypeRequest,
): Promise<LeaveType> {
  const { orgId } = actor;
  const row = await createLeaveRepository(db).createType({ orgId, ...input });
  if (!row) throw typeTaken();
  await allocateToActiveMembers(db, orgId, await currentYear(db, orgId));
  await audit.record(db, actor, {
    action: 'leave.type_created',
    entityType: 'leave_type',
    entityId: row.id,
  });
  return toType(row);
}

/** A new quota applies to balances allocated from now on; existing ones keep theirs. */
export async function updateLeaveType(
  db: DbExecutor,
  actor: AuditActor,
  id: string,
  input: UpdateLeaveTypeRequest,
): Promise<LeaveType> {
  const repository = createLeaveRepository(db);
  if (input.name !== undefined) {
    const other = await repository.findTypeByName(actor.orgId, input.name);
    if (other && other.id !== id) throw typeTaken();
  }
  const changes: Parameters<typeof repository.updateType>[2] = {};
  if (input.name !== undefined) changes.name = input.name;
  if (input.annualQuotaDays !== undefined) changes.annualQuotaDays = input.annualQuotaDays;
  if (input.isPaid !== undefined) changes.isPaid = input.isPaid;

  const row = await repository.updateType(actor.orgId, id, changes);
  if (!row) throw new NotFoundError('Leave type not found');
  await audit.record(db, actor, {
    action: 'leave.type_updated',
    entityType: 'leave_type',
    entityId: id,
    metadata: { fields: Object.keys(changes) },
  });
  return toType(row);
}

/** Your own, your reports' with leave:approve_team, or anyone's with a wider permission. */
async function mayReadBalances(db: DbExecutor, viewer: Viewer, memberId: string) {
  const can = (permission: Permission) => hasPermission(viewer.permissions, permission);
  if (can('leave:approve_all') || can('leave:configure')) return true;
  if (memberId === viewer.memberId) return can('leave:apply');
  if (!can('leave:approve_team')) return false;
  const reports = await createProfileRepository(db).listDirectReportIds(
    viewer.orgId,
    viewer.memberId,
  );
  return reports.includes(memberId);
}

export async function listBalances(
  db: DbExecutor,
  viewer: Viewer,
  query: { memberId?: string | undefined; year?: number | undefined },
): Promise<LeaveBalanceListResponse> {
  const memberId = query.memberId ?? viewer.memberId;
  if (!(await mayReadBalances(db, viewer, memberId))) throw new ForbiddenError();
  if (!(await createMemberRepository(db).findById(viewer.orgId, memberId))) {
    throw new NotFoundError('Member not found');
  }
  const year = query.year ?? (await currentYear(db, viewer.orgId));
  const repository = createLeaveRepository(db);
  const rows = await repository.listBalances(viewer.orgId, memberId, year);
  const pending = await repository.pendingByType(viewer.orgId, memberId, year);
  return {
    memberId,
    year,
    items: rows.map((row) => ({
      ...row,
      pendingDays: pending.get(row.leaveTypeId) ?? 0,
      remainingDays: row.allocatedDays - row.usedDays,
    })),
  };
}

/** Safe to repeat: only missing balances are created. */
export async function allocateYear(db: DbExecutor, actor: AuditActor, year: number) {
  const created = await allocateToActiveMembers(db, actor.orgId, year);
  if (created > 0) {
    await audit.record(db, actor, {
      action: 'leave.balances_allocated',
      entityType: 'organization',
      entityId: actor.orgId,
      metadata: { year: String(year), created: String(created) },
    });
  }
  return { year, created };
}

export async function listHolidays(
  db: DbExecutor,
  orgId: string,
  requestedYear: number | undefined,
): Promise<HolidayListResponse> {
  const year = requestedYear ?? (await currentYear(db, orgId));
  const rows = await createLeaveRepository(db).listHolidays(
    orgId,
    `${String(year)}-01-01`,
    `${String(year)}-12-31`,
  );
  return {
    year,
    items: rows.map((row) => ({ id: row.id, date: row.holidayDate, name: row.name })),
  };
}

export async function addHoliday(
  db: DbExecutor,
  actor: AuditActor,
  input: CreateHolidayRequest,
): Promise<Holiday> {
  const row = await createLeaveRepository(db).addHoliday({
    orgId: actor.orgId,
    holidayDate: input.date,
    name: input.name,
  });
  if (!row) throw conflict(ERROR_CODES.HOLIDAY_EXISTS, 'That date already has a holiday');
  await audit.record(db, actor, {
    action: 'leave.holiday_added',
    entityType: 'holiday',
    entityId: row.id,
  });
  return { id: row.id, date: row.holidayDate, name: row.name };
}

export async function removeHoliday(db: DbExecutor, actor: AuditActor, id: string) {
  if (!(await createLeaveRepository(db).removeHoliday(actor.orgId, id))) {
    throw new NotFoundError('Holiday not found');
  }
  await audit.record(db, actor, {
    action: 'leave.holiday_removed',
    entityType: 'holiday',
    entityId: id,
  });
}
