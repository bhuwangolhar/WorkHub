import { isPermission, toPermissionSet, type Permission } from '@workhub/shared';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { DbExecutor } from '../../common/unit-of-work';
import { rolePermissions, roles } from './role.schema';

export interface RoleWithPermissions {
  id: string;
  name: string;
  isSystem: boolean;
  permissions: Permission[];
}

export function createRoleRepository(db: DbExecutor) {
  return {
    /** Creates a system role unless the organization already has one with this name. */
    async ensureSystemRole(orgId: string, name: string): Promise<string> {
      await db
        .insert(roles)
        .values({ orgId, name, isSystem: true })
        .onConflictDoNothing({ target: [roles.orgId, roles.name] });
      const rows = await db
        .select({ id: roles.id })
        .from(roles)
        .where(and(eq(roles.orgId, orgId), eq(roles.name, name)));
      const row = rows[0];
      if (!row) throw new Error('Role could not be created');
      return row.id;
    },

    /** Holds the role row until commit, so two edits of one role take turns. */
    async lockById(orgId: string, roleId: string): Promise<boolean> {
      const rows = await db
        .select({ id: roles.id })
        .from(roles)
        .where(and(eq(roles.orgId, orgId), eq(roles.id, roleId)))
        .for('update');
      return rows.length > 0;
    },

    async removeAllPermissions(orgId: string, roleId: string): Promise<void> {
      await db
        .delete(rolePermissions)
        .where(and(eq(rolePermissions.orgId, orgId), eq(rolePermissions.roleId, roleId)));
    },

    async addPermissions(
      orgId: string,
      roleId: string,
      permissions: readonly Permission[],
    ): Promise<void> {
      if (permissions.length === 0) return;
      await db
        .insert(rolePermissions)
        .values(permissions.map((permission) => ({ orgId, roleId, permission })))
        .onConflictDoNothing();
    },

    async findIdByName(orgId: string, name: string): Promise<string | undefined> {
      const rows = await db
        .select({ id: roles.id })
        .from(roles)
        .where(and(eq(roles.orgId, orgId), eq(roles.name, name)));
      return rows[0]?.id;
    },

    /** Spans organizations: used to describe the signed-in user's own memberships. */
    async findNamesByIds(ids: readonly string[]): Promise<Map<string, string>> {
      if (ids.length === 0) return new Map();
      const rows = await db
        .select({ id: roles.id, name: roles.name })
        .from(roles)
        .where(inArray(roles.id, [...ids]));
      return new Map(rows.map((row) => [row.id, row.name]));
    },

    async findWithPermissions(orgId: string, roleId: string) {
      const rows = await db
        .select({ name: roles.name, permission: rolePermissions.permission })
        .from(roles)
        .leftJoin(
          rolePermissions,
          and(eq(rolePermissions.orgId, roles.orgId), eq(rolePermissions.roleId, roles.id)),
        )
        .where(and(eq(roles.orgId, orgId), eq(roles.id, roleId)));
      const first = rows[0];
      if (!first) return undefined;
      const stored = rows.flatMap((row) => (row.permission ? [row.permission] : []));
      return { name: first.name, permissions: toPermissionSet(stored) };
    },

    async listByOrg(orgId: string): Promise<RoleWithPermissions[]> {
      const rows = await db
        .select({
          id: roles.id,
          name: roles.name,
          isSystem: roles.isSystem,
          permission: rolePermissions.permission,
        })
        .from(roles)
        .leftJoin(
          rolePermissions,
          and(eq(rolePermissions.orgId, roles.orgId), eq(rolePermissions.roleId, roles.id)),
        )
        .where(eq(roles.orgId, orgId))
        .orderBy(asc(roles.name), asc(rolePermissions.permission));

      const byId = new Map<string, RoleWithPermissions>();
      for (const { permission, ...role } of rows) {
        const entry = byId.get(role.id) ?? { ...role, permissions: [] };
        if (permission && isPermission(permission)) entry.permissions.push(permission);
        byId.set(role.id, entry);
      }
      return [...byId.values()];
    },
  };
}
