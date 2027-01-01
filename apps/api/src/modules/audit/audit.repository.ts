import type { AuditLogQuery } from '@workhub/shared';
import { and, count, desc, eq, sql } from 'drizzle-orm';
import type { DbExecutor } from '../../common/unit-of-work';
import { auditLogs } from './audit.schema';

export type NewAuditRow = typeof auditLogs.$inferInsert;

export function createAuditRepository(db: DbExecutor) {
  return {
    async insert(row: NewAuditRow): Promise<void> {
      await db.insert(auditLogs).values(row);
    },

    async search(orgId: string, query: AuditLogQuery, timeZone: string) {
      // A day starts at midnight where the organization is, not at midnight UTC.
      const filters = and(
        eq(auditLogs.orgId, orgId),
        query.actor ? eq(auditLogs.actorMemberId, query.actor) : undefined,
        query.action ? eq(auditLogs.action, query.action) : undefined,
        query.entity ? eq(auditLogs.entityType, query.entity) : undefined,
        query.from
          ? sql`${auditLogs.createdAt} >= (${query.from}::date::timestamp at time zone ${timeZone})`
          : undefined,
        query.to
          ? sql`${auditLogs.createdAt} < ((${query.to}::date + 1)::timestamp at time zone ${timeZone})`
          : undefined,
      );
      const rows = await db
        .select()
        .from(auditLogs)
        .where(filters)
        .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize);
      const totals = await db.select({ total: count() }).from(auditLogs).where(filters);
      return { rows, total: totals[0]?.total ?? 0 };
    },
  };
}
