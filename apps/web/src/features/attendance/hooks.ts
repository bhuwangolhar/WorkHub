import type { AttendanceScope, CorrectAttendanceRequest } from '@workhub/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/toast';
import { saveFile } from '@/lib/save-file';
import {
  downloadReport,
  fetchRecords,
  fetchReport,
  fetchToday,
  patchRecord,
  postSession,
  type RecordsQuery,
} from './api';

const key = (orgId: string) => ['organizations', orgId, 'attendance'] as const;

export function useToday(orgId: string) {
  return useQuery({
    queryKey: [...key(orgId), 'today'],
    queryFn: ({ signal }) => fetchToday(orgId, signal),
    // The day can change, or another device can check out, while the page sits open.
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}

export function useSessionAction(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: 'check-in' | 'check-out') => postSession(orgId, action),
    onSuccess: (_record, action) =>
      toast.add({
        title: action === 'check-in' ? 'Checked in' : 'Checked out',
        type: 'success',
      }),
    onError: (error) => toast.add({ title: error.message, type: 'error' }),
    // After an error too: it usually means the screen was out of date.
    onSettled: () => queryClient.invalidateQueries({ queryKey: key(orgId) }),
  });
}

export function useRecords(orgId: string, query: RecordsQuery) {
  return useQuery({
    queryKey: [...key(orgId), 'records', query],
    queryFn: ({ signal }) => fetchRecords(orgId, query, signal),
    placeholderData: keepPreviousData,
  });
}

export function useReport(orgId: string, month: string, scope: AttendanceScope) {
  return useQuery({
    queryKey: [...key(orgId), 'report', month, scope],
    queryFn: ({ signal }) => fetchReport(orgId, month, scope, signal),
  });
}

export function useExportReport(orgId: string) {
  return useMutation({
    mutationFn: ({ month, scope }: { month: string; scope: AttendanceScope }) =>
      downloadReport(orgId, month, scope),
    onSuccess: (blob, { month }) => saveFile(blob, `attendance-${month}.csv`),
    onError: (error) => toast.add({ title: error.message, type: 'error' }),
  });
}

export function useCorrectRecord(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ recordId, body }: { recordId: string; body: CorrectAttendanceRequest }) =>
      patchRecord(orgId, recordId, body),
    onSuccess: () => {
      toast.add({ title: 'Attendance corrected', type: 'success' });
      return queryClient.invalidateQueries({ queryKey: key(orgId) });
    },
  });
}
