import {
  departmentListResponseSchema,
  departmentSchema,
  type CreateDepartmentRequest,
} from '@workhub/shared';
import { z } from 'zod';
import { api } from '@/lib/api';

const base = (orgId: string) => `/v1/orgs/${encodeURIComponent(orgId)}/departments`;

export function fetchDepartments(orgId: string, signal: AbortSignal) {
  return api.request(base(orgId), { schema: departmentListResponseSchema, signal });
}

export function createDepartment(orgId: string, body: CreateDepartmentRequest) {
  return api.request(base(orgId), { method: 'POST', body, schema: departmentSchema });
}

export function updateDepartment(orgId: string, id: string, body: CreateDepartmentRequest) {
  return api.request(`${base(orgId)}/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body,
    schema: departmentSchema,
  });
}

export function deleteDepartment(orgId: string, id: string) {
  return api.request(`${base(orgId)}/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    schema: z.undefined(),
  });
}
