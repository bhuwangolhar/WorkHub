import type { Router } from 'express';
import { createAccessTokens } from '../../common/auth/access-token';
import type { Env } from '../../config/env';
import type { Database } from '../../db/client';
import { createAuthController } from './auth.controller';
import { createAuthRouter } from './auth.routes';
import { createAuthService } from './auth.service';

export { registerAuthPaths } from './auth.openapi';
export { hashPassword } from './password';

export function createAuthModule({ db, env }: { db: Database; env: Env }): Router {
  const accessTokens = createAccessTokens({
    secret: env.JWT_ACCESS_SECRET,
    ttlSeconds: env.ACCESS_TOKEN_TTL_SECONDS,
  });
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
