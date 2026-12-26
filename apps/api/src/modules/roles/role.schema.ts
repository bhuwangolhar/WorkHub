import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, id, updatedAt } from '../../db/column-types';
import { organizations } from '../organizations/organization.schema';

export const roles = pgTable(
  'roles',
  {
    id: id(),
    orgId: uuid().notNull(),
    name: text().notNull(),
    isSystem: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    primaryKey({ name: 'pk_roles', columns: [table.id] }),
    foreignKey({
      name: 'fk_roles_org_id',
      columns: [table.orgId],
      foreignColumns: [organizations.id],
    }).onDelete('cascade'),
    unique('uq_roles_org_id_name').on(table.orgId, table.name),
    // Target for composite foreign keys, so a child can't point at another tenant's role.
    unique('uq_roles_org_id_id').on(table.orgId, table.id),
    check('ck_roles_name_not_blank', sql`length(trim(${table.name})) > 0`),
  ],
);

export const rolePermissions = pgTable(
  'role_permissions',
  {
    orgId: uuid().notNull(),
    roleId: uuid().notNull(),
    permission: text().notNull(),
  },
  (table) => [
    primaryKey({ name: 'pk_role_permissions', columns: [table.roleId, table.permission] }),
    foreignKey({
      name: 'fk_role_permissions_org_id_role_id',
      columns: [table.orgId, table.roleId],
      foreignColumns: [roles.orgId, roles.id],
    }).onDelete('cascade'),
    index('idx_role_permissions_org_id_role_id').on(table.orgId, table.roleId),
    check('ck_role_permissions_permission_format', sql`${table.permission} ~ '^[a-z]+:[a-z_]+$'`),
  ],
);
