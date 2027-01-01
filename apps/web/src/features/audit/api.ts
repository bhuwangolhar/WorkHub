import { auditLogResponseSchema, type AuditLogQuery } from '@workhub/shared';
import { api } from '@/lib/api';

export function fetchAuditLog(orgId: string, query: AuditLogQuery, signal: AbortSignal) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value));
  }
  return api.request(`/v1/orgs/${encodeURIComponent(orgId)}/audit-logs?${params.toString()}`, {
    schema: auditLogResponseSchema,
    signal,
  });
}
