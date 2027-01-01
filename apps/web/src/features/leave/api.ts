import {
  allocateBalancesResponseSchema,
  holidayListResponseSchema,
  holidaySchema,
  leaveBalanceListResponseSchema,
  leaveTypeListResponseSchema,
  leaveTypeSchema,
  type CreateHolidayRequest,
  type CreateLeaveTypeRequest,
} from '@workhub/shared';
import { z } from 'zod';
import { api } from '@/lib/api';

const org = (orgId: string) => `/v1/orgs/${encodeURIComponent(orgId)}`;
const nothing = z.undefined();

export const fetchLeaveTypes = (orgId: string, signal: AbortSignal) =>
  api.request(`${org(orgId)}/leave-types`, { schema: leaveTypeListResponseSchema, signal });

export const saveLeaveType = (
  orgId: string,
  typeId: string | undefined,
  body: CreateLeaveTypeRequest,
) =>
  api.request(`${org(orgId)}/leave-types${typeId ? `/${encodeURIComponent(typeId)}` : ''}`, {
    method: typeId ? 'PATCH' : 'POST',
    body,
    schema: leaveTypeSchema,
  });

export const fetchBalances = (orgId: string, year: number, signal: AbortSignal) =>
  api.request(`${org(orgId)}/leave-balances?year=${String(year)}`, {
    schema: leaveBalanceListResponseSchema,
    signal,
  });

export const allocateBalances = (orgId: string, year: number) =>
  api.request(`${org(orgId)}/leave-balances/allocate`, {
    method: 'POST',
    body: { year },
    schema: allocateBalancesResponseSchema,
  });

export const fetchHolidays = (orgId: string, year: number, signal: AbortSignal) =>
  api.request(`${org(orgId)}/holidays?year=${String(year)}`, {
    schema: holidayListResponseSchema,
    signal,
  });

export const createHoliday = (orgId: string, body: CreateHolidayRequest) =>
  api.request(`${org(orgId)}/holidays`, { method: 'POST', body, schema: holidaySchema });

export const deleteHoliday = (orgId: string, holidayId: string) =>
  api.request(`${org(orgId)}/holidays/${encodeURIComponent(holidayId)}`, {
    method: 'DELETE',
    schema: nothing,
  });
