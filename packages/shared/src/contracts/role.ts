import { z } from 'zod';
import { permissionSchema } from '../permissions';
import { systemRoleSchema } from './member';

export const roleSchema = z
  .object({
    id: z.uuid(),
    name: systemRoleSchema,
    permissions: z.array(permissionSchema),
    /** What the caller may switch on or off for this role. Empty means read-only. */
    changeable: z.array(permissionSchema),
  })
  .meta({ id: 'Role' });

export const roleListResponseSchema = z
  .object({ items: z.array(roleSchema) })
  .meta({ id: 'RoleList' });

export const updateRolePermissionsRequestSchema = z
  .object({ permissions: z.array(permissionSchema).max(100) })
  .meta({ id: 'UpdateRolePermissionsRequest' });

export type Role = z.infer<typeof roleSchema>;
export type RoleListResponse = z.infer<typeof roleListResponseSchema>;
export type UpdateRolePermissionsRequest = z.infer<typeof updateRolePermissionsRequestSchema>;
