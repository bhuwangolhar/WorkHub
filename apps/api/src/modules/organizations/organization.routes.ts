import { Router } from 'express';
// Types only: the guards are passed in, so these two modules don't import each other at runtime.
import type { TenantGuards } from '../tenancy';
import { changeOrganization, readOrganization } from './organization.controller';
import { updateOrganizationInput } from './organization.schemas';

export { registerOrganizationPaths } from './organization.openapi';

/** Mounted at /orgs/:orgId, hence mergeParams. */
export function createOrganizationRouter(guards: TenantGuards): Router {
  const router = Router({ mergeParams: true });
  router.get('/', guards.requireMember(readOrganization));
  router.patch(
    '/',
    updateOrganizationInput,
    guards.requirePermission('org:update', changeOrganization),
  );
  return router;
}
