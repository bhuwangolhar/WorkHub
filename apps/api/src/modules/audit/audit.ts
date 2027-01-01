import type { AuditAction, AuditEntityType } from '@workhub/shared';
import type { ClientInfo } from '../../common/http/client-info';
import type { DbExecutor } from '../../common/unit-of-work';
import { createAuditRepository } from './audit.repository';

export interface AuditActor {
  orgId: string;
  memberId: string;
  userId: string;
  client: ClientInfo;
}

export interface AuditEvent {
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string;
  /** Ids and names of roles, permissions or fields. Never values a person typed. */
  metadata?: Record<string, string | readonly string[]>;
}

export const audit = {
  /** Pass the transaction that makes the change, so both happen or neither does. */
  async record(db: DbExecutor, actor: AuditActor, event: AuditEvent): Promise<void> {
    await createAuditRepository(db).insert({
      orgId: actor.orgId,
      actorMemberId: actor.memberId,
      actorUserId: actor.userId,
      ip: actor.client.ip,
      userAgent: actor.client.userAgent,
      ...event,
    });
  },
};
