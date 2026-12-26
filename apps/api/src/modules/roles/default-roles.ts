import { DEFAULT_ROLE_PERMISSIONS, SYSTEM_ROLES, type SystemRole } from '@workhub/shared';
import type { DbExecutor } from '../../common/unit-of-work';
import { createRoleRepository } from './role.repository';

/**
 * Gives an organization its four system roles and returns their ids. Safe to repeat: it adds
 * whatever is missing and removes nothing. Call it inside a transaction.
 */
export async function createDefaultRoles(
  db: DbExecutor,
  orgId: string,
): Promise<Record<SystemRole, string>> {
  const repository = createRoleRepository(db);
  const ids = {} as Record<SystemRole, string>;
  for (const name of SYSTEM_ROLES) {
    ids[name] = await repository.ensureSystemRole(orgId, name);
    await repository.addPermissions(orgId, ids[name], DEFAULT_ROLE_PERMISSIONS[name]);
  }
  return ids;
}
