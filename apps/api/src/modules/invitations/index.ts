import type { Router } from 'express';
import type { AccessTokens } from '../../common/auth/access-token';
import type { EmailSender } from '../../common/email/email-sender';
import type { Env } from '../../config/env';
import type { Database } from '../../db/client';
import { createSessionIssuer } from '../auth';
import type { TenantGuards } from '../tenancy';
import { createInvitationAcceptance } from './invitation.acceptance';
import { createAcceptanceController, createInvitationHandlers } from './invitation.controller';
import { createOrgInvitationRouter, createPublicInvitationRouter } from './invitation.routes';

export { registerInvitationPaths } from './invitation.openapi';

export interface InvitationModuleDependencies {
  db: Database;
  env: Env;
  accessTokens: AccessTokens;
  guards: TenantGuards;
  email: EmailSender;
}

export function createInvitationModule(deps: InvitationModuleDependencies): {
  organizationRouter: Router;
  publicRouter: Router;
} {
  const { db, env, accessTokens, guards, email } = deps;
  const issueSession = createSessionIssuer({
    accessTokens,
    refreshTtlDays: env.REFRESH_TOKEN_TTL_DAYS,
  });
  const controller = createAcceptanceController(
    createInvitationAcceptance(db, issueSession),
    env.REFRESH_TOKEN_TTL_DAYS,
  );
  return {
    organizationRouter: createOrgInvitationRouter(
      guards,
      createInvitationHandlers({ email, appUrl: env.APP_URL }),
      env.AUTH_RATE_LIMIT_MAX,
    ),
    publicRouter: createPublicInvitationRouter(controller, accessTokens, env.AUTH_RATE_LIMIT_MAX),
  };
}
