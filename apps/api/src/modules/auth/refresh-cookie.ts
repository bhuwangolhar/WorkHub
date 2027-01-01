import type { CookieOptions, Response } from 'express';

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
