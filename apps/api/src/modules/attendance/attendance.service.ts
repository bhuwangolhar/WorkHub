import {
  hasPermission,
  type AttendanceListResponse,
  type AttendanceRecord,
  type AttendanceReportQuery,
  type AttendanceReportResponse,
  type CorrectAttendanceRequest,
  type ListAttendanceQuery,
  type TodayAttendanceResponse,
} from '@workhub/shared';
import { ForbiddenError, NotFoundError } from '../../common/errors/app-error';
import type { DbExecutor } from '../../common/unit-of-work';
import { audit, type AuditActor } from '../audit';
import { createMemberRepository } from '../members';
import { createOrganizationRepository } from '../organizations';
import { createProfileRepository } from '../profiles';
import { toRecord, toRecords } from './attendance.dto';
import { alreadyCheckedIn, alreadyComplete, invalidTimes, notCheckedIn } from './attendance.errors';
import { createAttendanceRepository } from './attendance.repository';
import { membersInScope, type Viewer } from './attendance.scope';

const MAX_SESSION_MS = 24 * 60 * 60 * 1000;

async function timeZoneOf(db: DbExecutor, orgId: string): Promise<string> {
  const organization = await createOrganizationRepository(db).findById(orgId);
  if (!organization) throw new NotFoundError('Organization not found');
  return organization.timezone;
}

export async function today(db: DbExecutor, viewer: Viewer): Promise<TodayAttendanceResponse> {
  const repository = createAttendanceRepository(db);
  const workDate = await repository.dateIn(await timeZoneOf(db, viewer.orgId));
  const row =
    (await repository.findOpen(viewer.orgId, viewer.memberId)) ??
    (await repository.findByDate(viewer.orgId, viewer.memberId, workDate));
  return { workDate, record: row ? await toRecord(db, viewer.orgId, row) : null };
}

/** The time and the date both come from the database: the client sends nothing. */
export async function checkIn(db: DbExecutor, viewer: Viewer): Promise<AttendanceRecord> {
  const { orgId, memberId } = viewer;
  const repository = createAttendanceRepository(db);
  const workDate = await repository.dateIn(await timeZoneOf(db, orgId));

  const row = await repository.checkIn(orgId, memberId, workDate);
  if (row) return toRecord(db, orgId, row);
  const open = await repository.findOpen(orgId, memberId);
  throw open ? alreadyCheckedIn(open.workDate) : alreadyComplete();
}

export async function checkOut(db: DbExecutor, viewer: Viewer): Promise<AttendanceRecord> {
  const row = await createAttendanceRepository(db).checkOut(viewer.orgId, viewer.memberId);
  if (!row) throw notCheckedIn();
  return toRecord(db, viewer.orgId, row);
}

export async function listAttendance(
  db: DbExecutor,
  viewer: Viewer,
  query: ListAttendanceQuery,
): Promise<AttendanceListResponse> {
  const memberIds = await membersInScope(db, viewer, query.scope, query.memberId);
  const { rows, total } = await createAttendanceRepository(db).search(
    viewer.orgId,
    { memberIds, from: query.from, to: query.to },
    query,
  );
  return {
    items: await toRecords(db, viewer.orgId, rows),
    page: query.page,
    pageSize: query.pageSize,
    total,
  };
}

export async function monthlyReport(
  db: DbExecutor,
  viewer: Viewer,
  query: AttendanceReportQuery,
): Promise<AttendanceReportResponse> {
  const memberIds = await membersInScope(db, viewer, query.scope, query.memberId);
  const rows = await createAttendanceRepository(db).summarize(viewer.orgId, memberIds, query.month);
  const names = await createMemberRepository(db).findNames(
    viewer.orgId,
    rows.map((row) => row.memberId),
  );
  const items = rows
    .map((row) => ({ ...row, memberName: names.get(row.memberId) ?? 'Unknown' }))
    .sort((a, b) => a.memberName.localeCompare(b.memberName));
  return { month: query.month, items };
}

/** Without attendance:read_all, a correction reaches only your own and your reports' records. */
async function mayCorrect(db: DbExecutor, actor: Viewer, memberId: string): Promise<boolean> {
  if (memberId === actor.memberId) return true;
  if (hasPermission(actor.permissions, 'attendance:read_all')) return true;
  const reports = await createProfileRepository(db).listDirectReportIds(
    actor.orgId,
    actor.memberId,
  );
  return reports.includes(memberId);
}

export async function correctAttendance(
  db: DbExecutor,
  actor: Viewer & AuditActor,
  recordId: string,
  input: CorrectAttendanceRequest,
): Promise<AttendanceRecord> {
  const repository = createAttendanceRepository(db);
  // Locked, so two corrections can't each validate against times the other is replacing.
  const current = await repository.lockById(actor.orgId, recordId);
  if (!current) throw new NotFoundError('Attendance record not found');
  if (!(await mayCorrect(db, actor, current.memberId))) throw new ForbiddenError();

  const checkInAt = input.checkInAt ? new Date(input.checkInAt) : current.checkInAt;
  const checkOutAt = input.checkOutAt ? new Date(input.checkOutAt) : current.checkOutAt;
  const now = await repository.now();
  if (checkInAt > now || (checkOutAt && checkOutAt > now)) {
    throw invalidTimes('Times cannot be in the future');
  }
  if (checkOutAt && checkOutAt <= checkInAt) {
    throw invalidTimes('Check-out must be after check-in');
  }
  if (checkOutAt && checkOutAt.getTime() - checkInAt.getTime() > MAX_SESSION_MS) {
    throw invalidTimes('A session cannot be longer than 24 hours');
  }
  const day = await repository.dateIn(await timeZoneOf(db, actor.orgId), checkInAt);
  if (day !== current.workDate) {
    throw invalidTimes(`Check-in must stay on ${current.workDate}`);
  }

  const row = await repository.correct(actor.orgId, recordId, {
    checkInAt,
    checkOutAt,
    note: input.reason,
  });
  if (!row) throw new NotFoundError('Attendance record not found');

  // The reason is free text, so it stays on the record. The log keeps the times it replaced.
  await audit.record(db, actor, {
    action: 'attendance.corrected',
    entityType: 'attendance',
    entityId: recordId,
    metadata: {
      memberId: current.memberId,
      previousCheckInAt: current.checkInAt.toISOString(),
      previousCheckOutAt: current.checkOutAt?.toISOString() ?? 'open',
      checkInAt: row.checkInAt.toISOString(),
      checkOutAt: row.checkOutAt?.toISOString() ?? 'open',
    },
  });
  return toRecord(db, actor.orgId, row);
}
