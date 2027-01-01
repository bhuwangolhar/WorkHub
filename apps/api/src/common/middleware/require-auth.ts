import type { RequestHandler } from 'express';
import type { AccessTokens } from '../auth/access-token';
import { UnauthorizedError } from '../errors/app-error';

const userIds = new WeakMap<object, string>();

export function requireAuth(accessTokens: AccessTokens): RequestHandler {
  return (req, _res, next) => {
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    const userId = scheme === 'Bearer' && token ? accessTokens.verify(token) : null;
    if (!userId) {
      next(new UnauthorizedError());
      return;
    }
    userIds.set(req, userId);
    next();
  };
}

/** For routes that also serve visitors. A token that is sent must still be valid. */
export function optionalAuth(accessTokens: AccessTokens): RequestHandler {
  const required = requireAuth(accessTokens);
  return (req, res, next) => {
    if (req.headers.authorization === undefined) next();
    else void required(req, res, next);
  };
}

export function findUserId(req: object): string | undefined {
  return userIds.get(req);
}

export function getUserId(req: object): string {
  const userId = userIds.get(req);
  if (!userId) throw new Error('The requireAuth() middleware did not run for this route');
  return userId;
}
