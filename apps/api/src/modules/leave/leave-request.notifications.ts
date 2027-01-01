import type { LeaveRequest } from '@workhub/shared';
import type { Email, EmailSender } from '../../common/email/email-sender';
import type { DbExecutor } from '../../common/unit-of-work';
import { createMemberRepository } from '../members';

export interface Notifier {
  email: EmailSender;
  appUrl: string;
}

const describe = (request: LeaveRequest) =>
  `${request.leaveTypeName} leave, ${request.startDate} to ${request.endDate} (${String(request.days)} days)`;

/**
 * Works out who to tell while the transaction is open, and returns the sending for after it has
 * committed. The reason is left out: email is no place for it.
 */
export async function prepareNotification(
  db: DbExecutor,
  notifier: Notifier,
  actor: { orgId: string; memberId: string },
  request: LeaveRequest,
): Promise<() => Promise<void>> {
  const members = createMemberRepository(db);
  const link = `${notifier.appUrl}/app/${actor.orgId}/leave`;
  let message: Email | undefined;

  if (request.status === 'pending') {
    const own = await members.findDirectoryEntry(actor.orgId, request.memberId);
    const manager = own?.managerMemberId
      ? await members.findDirectoryEntry(actor.orgId, own.managerMemberId)
      : undefined;
    if (manager?.status === 'active') {
      message = {
        to: manager.email,
        subject: `${request.memberName} asked for leave`,
        text: `${request.memberName} asked for ${describe(request)}.\n\n${link}\n`,
      };
    }
  } else if (request.memberId !== actor.memberId) {
    const requester = await members.findDirectoryEntry(actor.orgId, request.memberId);
    if (requester) {
      message = {
        to: requester.email,
        subject: `Your leave was ${request.status}`,
        text: `Your ${describe(request)} was ${request.status}.\n\n${link}\n`,
      };
    }
  }

  return async () => {
    if (message) await notifier.email.send(message);
  };
}
