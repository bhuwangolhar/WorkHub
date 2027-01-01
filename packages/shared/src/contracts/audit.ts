import { z } from 'zod';

export const AUDIT_ACTIONS = [
  'auth.login',
  'organization.created',
  'organization.updated',
  'member.role_changed',
  'member.deactivated',
  'member.reactivated',
  'member.removed',
  'invitation.created',
  'invitation.revoked',
  'invitation.accepted',
  'role.permissions_changed',
  'department.created',
  'department.updated',
  'department.deleted',
  'profile.updated',
  'attendance.corrected',
  'leave.type_created',
  'leave.type_updated',
  'leave.holiday_added',
  'leave.holiday_removed',
  'leave.balances_allocated',
  'leave.request_approved',
  'leave.request_rejected',
  'leave.request_cancelled',
] as const;

export const AUDIT_ENTITY_TYPES = [
  'organization',
  'member',
  'invitation',
  'role',
  'department',
  'attendance',
  'leave_type',
  'holiday',
  'leave_request',
] as const;

export const auditLogQuerySchema = z
  .object({
    actor: z.uuid().optional(),
    action: z.enum(AUDIT_ACTIONS).optional(),
    entity: z.enum(AUDIT_ENTITY_TYPES).optional(),
    // Calendar days in the organization's time zone, both inclusive.
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: 'The start date is after the end date',
    path: ['to'],
  });

export const auditLogEntrySchema = z
  .object({
    id: z.number().int(),
    // Plain strings, so an older web build tolerates newer actions.
    action: z.string(),
    entityType: z.string(),
    entityId: z.uuid().nullable(),
    actorMemberId: z.uuid().nullable(),
    actorName: z.string().nullable(),
    /** Ids, role names, permission and field names. No personal data. */
    metadata: z.record(z.string(), z.unknown()),
    ip: z.string().nullable(),
    userAgent: z.string().nullable(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'AuditLogEntry' });

export const auditLogResponseSchema = z
  .object({
    items: z.array(auditLogEntrySchema),
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int(),
  })
  .meta({ id: 'AuditLog' });

export type AuditAction = (typeof AUDIT_ACTIONS)[number];
export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number];
export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;
export type AuditLogEntry = z.infer<typeof auditLogEntrySchema>;
export type AuditLogResponse = z.infer<typeof auditLogResponseSchema>;
