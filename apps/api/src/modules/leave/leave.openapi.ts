import type { OpenAPIRegistry, RouteConfig } from '@asteasolutions/zod-to-openapi';
import {
  allocateBalancesRequestSchema,
  allocateBalancesResponseSchema,
  createHolidayRequestSchema,
  createLeaveRequestSchema,
  createLeaveTypeRequestSchema,
  errorResponseSchema,
  holidayListResponseSchema,
  holidayQuerySchema,
  holidaySchema,
  leaveBalanceListResponseSchema,
  leaveBalanceQuerySchema,
  leaveDecisionRequestSchema,
  leaveRequestDetailSchema,
  leaveRequestListResponseSchema,
  leaveRequestSchema,
  leaveTypeListResponseSchema,
  leaveTypeSchema,
  listLeaveRequestsQuerySchema,
  updateLeaveTypeRequestSchema,
} from '@workhub/shared';
import { z } from 'zod';
import { jsonContent } from '../../common/openapi/json-content';

const orgParams = z.object({ orgId: z.uuid() });
const failure = (description: string) => ({ description, ...jsonContent(errorResponseSchema) });
const failures = {
  400: failure('Invalid request'),
  401: failure('Missing or invalid access token'),
  403: failure('Missing permission'),
  404: failure('Not found, or you are not a member'),
  409: failure('Taken, overlapping, or no longer pending'),
  422: failure('Not enough balance, no working days, or an unknown type'),
};

export function registerLeavePaths(registry: OpenAPIRegistry): void {
  const add = (
    method: RouteConfig['method'],
    suffix: string,
    summary: string,
    request: RouteConfig['request'],
    success: RouteConfig['responses'],
  ) =>
    registry.registerPath({
      method,
      path: `/api/v1/orgs/{orgId}/${suffix}`,
      tags: ['Leave'],
      summary,
      security: [{ bearerAuth: [] }],
      request: { params: orgParams, ...request },
      responses: { ...success, ...failures },
    });
  const ok = (schema: z.ZodType, status = 200) => ({
    [status]: { description: 'Success', ...jsonContent(schema) },
  });

  const requestParams = { params: orgParams.extend({ requestId: z.uuid() }) };
  add(
    'post',
    'leave-requests',
    'Apply for leave (leave:apply)',
    { body: jsonContent(createLeaveRequestSchema) },
    ok(leaveRequestSchema, 201),
  );
  add(
    'get',
    'leave-requests',
    'Requests by scope: mine, team or all',
    { query: listLeaveRequestsQuerySchema },
    ok(leaveRequestListResponseSchema),
  );
  add(
    'get',
    'leave-requests/{requestId}',
    'One request with its status history',
    requestParams,
    ok(leaveRequestDetailSchema),
  );
  for (const action of ['approve', 'reject', 'cancel']) {
    add(
      'post',
      `leave-requests/{requestId}/${action}`,
      `${action[0]?.toUpperCase() ?? ''}${action.slice(1)} a request`,
      { ...requestParams, body: jsonContent(leaveDecisionRequestSchema) },
      ok(leaveRequestSchema),
    );
  }
  add('get', 'leave-types', 'Leave types', {}, ok(leaveTypeListResponseSchema));
  add(
    'post',
    'leave-types',
    'Add a type and allocate this year (leave:configure)',
    { body: jsonContent(createLeaveTypeRequestSchema) },
    ok(leaveTypeSchema, 201),
  );
  add(
    'patch',
    'leave-types/{typeId}',
    'Change a type (leave:configure)',
    {
      params: orgParams.extend({ typeId: z.uuid() }),
      body: jsonContent(updateLeaveTypeRequestSchema),
    },
    ok(leaveTypeSchema),
  );
  add(
    'get',
    'leave-balances',
    'Balances for a year, yours by default',
    { query: leaveBalanceQuerySchema },
    ok(leaveBalanceListResponseSchema),
  );
  add(
    'post',
    'leave-balances/allocate',
    'Create missing balances for a year (leave:configure)',
    { body: jsonContent(allocateBalancesRequestSchema) },
    ok(allocateBalancesResponseSchema),
  );
  add(
    'get',
    'holidays',
    'Holidays in a year',
    { query: holidayQuerySchema },
    ok(holidayListResponseSchema),
  );
  add(
    'post',
    'holidays',
    'Add a holiday (leave:configure)',
    { body: jsonContent(createHolidayRequestSchema) },
    ok(holidaySchema, 201),
  );
  add(
    'delete',
    'holidays/{holidayId}',
    'Remove a holiday (leave:configure)',
    { params: orgParams.extend({ holidayId: z.uuid() }) },
    { 204: { description: 'Removed' } },
  );
}
