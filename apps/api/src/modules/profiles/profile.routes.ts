import { Router } from 'express';
import type { TenantGuards, TenantHandler } from '../tenancy';
import { readProfileInput, updateProfileInput } from './profile.schemas';
import { readProfile, updateProfile } from './profile.service';

const read: TenantHandler = async ({ context, tx, req }) => {
  const { params } = readProfileInput.data(req);
  return { body: await readProfile(tx, context, params.memberId) };
};

const update: TenantHandler = async ({ context, tx, req }) => {
  const { params, body } = updateProfileInput.data(req);
  return { body: await updateProfile(tx, context, params.memberId, body) };
};

/**
 * Mounted at /orgs/:orgId/members/:memberId/profile. Who may do what depends on whose profile it
 * is, so the service decides after the membership check.
 */
export function createProfileRouter(guards: TenantGuards): Router {
  const router = Router({ mergeParams: true });
  router.get('/', readProfileInput, guards.requireMember(read));
  router.patch('/', updateProfileInput, guards.requireMember(update));
  return router;
}
