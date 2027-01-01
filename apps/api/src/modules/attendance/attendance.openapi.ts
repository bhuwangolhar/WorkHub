import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import {
  attendanceListResponseSchema,
  attendanceRecordSchema,
  attendanceReportQuerySchema,
  attendanceReportResponseSchema,
  correctAttendanceRequestSchema,
  errorResponseSchema,
  listAttendanceQuerySchema,
  todayAttendanceResponseSchema,
} from '@workhub/shared';
import { z } from 'zod';
import { jsonContent } from '../../common/openapi/json-content';

const security = [{ bearerAuth: [] }];
const orgParams = z.object({ orgId: z.uuid() });
const failure = (description: string) => ({ description, ...jsonContent(errorResponseSchema) });
const failures = {
  401: failure('Missing or invalid access token'),
  403: failure('Missing the permission for this action or scope'),
  404: failure('Not found, or you are not a member'),
};

export function registerAttendancePaths(registry: OpenAPIRegistry): void {
  const base = '/api/v1/orgs/{orgId}/attendance';
  const tags = ['Attendance'];
  const record = jsonContent(attendanceRecordSchema);

  registry.registerPath({
    method: 'get',
    path: base,
    tags,
    summary: 'Records by scope: mine, team or all',
    security,
    request: { params: orgParams, query: listAttendanceQuerySchema },
    responses: {
      200: { description: 'One page', ...jsonContent(attendanceListResponseSchema) },
      400: failure('Invalid request'),
      ...failures,
    },
  });
  registry.registerPath({
    method: 'get',
    path: `${base}/report`,
    tags,
    summary: 'Monthly totals per member',
    security,
    request: { params: orgParams, query: attendanceReportQuerySchema },
    responses: {
      200: { description: 'Summary', ...jsonContent(attendanceReportResponseSchema) },
      400: failure('Invalid request'),
      ...failures,
    },
  });
  registry.registerPath({
    method: 'get',
    path: `${base}/report.csv`,
    tags,
    summary: 'The monthly totals as a CSV file',
    security,
    request: { params: orgParams, query: attendanceReportQuerySchema },
    responses: {
      200: { description: 'CSV', content: { 'text/csv': { schema: z.string() } } },
      400: failure('Invalid request'),
      ...failures,
    },
  });
  registry.registerPath({
    method: 'get',
    path: `${base}/today`,
    tags,
    summary: 'Your open session or today’s record',
    security,
    request: { params: orgParams },
    responses: {
      200: { description: 'Today', ...jsonContent(todayAttendanceResponseSchema) },
      ...failures,
    },
  });
  registry.registerPath({
    method: 'post',
    path: `${base}/check-in`,
    tags,
    summary: 'Start today’s session at the server’s time',
    security,
    request: { params: orgParams },
    responses: {
      201: { description: 'Checked in', ...record },
      409: failure('Already checked in, or today is complete'),
      ...failures,
    },
  });
  registry.registerPath({
    method: 'post',
    path: `${base}/check-out`,
    tags,
    summary: 'End the open session',
    security,
    request: { params: orgParams },
    responses: {
      200: { description: 'Checked out', ...record },
      409: failure('Not checked in'),
      ...failures,
    },
  });
  registry.registerPath({
    method: 'patch',
    path: `${base}/{recordId}`,
    tags,
    summary: 'Correct times, with a reason (needs attendance:correct)',
    security,
    request: {
      params: orgParams.extend({ recordId: z.uuid() }),
      body: jsonContent(correctAttendanceRequestSchema),
    },
    responses: {
      200: { description: 'Corrected', ...record },
      400: failure('Invalid request'),
      422: failure('Impossible times'),
      ...failures,
    },
  });
}
