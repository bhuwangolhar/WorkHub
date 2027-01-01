import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import {
  errorResponseSchema,
  roleListResponseSchema,
  roleSchema,
  updateRolePermissionsRequestSchema,
} from '@workhub/shared';
import { z } from 'zod';
import { jsonContent } from '../../common/openapi/json-content';

const security = [{ bearerAuth: [] }];
const orgParams = z.object({ orgId: z.uuid() });
const failure = (description: string) => ({ description, ...jsonContent(errorResponseSchema) });
const failures = {
  401: failure('Missing or invalid access token'),
  403: failure('Missing permission, or a guard rail'),
  404: failure('Not found, or you are not a member'),
};

export function registerRolePaths(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'get',
    path: '/api/v1/orgs/{orgId}/roles',
    tags: ['Roles'],
    summary: 'Roles and their permissions (needs roles:manage)',
    security,
    request: { params: orgParams },
    responses: {
      200: { description: 'Roles', ...jsonContent(roleListResponseSchema) },
      ...failures,
    },
  });
  registry.registerPath({
    method: 'put',
    path: '/api/v1/orgs/{orgId}/roles/{roleId}/permissions',
    tags: ['Roles'],
    summary: 'Replace the permissions of a role (needs roles:manage)',
    security,
    request: {
      params: orgParams.extend({ roleId: z.uuid() }),
      body: jsonContent(updateRolePermissionsRequestSchema),
    },
    responses: {
      200: { description: 'The role', ...jsonContent(roleSchema) },
      400: failure('Invalid request'),
      ...failures,
    },
  });
}
