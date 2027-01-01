import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import {
  directoryQuerySchema,
  directoryResponseSchema,
  errorResponseSchema,
  listMembersQuerySchema,
  memberListResponseSchema,
  memberSchema,
  updateMemberRequestSchema,
} from '@workhub/shared';
import { z } from 'zod';
import { jsonContent } from '../../common/openapi/json-content';

const security = [{ bearerAuth: [] }];
const orgParams = z.object({ orgId: z.uuid() });
const memberParams = orgParams.extend({ memberId: z.uuid() });
const failure = (description: string) => ({ description, ...jsonContent(errorResponseSchema) });
const failures = {
  400: failure('Invalid request'),
  401: failure('Missing or invalid access token'),
  403: failure('Missing permission, your own membership, or an owner-only change'),
  404: failure('Not found, or you are not a member'),
};

export function registerMemberPaths(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'get',
    path: '/api/v1/orgs/{orgId}/directory',
    tags: ['Directory'],
    summary: 'Active colleagues, searchable (any member)',
    security,
    request: { params: orgParams, query: directoryQuerySchema },
    responses: {
      200: { description: 'One page', ...jsonContent(directoryResponseSchema) },
      400: failures[400],
      401: failures[401],
      404: failures[404],
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/api/v1/orgs/{orgId}/members',
    tags: ['Members'],
    summary: 'Search, filter, sort and page through members (needs members:read)',
    security,
    request: { params: orgParams, query: listMembersQuerySchema },
    responses: {
      200: { description: 'One page of members', ...jsonContent(memberListResponseSchema) },
      ...failures,
    },
  });
  registry.registerPath({
    method: 'patch',
    path: '/api/v1/orgs/{orgId}/members/{memberId}',
    tags: ['Members'],
    summary: 'Change a role (members:update_role) or a status (members:deactivate)',
    security,
    request: { params: memberParams, body: jsonContent(updateMemberRequestSchema) },
    responses: {
      200: { description: 'The member', ...jsonContent(memberSchema) },
      ...failures,
    },
  });
  registry.registerPath({
    method: 'delete',
    path: '/api/v1/orgs/{orgId}/members/{memberId}',
    tags: ['Members'],
    summary: 'Remove a member (needs members:deactivate)',
    security,
    request: { params: memberParams },
    responses: { 204: { description: 'Removed' }, ...failures },
  });
}
