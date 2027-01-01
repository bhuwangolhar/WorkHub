import { ERROR_CODES, type ErrorCode } from '@workhub/shared';
import { AppError } from '../../common/errors/app-error';

const failure = (statusCode: number, code: ErrorCode, message: string) =>
  new AppError({ statusCode, code, message });

export const alreadyCheckedIn = (since: string) =>
  failure(409, ERROR_CODES.ALREADY_CHECKED_IN, `You are already checked in since ${since}`);

export const alreadyComplete = () =>
  failure(409, ERROR_CODES.ATTENDANCE_COMPLETE, 'Your attendance for today is already complete');

export const notCheckedIn = () =>
  failure(409, ERROR_CODES.NOT_CHECKED_IN, 'You are not checked in');

export const invalidTimes = (message: string) => failure(422, ERROR_CODES.INVALID_TIMES, message);
