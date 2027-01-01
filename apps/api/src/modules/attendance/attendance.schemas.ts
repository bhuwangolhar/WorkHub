import {
  attendanceReportQuerySchema,
  correctAttendanceRequestSchema,
  listAttendanceQuerySchema,
} from '@workhub/shared';
import { z } from 'zod';
import { validate } from '../../common/middleware/validate';

export const listInput = validate({ query: listAttendanceQuerySchema });
export const reportInput = validate({ query: attendanceReportQuerySchema });
export const correctInput = validate({
  params: z.object({ orgId: z.uuid(), recordId: z.uuid() }),
  body: correctAttendanceRequestSchema,
});
