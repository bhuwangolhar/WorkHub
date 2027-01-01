import type { Router } from 'express';
import type { AccessTokens } from '../../common/auth/access-token';
import type { Env } from '../../config/env';
import type { Database } from '../../db/client';
import { createAuthController } from './auth.controller';
import { createAuthRouter } from './auth.routes';
import { createAuthService } from './auth.service';

export { registerAuthPaths } from './auth.openapi';
export { hashPassword } from './password';
export { clientInfo, setRefreshCookie } from './refresh-cookie';
export { createSessionIssuer, toAuthUser, type SessionIssuer } from './session-issuer';

export interface AuthModuleDependencies {
  db: Database;
  env: Env;
  accessTokens: AccessTokens;
}

export function createAuthModule({ db, env, accessTokens }: AuthModuleDependencies): Router {
  const service = createAuthService({
    db,
    accessTokens,
    refreshTtlDays: env.REFRESH_TOKEN_TTL_DAYS,
  });
  return createAuthRouter(createAuthController(service, env.REFRESH_TOKEN_TTL_DAYS), {
    accessTokens,
    rateLimitMax: env.AUTH_RATE_LIMIT_MAX,
  });
}
