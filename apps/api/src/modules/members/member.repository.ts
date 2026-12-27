import { and, asc, eq } from 'drizzle-orm';
import type { DbExecutor } from '../../common/unit-of-work';
import { orgMembers } from './member.schema';

export function createMemberRepository(db: DbExecutor) {
  return {
    /** Does nothing if the user already belongs to the organization. */
    async add(input: { orgId: string; userId: string; roleId: string }): Promise<void> {
      await db
        .insert(orgMembers)
        .values(input)
        .onConflictDoNothing({ target: [orgMembers.orgId, orgMembers.userId] });
    },

    async findActive(orgId: string, userId: string) {
      const rows = await db
        .select({ id: orgMembers.id, roleId: orgMembers.roleId })
        .from(orgMembers)
        .where(
          and(
            eq(orgMembers.orgId, orgId),
            eq(orgMembers.userId, userId),
            eq(orgMembers.status, 'active'),
          ),
        );
      return rows[0];
    },

    /** A lookup made before any tenant is chosen, so it filters by user, not by organization. */
    async listActiveByUser(userId: string) {
      return db
        .select({ orgId: orgMembers.orgId, roleId: orgMembers.roleId })
        .from(orgMembers)
        .where(and(eq(orgMembers.userId, userId), eq(orgMembers.status, 'active')))
        .orderBy(asc(orgMembers.joinedAt));
    },
  };
}
