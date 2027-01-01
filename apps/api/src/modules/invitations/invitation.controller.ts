import type { AcceptInvitationResponse, CreatedInvitation } from '@workhub/shared';
import type { Request, Response } from 'express';
import type { EmailSender } from '../../common/email/email-sender';
import { clientInfo } from '../../common/http/client-info';
import { findUserId } from '../../common/middleware/require-auth';
import { setRefreshCookie } from '../auth';
import type { TenantHandler } from '../tenancy';
import type { InvitationAcceptance } from './invitation.acceptance';
import {
  acceptInvitationInput,
  createInvitationInput,
  previewInvitationInput,
  revokeInvitationInput,
} from './invitation.schemas';
import { createInvitation, listInvitations, revokeInvitation } from './invitation.service';

export function createInvitationHandlers(options: { email: EmailSender; appUrl: string }) {
  const create: TenantHandler = async ({ context, tx, req }) => {
    const { body } = createInvitationInput.data(req);
    const { invitation, token, orgName } = await createInvitation(tx, context, body);
    // After "#", so the token never reaches a server or proxy log.
    const inviteUrl = `${options.appUrl}/accept-invite#token=${token}`;

    return {
      status: 201,
      // Only after the commit, so nobody is mailed a link that was rolled back.
      afterCommit: async (): Promise<CreatedInvitation> => {
        const emailSent = await options.email.send({
          to: invitation.email,
          subject: `You are invited to ${orgName} on WorkHub`,
          text: `You have been invited to join ${orgName} as ${invitation.role}.\n\nAccept within 7 days:\n${inviteUrl}\n`,
        });
        return { ...invitation, inviteUrl, emailSent };
      },
    };
  };

  const list: TenantHandler = async ({ context, tx }) => ({
    body: await listInvitations(tx, context.orgId),
  });

  const revoke: TenantHandler = async ({ context, tx, req }) => {
    const { params } = revokeInvitationInput.data(req);
    await revokeInvitation(tx, context, params.invitationId);
    return { status: 204 };
  };

  return { create, list, revoke };
}

export function createAcceptanceController(
  acceptance: InvitationAcceptance,
  refreshTtlDays: number,
) {
  return {
    preview: async (req: Request, res: Response): Promise<void> => {
      const { body } = previewInvitationInput.data(req);
      res.set('Cache-Control', 'no-store');
      res.json(await acceptance.preview(body.token));
    },

    accept: async (req: Request, res: Response): Promise<void> => {
      const { body } = acceptInvitationInput.data(req);
      const userId = findUserId(req);
      let result: AcceptInvitationResponse;
      if (userId) {
        result = await acceptance.acceptAsUser(body.token, userId, clientInfo(req));
      } else {
        const { orgId, issued } = await acceptance.acceptAsNewUser(body, clientInfo(req));
        setRefreshCookie(res, issued.refreshToken, refreshTtlDays);
        result = { orgId, session: issued.session };
      }
      res.set('Cache-Control', 'no-store');
      res.json(result);
    },
  };
}
