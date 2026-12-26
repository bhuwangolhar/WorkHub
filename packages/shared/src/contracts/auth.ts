import { z } from 'zod';

const email = z.string().trim().pipe(z.email().max(254));

export const registerOrgRequestSchema = z
  .object({
    organizationName: z.string().trim().min(2).max(80),
    fullName: z.string().trim().min(1).max(100),
    email,
    password: z.string().min(10).max(128),
  })
  .meta({ id: 'RegisterOrgRequest' });

export const loginRequestSchema = z
  .object({ email, password: z.string().min(1).max(128) })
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
