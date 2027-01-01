import { z } from 'zod';

/** Whose records: your own, your direct reports', or everyone's. Each needs its own permission. */
export const attendanceScopeSchema = z.enum(['mine', 'team', 'all']).default('mine');

export const attendanceRecordSchema = z
  .object({
    id: z.uuid(),
    memberId: z.uuid(),
    memberName: z.string(),
    /** The calendar day of the check-in, in the organization's time zone. */
    workDate: z.iso.date(),
    checkInAt: z.iso.datetime(),
    checkOutAt: z.iso.datetime().nullable(),
    /** Whole minutes worked. Null while the session is open. */
    minutes: z.number().int().nullable(),
    source: z.enum(['web', 'admin_correction']),
    note: z.string().nullable(),
  })
  .meta({ id: 'AttendanceRecord' });

export const listAttendanceQuerySchema = z
  .object({
    scope: attendanceScopeSchema,
    memberId: z.uuid().optional(),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(31),
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: 'The start date is after the end date',
    path: ['to'],
  });

export const attendanceListResponseSchema = z
  .object({
    items: z.array(attendanceRecordSchema),
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int(),
  })
  .meta({ id: 'AttendanceList' });

export const todayAttendanceResponseSchema = z
  .object({
    workDate: z.iso.date(),
    /** The open session if there is one, otherwise today's record. */
    record: attendanceRecordSchema.nullable(),
  })
  .meta({ id: 'TodayAttendance' });

export const attendanceReportQuerySchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM'),
  scope: attendanceScopeSchema,
  memberId: z.uuid().optional(),
});

export const attendanceReportResponseSchema = z
  .object({
    month: z.string(),
    items: z.array(
      z.object({
        memberId: z.uuid(),
        memberName: z.string(),
        daysPresent: z.number().int(),
        daysCompleted: z.number().int(),
        totalMinutes: z.number().int(),
        /** Sessions over 16 hours, usually a forgotten check-out. */
        longSessions: z.number().int(),
      }),
    ),
  })
  .meta({ id: 'AttendanceReport' });

const instant = z.iso.datetime({ offset: true });

export const correctAttendanceRequestSchema = z
  .object({
    checkInAt: instant.optional(),
    checkOutAt: instant.optional(),
    reason: z.string().trim().min(3, 'Give a reason').max(200),
  })
  .refine((body) => body.checkInAt !== undefined || body.checkOutAt !== undefined, {
    message: 'Send a new check-in or check-out time',
    path: ['checkInAt'],
  })
  .meta({ id: 'CorrectAttendanceRequest' });

export type AttendanceScope = z.infer<typeof attendanceScopeSchema>;
export type AttendanceRecord = z.infer<typeof attendanceRecordSchema>;
export type ListAttendanceQuery = z.infer<typeof listAttendanceQuerySchema>;
export type AttendanceListResponse = z.infer<typeof attendanceListResponseSchema>;
export type TodayAttendanceResponse = z.infer<typeof todayAttendanceResponseSchema>;
export type AttendanceReportQuery = z.infer<typeof attendanceReportQuerySchema>;
export type AttendanceReportResponse = z.infer<typeof attendanceReportResponseSchema>;
export type CorrectAttendanceRequest = z.infer<typeof correctAttendanceRequestSchema>;
