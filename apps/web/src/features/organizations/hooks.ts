import type { Permission, UpdateOrganizationRequest } from '@workhub/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { fetchMyOrganizations, fetchOrganization, patchOrganization } from './api';

export const organizationKeys = {
  mine: ['organizations', 'mine'] as const,
  detail: (orgId: string) => ['organizations', orgId] as const,
};

export function useOrgId(): string {
  const { orgId } = useParams();
  if (!orgId) throw new Error('This screen must be under /app/:orgId');
  return orgId;
}

export function useMyOrganizations() {
  return useQuery({
    queryKey: organizationKeys.mine,
    queryFn: ({ signal }) => fetchMyOrganizations(signal),
    select: (data) => data.organizations,
  });
}

export function useOrganization(orgId: string) {
  return useQuery({
    queryKey: organizationKeys.detail(orgId),
    queryFn: ({ signal }) => fetchOrganization(orgId, signal),
  });
}

/** Hides controls the user can't use. It is not the protection: the API is. */
export function useHasPermission(permission: Permission): boolean {
  const { data } = useOrganization(useOrgId());
  return data?.permissions.includes(permission) ?? false;
}

export function useUpdateOrganization(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateOrganizationRequest) => patchOrganization(orgId, body),
    onSuccess: async (organization) => {
      queryClient.setQueryData(organizationKeys.detail(orgId), organization);
      await queryClient.invalidateQueries({ queryKey: organizationKeys.mine });
    },
  });
}
