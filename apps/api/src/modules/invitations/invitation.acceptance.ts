import {
  isWithin,
  type AcceptInvitationRequest,
  type AcceptInvitationResponse,
  type InvitationPreview,
} from '@workhub/shared';
import { randomUUID } from 'node:crypto';
import { hashOpaqueToken } from '../../common/auth/opaque-token';
import {
  EmailTakenError,
  UnauthorizedError,
  ValidationError,
  type ValidationIssue,
} from '../../common/errors/app-error';
import type { ClientInfo } from '../../common/http/client-info';
import { createUnitOfWork, type Transaction } from '../../common/unit-of-work';
import type { Database } from '../../db/client';
import { setInviteTokenContext, setTenantContext } from '../../db/tenant-context';
import { audit } from '../audit';
import { hashPassword, type SessionIssuer } from '../auth';
import { allocateForMember } from '../leave';
import { createMemberRepository } from '../members';
import { createOrganizationRepository } from '../organizations';
import { createRoleRepository } from '../roles';
import { createUserRepository } from '../users';
import {
  alreadyMember,
  emailMismatch,
  invitationExpired,
  invitationInvalid,
  invitationRevoked,
  invitationUsed,
} from './invitation.errors';
import { createInvitationRepository, type InvitationRow } from './invitation.repository';

/** The inviter must still be able to send this invitation, or it is treated as withdrawn. */
async function inviterStillAllowed(tx: Transaction, row: InvitationRow, invitedRole: string) {
  if (!row.invitedByMemberId) return false;
  const inviter = await createMemberRepository(tx).findById(row.orgId, row.invitedByMemberId);
  if (inviter?.status !== 'active') return false;
  const roles = createRoleRepository(tx);
  const role = await roles.findWithPermissions(row.orgId, inviter.roleId);
  if (!role?.permissions.has('members:invite')) return false;
  const offered = await roles.findWithPermissions(row.orgId, row.roleId);
  if (!offered || !isWithin(offered.permissions, role.permissions)) return false;
  return invitedRole !== 'owner' || role.name === 'owner';
}

/** Finds the invitation for a token, enters its organization and checks it can still be used. */
async function openInvitation(tx: Transaction, token: string) {
  const tokenHash = hashOpaqueToken(token);
  await setInviteTokenContext(tx, tokenHash);
  const repository = createInvitationRepository(tx);
  const found = await repository.findByTokenHash(tokenHash);
  if (!found) throw invitationInvalid();

  // Nobody is signed in yet: the organization is set and the user is left empty.
  await setTenantContext(tx, { orgId: found.orgId, userId: '' });
  const row = await repository.lockById(found.orgId, found.id);
  if (!row) throw invitationInvalid();
  if (row.revokedAt) throw invitationRevoked();
  if (row.acceptedAt) throw invitationUsed();
  if (row.isExpired) throw invitationExpired();

  const role = (await createRoleRepository(tx).findNamesByIds([row.roleId])).get(row.roleId);
  if (!role || !(await inviterStillAllowed(tx, row, role))) throw invitationRevoked();
  return { row, role };
}

function requireNewAccountFields(input: AcceptInvitationRequest) {
  const { fullName, password } = input;
  if (fullName && password) return { fullName, password };
  const issues: ValidationIssue[] = [];
  if (!fullName) issues.push({ location: 'body', path: 'fullName', message: 'Enter your name' });
  if (!password) issues.push({ location: 'body', path: 'password', message: 'Choose a password' });
  throw new ValidationError(issues);
}

export function createInvitationAcceptance(db: Database, issueSession: SessionIssuer) {
  const unitOfWork = createUnitOfWork(db);

  async function join(tx: Transaction, row: InvitationRow, userId: string, client: ClientInfo) {
    const members = createMemberRepository(tx);
    if (await members.findByUser(row.orgId, userId)) throw alreadyMember();
    await members.add({ orgId: row.orgId, userId, roleId: row.roleId });
    await createInvitationRepository(tx).markAccepted(row.orgId, row.id);

    const member = await members.findByUser(row.orgId, userId);
    if (!member) throw new Error('The new member could not be read back');
    await allocateForMember(tx, row.orgId, member.id);
    const actor = { orgId: row.orgId, memberId: member.id, userId, client };
    await audit.record(tx, actor, {
      action: 'invitation.accepted',
      entityType: 'invitation',
      entityId: row.id,
    });
  }

  return {
    async preview(token: string): Promise<InvitationPreview> {
      return unitOfWork(async (tx) => {
        const { row, role } = await openInvitation(tx, token);
        const organization = await createOrganizationRepository(tx).findById(row.orgId);
        if (!organization) throw invitationInvalid();
        const user = await createUserRepository(tx).findByEmail(row.email);
        return {
          orgName: organization.name,
          email: row.email,
          role,
          expiresAt: row.expiresAt.toISOString(),
          accountExists: user !== undefined,
        };
      });
    },

    /** For a signed-in user: the account's email must be the invited one. */
    async acceptAsUser(
      token: string,
      userId: string,
      client: ClientInfo,
    ): Promise<AcceptInvitationResponse> {
      return unitOfWork(async (tx) => {
        const { row } = await openInvitation(tx, token);
        const user = await createUserRepository(tx).findById(userId);
        if (!user?.isActive) throw new UnauthorizedError();
        if (user.email.toLowerCase() !== row.email.toLowerCase()) throw emailMismatch();
        await setTenantContext(tx, { orgId: row.orgId, userId });
        await join(tx, row, user.id, client);
        return { orgId: row.orgId, session: null };
      });
    },

    /** For someone without an account: creates it, joins and signs in, all or nothing. */
    async acceptAsNewUser(input: AcceptInvitationRequest, client: ClientInfo) {
      const { fullName, password } = requireNewAccountFields(input);
      // Hash before the transaction: it is slow and needs no database connection.
      const passwordHash = await hashPassword(password);
      return unitOfWork(async (tx) => {
        const { row } = await openInvitation(tx, input.token);
        const user = await createUserRepository(tx).createIfEmailFree({
          email: row.email,
          fullName,
          passwordHash,
        });
        // An existing account joins only after signing in to it.
        if (!user) throw new EmailTakenError();
        await setTenantContext(tx, { orgId: row.orgId, userId: user.id });
        await join(tx, row, user.id, client);
        const issued = await issueSession(tx, user, randomUUID(), client);
        return { orgId: row.orgId, issued };
      });
    },
  };
}

export type InvitationAcceptance = ReturnType<typeof createInvitationAcceptance>;
