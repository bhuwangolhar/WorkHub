import type { TenantHandler } from '../tenancy';
import {
  createDepartmentInput,
  deleteDepartmentInput,
  updateDepartmentInput,
} from './department.schemas';
import {
  createDepartment,
  deleteDepartment,
  listDepartments,
  updateDepartment,
} from './department.service';

export const readDepartments: TenantHandler = async ({ context, tx }) => ({
  body: { items: await listDepartments(tx, context.orgId) },
});

export const addDepartment: TenantHandler = async ({ context, tx, req }) => {
  const { body } = createDepartmentInput.data(req);
  return { status: 201, body: await createDepartment(tx, context.orgId, body) };
};

export const changeDepartment: TenantHandler = async ({ context, tx, req }) => {
  const { params, body } = updateDepartmentInput.data(req);
  return { body: await updateDepartment(tx, context.orgId, params.departmentId, body) };
};

export const removeDepartment: TenantHandler = async ({ context, tx, req }) => {
  const { params } = deleteDepartmentInput.data(req);
  await deleteDepartment(tx, context.orgId, params.departmentId);
  return { status: 204 };
};
