import { z } from 'zod';
import { authSessionSchema, emailSchema, registerOrgRequestSchema } from './auth';
import { systemRoleSchema } from './member';

export const createInvitationRequestSchema = z
  .object({ email: emailSchema, role: systemRoleSchema })
  .meta({ id: 'CreateInvitationRequest' });

export const invitationSchema = z
  .object({
    id: z.uuid(),
    email: z.string(),
    role: z.string(),
    status: z.enum(['pending', 'expired']),
    expiresAt: z.iso.datetime(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'Invitation' });

export const invitationListResponseSchema = z
  .object({ items: z.array(invitationSchema) })
  .meta({ id: 'InvitationList' });

/** The link holds the only copy of the token, so it is returned once, at creation. */
export const createdInvitationSchema = invitationSchema
  .extend({ inviteUrl: z.url(), emailSent: z.boolean() })
  .meta({ id: 'CreatedInvitation' });

const token = z.string().min(20).max(100);

export const previewInvitationRequestSchema = z
  .object({ token })
  .meta({ id: 'PreviewInvitationRequest' });

export const invitationPreviewSchema = z
  .object({
    orgName: z.string(),
    email: z.string(),
    role: z.string(),
    expiresAt: z.iso.datetime(),
    accountExists: z.boolean(),
  })
  .meta({ id: 'InvitationPreview' });

// A signed-in user sends the token alone. A new user also sends a name and a password.
export const acceptInvitationRequestSchema = z
  .object({
    token,
    fullName: registerOrgRequestSchema.shape.fullName.optional(),
    password: registerOrgRequestSchema.shape.password.optional(),
  })
  .meta({ id: 'AcceptInvitationRequest' });

export const acceptInvitationResponseSchema = z
  .object({
    orgId: z.uuid(),
    // Set only when a new account was created, together with the refresh cookie.
    session: authSessionSchema.nullable(),
  })
  .meta({ id: 'AcceptInvitationResponse' });

export type CreateInvitationRequest = z.infer<typeof createInvitationRequestSchema>;
export type Invitation = z.infer<typeof invitationSchema>;
export type InvitationListResponse = z.infer<typeof invitationListResponseSchema>;
export type CreatedInvitation = z.infer<typeof createdInvitationSchema>;
export type InvitationPreview = z.infer<typeof invitationPreviewSchema>;
export type AcceptInvitationRequest = z.infer<typeof acceptInvitationRequestSchema>;
export type AcceptInvitationResponse = z.infer<typeof acceptInvitationResponseSchema>;
