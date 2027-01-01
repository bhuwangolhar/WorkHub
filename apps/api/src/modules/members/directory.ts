import { directoryQuerySchema, type DirectoryResponse } from '@workhub/shared';
import { Router } from 'express';
import { validate } from '../../common/middleware/validate';
import type { TenantGuards, TenantHandler } from '../tenancy';
import { createMemberRepository } from './member.repository';

export const directoryInput = validate({ query: directoryQuerySchema });

const read: TenantHandler = async ({ context, tx, req }) => {
  const { query } = directoryInput.data(req);
  const { rows, total } = await createMemberRepository(tx).searchColleagues(context.orgId, query);
  // Picked field by field: nothing reaches a colleague by being added to the view.
  const body: DirectoryResponse = {
    items: rows.map((row) => ({
      memberId: row.id,
      fullName: row.fullName,
      email: row.email,
      jobTitle: row.jobTitle,
      departmentName: row.departmentName,
      managerName: row.managerName,
      // Mirrors the rule in the profiles module, so the screen links only to what will open.
      canViewProfile:
        row.id === context.memberId ||
        row.managerMemberId === context.memberId ||
        context.permissions.has('profiles:read_all'),
    })),
    page: query.page,
    pageSize: query.pageSize,
    total,
  };
  return { body };
};

/** Mounted at /orgs/:orgId/directory, and open to every active member. */
export function createDirectoryRouter(guards: TenantGuards): Router {
  const router = Router({ mergeParams: true });
  router.get('/', directoryInput, guards.requireMember(read));
  return router;
}
