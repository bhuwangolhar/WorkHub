import { Router, type Request } from 'express';
import type { AccessTokens } from '../../common/auth/access-token';
import { createRateLimiter } from '../../common/middleware/rate-limit';
import { requireAuth } from '../../common/middleware/require-auth';
import { requireCsrfHeader } from '../../common/middleware/require-csrf-header';
import type { AuthController } from './auth.controller';
import { loginInput, registerOrgInput } from './auth.schemas';

export interface AuthRouterOptions {
  accessTokens: AccessTokens;
  rateLimitMax: number;
}

const emailKey = (req: Request): string => loginInput.data(req).body.email.toLowerCase();

export function createAuthRouter(controller: AuthController, options: AuthRouterOptions): Router {
  const { accessTokens, rateLimitMax } = options;
  const registerByIp = createRateLimiter({ limit: rateLimitMax });
  const loginByIp = createRateLimiter({ limit: rateLimitMax * 3, failuresOnly: true });
  // A second key, because a client's IP can be spoofed by calling the API host directly.
  const loginByEmail = createRateLimiter({
    limit: rateLimitMax,
    keyGenerator: emailKey,
    failuresOnly: true,
  });
  const refreshByIp = createRateLimiter({ limit: rateLimitMax * 6 });

  const router = Router();
  router.post(
    '/register-org',
    requireCsrfHeader,
    registerByIp,
    registerOrgInput,
    controller.registerOrg,
  );
  router.post('/login', requireCsrfHeader, loginByIp, loginInput, loginByEmail, controller.login);
  router.post('/refresh', requireCsrfHeader, refreshByIp, controller.refresh);
  router.post('/logout', requireCsrfHeader, controller.logout);
  router.get('/me', requireAuth(accessTokens), controller.me);
  return router;
}
