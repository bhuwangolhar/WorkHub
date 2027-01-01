import type { AttendanceRecord } from '@workhub/shared';
import type { DbExecutor } from '../../common/unit-of-work';
import { createMemberRepository } from '../members';
import type { AttendanceRow } from './attendance.repository';

export async function toRecords(
  db: DbExecutor,
  orgId: string,
  rows: AttendanceRow[],
): Promise<AttendanceRecord[]> {
  const names = await createMemberRepository(db).findNames(orgId, [
    ...new Set(rows.map((row) => row.memberId)),
  ]);
  return rows.map((row) => ({
    id: row.id,
    memberId: row.memberId,
    memberName: names.get(row.memberId) ?? 'Unknown',
    workDate: row.workDate,
    checkInAt: row.checkInAt.toISOString(),
    checkOutAt: row.checkOutAt?.toISOString() ?? null,
    minutes: row.checkOutAt
      ? Math.floor((row.checkOutAt.getTime() - row.checkInAt.getTime()) / 60_000)
      : null,
    source: row.source,
    note: row.note,
  }));
}

export async function toRecord(db: DbExecutor, orgId: string, row: AttendanceRow) {
  const [record] = await toRecords(db, orgId, [row]);
  if (!record) throw new Error('No record to convert');
  return record;
}
