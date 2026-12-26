import { and, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import type { DbExecutor } from '../../common/unit-of-work';
import { refreshTokens } from './refresh-token.schema';

export interface NewRefreshToken {
  userId: string;
  familyId: string;
  tokenHash: string;
  ttlDays: number;
  userAgent: string | null;
  ip: string | null;
}

export function createRefreshTokenRepository(db: DbExecutor) {
  return {
    async create({ ttlDays, ...input }: NewRefreshToken): Promise<string> {
      const rows = await db
        .insert(refreshTokens)
        // The database clock decides expiry.
        .values({ ...input, expiresAt: sql`now() + make_interval(days => ${ttlDays}::int)` })
        .returning({ id: refreshTokens.id });
      const row = rows[0];
      if (!row) throw new Error('Refresh token was not stored');
      return row.id;
    },

    /**
     * Revokes a usable token and returns it, in one statement. Of two concurrent requests with the
     * same token, only one gets a row.
     */
    async claim(tokenHash: string) {
      const rows = await db
        .update(refreshTokens)
        .set({ revokedAt: sql`now()` })
        .where(
          and(
            eq(refreshTokens.tokenHash, tokenHash),
            isNull(refreshTokens.revokedAt),
            gt(refreshTokens.expiresAt, sql`now()`),
          ),
        )
        .returning({
          id: refreshTokens.id,
          userId: refreshTokens.userId,
          familyId: refreshTokens.familyId,
        });
      return rows[0];
    },

    async setReplacedBy(id: string, replacedById: string): Promise<void> {
      await db.update(refreshTokens).set({ replacedById }).where(eq(refreshTokens.id, id));
    },

    async revokeFamilyOf(tokenHash: string): Promise<void> {
      await db
        .update(refreshTokens)
        .set({ revokedAt: sql`now()` })
        .where(
          and(
            isNull(refreshTokens.revokedAt),
            inArray(
              refreshTokens.familyId,
              db
                .select({ familyId: refreshTokens.familyId })
                .from(refreshTokens)
                .where(eq(refreshTokens.tokenHash, tokenHash)),
            ),
          ),
        );
    },
  };
}
