import { sql } from 'drizzle-orm';
import {
  check,
  date,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, id, timestamptz, updatedAt } from '../../db/column-types';
import { orgMembers } from '../members/member.schema';
import { organizations } from '../organizations/organization.schema';

export const attendanceRecords = pgTable(
  'attendance_records',
  {
    id: id(),
    orgId: uuid().notNull(),
    memberId: uuid().notNull(),
    workDate: date({ mode: 'string' }).notNull(),
    checkInAt: timestamptz().notNull(),
    checkOutAt: timestamptz(),
    source: text({ enum: ['web', 'admin_correction'] })
      .notNull()
      .default('web'),
    note: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    primaryKey({ name: 'pk_attendance_records', columns: [table.id] }),
    foreignKey({
      name: 'fk_attendance_records_org_id',
      columns: [table.orgId],
      foreignColumns: [organizations.id],
    }).onDelete('cascade'),
    // No cascade: attendance is a work record, so a member who has any is deactivated instead.
    foreignKey({
      name: 'fk_attendance_records_org_id_member_id',
      columns: [table.orgId, table.memberId],
      foreignColumns: [orgMembers.orgId, orgMembers.id],
    }),
    unique('uq_attendance_records_org_id_id').on(table.orgId, table.id),
    unique('uq_attendance_records_org_id_member_id_work_date').on(
      table.orgId,
      table.memberId,
      table.workDate,
    ),
    // At most one open session per member.
    uniqueIndex('uq_attendance_records_org_id_member_id_open')
      .on(table.orgId, table.memberId)
      .where(sql`${table.checkOutAt} is null`),
    index('idx_attendance_records_org_id_work_date').on(table.orgId, table.workDate),
    check(
      'ck_attendance_records_check_out_after_check_in',
      sql`${table.checkOutAt} is null or ${table.checkOutAt} > ${table.checkInAt}`,
    ),
    check('ck_attendance_records_source', sql`${table.source} in ('web', 'admin_correction')`),
  ],
);
