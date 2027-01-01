import { and, asc, eq, gte, lte, sql } from 'drizzle-orm';
import type { DbExecutor } from '../../common/unit-of-work';
import { holidays, leaveBalances, leaveTypes } from './leave.schema';

export function createLeaveRepository(db: DbExecutor) {
  const typeIn = (orgId: string, id: string) =>
    and(eq(leaveTypes.orgId, orgId), eq(leaveTypes.id, id));

  return {
    /** The year it is now where the organization is. */
    async currentYear(timeZone: string): Promise<number> {
      const result = await db.execute<{ year: number }>(
        sql`select extract(year from now() at time zone ${timeZone})::int as year`,
      );
      return result.rows[0]?.year ?? 0;
    },

    /** The database clock, which all expiry and ordering uses. */
    async now(): Promise<Date> {
      const result = await db.execute<{ now: string }>(sql`select now() as now`);
      return new Date(result.rows[0]?.now ?? Number.NaN);
    },

    async pendingByType(orgId: string, memberId: string, year: number) {
      const result = await db.execute<{ leave_type_id: string; days: string }>(sql`
        select leave_type_id, sum(days) as days from leave_requests
        where org_id = ${orgId} and member_id = ${memberId} and status = 'pending'
          and start_date between ${`${String(year)}-01-01`}::date
          and ${`${String(year)}-12-31`}::date
        group by leave_type_id
      `);
      return new Map(result.rows.map((row) => [row.leave_type_id, Number(row.days)]));
    },

    async listTypes(orgId: string) {
      return db
        .select()
        .from(leaveTypes)
        .where(eq(leaveTypes.orgId, orgId))
        .orderBy(asc(leaveTypes.name));
    },

    async findType(orgId: string, id: string) {
      const rows = await db.select().from(leaveTypes).where(typeIn(orgId, id));
      return rows[0];
    },

    async findTypeByName(orgId: string, name: string) {
      const rows = await db
        .select()
        .from(leaveTypes)
        .where(and(eq(leaveTypes.orgId, orgId), eq(leaveTypes.name, name)));
      return rows[0];
    },

    /** Returns undefined when the name is taken. */
    async createType(input: {
      orgId: string;
      name: string;
      annualQuotaDays: number;
      isPaid: boolean;
    }) {
      const rows = await db
        .insert(leaveTypes)
        .values(input)
        .onConflictDoNothing({ target: [leaveTypes.orgId, leaveTypes.name] })
        .returning();
      return rows[0];
    },

    async updateType(
      orgId: string,
      id: string,
      changes: { name?: string; annualQuotaDays?: number; isPaid?: boolean },
    ) {
      const rows = await db.update(leaveTypes).set(changes).where(typeIn(orgId, id)).returning();
      return rows[0];
    },

    /**
     * Gives each member the full quota of every type for the year, skipping balances that exist.
     * One statement, and the ids travel as one parameter however many there are.
     */
    async allocate(orgId: string, memberIds: string[], year: number): Promise<number> {
      const result = await db.execute(sql`
        insert into leave_balances (org_id, member_id, leave_type_id, year, allocated_days)
        select t.org_id, m.id::uuid, t.id, ${year}::int, t.annual_quota_days
        from leave_types t
        cross join jsonb_array_elements_text(${JSON.stringify(memberIds)}::jsonb) as m(id)
        where t.org_id = ${orgId}
        on conflict do nothing
      `);
      return result.rowCount ?? 0;
    },

    async listBalances(orgId: string, memberId: string, year: number) {
      return db
        .select({
          leaveTypeId: leaveBalances.leaveTypeId,
          leaveTypeName: leaveTypes.name,
          allocatedDays: leaveBalances.allocatedDays,
          usedDays: leaveBalances.usedDays,
        })
        .from(leaveBalances)
        .innerJoin(
          leaveTypes,
          and(
            eq(leaveTypes.orgId, leaveBalances.orgId),
            eq(leaveTypes.id, leaveBalances.leaveTypeId),
          ),
        )
        .where(
          and(
            eq(leaveBalances.orgId, orgId),
            eq(leaveBalances.memberId, memberId),
            eq(leaveBalances.year, year),
          ),
        )
        .orderBy(asc(leaveTypes.name));
    },

    async listHolidays(orgId: string, from: string, to: string) {
      return db
        .select()
        .from(holidays)
        .where(
          and(
            eq(holidays.orgId, orgId),
            gte(holidays.holidayDate, from),
            lte(holidays.holidayDate, to),
          ),
        )
        .orderBy(asc(holidays.holidayDate));
    },

    /** Returns undefined when the date already has a holiday. */
    async addHoliday(input: { orgId: string; holidayDate: string; name: string }) {
      const rows = await db
        .insert(holidays)
        .values(input)
        .onConflictDoNothing({ target: [holidays.orgId, holidays.holidayDate] })
        .returning();
      return rows[0];
    },

    async removeHoliday(orgId: string, id: string): Promise<boolean> {
      const rows = await db
        .delete(holidays)
        .where(and(eq(holidays.orgId, orgId), eq(holidays.id, id)))
        .returning({ id: holidays.id });
      return rows.length > 0;
    },
  };
}
