import {
  directoryResponseSchema,
  profileSchema,
  type DirectoryQuery,
  type UpdateProfileRequest,
} from '@workhub/shared';
import { api } from '@/lib/api';

const org = (orgId: string) => `/v1/orgs/${encodeURIComponent(orgId)}`;
const profilePath = (orgId: string, memberId: string) =>
  `${org(orgId)}/members/${encodeURIComponent(memberId)}/profile`;

export function fetchDirectory(orgId: string, query: DirectoryQuery, signal: AbortSignal) {
  const params = new URLSearchParams();
  if (query.search) params.set('search', query.search);
  if (query.department) params.set('department', query.department);
  params.set('page', String(query.page));
  params.set('pageSize', String(query.pageSize));
  return api.request(`${org(orgId)}/directory?${params.toString()}`, {
    schema: directoryResponseSchema,
    signal,
  });
}

export function fetchProfile(orgId: string, memberId: string, signal: AbortSignal) {
  return api.request(profilePath(orgId, memberId), { schema: profileSchema, signal });
}

export function updateProfile(orgId: string, memberId: string, body: UpdateProfileRequest) {
  return api.request(profilePath(orgId, memberId), {
    method: 'PATCH',
    body,
    schema: profileSchema,
  });
}
