import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { createCors } from './common/middleware/cors';
import { errorHandler } from './common/middleware/error-handler';
import { createHttpLogger } from './common/middleware/http-logger';
import { notFoundHandler } from './common/middleware/not-found';
import { requireAuth } from './common/middleware/require-auth';
import { createAccessTokens } from './common/auth/access-token';
import { createDocsRouter } from './common/openapi/docs-router';
import { noEmailSender, type EmailSender } from './common/email/email-sender';
import type { Env } from './config/env';
import type { Database } from './db/client';
import { createAuthModule } from './modules/auth';
import { createAttendanceRouter } from './modules/attendance';
import { createAuditRouter } from './modules/audit';
import { createDepartmentRouter } from './modules/departments';
import { createHealthModule, type ReadinessCheck } from './modules/health';
import { createInvitationModule } from './modules/invitations';
import { createLeaveRequestRouter, createLeaveRouter } from './modules/leave';
import { createDirectoryRouter, createMemberRouter } from './modules/members';
import { createProfileRouter } from './modules/profiles';
import { createRoleRouter } from './modules/roles';
import { createOrganizationRouter } from './modules/organizations';
import { createSystemModule } from './modules/system';
import { createMyOrganizationsRouter, createTenantGuards } from './modules/tenancy';
import { buildOpenApiDocument } from './openapi';

const JSON_BODY_LIMIT = '100kb';

export interface AppDependencies {
  env: Env;
  logger: Logger;
  readinessChecks?: readonly ReadinessCheck[];
  db?: Database;
  email?: EmailSender;
}

export function createApp({
  env,
  logger,
  readinessChecks = [],
  db,
  email = noEmailSender,
}: AppDependencies): Express {
  const app = express();

  app.set('trust proxy', env.TRUST_PROXY);

  app.use(createHttpLogger(logger));
  app.use(helmet());
  app.use(createCors(env.CORS_ORIGINS));
  app.use(express.json({ limit: JSON_BODY_LIMIT }));
  app.use(cookieParser());

  app.get('/', (_req, res) => {
    const port = (env as { PORT?: number | string }).PORT ?? process.env.PORT ?? 3000;
    res.type('text/plain; charset=utf-8').send(`backend api running on port ${port} 🚀`);
  });

  const healthModule = createHealthModule({ readinessChecks, logger });
  app.use('/', healthModule);
  app.use('/api', healthModule);

  app.use('/api', createDocsRouter(buildOpenApiDocument()));
  if (db) {
    const accessTokens = createAccessTokens({
      secret: env.JWT_ACCESS_SECRET,
      ttlSeconds: env.ACCESS_TOKEN_TTL_SECONDS,
    });
    const authenticated = requireAuth(accessTokens);
    app.use('/api/v1/auth', createAuthModule({ db, env, accessTokens }));
    app.use('/api/v1/me', authenticated, createMyOrganizationsRouter(db));
    // Everything under one organization goes through the tenant guards.
    const guards = createTenantGuards(db);
    const invitations = createInvitationModule({ db, env, accessTokens, guards, email });
    app.use('/api/v1/orgs/:orgId', authenticated, createOrganizationRouter(guards));
    app.use('/api/v1/orgs/:orgId/members', authenticated, createMemberRouter(guards));
    app.use(
      '/api/v1/orgs/:orgId/members/:memberId/profile',
      authenticated,
      createProfileRouter(guards),
    );
    app.use('/api/v1/orgs/:orgId/directory', authenticated, createDirectoryRouter(guards));
    app.use('/api/v1/orgs/:orgId/departments', authenticated, createDepartmentRouter(guards));
    app.use('/api/v1/orgs/:orgId', authenticated, createLeaveRouter(guards));
    app.use(
      '/api/v1/orgs/:orgId/leave-requests',
      authenticated,
      createLeaveRequestRouter(guards, { email, appUrl: env.APP_URL }),
    );
    app.use('/api/v1/orgs/:orgId/attendance', authenticated, createAttendanceRouter(guards));
    app.use('/api/v1/orgs/:orgId/audit-logs', authenticated, createAuditRouter(guards));
    app.use('/api/v1/orgs/:orgId/roles', authenticated, createRoleRouter(guards));
    app.use('/api/v1/orgs/:orgId/invitations', authenticated, invitations.organizationRouter);
    app.use('/api/v1/invitations', invitations.publicRouter);
    app.use('/api/v1/system', createSystemModule(db));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
