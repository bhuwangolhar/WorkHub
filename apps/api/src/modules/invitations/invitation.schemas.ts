import {
  acceptInvitationRequestSchema,
  createInvitationRequestSchema,
  previewInvitationRequestSchema,
} from '@workhub/shared';
import { z } from 'zod';
import { validate } from '../../common/middleware/validate';

export const createInvitationInput = validate({ body: createInvitationRequestSchema });
export const revokeInvitationInput = validate({
  params: z.object({ orgId: z.uuid(), invitationId: z.uuid() }),
});
export const previewInvitationInput = validate({ body: previewInvitationRequestSchema });
export const acceptInvitationInput = validate({ body: acceptInvitationRequestSchema });
