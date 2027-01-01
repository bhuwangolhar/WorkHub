import type { AuditLogQuery } from '@workhub/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchAuditLog } from './api';

export function useAuditLog(orgId: string, query: AuditLogQuery) {
  return useQuery({
    queryKey: ['organizations', orgId, 'audit-logs', query],
    queryFn: ({ signal }) => fetchAuditLog(orgId, query, signal),
    placeholderData: keepPreviousData,
    // Other people's actions arrive at any time, so opening the page always asks again.
    staleTime: 0,
  });
}
