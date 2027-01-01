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
        /** Asked for and not yet decided. */
        pendingDays: z.number(),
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

export const LEAVE_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const;
export const leaveStatusSchema = z.enum(LEAVE_STATUSES);

export const createLeaveRequestSchema = z
  .object({
    leaveTypeId: z.uuid('Choose a leave type'),
    startDate: z.iso.date('Choose a start date'),
    endDate: z.iso.date('Choose an end date'),
    reason: z.string().trim().min(3, 'Give a reason').max(500),
  })
  .refine((body) => body.startDate <= body.endDate, {
    message: 'The end date is before the start date',
    path: ['endDate'],
  })
  .meta({ id: 'CreateLeaveRequest' });

export const leaveDecisionRequestSchema = z
  .object({ note: z.string().trim().min(1).max(300).optional() })
  .meta({ id: 'LeaveDecisionRequest' });

export const listLeaveRequestsQuerySchema = z.object({
  scope: z.enum(['mine', 'team', 'all']).default('mine'),
  status: leaveStatusSchema.optional(),
  // Requests touching this period, as a calendar needs.
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const leaveRequestSchema = z
  .object({
    id: z.uuid(),
    memberId: z.uuid(),
    memberName: z.string(),
    leaveTypeId: z.uuid(),
    leaveTypeName: z.string(),
    startDate: z.iso.date(),
    endDate: z.iso.date(),
    /** Working days, excluding days off and holidays, as counted when applying. */
    days: z.number(),
    reason: z.string(),
    status: leaveStatusSchema,
    decidedByName: z.string().nullable(),
    decidedAt: z.iso.datetime().nullable(),
    decisionNote: z.string().nullable(),
    createdAt: z.iso.datetime(),
    /** What the caller may do with it. */
    canDecide: z.boolean(),
    canCancel: z.boolean(),
  })
  .meta({ id: 'LeaveRequest' });

export const leaveRequestDetailSchema = leaveRequestSchema
  .extend({
    history: z.array(
      z.object({
        status: leaveStatusSchema,
        actorName: z.string(),
        note: z.string().nullable(),
        createdAt: z.iso.datetime(),
      }),
    ),
  })
  .meta({ id: 'LeaveRequestDetail' });

export const leaveRequestListResponseSchema = z
  .object({
    items: z.array(leaveRequestSchema),
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int(),
  })
  .meta({ id: 'LeaveRequestList' });

export type LeaveStatus = z.infer<typeof leaveStatusSchema>;
export type CreateLeaveRequest = z.infer<typeof createLeaveRequestSchema>;
export type ListLeaveRequestsQuery = z.infer<typeof listLeaveRequestsQuerySchema>;
export type LeaveRequest = z.infer<typeof leaveRequestSchema>;
export type LeaveRequestDetail = z.infer<typeof leaveRequestDetailSchema>;
export type LeaveRequestListResponse = z.infer<typeof leaveRequestListResponseSchema>;
