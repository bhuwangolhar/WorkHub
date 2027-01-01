import { z } from 'zod';

export const emailSchema = z.string().trim().pipe(z.email('Enter a valid email address').max(254));

export const registerOrgRequestSchema = z
  .object({
    organizationName: z.string().trim().min(2, 'Use at least 2 characters').max(80),
    fullName: z.string().trim().min(1, 'Enter your name').max(100),
    email: emailSchema,
    password: z.string().min(10, 'Use at least 10 characters').max(128),
  })
  .meta({ id: 'RegisterOrgRequest' });

export const loginRequestSchema = z
  .object({ email: emailSchema, password: z.string().min(1, 'Enter your password').max(128) })
  .meta({ id: 'LoginRequest' });

export const authUserSchema = z
  .object({ id: z.uuid(), email: z.string(), fullName: z.string() })
  .meta({ id: 'AuthUser' });

export const authSessionSchema = z
  .object({ accessToken: z.string(), expiresInSeconds: z.number().int(), user: authUserSchema })
  .meta({ id: 'AuthSession' });

export const membershipSchema = z
  .object({ orgId: z.uuid(), orgName: z.string(), orgSlug: z.string(), role: z.string() })
  .meta({ id: 'Membership' });

export const meResponseSchema = z
  .object({ user: authUserSchema, memberships: z.array(membershipSchema) })
  .meta({ id: 'MeResponse' });

export type RegisterOrgRequest = z.infer<typeof registerOrgRequestSchema>;
export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type AuthUser = z.infer<typeof authUserSchema>;
export type AuthSession = z.infer<typeof authSessionSchema>;
export type Membership = z.infer<typeof membershipSchema>;
export type MeResponse = z.infer<typeof meResponseSchema>;
