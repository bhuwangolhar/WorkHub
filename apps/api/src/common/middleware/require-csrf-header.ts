import type { RequestHandler } from 'express';
import { ForbiddenError } from '../errors/app-error';

/**
 * A custom header can't be added by a cross-site form, and a cross-origin script needs a CORS
 * preflight that only listed origins pass.
 */
export const requireCsrfHeader: RequestHandler = (req, _res, next) => {
  if (!req.headers['x-requested-with']) {
    next(new ForbiddenError('Missing X-Requested-With header'));
    return;
  }
  next();
};
