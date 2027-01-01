import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  numeric,
  pgTable,
  primaryKey,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { citext, createdAt, id, updatedAt } from '../../db/column-types';
import { orgMembers } from '../members/member.schema';
import { organizations } from '../organizations/organization.schema';

/** Exact decimals, so half days never drift the way floating point would. */
const days = () => numeric({ precision: 5, scale: 2, mode: 'number' }).notNull();

export const leaveTypes = pgTable(
  'leave_types',
  {
    id: id(),
    orgId: uuid().notNull(),
    name: citext().notNull(),
    annualQuotaDays: days(),
    isPaid: boolean().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    primaryKey({ name: 'pk_leave_types', columns: [table.id] }),
    foreignKey({
      name: 'fk_leave_types_org_id',
      columns: [table.orgId],
      foreignColumns: [organizations.id],
    }).onDelete('cascade'),
    unique('uq_leave_types_org_id_id').on(table.orgId, table.id),
    unique('uq_leave_types_org_id_name').on(table.orgId, table.name),
    check('ck_leave_types_name_not_blank', sql`length(trim(${table.name})) > 0`),
    check('ck_leave_types_quota', sql`${table.annualQuotaDays} between 0 and 366`),
  ],
);

export const leaveBalances = pgTable(
  'leave_balances',
  {
    id: id(),
    orgId: uuid().notNull(),
    memberId: uuid().notNull(),
    leaveTypeId: uuid().notNull(),
    year: integer().notNull(),
    allocatedDays: days(),
    usedDays: days().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    primaryKey({ name: 'pk_leave_balances', columns: [table.id] }),
    foreignKey({
      name: 'fk_leave_balances_org_id',
      columns: [table.orgId],
      foreignColumns: [organizations.id],
    }).onDelete('cascade'),
    // A balance is derived from the quota, so it goes with the member.
    foreignKey({
      name: 'fk_leave_balances_org_id_member_id',
      columns: [table.orgId, table.memberId],
      foreignColumns: [orgMembers.orgId, orgMembers.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'fk_leave_balances_org_id_leave_type_id',
      columns: [table.orgId, table.leaveTypeId],
      foreignColumns: [leaveTypes.orgId, leaveTypes.id],
    }),
    unique('uq_leave_balances_org_id_id').on(table.orgId, table.id),
    unique('uq_leave_balances_org_id_member_id_leave_type_id_year').on(
      table.orgId,
      table.memberId,
      table.leaveTypeId,
      table.year,
    ),
    index('idx_leave_balances_org_id_leave_type_id').on(table.orgId, table.leaveTypeId),
    check('ck_leave_balances_used_not_negative', sql`${table.usedDays} >= 0`),
    check('ck_leave_balances_allocated_not_negative', sql`${table.allocatedDays} >= 0`),
  ],
);

export const holidays = pgTable(
  'holidays',
  {
    id: id(),
    orgId: uuid().notNull(),
    holidayDate: date({ mode: 'string' }).notNull(),
    name: text().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    primaryKey({ name: 'pk_holidays', columns: [table.id] }),
    foreignKey({
      name: 'fk_holidays_org_id',
      columns: [table.orgId],
      foreignColumns: [organizations.id],
    }).onDelete('cascade'),
    unique('uq_holidays_org_id_id').on(table.orgId, table.id),
    unique('uq_holidays_org_id_holiday_date').on(table.orgId, table.holidayDate),
    check('ck_holidays_name_not_blank', sql`length(trim(${table.name})) > 0`),
  ],
);
