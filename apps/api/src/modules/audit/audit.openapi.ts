import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { auditLogQuerySchema, auditLogResponseSchema, errorResponseSchema } from '@workhub/shared';
import { z } from 'zod';
import { jsonContent } from '../../common/openapi/json-content';

const failure = (description: string) => ({ description, ...jsonContent(errorResponseSchema) });

export function registerAuditPaths(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'get',
    path: '/api/v1/orgs/{orgId}/audit-logs',
    tags: ['Audit log'],
    summary: 'Newest first, with filters (needs audit:read)',
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ orgId: z.uuid() }), query: auditLogQuerySchema },
    responses: {
      200: { description: 'One page', ...jsonContent(auditLogResponseSchema) },
      400: failure('Invalid request'),
      401: failure('Missing or invalid access token'),
      403: failure('Missing permission'),
      404: failure('Not found, or you are not a member'),
    },
  });
}
