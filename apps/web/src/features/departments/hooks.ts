import type { CreateDepartmentRequest } from '@workhub/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/toast';
import { organizationKeys } from '@/features/organizations/hooks';
import { createDepartment, deleteDepartment, fetchDepartments, updateDepartment } from './api';

export function useDepartments(orgId: string) {
  return useQuery({
    queryKey: ['organizations', orgId, 'departments'],
    queryFn: ({ signal }) => fetchDepartments(orgId, signal),
    select: (data) => data.items,
  });
}

/** A department's name shows in the directory, profiles and filters, so refresh the whole org. */
function useRefreshOrganization(orgId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: organizationKeys.detail(orgId) });
}

export function useSaveDepartment(orgId: string, departmentId: string | undefined) {
  const refresh = useRefreshOrganization(orgId);
  return useMutation({
    mutationFn: (body: CreateDepartmentRequest) =>
      departmentId ? updateDepartment(orgId, departmentId, body) : createDepartment(orgId, body),
    onSuccess: () => {
      toast.add({ title: 'Department saved', type: 'success' });
      return refresh();
    },
  });
}

export function useDeleteDepartment(orgId: string) {
  const refresh = useRefreshOrganization(orgId);
  return useMutation({
    mutationFn: (id: string) => deleteDepartment(orgId, id),
    onSuccess: () => toast.add({ title: 'Department deleted', type: 'success' }),
    onError: (error) => toast.add({ title: error.message, type: 'error' }),
    onSettled: refresh,
  });
}
