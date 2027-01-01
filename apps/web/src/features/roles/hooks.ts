import type { Permission, RoleListResponse } from '@workhub/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/toast';
import { organizationKeys } from '@/features/organizations/hooks';
import { fetchRoles, updateRolePermissions } from './api';

const rolesKey = (orgId: string) => ['organizations', orgId, 'roles'] as const;

export function useRoles(orgId: string) {
  return useQuery({
    queryKey: rolesKey(orgId),
    queryFn: ({ signal }) => fetchRoles(orgId, signal),
    select: (data) => data.items,
  });
}

export function useUpdateRole(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ roleId, permissions }: { roleId: string; permissions: Permission[] }) =>
      updateRolePermissions(orgId, roleId, permissions),
    onSuccess: (saved) => {
      // Written at once, so the checkboxes don't flash their old state while refetching.
      queryClient.setQueryData<RoleListResponse>(
        rolesKey(orgId),
        (list) => list && { items: list.items.map((r) => (r.id === saved.id ? saved : r)) },
      );
      toast.add({ title: `Permissions saved for ${saved.name}`, type: 'success' });
      return queryClient.invalidateQueries({ queryKey: organizationKeys.detail(orgId) });
    },
    onError: (error) => toast.add({ title: error.message, type: 'error' }),
  });
}
