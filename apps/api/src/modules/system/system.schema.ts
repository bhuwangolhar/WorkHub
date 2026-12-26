import { sql } from 'drizzle-orm';
import { check, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';

export const appMetadata = pgTable(
  'app_metadata',
  {
    key: text().notNull(),
    value: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ name: 'pk_app_metadata', columns: [table.key] }),
    check('ck_app_metadata_key_not_blank', sql`length(trim(${table.key})) > 0`),
  ],
);
