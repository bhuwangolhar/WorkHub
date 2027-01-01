import type { LeaveStatus } from '@workhub/shared';
import { and, asc, count, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import type { DbExecutor } from '../../common/unit-of-work';
import { leaveBalances, leaveRequestEvents, leaveRequests } from './leave.schema';

export type LeaveRequestRow = typeof leaveRequests.$inferSelect;

export interface BalanceKey {
  orgId: string;
  memberId: string;
  leaveTypeId: string;
  year: number;
}

export interface RequestFilter {
  /** Undefined means every member of the organization. */
  memberIds: string[] | undefined;
  status?: LeaveStatus | undefined;
  from?: string | undefined;
  to?: string | undefined;
}

export function createLeaveRequestRepository(db: DbExecutor) {
  const requestIn = (orgId: string, id: string) =>
    and(eq(leaveRequests.orgId, orgId), eq(leaveRequests.id, id));
  const balanceFor = (key: BalanceKey) =>
    and(
      eq(leaveBalances.orgId, key.orgId),
      eq(leaveBalances.memberId, key.memberId),
      eq(leaveBalances.leaveTypeId, key.leaveTypeId),
      eq(leaveBalances.year, key.year),
    );

  return {
    /**
     * Holds the balance row until commit. Every change that depends on a balance takes this lock
     * first, so each one sees the result of the one before it.
     */
    async lockBalance(key: BalanceKey) {
      const rows = await db
        .select({ allocatedDays: leaveBalances.allocatedDays, usedDays: leaveBalances.usedDays })
        .from(leaveBalances)
        .where(balanceFor(key))
        .for('update');
      return rows[0];
    },

    /** Adds to (or, when negative, returns to) the days used. */
    async addUsedDays(key: BalanceKey, days: number): Promise<void> {
      await db
        .update(leaveBalances)
        .set({ usedDays: sql`${leaveBalances.usedDays} + ${days}` })
        .where(balanceFor(key));
    },

    async pendingDays(key: BalanceKey): Promise<number> {
      const rows = await db
        .select({ total: sql<string>`coalesce(sum(${leaveRequests.days}), 0)` })
        .from(leaveRequests)
        .where(
          and(
            eq(leaveRequests.orgId, key.orgId),
            eq(leaveRequests.memberId, key.memberId),
            eq(leaveRequests.leaveTypeId, key.leaveTypeId),
            eq(leaveRequests.status, 'pending'),
            gte(leaveRequests.startDate, `${String(key.year)}-01-01`),
            lte(leaveRequests.startDate, `${String(key.year)}-12-31`),
          ),
        );
      return Number(rows[0]?.total ?? 0);
    },

    async create(input: typeof leaveRequests.$inferInsert): Promise<LeaveRequestRow> {
      const rows = await db.insert(leaveRequests).values(input).returning();
      const row = rows[0];
      if (!row) throw new Error('Insert returned no row');
      return row;
    },

    async findById(orgId: string, id: string): Promise<LeaveRequestRow | undefined> {
      const rows = await db.select().from(leaveRequests).where(requestIn(orgId, id));
      return rows[0];
    },

    async lockById(orgId: string, id: string): Promise<LeaveRequestRow | undefined> {
      const rows = await db.select().from(leaveRequests).where(requestIn(orgId, id)).for('update');
      return rows[0];
    },

    async update(
      orgId: string,
      id: string,
      changes: Partial<typeof leaveRequests.$inferInsert>,
    ): Promise<LeaveRequestRow> {
      const rows = await db
        .update(leaveRequests)
        .set(changes)
        .where(requestIn(orgId, id))
        .returning();
      const row = rows[0];
      if (!row) throw new Error('Update returned no row');
      return row;
    },

    async search(orgId: string, filter: RequestFilter, page: { page: number; pageSize: number }) {
      const where = and(
        eq(leaveRequests.orgId, orgId),
        filter.memberIds ? inArray(leaveRequests.memberId, filter.memberIds) : undefined,
        filter.status ? eq(leaveRequests.status, filter.status) : undefined,
        // Overlapping the period, not contained in it.
        filter.from ? gte(leaveRequests.endDate, filter.from) : undefined,
        filter.to ? lte(leaveRequests.startDate, filter.to) : undefined,
      );
      const rows = await db
        .select()
        .from(leaveRequests)
        .where(where)
        .orderBy(
          desc(leaveRequests.startDate),
          desc(leaveRequests.createdAt),
          asc(leaveRequests.id),
        )
        .limit(page.pageSize)
        .offset((page.page - 1) * page.pageSize);
      const totals = await db.select({ total: count() }).from(leaveRequests).where(where);
      return { rows, total: totals[0]?.total ?? 0 };
    },

    async addEvent(event: typeof leaveRequestEvents.$inferInsert): Promise<void> {
      await db.insert(leaveRequestEvents).values(event);
    },

    async listEvents(orgId: string, requestId: string) {
      return db
        .select()
        .from(leaveRequestEvents)
        .where(
          and(eq(leaveRequestEvents.orgId, orgId), eq(leaveRequestEvents.requestId, requestId)),
        )
        .orderBy(asc(leaveRequestEvents.id));
    },
  };
}
