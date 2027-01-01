import {
  ERROR_CODES,
  isWithin,
  type ListMembersQuery,
  type Member,
  type MemberListResponse,
  type Permission,
  type UpdateMemberRequest,
} from '@workhub/shared';
import { AppError, ForbiddenError, NotFoundError } from '../../common/errors/app-error';
import { isForeignKeyViolation } from '../../common/errors/db-errors';
import type { DbExecutor } from '../../common/unit-of-work';
import { audit, type AuditActor } from '../audit';
import { createRoleRepository } from '../roles';
import { createMemberRepository, type MemberRow } from './member.repository';

interface Actor extends AuditActor {
  permissions: ReadonlySet<Permission>;
}

const memberNotFound = () => new NotFoundError('Member not found');

function toDto(row: MemberRow): Member {
  return {
    id: row.id,
    userId: row.userId,
    fullName: row.fullName,
    email: row.email,
    role: row.roleName,
    status: row.status,
    joinedAt: row.joinedAt.toISOString(),
  };
}

export async function listMembers(
  db: DbExecutor,
  orgId: string,
  query: ListMembersQuery,
): Promise<MemberListResponse> {
  const { rows, total } = await createMemberRepository(db).search(orgId, query);
  return { items: rows.map(toDto), page: query.page, pageSize: query.pageSize, total };
}

/**
 * Locks what a change depends on and applies the rules shared by update and remove.
 * Nobody changes their own membership, and only an owner touches an owner. Together these mean
 * an organization always keeps an active owner: the one making the change.
 */
async function authorizeChange(db: DbExecutor, actor: Actor, memberId: string, newRole?: string) {
  if (memberId === actor.memberId) {
    throw new ForbiddenError('You cannot change your own membership');
  }
  const members = createMemberRepository(db);
  const ownerRoleId = await createRoleRepository(db).findIdByName(actor.orgId, 'owner');
  if (!ownerRoleId) throw new Error('The organization has no owner role');

  // Owners first, always in the same order. Two owners demoting each other then take turns, and
  // the second one finds that it is no longer an owner.
  const owners = await members.lockActiveIdsByRole(actor.orgId, ownerRoleId);
  const target = await members.lockById(actor.orgId, memberId);
  if (!target) throw memberNotFound();

  const touchesOwner = target.roleId === ownerRoleId || newRole === 'owner';
  if (touchesOwner && !owners.has(actor.memberId)) {
    throw new ForbiddenError('Only an owner can do this');
  }
  // Neither the member's current role nor the new one may exceed what the actor can do.
  const roles = createRoleRepository(db);
  const current = await roles.findWithPermissions(actor.orgId, target.roleId);
  const nextId = newRole ? await roles.findIdByName(actor.orgId, newRole) : undefined;
  const next = nextId ? await roles.findWithPermissions(actor.orgId, nextId) : undefined;
  for (const role of [current, next]) {
    if (role && !isWithin(role.permissions, actor.permissions)) {
      throw new ForbiddenError('That role can do things you cannot');
    }
  }
  return { ...target, roleName: current?.name ?? 'unknown' };
}

export async function updateMember(
  db: DbExecutor,
  actor: Actor,
  memberId: string,
  input: UpdateMemberRequest,
): Promise<Member> {
  const target = await authorizeChange(db, actor, memberId, input.role);
  const members = createMemberRepository(db);

  const changes: Parameters<typeof members.update>[2] = {};
  if (input.role) {
    const roleId = await createRoleRepository(db).findIdByName(actor.orgId, input.role);
    if (!roleId) throw new NotFoundError('Role not found');
    changes.roleId = roleId;
  }
  if (input.status) changes.status = input.status;
  await members.update(actor.orgId, memberId, changes);

  const subject = { entityType: 'member', entityId: memberId } as const;
  if (input.role && input.role !== target.roleName) {
    await audit.record(db, actor, {
      action: 'member.role_changed',
      ...subject,
      metadata: { from: target.roleName, to: input.role },
    });
  }
  if (input.status && input.status !== target.status) {
    const action = input.status === 'active' ? 'member.reactivated' : 'member.deactivated';
    await audit.record(db, actor, { action, ...subject });
  }

  const row = await members.findDirectoryEntry(actor.orgId, memberId);
  if (!row) throw memberNotFound();
  return toDto(row);
}

export async function removeMember(db: DbExecutor, actor: Actor, memberId: string) {
  const target = await authorizeChange(db, actor, memberId);
  try {
    await createMemberRepository(db).remove(actor.orgId, memberId);
  } catch (error) {
    // Work records point at the member without a cascade, so history can't be deleted by accident.
    if (!isForeignKeyViolation(error)) throw error;
    throw new AppError({
      statusCode: 409,
      code: ERROR_CODES.MEMBER_HAS_HISTORY,
      message: 'This member has attendance or leave records. Deactivate them instead.',
    });
  }
  await audit.record(db, actor, {
    action: 'member.removed',
    entityType: 'member',
    entityId: memberId,
    metadata: { role: target.roleName },
  });
}
