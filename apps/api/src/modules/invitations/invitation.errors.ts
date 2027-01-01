import { ERROR_CODES } from '@workhub/shared';
import { AppError } from '../../common/errors/app-error';

export const alreadyMember = () =>
  new AppError({
    statusCode: 409,
    code: ERROR_CODES.ALREADY_MEMBER,
    message: 'This person is already a member of the organization',
  });

export const invitationPending = () =>
  new AppError({
    statusCode: 409,
    code: ERROR_CODES.INVITATION_PENDING,
    message: 'An invitation for this address was just created',
  });

export const invitationInvalid = () =>
  new AppError({
    statusCode: 404,
    code: ERROR_CODES.INVITATION_INVALID,
    message: 'This invitation link is not valid',
  });

export const invitationExpired = () =>
  new AppError({
    statusCode: 422,
    code: ERROR_CODES.INVITATION_EXPIRED,
    message: 'This invitation has expired',
  });

export const invitationRevoked = () =>
  new AppError({
    statusCode: 422,
    code: ERROR_CODES.INVITATION_REVOKED,
    message: 'This invitation is no longer active',
  });

export const invitationUsed = () =>
  new AppError({
    statusCode: 409,
    code: ERROR_CODES.INVITATION_USED,
    message: 'This invitation has already been used',
  });

export const emailMismatch = () =>
  new AppError({
    statusCode: 403,
    code: ERROR_CODES.INVITATION_EMAIL_MISMATCH,
    message: 'This invitation was sent to a different email address',
  });
