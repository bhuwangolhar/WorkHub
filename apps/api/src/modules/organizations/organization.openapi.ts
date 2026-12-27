import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import {
  errorResponseSchema,
  myOrganizationsResponseSchema,
  organizationSchema,
  updateOrganizationRequestSchema,
} from '@workhub/shared';
import { z } from 'zod';
import { jsonContent } from '../../common/openapi/json-content';

const security = [{ bearerAuth: [] }];
const params = z.object({ orgId: z.uuid() });
const failure = (description: string) => ({ description, ...jsonContent(errorResponseSchema) });
const organization = { description: 'The organization', ...jsonContent(organizationSchema) };

export function registerOrganizationPaths(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'get',
    path: '/api/v1/me/orgs',
    tags: ['Organizations'],
    summary: 'Organizations the signed-in user belongs to',
    security,
    responses: {
      200: { description: 'Memberships', ...jsonContent(myOrganizationsResponseSchema) },
      401: failure('Missing or invalid access token'),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/api/v1/orgs/{orgId}',
    tags: ['Organizations'],
    summary: 'One organization, with your role and permissions (any member)',
    security,
    request: { params },
    responses: {
      200: organization,
      401: failure('Missing or invalid access token'),
      404: failure('Not found, or you are not a member'),
    },
  });
  registry.registerPath({
    method: 'patch',
    path: '/api/v1/orgs/{orgId}',
    tags: ['Organizations'],
    summary: 'Change organization settings (needs org:update)',
    security,
    request: { params, body: jsonContent(updateOrganizationRequestSchema) },
    responses: {
      200: organization,
      400: failure('Invalid request'),
      401: failure('Missing or invalid access token'),
      403: failure('Missing permission'),
      404: failure('Not found, or you are not a member'),
    },
  });
}
