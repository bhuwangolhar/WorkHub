import {
  allocateBalancesRequestSchema,
  createHolidayRequestSchema,
  createLeaveTypeRequestSchema,
  holidayQuerySchema,
  leaveBalanceQuerySchema,
  updateLeaveTypeRequestSchema,
} from '@workhub/shared';
import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../common/middleware/validate';
import type { TenantGuards, TenantHandler } from '../tenancy';
import {
  addHoliday,
  allocateYear,
  createLeaveType,
  listBalances,
  listHolidays,
  listLeaveTypes,
  removeHoliday,
  updateLeaveType,
} from './leave.service';

const createTypeInput = validate({ body: createLeaveTypeRequestSchema });
const updateTypeInput = validate({
  params: z.object({ orgId: z.uuid(), typeId: z.uuid() }),
  body: updateLeaveTypeRequestSchema,
});
const balancesInput = validate({ query: leaveBalanceQuerySchema });
const allocateInput = validate({ body: allocateBalancesRequestSchema });
const holidaysInput = validate({ query: holidayQuerySchema });
const addHolidayInput = validate({ body: createHolidayRequestSchema });
const removeHolidayInput = validate({
  params: z.object({ orgId: z.uuid(), holidayId: z.uuid() }),
});

const readTypes: TenantHandler = async ({ context, tx }) => ({
  body: await listLeaveTypes(tx, context.orgId),
});
const createType: TenantHandler = async ({ context, tx, req }) => ({
  status: 201,
  body: await createLeaveType(tx, context, createTypeInput.data(req).body),
});
const updateType: TenantHandler = async ({ context, tx, req }) => {
  const { params, body } = updateTypeInput.data(req);
  return { body: await updateLeaveType(tx, context, params.typeId, body) };
};
const readBalances: TenantHandler = async ({ context, tx, req }) => ({
  body: await listBalances(tx, context, balancesInput.data(req).query),
});
const allocate: TenantHandler = async ({ context, tx, req }) => ({
  body: await allocateYear(tx, context, allocateInput.data(req).body.year),
});
const readHolidays: TenantHandler = async ({ context, tx, req }) => ({
  body: await listHolidays(tx, context.orgId, holidaysInput.data(req).query.year),
});
const createHoliday: TenantHandler = async ({ context, tx, req }) => ({
  status: 201,
  body: await addHoliday(tx, context, addHolidayInput.data(req).body),
});
const deleteHoliday: TenantHandler = async ({ context, tx, req }) => {
  await removeHoliday(tx, context, removeHolidayInput.data(req).params.holidayId);
  return { status: 204 };
};

/** Mounted at /orgs/:orgId. Every member may read types and holidays. */
export function createLeaveRouter(guards: TenantGuards): Router {
  const router = Router({ mergeParams: true });
  const configure = (handler: TenantHandler) =>
    guards.requirePermission('leave:configure', handler);

  router.get('/leave-types', guards.requireMember(readTypes));
  router.post('/leave-types', createTypeInput, configure(createType));
  router.patch('/leave-types/:typeId', updateTypeInput, configure(updateType));
  // Whose balances may be read depends on the member asked about, so the service decides.
  router.get('/leave-balances', balancesInput, guards.requireMember(readBalances));
  router.post('/leave-balances/allocate', allocateInput, configure(allocate));
  router.get('/holidays', holidaysInput, guards.requireMember(readHolidays));
  router.post('/holidays', addHolidayInput, configure(createHoliday));
  router.delete('/holidays/:holidayId', removeHolidayInput, configure(deleteHoliday));
  return router;
}
