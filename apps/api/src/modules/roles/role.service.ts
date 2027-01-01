import {
  isWithin,
  OWNER_ONLY_PERMISSIONS,
  PERMISSIONS,
  SYSTEM_ROLES,
  type Permission,
  type Role,
  type RoleListResponse,
  type SystemRole,
} from '@workhub/shared';
import { ForbiddenError, NotFoundError } from '../../common/errors/app-error';
import type { DbExecutor } from '../../common/unit-of-work';
import { audit, type AuditActor } from '../audit';
import { createRoleRepository, type RoleWithPermissions } from './role.repository';

interface Actor extends AuditActor {
  role: string;
  permissions: ReadonlySet<Permission>;
}

/**
 * The guard rails. The owner role never changes, so an organization can't lose access to anything.
 * Nobody edits their own role, or a role that can do something they can't. What remains can be
 * changed, but only for permissions the actor holds and that aren't reserved for owners.
 */
function changeableBy(actor: Actor, role: RoleWithPermissions): Permission[] {
  if (role.name === 'owner' || role.name === actor.role) return [];
  if (!isWithin(role.permissions, actor.permissions)) return [];
  return PERMISSIONS.filter(
    (permission) =>
      actor.permissions.has(permission) && !OWNER_ONLY_PERMISSIONS.includes(permission),
  );
}

const toDto = (actor: Actor, role: RoleWithPermissions): Role => ({
  id: role.id,
  name: role.name as SystemRole,
  permissions: role.permissions,
  changeable: changeableBy(actor, role),
});

const rank = (name: string) => SYSTEM_ROLES.indexOf(name as SystemRole);

export async function listRoles(db: DbExecutor, actor: Actor): Promise<RoleListResponse> {
  const rows = await createRoleRepository(db).listByOrg(actor.orgId);
  return { items: rows.sort((a, b) => rank(a.name) - rank(b.name)).map((r) => toDto(actor, r)) };
}

export async function replaceRolePermissions(
  db: DbExecutor,
  actor: Actor,
  roleId: string,
  requested: readonly Permission[],
): Promise<Role> {
  const repository = createRoleRepository(db);
  if (!(await repository.lockById(actor.orgId, roleId))) throw new NotFoundError('Role not found');
  const role = (await repository.listByOrg(actor.orgId)).find((item) => item.id === roleId);
  if (!role) throw new NotFoundError('Role not found');

  const changeable = new Set(changeableBy(actor, role));
  if (changeable.size === 0) throw new ForbiddenError('You cannot change this role');

  const wanted = new Set(requested);
  const changed = PERMISSIONS.filter(
    (permission) => wanted.has(permission) !== role.permissions.includes(permission),
  );
  if (!changed.every((permission) => changeable.has(permission))) {
    throw new ForbiddenError('You cannot grant or remove one of these permissions');
  }

  await repository.removeAllPermissions(actor.orgId, roleId);
  await repository.addPermissions(actor.orgId, roleId, [...wanted]);
  if (changed.length > 0) {
    await audit.record(db, actor, {
      action: 'role.permissions_changed',
      entityType: 'role',
      entityId: roleId,
      metadata: {
        added: changed.filter((permission) => wanted.has(permission)),
        removed: changed.filter((permission) => !wanted.has(permission)),
      },
    });
  }
  return toDto(actor, { ...role, permissions: PERMISSIONS.filter((p) => wanted.has(p)) });
}
