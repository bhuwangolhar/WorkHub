import { z } from 'zod';

export const EMPLOYMENT_TYPES = ['full_time', 'part_time', 'contract', 'intern'] as const;
export const employmentTypeSchema = z.enum(EMPLOYMENT_TYPES);

export const directoryQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  department: z.uuid().optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

/** What every member may see about a colleague: no phone number or employment details. */
export const directoryEntrySchema = z
  .object({
    memberId: z.uuid(),
    fullName: z.string(),
    email: z.string(),
    jobTitle: z.string().nullable(),
    departmentName: z.string().nullable(),
    managerName: z.string().nullable(),
  })
  .meta({ id: 'DirectoryEntry' });

export const directoryItemSchema = directoryEntrySchema
  .extend({ canViewProfile: z.boolean() })
  .meta({ id: 'DirectoryItem' });

export const directoryResponseSchema = z
  .object({
    items: z.array(directoryItemSchema),
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int(),
  })
  .meta({ id: 'Directory' });

export const profileSchema = directoryEntrySchema
  .extend({
    departmentId: z.uuid().nullable(),
    managerMemberId: z.uuid().nullable(),
    phone: z.string().nullable(),
    dateOfJoining: z.iso.date().nullable(),
    employmentType: employmentTypeSchema.nullable(),
    /** What the caller may change. */
    editable: z.enum(['all', 'phone', 'none']),
  })
  .meta({ id: 'Profile' });

// Omitted means unchanged; null clears.
export const updateProfileRequestSchema = z
  .object({
    jobTitle: z.string().trim().min(1).max(100).nullable().optional(),
    departmentId: z.uuid().nullable().optional(),
    managerMemberId: z.uuid().nullable().optional(),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number')
      .nullable()
      .optional(),
    dateOfJoining: z.iso.date().nullable().optional(),
    employmentType: employmentTypeSchema.nullable().optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'Send at least one change',
  })
  .meta({ id: 'UpdateProfileRequest' });

export type EmploymentType = z.infer<typeof employmentTypeSchema>;
export type DirectoryQuery = z.infer<typeof directoryQuerySchema>;
export type DirectoryEntry = z.infer<typeof directoryEntrySchema>;
export type DirectoryItem = z.infer<typeof directoryItemSchema>;
export type DirectoryResponse = z.infer<typeof directoryResponseSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type UpdateProfileRequest = z.infer<typeof updateProfileRequestSchema>;
