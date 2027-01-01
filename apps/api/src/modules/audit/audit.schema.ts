import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  foreignKey,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt } from '../../db/column-types';
import { organizations } from '../organizations/organization.schema';
import { users } from '../users/user.schema';

/**
 * Append-only: the app role may only insert and read. There is deliberately no foreign key to the
 * member or the entity, because removing them must not rewrite history.
 */
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: bigint({ mode: 'number' }).generatedAlwaysAsIdentity(),
    orgId: uuid().notNull(),
    // Both null means the system did it.
    actorMemberId: uuid(),
    actorUserId: uuid(),
    action: text().notNull(),
    entityType: text().notNull(),
    entityId: uuid(),
    metadata: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    ip: text(),
    userAgent: text(),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ name: 'pk_audit_logs', columns: [table.id] }),
    foreignKey({
      name: 'fk_audit_logs_org_id',
      columns: [table.orgId],
      foreignColumns: [organizations.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'fk_audit_logs_actor_user_id',
      columns: [table.actorUserId],
      foreignColumns: [users.id],
    }),
    index('idx_audit_logs_org_id_created_at').on(
      table.orgId,
      table.createdAt.desc(),
      table.id.desc(),
    ),
    index('idx_audit_logs_org_id_actor_member_id').on(table.orgId, table.actorMemberId),
    index('idx_audit_logs_actor_user_id').on(table.actorUserId),
    check('ck_audit_logs_action_format', sql`${table.action} ~ '^[a-z]+\\.[a-z_]+$'`),
  ],
);
