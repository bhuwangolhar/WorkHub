import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { errorResponseSchema, profileSchema, updateProfileRequestSchema } from '@workhub/shared';
import { z } from 'zod';
import { jsonContent } from '../../common/openapi/json-content';

const security = [{ bearerAuth: [] }];
const params = z.object({ orgId: z.uuid(), memberId: z.uuid() });
const failure = (description: string) => ({ description, ...jsonContent(errorResponseSchema) });
const responses = {
  200: { description: 'The profile', ...jsonContent(profileSchema) },
  401: failure('Missing or invalid access token'),
  403: failure('Not yours to see or change'),
  404: failure('Not found, or you are not a member'),
};

export function registerProfilePaths(registry: OpenAPIRegistry): void {
  const path = '/api/v1/orgs/{orgId}/members/{memberId}/profile';
  registry.registerPath({
    method: 'get',
    path,
    tags: ['Profiles'],
    summary: 'Own profile, a direct report’s, or any with profiles:read_all',
    security,
    request: { params },
    responses,
  });
  registry.registerPath({
    method: 'patch',
    path,
    tags: ['Profiles'],
    summary: 'profiles:update_all for any field; your own phone without it',
    security,
    request: { params, body: jsonContent(updateProfileRequestSchema) },
    responses: {
      ...responses,
      400: failure('Invalid request'),
      422: failure('Unknown department or manager, or a reporting loop'),
    },
  });
}
