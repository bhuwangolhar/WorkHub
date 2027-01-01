import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app';
import { buildSilentLogger, buildTestEnv } from './test/helpers';

const app = createApp({ env: buildTestEnv(), logger: buildSilentLogger() });

describe('API documentation', () => {
  it('documents the public endpoints from the shared schemas', async () => {
    const res = await request(app).get('/api/openapi.json').expect(200);
    const doc = res.body as {
      openapi: string;
      paths: Record<string, unknown>;
      components: { schemas: Record<string, unknown> };
    };
    expect(doc.openapi).toBe('3.1.0');
    expect(Object.keys(doc.paths).sort()).toEqual([
      '/api/health',
      '/api/ready',
      '/api/v1/auth/login',
      '/api/v1/auth/logout',
      '/api/v1/auth/me',
      '/api/v1/auth/refresh',
      '/api/v1/auth/register-org',
      '/api/v1/invitations/accept',
      '/api/v1/invitations/preview',
      '/api/v1/me/orgs',
      '/api/v1/orgs/{orgId}',
      '/api/v1/orgs/{orgId}/attendance',
      '/api/v1/orgs/{orgId}/attendance/check-in',
      '/api/v1/orgs/{orgId}/attendance/check-out',
      '/api/v1/orgs/{orgId}/attendance/report',
      '/api/v1/orgs/{orgId}/attendance/report.csv',
      '/api/v1/orgs/{orgId}/attendance/today',
      '/api/v1/orgs/{orgId}/attendance/{recordId}',
      '/api/v1/orgs/{orgId}/audit-logs',
      '/api/v1/orgs/{orgId}/departments',
      '/api/v1/orgs/{orgId}/departments/{departmentId}',
      '/api/v1/orgs/{orgId}/directory',
      '/api/v1/orgs/{orgId}/holidays',
      '/api/v1/orgs/{orgId}/holidays/{holidayId}',
      '/api/v1/orgs/{orgId}/invitations',
      '/api/v1/orgs/{orgId}/invitations/{invitationId}',
      '/api/v1/orgs/{orgId}/leave-balances',
      '/api/v1/orgs/{orgId}/leave-balances/allocate',
      '/api/v1/orgs/{orgId}/leave-requests',
      '/api/v1/orgs/{orgId}/leave-requests/{requestId}',
      '/api/v1/orgs/{orgId}/leave-requests/{requestId}/approve',
      '/api/v1/orgs/{orgId}/leave-requests/{requestId}/cancel',
      '/api/v1/orgs/{orgId}/leave-requests/{requestId}/reject',
      '/api/v1/orgs/{orgId}/leave-types',
      '/api/v1/orgs/{orgId}/leave-types/{typeId}',
      '/api/v1/orgs/{orgId}/members',
      '/api/v1/orgs/{orgId}/members/{memberId}',
      '/api/v1/orgs/{orgId}/members/{memberId}/profile',
      '/api/v1/orgs/{orgId}/roles',
      '/api/v1/orgs/{orgId}/roles/{roleId}/permissions',
      '/api/v1/system/metadata/{key}',
    ]);
    expect(Object.keys(doc.components.schemas)).toEqual(
      expect.arrayContaining([
        'ErrorResponse',
        'HealthResponse',
        'ReadinessResponse',
        'SystemMetadata',
      ]),
    );
  });

  it('serves Swagger UI', async () => {
    const res = await request(app).get('/api/docs/').expect(200);
    expect(res.text).toContain('swagger-ui');
  });
});
