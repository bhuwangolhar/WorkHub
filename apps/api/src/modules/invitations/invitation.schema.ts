import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { citext, createdAt, id, timestamptz, updatedAt } from '../../db/column-types';
import { orgMembers } from '../members/member.schema';
import { organizations } from '../organizations/organization.schema';
import { roles } from '../roles/role.schema';

/** Only the SHA-256 of each token is stored. */
export const invitations = pgTable(
  'invitations',
  {
    id: id(),
    orgId: uuid().notNull(),
    email: citext().notNull(),
    roleId: uuid().notNull(),
    tokenHash: text().notNull(),
    invitedByMemberId: uuid(),
    expiresAt: timestamptz().notNull(),
    acceptedAt: timestamptz(),
    revokedAt: timestamptz(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    primaryKey({ name: 'pk_invitations', columns: [table.id] }),
    foreignKey({
      name: 'fk_invitations_org_id',
      columns: [table.orgId],
      foreignColumns: [organizations.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'fk_invitations_org_id_role_id',
      columns: [table.orgId, table.roleId],
      foreignColumns: [roles.orgId, roles.id],
    }),
    // The migration narrows SET NULL to invited_by_member_id, which Drizzle can't express.
    foreignKey({
      name: 'fk_invitations_org_id_invited_by_member_id',
      columns: [table.orgId, table.invitedByMemberId],
      foreignColumns: [orgMembers.orgId, orgMembers.id],
    }).onDelete('set null'),
    unique('uq_invitations_token_hash').on(table.tokenHash),
    unique('uq_invitations_org_id_id').on(table.orgId, table.id),
    // At most one open invitation per address in an organization.
    uniqueIndex('uq_invitations_org_id_email_open')
      .on(table.orgId, table.email)
      .where(sql`${table.acceptedAt} is null and ${table.revokedAt} is null`),
    index('idx_invitations_org_id_role_id').on(table.orgId, table.roleId),
    index('idx_invitations_org_id_invited_by_member_id').on(table.orgId, table.invitedByMemberId),
    check('ck_invitations_token_hash_format', sql`${table.tokenHash} ~ '^[0-9a-f]{64}$'`),
    check('ck_invitations_email_format', sql`position('@' in ${table.email}) > 1`),
    check(
      'ck_invitations_not_accepted_and_revoked',
      sql`${table.acceptedAt} is null or ${table.revokedAt} is null`,
    ),
  ],
);
