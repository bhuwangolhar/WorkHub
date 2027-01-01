import {
  ERROR_CODES,
  hasPermission,
  type Permission,
  type Profile,
  type UpdateProfileRequest,
} from '@workhub/shared';
import { AppError, ForbiddenError, NotFoundError } from '../../common/errors/app-error';
import type { DbExecutor } from '../../common/unit-of-work';
import { audit, type AuditActor } from '../audit';
import { createDepartmentRepository } from '../departments';
import { createMemberRepository } from '../members';
import { createProfileRepository } from './profile.repository';

interface Actor extends AuditActor {
  permissions: ReadonlySet<Permission>;
}

const invalid = (code: 'INVALID_REFERENCE' | 'MANAGER_CYCLE', message: string) =>
  new AppError({ statusCode: 422, code: ERROR_CODES[code], message });

function editableBy(actor: Actor, memberId: string): Profile['editable'] {
  if (hasPermission(actor.permissions, 'profiles:update_all')) return 'all';
  return actor.memberId === memberId ? 'phone' : 'none';
}

/** Readable by the person, by their direct manager, and with profiles:read_all. */
export async function readProfile(
  db: DbExecutor,
  actor: Actor,
  memberId: string,
): Promise<Profile> {
  const entry = await createMemberRepository(db).findDirectoryEntry(actor.orgId, memberId);
  if (!entry) throw new NotFoundError('Member not found');

  const allowed =
    memberId === actor.memberId ||
    entry.managerMemberId === actor.memberId ||
    hasPermission(actor.permissions, 'profiles:read_all');
  if (!allowed) throw new ForbiddenError('You cannot view this profile');

  const profile = await createProfileRepository(db).findByMember(actor.orgId, memberId);
  return {
    memberId,
    fullName: entry.fullName,
    email: entry.email,
    jobTitle: entry.jobTitle,
    departmentId: entry.departmentId,
    departmentName: entry.departmentName,
    managerMemberId: entry.managerMemberId,
    managerName: entry.managerName,
    phone: profile?.phone ?? null,
    dateOfJoining: profile?.dateOfJoining ?? null,
    employmentType: profile?.employmentType ?? null,
    editable: editableBy(actor, memberId),
  };
}

async function checkDepartment(db: DbExecutor, orgId: string, departmentId: string) {
  if (!(await createDepartmentRepository(db).findById(orgId, departmentId))) {
    throw invalid('INVALID_REFERENCE', 'That department does not exist');
  }
}

async function checkManager(db: DbExecutor, orgId: string, memberId: string, managerId: string) {
  const profiles = createProfileRepository(db);
  await profiles.lockReportingLines(orgId);
  const manager = await createMemberRepository(db).findById(orgId, managerId);
  if (manager?.status !== 'active') {
    throw invalid('INVALID_REFERENCE', 'The manager must be an active member');
  }
  if (await profiles.isInManagerChain(orgId, managerId, memberId)) {
    throw invalid('MANAGER_CYCLE', 'This would make someone their own manager');
  }
}

export async function updateProfile(
  db: DbExecutor,
  actor: Actor,
  memberId: string,
  input: UpdateProfileRequest,
): Promise<Profile> {
  const editable = editableBy(actor, memberId);
  const fields = Object.entries(input).filter(([, value]) => value !== undefined);
  if (editable === 'none' || (editable === 'phone' && fields.some(([key]) => key !== 'phone'))) {
    throw new ForbiddenError('You cannot change these details');
  }
  const { orgId } = actor;
  if (!(await createMemberRepository(db).findById(orgId, memberId))) {
    throw new NotFoundError('Member not found');
  }
  if (input.departmentId) await checkDepartment(db, orgId, input.departmentId);
  if (input.managerMemberId) await checkManager(db, orgId, memberId, input.managerMemberId);

  await createProfileRepository(db).upsert(orgId, memberId, Object.fromEntries(fields));
  await audit.record(db, actor, {
    action: 'profile.updated',
    entityType: 'member',
    entityId: memberId,
    metadata: { fields: fields.map(([key]) => key) },
  });
  return readProfile(db, actor, memberId);
}
