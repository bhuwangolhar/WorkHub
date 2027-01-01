import type {
  ListMembersQuery,
  MemberListResponse,
  SystemRole,
  UpdateMemberRequest,
} from '@workhub/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/toast';
import { deleteMember, fetchMembers, patchMember } from './api';

export const memberKeys = {
  all: (orgId: string) => ['organizations', orgId, 'members'] as const,
  list: (orgId: string, query: ListMembersQuery) =>
    ['organizations', orgId, 'members', query] as const,
};

export function useMembers(orgId: string, query: ListMembersQuery, enabled: boolean) {
  return useQuery({
    queryKey: memberKeys.list(orgId, query),
    queryFn: ({ signal }) => fetchMembers(orgId, query, signal),
    // Keeps the current page on screen while the next one loads.
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** Optimistic: the new role shows at once and is taken back if the server refuses. */
export function useChangeRole(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: SystemRole }) =>
      patchMember(orgId, memberId, { role }),
    onMutate: async ({ memberId, role }) => {
      const queryKey = memberKeys.all(orgId);
      // A list request already in flight would overwrite the optimistic value with the old one.
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueriesData<MemberListResponse>({ queryKey });
      queryClient.setQueriesData<MemberListResponse>(
        { queryKey },
        (list) =>
          list && {
            ...list,
            items: list.items.map((item) => (item.id === memberId ? { ...item, role } : item)),
          },
      );
      return { previous };
    },
    onSuccess: () => toast.add({ title: 'Role updated', type: 'success' }),
    onError: (error, _variables, context) => {
      context?.previous.forEach(([key, data]) => queryClient.setQueryData(key, data));
      toast.add({ title: error.message, type: 'error' });
    },
    // Success or failure, finish by reading what the server really holds.
    onSettled: () => queryClient.invalidateQueries({ queryKey: memberKeys.all(orgId) }),
  });
}

export function useChangeStatus(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ memberId, ...body }: { memberId: string } & UpdateMemberRequest) =>
      patchMember(orgId, memberId, body),
    onSuccess: (member) =>
      toast.add({
        title: member.status === 'active' ? 'Member reactivated' : 'Member deactivated',
        type: 'success',
      }),
    onError: (error) => toast.add({ title: error.message, type: 'error' }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: memberKeys.all(orgId) }),
  });
}

export function useRemoveMember(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) => deleteMember(orgId, memberId),
    onSuccess: () => toast.add({ title: 'Member removed', type: 'success' }),
    onError: (error) => toast.add({ title: error.message, type: 'error' }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: memberKeys.all(orgId) }),
  });
}
