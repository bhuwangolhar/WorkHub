import { hasPermission, type Permission } from '@workhub/shared';
import type { Request, RequestHandler, Response } from 'express';
import { z } from 'zod';
import { ForbiddenError, NotFoundError } from '../../common/errors/app-error';
import { clientInfo, type ClientInfo } from '../../common/http/client-info';
import { getUserId } from '../../common/middleware/require-auth';
import type { Transaction } from '../../common/unit-of-work';
import type { Database } from '../../db/client';
import { createTenantContext } from '../../db/tenant-context';
import { createMemberRepository } from '../members';
import { createRoleRepository } from '../roles';
import { createUserRepository } from '../users';

export interface TenantContext {
  orgId: string;
  userId: string;
  memberId: string;
  role: string;
  /** Read from the database once per request. */
  permissions: ReadonlySet<Permission>;
  /** Where the request came from, for the audit log. */
  client: ClientInfo;
}

export interface Reply {
  status?: number;
  body?: unknown;
  /** Runs once the transaction has committed, for side effects. Its result is the body. */
  afterCommit?: () => Promise<unknown>;
  /**
   * Writes a non-JSON response once the transaction has committed, so a slow download never holds
   * a database connection.
   */
  stream?: (res: Response) => Promise<void>;
}

export type TenantHandler = (input: {
  context: TenantContext;
  tx: Transaction;
  req: Request;
}) => Promise<Reply>;

const orgNotFound = () => new NotFoundError('Organization not found');

async function loadContext(
  tx: Transaction,
  orgId: string,
  userId: string,
): Promise<Omit<TenantContext, 'client'> | undefined> {
  const user = await createUserRepository(tx).findById(userId);
  if (!user?.isActive) return undefined;
  const member = await createMemberRepository(tx).findActive(orgId, userId);
  if (!member) return undefined;
  const role = await createRoleRepository(tx).findWithPermissions(orgId, member.roleId);
  if (!role) return undefined;
  return { orgId, userId, memberId: member.id, role: role.name, permissions: role.permissions };
}

/**
 * Wraps a handler for routes under /orgs/:orgId. The membership check, the permission check and
 * the handler share one tenant transaction, and the response is sent only after it commits.
 */
export function createTenantGuards(db: Database) {
  const { withTenant } = createTenantContext(db);

  function guard(required: Permission | undefined, handler: TenantHandler): RequestHandler {
    return async (req, res) => {
      const userId = getUserId(req);
      // The organization comes from the URL only, never from the body.
      const orgId = z.uuid().safeParse(req.params.orgId);
      if (!orgId.success) throw orgNotFound();

      const reply = await withTenant({ orgId: orgId.data, userId }, async (tx) => {
        const context = await loadContext(tx, orgId.data, userId);
        // 404, not 403: outsiders must not learn that the organization exists.
        if (!context) throw orgNotFound();
        if (required && !hasPermission(context.permissions, required)) throw new ForbiddenError();
        return handler({ context: { ...context, client: clientInfo(req) }, tx, req });
      });

      const body: unknown = reply.afterCommit ? await reply.afterCommit() : reply.body;
      res.set('Cache-Control', 'no-store');
      res.status(reply.status ?? 200);
      if (reply.stream) {
        await reply.stream(res);
        return;
      }
      if (body === undefined) res.end();
      else res.json(body);
    };
  }

  return {
    requireMember: (handler: TenantHandler) => guard(undefined, handler),
    requirePermission: (permission: Permission, handler: TenantHandler) =>
      guard(permission, handler),
  };
}

export type TenantGuards = ReturnType<typeof createTenantGuards>;
