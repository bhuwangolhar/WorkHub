import {
  acceptInvitationResponseSchema,
  createdInvitationSchema,
  invitationListResponseSchema,
  invitationPreviewSchema,
  type AcceptInvitationRequest,
  type CreateInvitationRequest,
} from '@workhub/shared';
import { z } from 'zod';
import { api } from '@/lib/api';

const base = (orgId: string) => `/v1/orgs/${encodeURIComponent(orgId)}/invitations`;

export function fetchInvitations(orgId: string, signal: AbortSignal) {
  return api.request(base(orgId), { schema: invitationListResponseSchema, signal });
}

export function createInvitation(orgId: string, body: CreateInvitationRequest) {
  return api.request(base(orgId), { method: 'POST', body, schema: createdInvitationSchema });
}

export function revokeInvitation(orgId: string, invitationId: string) {
  return api.request(`${base(orgId)}/${encodeURIComponent(invitationId)}`, {
    method: 'DELETE',
    schema: z.undefined(),
  });
}

export function previewInvitation(token: string, signal: AbortSignal) {
  return api.request('/v1/invitations/preview', {
    method: 'POST',
    body: { token },
    schema: invitationPreviewSchema,
    signal,
  });
}

export function acceptInvitation(body: AcceptInvitationRequest) {
  return api.request('/v1/invitations/accept', {
    method: 'POST',
    body,
    schema: acceptInvitationResponseSchema,
  });
}
