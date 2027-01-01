import type { CookieOptions, Request, Response } from 'express';
import type { ClientInfo } from './session-issuer';

export const REFRESH_COOKIE = 'wh_refresh';

// Sent only to the auth routes, and unreadable by page scripts.
export const COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  path: '/api/v1/auth',
};

export function setRefreshCookie(res: Response, token: string, ttlDays: number): void {
  res.cookie(REFRESH_COOKIE, token, { ...COOKIE_OPTIONS, maxAge: ttlDays * 24 * 60 * 60 * 1000 });
}

export function clientInfo(req: Request): ClientInfo {
  return { userAgent: req.get('user-agent')?.slice(0, 255) ?? null, ip: req.ip ?? null };
}
