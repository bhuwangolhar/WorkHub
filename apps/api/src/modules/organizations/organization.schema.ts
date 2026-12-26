import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, id, updatedAt } from '../../db/column-types';
import { users } from '../users/user.schema';

/** Tenant root: each row is one tenant. */
export const organizations = pgTable(
  'organizations',
  {
    id: id(),
    name: text().notNull(),
    slug: text().notNull(),
    plan: text({ enum: ['free', 'pro'] })
      .notNull()
      .default('free'),
    timezone: text().notNull().default('Asia/Kolkata'),
    // ISO weekdays: 1 = Monday ... 7 = Sunday.
    workingDays: smallint()
      .array()
      .notNull()
      .default(sql`'{1,2,3,4,5}'::smallint[]`),
    settings: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    createdByUserId: uuid(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    primaryKey({ name: 'pk_organizations', columns: [table.id] }),
    unique('uq_organizations_slug').on(table.slug),
    foreignKey({
      name: 'fk_organizations_created_by_user_id',
      columns: [table.createdByUserId],
      foreignColumns: [users.id],
    }).onDelete('set null'),
    index('idx_organizations_created_by_user_id').on(table.createdByUserId),
    check('ck_organizations_name_not_blank', sql`length(trim(${table.name})) > 0`),
    check(
      'ck_organizations_slug_format',
      sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(${table.slug}) between 3 and 63`,
    ),
    check('ck_organizations_plan', sql`${table.plan} in ('free', 'pro')`),
    check(
      'ck_organizations_working_days',
      sql`cardinality(${table.workingDays}) between 1 and 7 and ${table.workingDays} <@ '{1,2,3,4,5,6,7}'::smallint[]`,
    ),
  ],
);
