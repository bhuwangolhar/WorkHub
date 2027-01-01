import { sql } from 'drizzle-orm';
import { check, foreignKey, index, pgTable, primaryKey, unique, uuid } from 'drizzle-orm/pg-core';
import { citext, createdAt, id, updatedAt } from '../../db/column-types';
import { orgMembers } from '../members/member.schema';
import { organizations } from '../organizations/organization.schema';

export const departments = pgTable(
  'departments',
  {
    id: id(),
    orgId: uuid().notNull(),
    name: citext().notNull(),
    headMemberId: uuid(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    primaryKey({ name: 'pk_departments', columns: [table.id] }),
    foreignKey({
      name: 'fk_departments_org_id',
      columns: [table.orgId],
      foreignColumns: [organizations.id],
    }).onDelete('cascade'),
    // The migration narrows SET NULL to head_member_id.
    foreignKey({
      name: 'fk_departments_org_id_head_member_id',
      columns: [table.orgId, table.headMemberId],
      foreignColumns: [orgMembers.orgId, orgMembers.id],
    }).onDelete('set null'),
    unique('uq_departments_org_id_id').on(table.orgId, table.id),
    unique('uq_departments_org_id_name').on(table.orgId, table.name),
    index('idx_departments_org_id_head_member_id').on(table.orgId, table.headMemberId),
    check('ck_departments_name_not_blank', sql`length(trim(${table.name})) > 0`),
  ],
);
