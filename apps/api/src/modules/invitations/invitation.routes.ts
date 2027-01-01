import { Router } from 'express';
import type { AccessTokens } from '../../common/auth/access-token';
import { createRateLimiter } from '../../common/middleware/rate-limit';
import { optionalAuth } from '../../common/middleware/require-auth';
import { requireCsrfHeader } from '../../common/middleware/require-csrf-header';
import type { TenantGuards } from '../tenancy';
import type { createAcceptanceController, createInvitationHandlers } from './invitation.controller';
import {
  acceptInvitationInput,
  createInvitationInput,
  previewInvitationInput,
  revokeInvitationInput,
} from './invitation.schemas';

/** Mounted at /orgs/:orgId/invitations, hence mergeParams. */
export function createOrgInvitationRouter(
  guards: TenantGuards,
  handlers: ReturnType<typeof createInvitationHandlers>,
  rateLimitMax: number,
): Router {
  const router = Router({ mergeParams: true });
  const writes = createRateLimiter({ limit: rateLimitMax * 6 });

  router.get('/', guards.requirePermission('members:invite', handlers.list));
  router.post(
    '/',
    writes,
    createInvitationInput,
    guards.requirePermission('members:invite', handlers.create),
  );
  router.delete(
    '/:invitationId',
    revokeInvitationInput,
    guards.requirePermission('members:invite', handlers.revoke),
  );
  return router;
}

/** Mounted at /invitations. The token in the body is what grants access. */
export function createPublicInvitationRouter(
  controller: ReturnType<typeof createAcceptanceController>,
  accessTokens: AccessTokens,
  rateLimitMax: number,
): Router {
  const router = Router();
  const byIp = createRateLimiter({ limit: rateLimitMax * 6 });

  router.post('/preview', requireCsrfHeader, byIp, previewInvitationInput, controller.preview);
  router.post(
    '/accept',
    requireCsrfHeader,
    byIp,
    optionalAuth(accessTokens),
    acceptInvitationInput,
    controller.accept,
  );
  return router;
}
