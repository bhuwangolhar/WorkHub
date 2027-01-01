import { ERROR_CODES, type ErrorCode } from '@workhub/shared';
import { AppError } from '../../common/errors/app-error';

const failure = (statusCode: number, code: ErrorCode, message: string) =>
  new AppError({ statusCode, code, message });

export const unknownType = () =>
  failure(422, ERROR_CODES.INVALID_REFERENCE, 'That leave type does not exist');

export const spansYears = () =>
  failure(
    422,
    ERROR_CODES.LEAVE_SPANS_YEARS,
    'A request must start and end in the same year. Apply once for each year.',
  );

export const noWorkingDays = () =>
  failure(422, ERROR_CODES.NO_WORKING_DAYS, 'Those dates contain no working days');

export const insufficientBalance = (available: number) =>
  failure(
    422,
    ERROR_CODES.INSUFFICIENT_BALANCE,
    `Not enough leave left: ${String(Math.max(available, 0))} days available`,
  );

export const overlapping = () =>
  failure(409, ERROR_CODES.LEAVE_OVERLAP, 'These dates overlap another request');

export const notPending = (status: string) =>
  failure(409, ERROR_CODES.LEAVE_NOT_PENDING, `This request is already ${status}`);
