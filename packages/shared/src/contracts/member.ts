import { z } from 'zod';
import { SYSTEM_ROLES } from '../permissions';

export const MEMBER_STATUSES = ['active', 'deactivated'] as const;
export const memberStatusSchema = z.enum(MEMBER_STATUSES);
export const systemRoleSchema = z.enum(SYSTEM_ROLES);

/** A leading "-" means descending. */
export const MEMBER_SORTS = [
  'name',
  '-name',
  'email',
  '-email',
  'role',
  '-role',
  'joinedAt',
  '-joinedAt',
] as const;

export const listMembersQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  role: systemRoleSchema.optional(),
  status: memberStatusSchema.optional(),
  department: z.uuid().optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(MEMBER_SORTS).default('name'),
});

export const memberSchema = z
  .object({
    id: z.uuid(),
    userId: z.uuid(),
    fullName: z.string(),
    email: z.string(),
    role: z.string(),
    status: memberStatusSchema,
    joinedAt: z.iso.datetime(),
  })
  .meta({ id: 'Member' });

export const memberListResponseSchema = z
  .object({
    items: z.array(memberSchema),
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int(),
  })
  .meta({ id: 'MemberList' });

export const updateMemberRequestSchema = z
  .object({ role: systemRoleSchema.optional(), status: memberStatusSchema.optional() })
  .refine((body) => (body.role === undefined) !== (body.status === undefined), {
    message: 'Change either the role or the status',
  })
  .meta({ id: 'UpdateMemberRequest' });

export type MemberStatus = z.infer<typeof memberStatusSchema>;
export type ListMembersQuery = z.infer<typeof listMembersQuerySchema>;
export type MemberSort = ListMembersQuery['sort'];
export type Member = z.infer<typeof memberSchema>;
export type MemberListResponse = z.infer<typeof memberListResponseSchema>;
export type UpdateMemberRequest = z.infer<typeof updateMemberRequestSchema>;
