import type { CreateInvitationRequest } from '@workhub/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { toast } from '@/components/ui/toast';
import { useSessionStore } from '@/features/auth/session';
import { organizationKeys } from '@/features/organizations/hooks';
import {
  acceptInvitation,
  createInvitation,
  fetchInvitations,
  previewInvitation,
  revokeInvitation,
} from './api';

export const invitationKeys = {
  list: (orgId: string) => ['organizations', orgId, 'invitations'] as const,
};

export function useInvitations(orgId: string, enabled: boolean) {
  return useQuery({
    queryKey: invitationKeys.list(orgId),
    queryFn: ({ signal }) => fetchInvitations(orgId, signal),
    select: (data) => data.items,
    enabled,
  });
}

export function useCreateInvitation(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateInvitationRequest) => createInvitation(orgId, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: invitationKeys.list(orgId) }),
  });
}

export function useRevokeInvitation(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (invitationId: string) => revokeInvitation(orgId, invitationId),
    onSuccess: () => toast.add({ title: 'Invitation revoked', type: 'success' }),
    onError: (error) => toast.add({ title: error.message, type: 'error' }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: invitationKeys.list(orgId) }),
  });
}

export function useInvitationPreview(token: string) {
  return useQuery({
    queryKey: ['invitation-preview', token],
    queryFn: ({ signal }) => previewInvitation(token, signal),
    // After accepting, asking again would answer "already used".
    staleTime: Infinity,
    enabled: token !== '',
  });
}

/**
 * The follow-up lives here, not in the form: a new user's session replaces the form before a
 * callback passed to mutate() could run.
 */
export function useAcceptInvitation() {
  const queryClient = useQueryClient();
  const store = useSessionStore();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: acceptInvitation,
    onSuccess: ({ orgId, session }) => {
      if (session) store.adopt(session);
      queryClient.removeQueries({ queryKey: organizationKeys.mine });
      toast.add({ title: 'Invitation accepted', type: 'success' });
      void navigate(`/app/${orgId}`, { replace: true });
    },
  });
}
