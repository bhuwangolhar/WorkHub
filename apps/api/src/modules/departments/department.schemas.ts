import { createDepartmentRequestSchema, updateDepartmentRequestSchema } from '@workhub/shared';
import { z } from 'zod';
import { validate } from '../../common/middleware/validate';

const params = z.object({ orgId: z.uuid(), departmentId: z.uuid() });

export const createDepartmentInput = validate({ body: createDepartmentRequestSchema });
export const updateDepartmentInput = validate({ params, body: updateDepartmentRequestSchema });
export const deleteDepartmentInput = validate({ params });
