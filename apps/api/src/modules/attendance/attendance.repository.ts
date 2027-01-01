import { and, asc, count, desc, eq, gte, inArray, isNull, lte, sql } from 'drizzle-orm';
import type { DbExecutor } from '../../common/unit-of-work';
import { attendanceRecords as records } from './attendance.schema';

export type AttendanceRow = typeof records.$inferSelect;

export interface AttendanceFilter {
  /** Undefined means every member of the organization. */
  memberIds: string[] | undefined;
  from?: string | undefined;
  to?: string | undefined;
}

const forMembers = (memberIds: string[] | undefined) =>
  memberIds ? inArray(records.memberId, memberIds) : undefined;

export function createAttendanceRepository(db: DbExecutor) {
  const openFor = (orgId: string, memberId: string) =>
    and(eq(records.orgId, orgId), eq(records.memberId, memberId), isNull(records.checkOutAt));

  return {
    /** The calendar date of an instant (now, by default) in a time zone. Postgres does the maths. */
    async dateIn(timeZone: string, instant?: Date): Promise<string> {
      const moment = instant ? sql`${instant.toISOString()}::timestamptz` : sql`now()`;
      const result = await db.execute<{ day: string }>(
        sql`select ((${moment}) at time zone ${timeZone})::date::text as day`,
      );
      return result.rows[0]?.day ?? '';
    },

    async now(): Promise<Date> {
      const result = await db.execute<{ now: string }>(sql`select now() as now`);
      return new Date(result.rows[0]?.now ?? Number.NaN);
    },

    async findOpen(orgId: string, memberId: string): Promise<AttendanceRow | undefined> {
      const rows = await db.select().from(records).where(openFor(orgId, memberId));
      return rows[0];
    },

    async findByDate(
      orgId: string,
      memberId: string,
      workDate: string,
    ): Promise<AttendanceRow | undefined> {
      const rows = await db
        .select()
        .from(records)
        .where(
          and(
            eq(records.orgId, orgId),
            eq(records.memberId, memberId),
            eq(records.workDate, workDate),
          ),
        );
      return rows[0];
    },

    /** Returns undefined when a unique rule refuses: already open, or already recorded today. */
    async checkIn(
      orgId: string,
      memberId: string,
      workDate: string,
    ): Promise<AttendanceRow | undefined> {
      const rows = await db
        .insert(records)
        .values({ orgId, memberId, workDate, checkInAt: sql`now()` })
        .onConflictDoNothing()
        .returning();
      return rows[0];
    },

    /** One statement, so of two simultaneous check-outs only one finds an open session. */
    async checkOut(orgId: string, memberId: string): Promise<AttendanceRow | undefined> {
      const rows = await db
        .update(records)
        .set({ checkOutAt: sql`now()` })
        .where(openFor(orgId, memberId))
        .returning();
      return rows[0];
    },

    async lockById(orgId: string, id: string): Promise<AttendanceRow | undefined> {
      const rows = await db
        .select()
        .from(records)
        .where(and(eq(records.orgId, orgId), eq(records.id, id)))
        .for('update');
      return rows[0];
    },

    async correct(
      orgId: string,
      id: string,
      changes: { checkInAt: Date; checkOutAt: Date | null; note: string },
    ): Promise<AttendanceRow | undefined> {
      const rows = await db
        .update(records)
        .set({ ...changes, source: 'admin_correction' })
        .where(and(eq(records.orgId, orgId), eq(records.id, id)))
        .returning();
      return rows[0];
    },

    async search(
      orgId: string,
      filter: AttendanceFilter,
      page: { page: number; pageSize: number },
    ) {
      const where = and(
        eq(records.orgId, orgId),
        forMembers(filter.memberIds),
        filter.from ? gte(records.workDate, filter.from) : undefined,
        filter.to ? lte(records.workDate, filter.to) : undefined,
      );
      const rows = await db
        .select()
        .from(records)
        .where(where)
        .orderBy(desc(records.workDate), desc(records.checkInAt), asc(records.id))
        .limit(page.pageSize)
        .offset((page.page - 1) * page.pageSize);
      const totals = await db.select({ total: count() }).from(records).where(where);
      return { rows, total: totals[0]?.total ?? 0 };
    },

    /** One aggregate query for the month, rather than one per member. */
    async summarize(orgId: string, memberIds: string[] | undefined, month: string) {
      const first = `${month}-01`;
      const worked = sql`(${records.checkOutAt} - ${records.checkInAt})`;
      return db
        .select({
          memberId: records.memberId,
          daysPresent: sql<number>`count(*)::int`,
          daysCompleted: sql<number>`count(${records.checkOutAt})::int`,
          totalMinutes: sql<number>`coalesce(sum(floor(extract(epoch from ${worked}) / 60)), 0)::int`,
          longSessions: sql<number>`(count(*) filter (
            where coalesce(${records.checkOutAt}, now()) - ${records.checkInAt} > interval '16 hours'
          ))::int`,
        })
        .from(records)
        .where(
          and(
            eq(records.orgId, orgId),
            forMembers(memberIds),
            sql`${records.workDate} >= ${first}::date`,
            sql`${records.workDate} < (${first}::date + interval '1 month')`,
          ),
        )
        .groupBy(records.memberId);
    },
  };
}
