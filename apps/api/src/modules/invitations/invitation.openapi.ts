import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import {
  acceptInvitationRequestSchema,
  acceptInvitationResponseSchema,
  createdInvitationSchema,
  createInvitationRequestSchema,
  errorResponseSchema,
  invitationListResponseSchema,
  invitationPreviewSchema,
  previewInvitationRequestSchema,
} from '@workhub/shared';
import { z } from 'zod';
import { jsonContent } from '../../common/openapi/json-content';

const security = [{ bearerAuth: [] }];
const orgParams = z.object({ orgId: z.uuid() });
const csrfHeader = z.object({ 'x-requested-with': z.string() });
const failure = (description: string) => ({ description, ...jsonContent(errorResponseSchema) });
const guarded = {
  401: failure('Missing or invalid access token'),
  403: failure('Missing permission'),
  404: failure('Not found, or you are not a member'),
};
const unusable = {
  404: failure('Unknown token'),
  409: failure('Already used, already a member, or sign in first'),
  422: failure('Expired or withdrawn'),
  429: failure('Too many attempts'),
};

export function registerInvitationPaths(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'get',
    path: '/api/v1/orgs/{orgId}/invitations',
    tags: ['Invitations'],
    summary: 'Open invitations (needs members:invite)',
    security,
    request: { params: orgParams },
    responses: {
      200: { description: 'Invitations', ...jsonContent(invitationListResponseSchema) },
      ...guarded,
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/api/v1/orgs/{orgId}/invitations',
    tags: ['Invitations'],
    summary: 'Invite by email, replacing any open invitation (needs members:invite)',
    security,
    request: { params: orgParams, body: jsonContent(createInvitationRequestSchema) },
    responses: {
      201: { description: 'Created', ...jsonContent(createdInvitationSchema) },
      400: failure('Invalid request'),
      409: failure('Already a member'),
      429: failure('Too many attempts'),
      ...guarded,
    },
  });
  registry.registerPath({
    method: 'delete',
    path: '/api/v1/orgs/{orgId}/invitations/{invitationId}',
    tags: ['Invitations'],
    summary: 'Revoke an open invitation (needs members:invite)',
    security,
    request: { params: orgParams.extend({ invitationId: z.uuid() }) },
    responses: { 204: { description: 'Revoked' }, ...guarded },
  });
  registry.registerPath({
    method: 'post',
    path: '/api/v1/invitations/preview',
    tags: ['Invitations'],
    summary: 'What a link would do, before accepting it',
    request: { headers: csrfHeader, body: jsonContent(previewInvitationRequestSchema) },
    responses: {
      200: { description: 'The invitation', ...jsonContent(invitationPreviewSchema) },
      ...unusable,
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/api/v1/invitations/accept',
    tags: ['Invitations'],
    summary: 'Accept while signed in, or create an account and accept',
    request: { headers: csrfHeader, body: jsonContent(acceptInvitationRequestSchema) },
    responses: {
      200: { description: 'Joined', ...jsonContent(acceptInvitationResponseSchema) },
      400: failure('Invalid request'),
      401: failure('The access token sent is not valid'),
      403: failure('Signed in with a different email'),
      ...unusable,
    },
  });
}
