import type { Request, Response } from 'express';
import { UnauthorizedError } from '../../common/errors/app-error';
import { clientInfo } from '../../common/http/client-info';
import { getUserId } from '../../common/middleware/require-auth';
import { loginInput, registerOrgInput } from './auth.schemas';
import type { AuthService } from './auth.service';
import { COOKIE_OPTIONS, REFRESH_COOKIE, setRefreshCookie } from './refresh-cookie';
import type { IssuedSession } from './session-issuer';

function readRefreshToken(req: Request): string | undefined {
  const value = (req.cookies as Record<string, unknown>)[REFRESH_COOKIE];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export function createAuthController(service: AuthService, refreshTtlDays: number) {
  function sendSession(res: Response, status: number, issued: IssuedSession): void {
    setRefreshCookie(res, issued.refreshToken, refreshTtlDays);
    res.set('Cache-Control', 'no-store');
    res.status(status).json(issued.session);
  }

  return {
    registerOrg: async (req: Request, res: Response): Promise<void> => {
      const { body } = registerOrgInput.data(req);
      sendSession(res, 201, await service.registerOrganization(body, clientInfo(req)));
    },

    login: async (req: Request, res: Response): Promise<void> => {
      const { body } = loginInput.data(req);
      sendSession(res, 200, await service.login(body, clientInfo(req)));
    },

    refresh: async (req: Request, res: Response): Promise<void> => {
      const token = readRefreshToken(req);
      if (!token) throw new UnauthorizedError('Your session has ended, sign in again');
      sendSession(res, 200, await service.refresh(token, clientInfo(req)));
    },

    logout: async (req: Request, res: Response): Promise<void> => {
      const token = readRefreshToken(req);
      if (token) await service.logout(token);
      res.clearCookie(REFRESH_COOKIE, COOKIE_OPTIONS);
      res.status(204).end();
    },

    me: async (req: Request, res: Response): Promise<void> => {
      res.set('Cache-Control', 'no-store');
      res.status(200).json(await service.getMe(getUserId(req)));
    },
  };
}

export type AuthController = ReturnType<typeof createAuthController>;
