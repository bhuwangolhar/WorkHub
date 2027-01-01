import { and, desc, eq, getTableColumns, isNull, sql } from 'drizzle-orm';
import type { DbExecutor } from '../../common/unit-of-work';
import { invitations } from './invitation.schema';

export type InvitationRow = typeof invitations.$inferSelect & { isExpired: boolean };

const VALID_DAYS = 7;

export function createInvitationRepository(db: DbExecutor) {
  // Expiry is judged by the database clock, the same one that set expires_at.
  const columns = {
    ...getTableColumns(invitations),
    isExpired: sql<boolean>`${invitations.expiresAt} <= now()`,
  };
  const isOpen = and(isNull(invitations.acceptedAt), isNull(invitations.revokedAt));

  return {
    /** Returns undefined when this address already has an open invitation. */
    async create(input: {
      orgId: string;
      email: string;
      roleId: string;
      tokenHash: string;
      invitedByMemberId: string;
    }): Promise<InvitationRow | undefined> {
      const rows = await db
        .insert(invitations)
        .values({ ...input, expiresAt: sql`now() + make_interval(days => ${VALID_DAYS})` })
        .onConflictDoNothing({
          target: [invitations.orgId, invitations.email],
          where: sql`accepted_at is null and revoked_at is null`,
        })
        .returning(columns);
      return rows[0];
    },

    async listOpen(orgId: string): Promise<InvitationRow[]> {
      return db
        .select(columns)
        .from(invitations)
        .where(and(eq(invitations.orgId, orgId), isOpen))
        .orderBy(desc(invitations.createdAt), desc(invitations.id));
    },

    async revokeOpenByEmail(orgId: string, email: string): Promise<void> {
      await db
        .update(invitations)
        .set({ revokedAt: sql`now()` })
        .where(and(eq(invitations.orgId, orgId), eq(invitations.email, email), isOpen));
    },

    /** Returns false when there is no open invitation with this id. */
    async revoke(orgId: string, id: string): Promise<boolean> {
      const rows = await db
        .update(invitations)
        .set({ revokedAt: sql`now()` })
        .where(and(eq(invitations.orgId, orgId), eq(invitations.id, id), isOpen))
        .returning({ id: invitations.id });
      return rows.length > 0;
    },

    /** Used before an organization is known. The token_lookup policy allows exactly this row. */
    async findByTokenHash(tokenHash: string): Promise<InvitationRow | undefined> {
      const rows = await db
        .select(columns)
        .from(invitations)
        .where(eq(invitations.tokenHash, tokenHash));
      return rows[0];
    },

    /** Holds the row until the transaction ends, so two acceptances take turns. */
    async lockById(orgId: string, id: string): Promise<InvitationRow | undefined> {
      const rows = await db
        .select(columns)
        .from(invitations)
        .where(and(eq(invitations.orgId, orgId), eq(invitations.id, id)))
        .for('update');
      return rows[0];
    },

    async markAccepted(orgId: string, id: string): Promise<void> {
      await db
        .update(invitations)
        .set({ acceptedAt: sql`now()` })
        .where(and(eq(invitations.orgId, orgId), eq(invitations.id, id)));
    },
  };
}
