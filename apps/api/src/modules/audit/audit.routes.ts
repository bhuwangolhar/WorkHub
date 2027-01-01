import { auditLogQuerySchema, type AuditLogResponse } from '@workhub/shared';
import { Router } from 'express';
import { validate } from '../../common/middleware/validate';
import { createOrganizationRepository } from '../organizations';
import type { TenantGuards, TenantHandler } from '../tenancy';
import { createUserRepository } from '../users';
import { createAuditRepository } from './audit.repository';

const listInput = validate({ query: auditLogQuerySchema });

const list: TenantHandler = async ({ context, tx, req }) => {
  const { query } = listInput.data(req);
  const organization = await createOrganizationRepository(tx).findById(context.orgId);
  const { rows, total } = await createAuditRepository(tx).search(
    context.orgId,
    query,
    organization?.timezone ?? 'UTC',
  );
  // By user, not member, so people who have since been removed still have a name.
  const names = await createUserRepository(tx).findNamesByIds(
    rows.flatMap((row) => (row.actorUserId ? [row.actorUserId] : [])),
  );
  const body: AuditLogResponse = {
    items: rows.map((row) => ({
      id: row.id,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      actorMemberId: row.actorMemberId,
      actorName: row.actorUserId ? (names.get(row.actorUserId) ?? null) : null,
      metadata: row.metadata,
      ip: row.ip,
      userAgent: row.userAgent,
      createdAt: row.createdAt.toISOString(),
    })),
    page: query.page,
    pageSize: query.pageSize,
    total,
  };
  return { body };
};

/** Mounted at /orgs/:orgId/audit-logs. Read only: entries are written by the services. */
export function createAuditRouter(guards: TenantGuards): Router {
  const router = Router({ mergeParams: true });
  router.get('/', listInput, guards.requirePermission('audit:read', list));
  return router;
}
