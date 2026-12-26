import { sql } from 'drizzle-orm';
import { boolean, check, pgTable, primaryKey, text, unique } from 'drizzle-orm/pg-core';
import { citext, createdAt, id, timestamptz, updatedAt } from '../../db/column-types';

/** Global table: one account can belong to many organizations. No org_id, no RLS. */
export const users = pgTable(
  'users',
  {
    id: id(),
    email: citext().notNull(),
    passwordHash: text().notNull(),
    fullName: text().notNull(),
    emailVerifiedAt: timestamptz(),
    isActive: boolean().notNull().default(true),
    lastLoginAt: timestamptz(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    primaryKey({ name: 'pk_users', columns: [table.id] }),
    unique('uq_users_email').on(table.email),
    check('ck_users_email_format', sql`position('@' in ${table.email}) > 1`),
    check('ck_users_full_name_not_blank', sql`length(trim(${table.fullName})) > 0`),
  ],
);
