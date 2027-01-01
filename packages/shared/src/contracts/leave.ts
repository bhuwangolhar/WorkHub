import { z } from 'zod';

const name = z.string().trim().min(1, 'Enter a name').max(80);
const year = z.coerce.number().int().min(2000).max(2100);
const quota = z
  .number()
  .min(0)
  .max(366)
  .refine((value) => Number.isInteger(value * 2), 'Use whole or half days');

export const leaveTypeSchema = z
  .object({ id: z.uuid(), name: z.string(), annualQuotaDays: z.number(), isPaid: z.boolean() })
  .meta({ id: 'LeaveType' });

export const leaveTypeListResponseSchema = z
  .object({ items: z.array(leaveTypeSchema) })
  .meta({ id: 'LeaveTypeList' });

export const createLeaveTypeRequestSchema = z
  .object({ name, annualQuotaDays: quota, isPaid: z.boolean() })
  .meta({ id: 'CreateLeaveTypeRequest' });

export const updateLeaveTypeRequestSchema = z
  .object({
    name: name.optional(),
    annualQuotaDays: quota.optional(),
    isPaid: z.boolean().optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'Send at least one change',
  })
  .meta({ id: 'UpdateLeaveTypeRequest' });

export const leaveBalanceQuerySchema = z.object({
  /** Omitted means your own. */
  memberId: z.uuid().optional(),
  year: year.optional(),
});

export const leaveBalanceListResponseSchema = z
  .object({
    memberId: z.uuid(),
    year: z.number().int(),
    items: z.array(
      z.object({
        leaveTypeId: z.uuid(),
        leaveTypeName: z.string(),
        allocatedDays: z.number(),
        usedDays: z.number(),
        remainingDays: z.number(),
      }),
    ),
  })
  .meta({ id: 'LeaveBalanceList' });

export const allocateBalancesRequestSchema = z
  .object({ year: z.number().int().min(2000).max(2100) })
  .meta({ id: 'AllocateBalancesRequest' });

export const allocateBalancesResponseSchema = z
  .object({ year: z.number().int(), created: z.number().int() })
  .meta({ id: 'AllocateBalancesResponse' });

export const holidayQuerySchema = z.object({ year: year.optional() });

export const holidaySchema = z
  .object({ id: z.uuid(), date: z.iso.date(), name: z.string() })
  .meta({ id: 'Holiday' });

export const holidayListResponseSchema = z
  .object({ year: z.number().int(), items: z.array(holidaySchema) })
  .meta({ id: 'HolidayList' });

export const createHolidayRequestSchema = z
  .object({ date: z.iso.date('Choose a date'), name })
  .meta({ id: 'CreateHolidayRequest' });

export type LeaveType = z.infer<typeof leaveTypeSchema>;
export type CreateLeaveTypeRequest = z.infer<typeof createLeaveTypeRequestSchema>;
export type UpdateLeaveTypeRequest = z.infer<typeof updateLeaveTypeRequestSchema>;
export type LeaveBalanceListResponse = z.infer<typeof leaveBalanceListResponseSchema>;
export type Holiday = z.infer<typeof holidaySchema>;
export type HolidayListResponse = z.infer<typeof holidayListResponseSchema>;
export type CreateHolidayRequest = z.infer<typeof createHolidayRequestSchema>;
