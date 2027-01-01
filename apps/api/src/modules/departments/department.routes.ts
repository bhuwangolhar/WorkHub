import { Router } from 'express';
import type { TenantGuards } from '../tenancy';
import {
  addDepartment,
  changeDepartment,
  readDepartments,
  removeDepartment,
} from './department.controller';
import {
  createDepartmentInput,
  deleteDepartmentInput,
  updateDepartmentInput,
} from './department.schemas';

/** Mounted at /orgs/:orgId/departments. Every member may read; changes need a permission. */
export function createDepartmentRouter(guards: TenantGuards): Router {
  const router = Router({ mergeParams: true });
  const manage = (handler: Parameters<TenantGuards['requireMember']>[0]) =>
    guards.requirePermission('departments:manage', handler);

  router.get('/', guards.requireMember(readDepartments));
  router.post('/', createDepartmentInput, manage(addDepartment));
  router.patch('/:departmentId', updateDepartmentInput, manage(changeDepartment));
  router.delete('/:departmentId', deleteDepartmentInput, manage(removeDepartment));
  return router;
}
