import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, id, timestamptz } from '../../db/column-types';
import { users } from '../users/user.schema';

/** Global table. Only the SHA-256 of each token is stored. */
export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: id(),
    userId: uuid().notNull(),
    // Every token descended from one login shares a family.
    familyId: uuid().notNull(),
    tokenHash: text().notNull(),
    expiresAt: timestamptz().notNull(),
    revokedAt: timestamptz(),
    replacedById: uuid(),
    userAgent: text(),
    ip: text(),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ name: 'pk_refresh_tokens', columns: [table.id] }),
    unique('uq_refresh_tokens_token_hash').on(table.tokenHash),
    foreignKey({
      name: 'fk_refresh_tokens_user_id',
      columns: [table.userId],
      foreignColumns: [users.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'fk_refresh_tokens_replaced_by_id',
      columns: [table.replacedById],
      foreignColumns: [table.id],
    }).onDelete('set null'),
    index('idx_refresh_tokens_user_id').on(table.userId),
    index('idx_refresh_tokens_family_id').on(table.familyId),
    index('idx_refresh_tokens_replaced_by_id').on(table.replacedById),
    check('ck_refresh_tokens_token_hash_format', sql`${table.tokenHash} ~ '^[0-9a-f]{64}$'`),
    check('ck_refresh_tokens_expires_after_creation', sql`${table.expiresAt} > ${table.createdAt}`),
  ],
);
