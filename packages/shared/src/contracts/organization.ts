import { z } from 'zod';
import { permissionSchema } from '../permissions';
import { membershipSchema } from './auth';

const isTimeZone = (value: string): boolean => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

export const organizationSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    slug: z.string(),
    plan: z.enum(['free', 'pro']),
    timezone: z.string(),
    workingDays: z.array(z.number().int().min(1).max(7)),
    // The caller's own role and permissions in this organization.
    role: z.string(),
    permissions: z.array(permissionSchema),
  })
  .meta({ id: 'Organization' });

export const updateOrganizationRequestSchema = z
  .object({
    name: z.string().trim().min(2, 'Use at least 2 characters').max(80).optional(),
    timezone: z.string().max(64).refine(isTimeZone, 'Unknown time zone').optional(),
    workingDays: z
      .array(z.number().int().min(1).max(7))
      .min(1, 'Choose at least one day')
      .max(7)
      .refine((days) => new Set(days).size === days.length, 'Days must not repeat')
      .optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'Provide at least one field to change',
  })
  .meta({ id: 'UpdateOrganizationRequest' });

export const myOrganizationsResponseSchema = z
  .object({ organizations: z.array(membershipSchema) })
  .meta({ id: 'MyOrganizations' });

export type Organization = z.infer<typeof organizationSchema>;
export type UpdateOrganizationRequest = z.infer<typeof updateOrganizationRequestSchema>;
export type MyOrganizationsResponse = z.infer<typeof myOrganizationsResponseSchema>;
