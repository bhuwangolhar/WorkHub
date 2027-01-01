import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  pgTable,
  pgView,
  primaryKey,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { citext, createdAt, id, timestamptz, updatedAt } from '../../db/column-types';
import { organizations } from '../organizations/organization.schema';
import { roles } from '../roles/role.schema';
import { users } from '../users/user.schema';

export const orgMembers = pgTable(
  'org_members',
  {
    id: id(),
    orgId: uuid().notNull(),
    userId: uuid().notNull(),
    roleId: uuid().notNull(),
    status: text({ enum: ['active', 'deactivated'] })
      .notNull()
      .default('active'),
    joinedAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    primaryKey({ name: 'pk_org_members', columns: [table.id] }),
    foreignKey({
      name: 'fk_org_members_org_id',
      columns: [table.orgId],
      foreignColumns: [organizations.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'fk_org_members_user_id',
      columns: [table.userId],
      foreignColumns: [users.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'fk_org_members_org_id_role_id',
      columns: [table.orgId, table.roleId],
      foreignColumns: [roles.orgId, roles.id],
    }),
    unique('uq_org_members_org_id_user_id').on(table.orgId, table.userId),
    unique('uq_org_members_org_id_id').on(table.orgId, table.id),
    index('idx_org_members_user_id').on(table.userId),
    index('idx_org_members_org_id_role_id').on(table.orgId, table.roleId),
    check('ck_org_members_status', sql`${table.status} in ('active', 'deactivated')`),
  ],
);

/** A read model for lists. The view is created by hand in the migration, hence existing(). */
export const memberDirectory = pgView('member_directory', {
  id: uuid('id').notNull(),
  orgId: uuid('org_id').notNull(),
  userId: uuid('user_id').notNull(),
  fullName: text('full_name').notNull(),
  email: citext('email').notNull(),
  roleName: text('role_name').notNull(),
  status: text('status', { enum: ['active', 'deactivated'] }).notNull(),
  joinedAt: timestamptz('joined_at').notNull(),
  jobTitle: text('job_title'),
  departmentId: uuid('department_id'),
  departmentName: text('department_name'),
  managerMemberId: uuid('manager_member_id'),
  managerName: text('manager_name'),
}).existing();
