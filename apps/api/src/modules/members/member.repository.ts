import type { DirectoryQuery, ListMembersQuery, MemberSort, MemberStatus } from '@workhub/shared';
import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import type { DbExecutor } from '../../common/unit-of-work';
import { memberDirectory, orgMembers } from './member.schema';

export type MemberRow = typeof memberDirectory.$inferSelect;

// An allow-list: the sort value from the URL picks a column and is never put into SQL itself.
const SORT_COLUMNS = {
  name: sql`lower(${memberDirectory.fullName})`,
  email: memberDirectory.email,
  role: memberDirectory.roleName,
  joinedAt: memberDirectory.joinedAt,
} as const;

function orderFor(sort: MemberSort): SQL[] {
  const descending = sort.startsWith('-');
  const column = SORT_COLUMNS[(descending ? sort.slice(1) : sort) as keyof typeof SORT_COLUMNS];
  // The id breaks ties, so a row can't appear on two pages.
  return [descending ? desc(column) : asc(column), asc(memberDirectory.id)];
}

/** Makes %, _ and \ in a search term match themselves. */
const containsPattern = (term: string) => `%${term.replace(/[\\%_]/g, '\\$&')}%`;

export function createMemberRepository(db: DbExecutor) {
  const inOrg = (orgId: string, memberId: string) =>
    and(eq(orgMembers.orgId, orgId), eq(orgMembers.id, memberId));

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

    /** Whatever the status: a deactivated member still belongs to the organization. */
    async findByUser(orgId: string, userId: string) {
      const rows = await db
        .select({ id: orgMembers.id })
        .from(orgMembers)
        .where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, userId)));
      return rows[0];
    },

    /** The member's id, role and status, or undefined. */
    async findById(orgId: string, memberId: string) {
      const rows = await db
        .select({ id: orgMembers.id, roleId: orgMembers.roleId, status: orgMembers.status })
        .from(orgMembers)
        .where(inOrg(orgId, memberId));
      return rows[0];
    },

    /** Same, holding a row lock until the transaction ends. */
    async lockById(orgId: string, memberId: string) {
      const rows = await db
        .select({ id: orgMembers.id, roleId: orgMembers.roleId, status: orgMembers.status })
        .from(orgMembers)
        .where(inOrg(orgId, memberId))
        .for('update');
      return rows[0];
    },

    /** Locks every active member holding the role and returns their ids. */
    async lockActiveIdsByRole(orgId: string, roleId: string): Promise<Set<string>> {
      const rows = await db
        .select({ id: orgMembers.id })
        .from(orgMembers)
        .where(
          and(
            eq(orgMembers.orgId, orgId),
            eq(orgMembers.roleId, roleId),
            eq(orgMembers.status, 'active'),
          ),
        )
        .orderBy(asc(orgMembers.id))
        .for('update');
      return new Set(rows.map((row) => row.id));
    },

    async update(
      orgId: string,
      memberId: string,
      changes: { roleId?: string; status?: MemberStatus },
    ): Promise<void> {
      await db.update(orgMembers).set(changes).where(inOrg(orgId, memberId));
    },

    async remove(orgId: string, memberId: string): Promise<void> {
      await db.delete(orgMembers).where(inOrg(orgId, memberId));
    },

    /** Active members only, by name. */
    async searchColleagues(orgId: string, query: DirectoryQuery) {
      const pattern = query.search ? containsPattern(query.search) : undefined;
      const filters = and(
        eq(memberDirectory.orgId, orgId),
        eq(memberDirectory.status, 'active'),
        query.department ? eq(memberDirectory.departmentId, query.department) : undefined,
        pattern
          ? or(
              ilike(memberDirectory.fullName, pattern),
              ilike(memberDirectory.email, pattern),
              ilike(memberDirectory.jobTitle, pattern),
            )
          : undefined,
      );
      const rows = await db
        .select()
        .from(memberDirectory)
        .where(filters)
        .orderBy(...orderFor('name'))
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize);
      const totals = await db.select({ total: count() }).from(memberDirectory).where(filters);
      return { rows, total: totals[0]?.total ?? 0 };
    },

    async countByDepartment(orgId: string): Promise<Map<string | null, number>> {
      const rows = await db
        .select({ departmentId: memberDirectory.departmentId, total: count() })
        .from(memberDirectory)
        .where(and(eq(memberDirectory.orgId, orgId), eq(memberDirectory.status, 'active')))
        .groupBy(memberDirectory.departmentId);
      return new Map(rows.map((row) => [row.departmentId, row.total]));
    },

    async findNames(orgId: string, memberIds: string[]): Promise<Map<string, string>> {
      if (memberIds.length === 0) return new Map();
      const rows = await db
        .select({ id: memberDirectory.id, fullName: memberDirectory.fullName })
        .from(memberDirectory)
        .where(and(eq(memberDirectory.orgId, orgId), inArray(memberDirectory.id, memberIds)));
      return new Map(rows.map((row) => [row.id, row.fullName]));
    },

    async listActiveIds(orgId: string): Promise<string[]> {
      const rows = await db
        .select({ id: orgMembers.id })
        .from(orgMembers)
        .where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.status, 'active')));
      return rows.map((row) => row.id);
    },

    async findDirectoryEntry(orgId: string, memberId: string): Promise<MemberRow | undefined> {
      const rows = await db
        .select()
        .from(memberDirectory)
        .where(and(eq(memberDirectory.orgId, orgId), eq(memberDirectory.id, memberId)));
      return rows[0];
    },

    async search(orgId: string, query: ListMembersQuery) {
      const pattern = query.search ? containsPattern(query.search) : undefined;
      const filters = and(
        eq(memberDirectory.orgId, orgId),
        query.role ? eq(memberDirectory.roleName, query.role) : undefined,
        query.status ? eq(memberDirectory.status, query.status) : undefined,
        query.department ? eq(memberDirectory.departmentId, query.department) : undefined,
        pattern
          ? or(ilike(memberDirectory.fullName, pattern), ilike(memberDirectory.email, pattern))
          : undefined,
      );
      const rows = await db
        .select()
        .from(memberDirectory)
        .where(filters)
        .orderBy(...orderFor(query.sort))
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize);
      const totals = await db.select({ total: count() }).from(memberDirectory).where(filters);
      return { rows, total: totals[0]?.total ?? 0 };
    },
  };
}
