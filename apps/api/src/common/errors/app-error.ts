import { ERROR_CODES, type ErrorCode } from '@workhub/shared';

export interface AppErrorOptions {
  statusCode: number;
  code: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
  cause?: unknown;
}

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: ErrorCode;
  readonly details: Record<string, unknown>;

  constructor(options: AppErrorOptions) {
    super(options.message, { cause: options.cause });
    this.name = 'AppError';
    this.statusCode = options.statusCode;
    this.code = options.code;
    this.details = options.details ?? {};
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found', details: Record<string, unknown> = {}) {
    super({ statusCode: 404, code: ERROR_CODES.NOT_FOUND, message, details });
    this.name = 'NotFoundError';
  }
}

export interface ValidationIssue {
  location: 'body' | 'query' | 'params';
  path: string;
  message: string;
}

export class ValidationError extends AppError {
  constructor(issues: ValidationIssue[]) {
    super({
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
      message: 'Request validation failed',
      details: { issues },
    });
    this.name = 'ValidationError';
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication is required') {
    super({ statusCode: 401, code: ERROR_CODES.UNAUTHORIZED, message });
    this.name = 'UnauthorizedError';
  }
}

export class InvalidCredentialsError extends AppError {
  constructor() {
    // One message for unknown email, wrong password and disabled account.
    super({
      statusCode: 401,
      code: ERROR_CODES.INVALID_CREDENTIALS,
      message: 'Invalid email or password',
    });
    this.name = 'InvalidCredentialsError';
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You are not allowed to do this') {
    super({ statusCode: 403, code: ERROR_CODES.FORBIDDEN, message });
    this.name = 'ForbiddenError';
  }
}

export class EmailTakenError extends AppError {
  constructor() {
    super({
      statusCode: 409,
      code: ERROR_CODES.EMAIL_TAKEN,
      message: 'An account with this email already exists',
    });
    this.name = 'EmailTakenError';
  }
}

export class RateLimitedError extends AppError {
  constructor() {
    super({
      statusCode: 429,
      code: ERROR_CODES.RATE_LIMITED,
      message: 'Too many attempts, try again later',
    });
    this.name = 'RateLimitedError';
  }
}
