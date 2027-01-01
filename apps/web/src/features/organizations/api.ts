import {
  myOrganizationsResponseSchema,
  organizationSchema,
  type UpdateOrganizationRequest,
} from '@workhub/shared';
import { api } from '@/lib/api';

export function fetchMyOrganizations(signal: AbortSignal) {
  return api.request('/v1/me/orgs', { schema: myOrganizationsResponseSchema, signal });
}

export function fetchOrganization(orgId: string, signal: AbortSignal) {
  return api.request(`/v1/orgs/${encodeURIComponent(orgId)}`, {
    schema: organizationSchema,
    signal,
  });
}

export function patchOrganization(orgId: string, body: UpdateOrganizationRequest) {
  return api.request(`/v1/orgs/${encodeURIComponent(orgId)}`, {
    method: 'PATCH',
    body,
    schema: organizationSchema,
  });
}
