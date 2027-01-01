import { sql } from 'drizzle-orm';
import type { DbExecutor } from '../../common/unit-of-work';
import { memberProfiles } from './profile.schema';

export type ProfileRow = typeof memberProfiles.$inferSelect;
export type ProfileChanges = Partial<
  Omit<ProfileRow, 'memberId' | 'orgId' | 'createdAt' | 'updatedAt'>
>;

export function createProfileRepository(db: DbExecutor) {
  return {
    async findByMember(orgId: string, memberId: string): Promise<ProfileRow | undefined> {
      const rows = await db
        .select()
        .from(memberProfiles)
        .where(
          sql`${memberProfiles.orgId} = ${orgId} and ${memberProfiles.memberId} = ${memberId}`,
        );
      return rows[0];
    },

    async listDirectReportIds(orgId: string, managerMemberId: string): Promise<string[]> {
      const rows = await db
        .select({ memberId: memberProfiles.memberId })
        .from(memberProfiles)
        .where(
          sql`${memberProfiles.orgId} = ${orgId}
              and ${memberProfiles.managerMemberId} = ${managerMemberId}`,
        );
      return rows.map((row) => row.memberId);
    },

    async upsert(orgId: string, memberId: string, changes: ProfileChanges): Promise<void> {
      await db
        .insert(memberProfiles)
        .values({ orgId, memberId, ...changes })
        .onConflictDoUpdate({ target: memberProfiles.memberId, set: changes });
    },

    async createIfMissing(orgId: string, memberId: string, values: ProfileChanges): Promise<void> {
      await db
        .insert(memberProfiles)
        .values({ orgId, memberId, ...values })
        .onConflictDoNothing({ target: memberProfiles.memberId });
    },

    /**
     * Manager changes in one organization take turns until commit, so two of them can't
     * together create a loop that neither would see alone.
     */
    async lockReportingLines(orgId: string): Promise<void> {
      await db.execute(sql`select pg_advisory_xact_lock(hashtextextended(${orgId}, 0))`);
    },

    /** Whether `memberId` is `startId` or anywhere above it in the chain of managers. */
    async isInManagerChain(orgId: string, startId: string, memberId: string): Promise<boolean> {
      const result = await db.execute(sql`
        with recursive chain (member_id) as (
          select ${startId}::uuid
          union
          select p.manager_member_id
          from member_profiles p
          join chain c on p.member_id = c.member_id
          where p.org_id = ${orgId} and p.manager_member_id is not null
        )
        select 1 from chain where member_id = ${memberId}::uuid
      `);
      return result.rows.length > 0;
    },
  };
}
