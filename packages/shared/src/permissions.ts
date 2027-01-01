import { z } from 'zod';

export const PERMISSIONS = [
  'members:read',
  'members:invite',
  'members:update_role',
  'members:deactivate',
  'roles:manage',
  'departments:manage',
  'profiles:read_all',
  'profiles:update_all',
  'attendance:read_own',
  'attendance:read_team',
  'attendance:read_all',
  'attendance:correct',
  'leave:apply',
  'leave:approve_team',
  'leave:approve_all',
  'leave:configure',
  'documents:read',
  'documents:manage',
  'audit:read',
  'org:update',
  'org:delete',
  'billing:manage',
] as const;

export const permissionSchema = z.enum(PERMISSIONS);
export type Permission = (typeof PERMISSIONS)[number];

export const SYSTEM_ROLES = ['owner', 'admin', 'manager', 'employee'] as const;
export type SystemRole = (typeof SYSTEM_ROLES)[number];

/** Stay with the owner: no other role can be given these. */
export const OWNER_ONLY_PERMISSIONS: readonly Permission[] = ['org:delete', 'billing:manage'];

/**
 * Starting permissions for a new organization. The database is the source of truth at runtime,
 * because an organization can edit its roles later.
 */
export const DEFAULT_ROLE_PERMISSIONS: Readonly<Record<SystemRole, readonly Permission[]>> = {
  owner: PERMISSIONS,
  admin: PERMISSIONS.filter((permission) => !OWNER_ONLY_PERMISSIONS.includes(permission)),
  manager: [
    'members:read',
    'attendance:read_own',
    'attendance:read_team',
    'leave:apply',
    'leave:approve_team',
    'documents:read',
  ],
  employee: ['attendance:read_own', 'leave:apply', 'documents:read'],
};

export function isPermission(value: string): value is Permission {
  return permissionSchema.safeParse(value).success;
}

/** Turns stored strings into a typed set. Unknown values grant nothing. */
export function toPermissionSet(values: Iterable<string>): ReadonlySet<Permission> {
  return new Set([...values].filter(isPermission));
}

export function hasPermission(granted: ReadonlySet<Permission>, required: Permission): boolean {
  return granted.has(required);
}

export function hasAnyPermission(
  granted: ReadonlySet<Permission>,
  required: readonly Permission[],
): boolean {
  return required.some((permission) => granted.has(permission));
}

/** True when `granted` covers every one of `permissions`. Nobody may manage more than they have. */
export function isWithin(
  permissions: Iterable<Permission>,
  granted: ReadonlySet<Permission>,
): boolean {
  return [...permissions].every((permission) => granted.has(permission));
}
