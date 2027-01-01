import { roleListResponseSchema, roleSchema, type Permission } from '@workhub/shared';
import { api } from '@/lib/api';

const base = (orgId: string) => `/v1/orgs/${encodeURIComponent(orgId)}/roles`;

export function fetchRoles(orgId: string, signal: AbortSignal) {
  return api.request(base(orgId), { schema: roleListResponseSchema, signal });
}

export function updateRolePermissions(orgId: string, roleId: string, permissions: Permission[]) {
  return api.request(`${base(orgId)}/${encodeURIComponent(roleId)}/permissions`, {
    method: 'PUT',
    body: { permissions },
    schema: roleSchema,
  });
}
