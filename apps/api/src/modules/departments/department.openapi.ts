import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import {
  createDepartmentRequestSchema,
  departmentListResponseSchema,
  departmentSchema,
  errorResponseSchema,
  updateDepartmentRequestSchema,
} from '@workhub/shared';
import { z } from 'zod';
import { jsonContent } from '../../common/openapi/json-content';

const security = [{ bearerAuth: [] }];
const orgParams = z.object({ orgId: z.uuid() });
const params = orgParams.extend({ departmentId: z.uuid() });
const failure = (description: string) => ({ description, ...jsonContent(errorResponseSchema) });
const failures = {
  401: failure('Missing or invalid access token'),
  403: failure('Missing permission'),
  404: failure('Not found, or you are not a member'),
};
const writeFailures = {
  ...failures,
  400: failure('Invalid request'),
  409: failure('The name is taken'),
  422: failure('The head is not an active member'),
};

export function registerDepartmentPaths(registry: OpenAPIRegistry): void {
  const path = '/api/v1/orgs/{orgId}/departments';
  const tags = ['Departments'];
  registry.registerPath({
    method: 'get',
    path,
    tags,
    summary: 'All departments (any member)',
    security,
    request: { params: orgParams },
    responses: {
      200: { description: 'Departments', ...jsonContent(departmentListResponseSchema) },
      ...failures,
    },
  });
  registry.registerPath({
    method: 'post',
    path,
    tags,
    summary: 'Create (needs departments:manage)',
    security,
    request: { params: orgParams, body: jsonContent(createDepartmentRequestSchema) },
    responses: {
      201: { description: 'Created', ...jsonContent(departmentSchema) },
      ...writeFailures,
    },
  });
  registry.registerPath({
    method: 'patch',
    path: `${path}/{departmentId}`,
    tags,
    summary: 'Rename or set the head (needs departments:manage)',
    security,
    request: { params, body: jsonContent(updateDepartmentRequestSchema) },
    responses: {
      200: { description: 'The department', ...jsonContent(departmentSchema) },
      ...writeFailures,
    },
  });
  registry.registerPath({
    method: 'delete',
    path: `${path}/{departmentId}`,
    tags,
    summary: 'Delete (needs departments:manage)',
    security,
    request: { params },
    responses: { 204: { description: 'Deleted' }, ...failures },
  });
}
