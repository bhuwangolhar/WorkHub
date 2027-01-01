import { Router } from 'express';
// Types only: the guards are passed in, so these two modules don't import each other at runtime.
import type { TenantGuards } from '../tenancy';
import { changeMember, deleteMember, readMembers } from './member.controller';
import { listMembersInput, removeMemberInput, updateMemberInput } from './member.schemas';

/** Mounted at /orgs/:orgId/members, hence mergeParams. */
export function createMemberRouter(guards: TenantGuards): Router {
  const router = Router({ mergeParams: true });
  const changeRole = guards.requirePermission('members:update_role', changeMember);
  const changeStatus = guards.requirePermission('members:deactivate', changeMember);

  router.get('/', listMembersInput, guards.requirePermission('members:read', readMembers));
  // One route, two permissions: the validated body says which one applies.
  router.patch('/:memberId', updateMemberInput, (req, res, next) => {
    const guarded = updateMemberInput.data(req).body.role ? changeRole : changeStatus;
    return guarded(req, res, next);
  });
  router.delete(
    '/:memberId',
    removeMemberInput,
    guards.requirePermission('members:deactivate', deleteMember),
  );
  return router;
}
