import {
  memberListResponseSchema,
  memberSchema,
  type ListMembersQuery,
  type UpdateMemberRequest,
} from '@workhub/shared';
import { z } from 'zod';
import { api } from '@/lib/api';

const base = (orgId: string) => `/v1/orgs/${encodeURIComponent(orgId)}/members`;

export function fetchMembers(orgId: string, query: ListMembersQuery, signal: AbortSignal) {
  const params = new URLSearchParams();
  if (query.search) params.set('search', query.search);
  if (query.role) params.set('role', query.role);
  if (query.status) params.set('status', query.status);
  if (query.department) params.set('department', query.department);
  params.set('sort', query.sort);
  params.set('page', String(query.page));
  params.set('pageSize', String(query.pageSize));
  return api.request(`${base(orgId)}?${params.toString()}`, {
    schema: memberListResponseSchema,
    signal,
  });
}

export function patchMember(orgId: string, memberId: string, body: UpdateMemberRequest) {
  return api.request(`${base(orgId)}/${encodeURIComponent(memberId)}`, {
    method: 'PATCH',
    body,
    schema: memberSchema,
  });
}

export function deleteMember(orgId: string, memberId: string) {
  return api.request(`${base(orgId)}/${encodeURIComponent(memberId)}`, {
    method: 'DELETE',
    schema: z.undefined(),
  });
}
