import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import {
  authSessionSchema,
  errorResponseSchema,
  loginRequestSchema,
  meResponseSchema,
  registerOrgRequestSchema,
} from '@workhub/shared';
import { z } from 'zod';
import { jsonContent } from '../../common/openapi/json-content';

const csrfHeader = z.object({ 'x-requested-with': z.string() });
const failure = (description: string) => ({ description, ...jsonContent(errorResponseSchema) });
const session = (description: string) => ({ description, ...jsonContent(authSessionSchema) });

export function registerAuthPaths(registry: OpenAPIRegistry): void {
  const bearer = registry.registerComponent('securitySchemes', 'bearerAuth', {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
  });

  registry.registerPath({
    method: 'post',
    path: '/api/v1/auth/register-org',
    tags: ['Auth'],
    summary: 'Create an account and its organization',
    request: { headers: csrfHeader, body: jsonContent(registerOrgRequestSchema) },
    responses: {
      201: session('Created. Sets the refresh cookie'),
      400: failure('Invalid request'),
      403: failure('Missing CSRF header'),
      409: failure('Email already registered'),
      429: failure('Too many attempts'),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/api/v1/auth/login',
    tags: ['Auth'],
    summary: 'Sign in',
    request: { headers: csrfHeader, body: jsonContent(loginRequestSchema) },
    responses: {
      200: session('Signed in. Sets the refresh cookie'),
      401: failure('Invalid email or password'),
      429: failure('Too many attempts'),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/api/v1/auth/refresh',
    tags: ['Auth'],
    summary: 'Rotate the refresh cookie and get a new access token',
    request: { headers: csrfHeader },
    responses: {
      200: session('Rotated'),
      401: failure('Session ended'),
      429: failure('Too many attempts'),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/api/v1/auth/logout',
    tags: ['Auth'],
    summary: 'Revoke this session',
    request: { headers: csrfHeader },
    responses: { 204: { description: 'Signed out' } },
  });
  registry.registerPath({
    method: 'get',
    path: '/api/v1/auth/me',
    tags: ['Auth'],
    summary: 'The signed-in user and their organizations',
    security: [{ [bearer.name]: [] }],
    responses: {
      200: { description: 'Current user', ...jsonContent(meResponseSchema) },
      401: failure('Missing or invalid access token'),
    },
  });
}
