import { z } from 'zod';

const name = z.string().trim().min(1, 'Enter a name').max(80);

export const departmentSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    headMemberId: z.uuid().nullable(),
    headName: z.string().nullable(),
    memberCount: z.number().int(),
  })
  .meta({ id: 'Department' });

export const departmentListResponseSchema = z
  .object({ items: z.array(departmentSchema) })
  .meta({ id: 'DepartmentList' });

export const createDepartmentRequestSchema = z
  .object({ name, headMemberId: z.uuid().nullable().default(null) })
  .meta({ id: 'CreateDepartmentRequest' });

export const updateDepartmentRequestSchema = z
  .object({ name: name.optional(), headMemberId: z.uuid().nullable().optional() })
  .refine((body) => body.name !== undefined || body.headMemberId !== undefined, {
    message: 'Send at least one change',
  })
  .meta({ id: 'UpdateDepartmentRequest' });

export type Department = z.infer<typeof departmentSchema>;
export type DepartmentListResponse = z.infer<typeof departmentListResponseSchema>;
export type CreateDepartmentRequest = z.infer<typeof createDepartmentRequestSchema>;
export type UpdateDepartmentRequest = z.infer<typeof updateDepartmentRequestSchema>;
