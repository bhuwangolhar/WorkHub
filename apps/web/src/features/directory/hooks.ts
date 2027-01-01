import type { DirectoryQuery, UpdateProfileRequest } from '@workhub/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/toast';
import { organizationKeys } from '@/features/organizations/hooks';
import { fetchDirectory, fetchProfile, updateProfile } from './api';

export function useDirectory(orgId: string, query: DirectoryQuery) {
  return useQuery({
    queryKey: ['organizations', orgId, 'directory', query],
    queryFn: ({ signal }) => fetchDirectory(orgId, query, signal),
    placeholderData: keepPreviousData,
  });
}

export function useProfile(orgId: string, memberId: string) {
  return useQuery({
    queryKey: ['organizations', orgId, 'profile', memberId],
    queryFn: ({ signal }) => fetchProfile(orgId, memberId, signal),
  });
}

export function useUpdateProfile(orgId: string, memberId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateProfileRequest) => updateProfile(orgId, memberId, body),
    onSuccess: () => {
      toast.add({ title: 'Profile saved', type: 'success' });
      return queryClient.invalidateQueries({ queryKey: organizationKeys.detail(orgId) });
    },
  });
}
