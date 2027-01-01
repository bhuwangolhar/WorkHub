import { updateRolePermissionsRequestSchema } from '@workhub/shared';
import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../common/middleware/validate';
import type { TenantGuards, TenantHandler } from '../tenancy';
import { listRoles, replaceRolePermissions } from './role.service';

const updateInput = validate({
  params: z.object({ orgId: z.uuid(), roleId: z.uuid() }),
  body: updateRolePermissionsRequestSchema,
});

const read: TenantHandler = async ({ context, tx }) => ({ body: await listRoles(tx, context) });

const update: TenantHandler = async ({ context, tx, req }) => {
  const { params, body } = updateInput.data(req);
  return { body: await replaceRolePermissions(tx, context, params.roleId, body.permissions) };
};

/** Mounted at /orgs/:orgId/roles. */
export function createRoleRouter(guards: TenantGuards): Router {
  const router = Router({ mergeParams: true });
  router.get('/', guards.requirePermission('roles:manage', read));
  router.put('/:roleId/permissions', updateInput, guards.requirePermission('roles:manage', update));
  return router;
}
