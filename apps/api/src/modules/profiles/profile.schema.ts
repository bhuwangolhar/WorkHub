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
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, updatedAt } from '../../db/column-types';
import { departments } from '../departments/department.schema';
import { orgMembers } from '../members/member.schema';

export const memberProfiles = pgTable(
  'member_profiles',
  {
    memberId: uuid().notNull(),
    orgId: uuid().notNull(),
    jobTitle: text(),
    departmentId: uuid(),
    managerMemberId: uuid(),
    phone: text(),
    dateOfJoining: date({ mode: 'string' }),
    employmentType: text({ enum: ['full_time', 'part_time', 'contract', 'intern'] }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    primaryKey({ name: 'pk_member_profiles', columns: [table.memberId] }),
    foreignKey({
      name: 'fk_member_profiles_org_id_member_id',
      columns: [table.orgId, table.memberId],
      foreignColumns: [orgMembers.orgId, orgMembers.id],
    }).onDelete('cascade'),
    // The migration narrows both SET NULLs to the one referencing column.
    foreignKey({
      name: 'fk_member_profiles_org_id_department_id',
      columns: [table.orgId, table.departmentId],
      foreignColumns: [departments.orgId, departments.id],
    }).onDelete('set null'),
    foreignKey({
      name: 'fk_member_profiles_org_id_manager_member_id',
      columns: [table.orgId, table.managerMemberId],
      foreignColumns: [orgMembers.orgId, orgMembers.id],
    }).onDelete('set null'),
    unique('uq_member_profiles_org_id_member_id').on(table.orgId, table.memberId),
    index('idx_member_profiles_org_id_department_id').on(table.orgId, table.departmentId),
    index('idx_member_profiles_org_id_manager_member_id').on(table.orgId, table.managerMemberId),
    check('ck_member_profiles_not_own_manager', sql`${table.managerMemberId} <> ${table.memberId}`),
    check(
      'ck_member_profiles_employment_type',
      sql`${table.employmentType} in ('full_time', 'part_time', 'contract', 'intern')`,
    ),
  ],
);
