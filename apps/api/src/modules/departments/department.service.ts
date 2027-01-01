import {
  ERROR_CODES,
  type CreateDepartmentRequest,
  type Department,
  type UpdateDepartmentRequest,
} from '@workhub/shared';
import { AppError, NotFoundError } from '../../common/errors/app-error';
import type { DbExecutor } from '../../common/unit-of-work';
import { audit, type AuditActor } from '../audit';
import { createMemberRepository } from '../members';
import { createDepartmentRepository } from './department.repository';

const nameTaken = () =>
  new AppError({
    statusCode: 409,
    code: ERROR_CODES.DEPARTMENT_EXISTS,
    message: 'A department with this name already exists',
  });

async function requireActiveHead(db: DbExecutor, orgId: string, memberId: string | null) {
  if (memberId === null) return;
  // Another organization's member is invisible here, so it fails the same way as a made-up id.
  const member = await createMemberRepository(db).findById(orgId, memberId);
  if (member?.status !== 'active') {
    throw new AppError({
      statusCode: 422,
      code: ERROR_CODES.INVALID_REFERENCE,
      message: 'The head must be an active member',
    });
  }
}

export async function listDepartments(db: DbExecutor, orgId: string): Promise<Department[]> {
  const rows = await createDepartmentRepository(db).list(orgId);
  const members = createMemberRepository(db);
  // Two set-based queries for the whole list, rather than two per department.
  const counts = await members.countByDepartment(orgId);
  const headNames = await members.findNames(
    orgId,
    rows.flatMap((row) => (row.headMemberId ? [row.headMemberId] : [])),
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    headMemberId: row.headMemberId,
    headName: row.headMemberId ? (headNames.get(row.headMemberId) ?? null) : null,
    memberCount: counts.get(row.id) ?? 0,
  }));
}

async function readDepartment(db: DbExecutor, orgId: string, id: string): Promise<Department> {
  const found = (await listDepartments(db, orgId)).find((item) => item.id === id);
  if (!found) throw new NotFoundError('Department not found');
  return found;
}

const record = (
  db: DbExecutor,
  actor: AuditActor,
  action: 'department.created' | 'department.updated' | 'department.deleted',
  id: string,
) => audit.record(db, actor, { action, entityType: 'department', entityId: id });

export async function createDepartment(
  db: DbExecutor,
  actor: AuditActor,
  input: CreateDepartmentRequest,
): Promise<Department> {
  const { orgId } = actor;
  await requireActiveHead(db, orgId, input.headMemberId);
  const row = await createDepartmentRepository(db).create({ orgId, ...input });
  if (!row) throw nameTaken();
  await record(db, actor, 'department.created', row.id);
  return readDepartment(db, orgId, row.id);
}

export async function updateDepartment(
  db: DbExecutor,
  actor: AuditActor,
  id: string,
  input: UpdateDepartmentRequest,
): Promise<Department> {
  const { orgId } = actor;
  const repository = createDepartmentRepository(db);
  if (!(await repository.findById(orgId, id))) throw new NotFoundError('Department not found');
  if (input.name !== undefined) {
    const other = await repository.findByName(orgId, input.name);
    if (other && other.id !== id) throw nameTaken();
  }
  if (input.headMemberId !== undefined) await requireActiveHead(db, orgId, input.headMemberId);

  const changes: Parameters<typeof repository.update>[2] = {};
  if (input.name !== undefined) changes.name = input.name;
  if (input.headMemberId !== undefined) changes.headMemberId = input.headMemberId;
  await repository.update(orgId, id, changes);
  await record(db, actor, 'department.updated', id);
  return readDepartment(db, orgId, id);
}

/** Members of a deleted department simply have none. */
export async function deleteDepartment(
  db: DbExecutor,
  actor: AuditActor,
  id: string,
): Promise<void> {
  if (!(await createDepartmentRepository(db).remove(actor.orgId, id))) {
    throw new NotFoundError('Department not found');
  }
  await record(db, actor, 'department.deleted', id);
}
