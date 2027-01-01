import {
  isWithin,
  type CreateInvitationRequest,
  type Invitation,
  type InvitationListResponse,
  type Permission,
} from '@workhub/shared';
import { generateOpaqueToken, hashOpaqueToken } from '../../common/auth/opaque-token';
import { ForbiddenError, NotFoundError } from '../../common/errors/app-error';
import type { DbExecutor } from '../../common/unit-of-work';
import { audit, type AuditActor } from '../audit';
import { createMemberRepository } from '../members';
import { createOrganizationRepository } from '../organizations';
import { createRoleRepository } from '../roles';
import { createUserRepository } from '../users';
import { alreadyMember, invitationPending } from './invitation.errors';
import { createInvitationRepository, type InvitationRow } from './invitation.repository';

interface Inviter extends AuditActor {
  role: string;
  permissions: ReadonlySet<Permission>;
}

function toDto(row: InvitationRow, role: string): Invitation {
  return {
    id: row.id,
    email: row.email,
    role,
    status: row.isExpired ? 'expired' : 'pending',
    expiresAt: row.expiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

/** Inviting an address again replaces its open invitation, so only the newest link works. */
export async function createInvitation(
  db: DbExecutor,
  inviter: Inviter,
  input: CreateInvitationRequest,
) {
  if (input.role === 'owner' && inviter.role !== 'owner') {
    throw new ForbiddenError('Only an owner can invite an owner');
  }
  const { orgId } = inviter;
  const user = await createUserRepository(db).findByEmail(input.email);
  if (user && (await createMemberRepository(db).findByUser(orgId, user.id))) throw alreadyMember();

  const roleId = await createRoleRepository(db).findIdByName(orgId, input.role);
  const organization = await createOrganizationRepository(db).findById(orgId);
  if (!roleId || !organization) throw new NotFoundError('Role not found');

  const offered = await createRoleRepository(db).findWithPermissions(orgId, roleId);
  if (!offered || !isWithin(offered.permissions, inviter.permissions)) {
    throw new ForbiddenError('That role can do things you cannot');
  }
  const repository = createInvitationRepository(db);
  await repository.revokeOpenByEmail(orgId, input.email);
  const token = generateOpaqueToken();
  const row = await repository.create({
    orgId,
    email: input.email,
    roleId,
    tokenHash: hashOpaqueToken(token),
    invitedByMemberId: inviter.memberId,
  });
  if (!row) throw invitationPending();
  await audit.record(db, inviter, {
    action: 'invitation.created',
    entityType: 'invitation',
    entityId: row.id,
    metadata: { role: input.role },
  });

  return { invitation: toDto(row, input.role), token, orgName: organization.name };
}

export async function listInvitations(
  db: DbExecutor,
  orgId: string,
): Promise<InvitationListResponse> {
  const rows = await createInvitationRepository(db).listOpen(orgId);
  const roleNames = await createRoleRepository(db).findNamesByIds(rows.map((row) => row.roleId));
  return { items: rows.map((row) => toDto(row, roleNames.get(row.roleId) ?? 'unknown')) };
}

export async function revokeInvitation(
  db: DbExecutor,
  actor: AuditActor,
  id: string,
): Promise<void> {
  if (!(await createInvitationRepository(db).revoke(actor.orgId, id))) {
    throw new NotFoundError('Invitation not found');
  }
  await audit.record(db, actor, {
    action: 'invitation.revoked',
    entityType: 'invitation',
    entityId: id,
  });
}
