import type { Request, RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { RateLimitedError } from '../errors/app-error';

const WINDOW_MS = 15 * 60 * 1000;

export interface RateLimiterOptions {
  limit: number;
  /** Defaults to the client IP. */
  keyGenerator?: (req: Request) => string;
  /** Count only failed requests. */
  failuresOnly?: boolean;
}

/** In memory and per process: counts reset when the server restarts. */
export function createRateLimiter(options: RateLimiterOptions): RequestHandler {
  return rateLimit({
    windowMs: WINDOW_MS,
    limit: options.limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: options.failuresOnly ?? false,
    ...(options.keyGenerator ? { keyGenerator: options.keyGenerator } : {}),
    handler: (_req, _res, next) => {
      next(new RateLimitedError());
    },
  });
}
