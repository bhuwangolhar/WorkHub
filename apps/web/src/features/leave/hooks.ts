import type { CreateHolidayRequest, CreateLeaveTypeRequest } from '@workhub/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/toast';
import {
  allocateBalances,
  createHoliday,
  deleteHoliday,
  fetchBalances,
  fetchHolidays,
  fetchLeaveTypes,
  saveLeaveType,
} from './api';

const key = (orgId: string) => ['organizations', orgId, 'leave'] as const;

function useRefreshLeave(orgId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: key(orgId) });
}

export function useLeaveTypes(orgId: string) {
  return useQuery({
    queryKey: [...key(orgId), 'types'],
    queryFn: ({ signal }) => fetchLeaveTypes(orgId, signal),
    select: (data) => data.items,
  });
}

export function useBalances(orgId: string, year: number) {
  return useQuery({
    queryKey: [...key(orgId), 'balances', year],
    queryFn: ({ signal }) => fetchBalances(orgId, year, signal),
  });
}

export function useHolidays(orgId: string, year: number) {
  return useQuery({
    queryKey: [...key(orgId), 'holidays', year],
    queryFn: ({ signal }) => fetchHolidays(orgId, year, signal),
    select: (data) => data.items,
  });
}

export function useSaveLeaveType(orgId: string, typeId: string | undefined) {
  const refresh = useRefreshLeave(orgId);
  return useMutation({
    mutationFn: (body: CreateLeaveTypeRequest) => saveLeaveType(orgId, typeId, body),
    onSuccess: () => {
      toast.add({ title: 'Leave type saved', type: 'success' });
      return refresh();
    },
  });
}

export function useAllocate(orgId: string) {
  const refresh = useRefreshLeave(orgId);
  return useMutation({
    mutationFn: (year: number) => allocateBalances(orgId, year),
    onSuccess: ({ created, year }) => {
      toast.add({
        title: created
          ? `${String(created)} balances allocated for ${String(year)}`
          : `Everyone already has balances for ${String(year)}`,
        type: 'success',
      });
      return refresh();
    },
    onError: (error) => toast.add({ title: error.message, type: 'error' }),
  });
}

export function useAddHoliday(orgId: string) {
  const refresh = useRefreshLeave(orgId);
  return useMutation({
    mutationFn: (body: CreateHolidayRequest) => createHoliday(orgId, body),
    onSuccess: () => {
      toast.add({ title: 'Holiday added', type: 'success' });
      return refresh();
    },
  });
}

export function useRemoveHoliday(orgId: string) {
  const refresh = useRefreshLeave(orgId);
  return useMutation({
    mutationFn: (holidayId: string) => deleteHoliday(orgId, holidayId),
    onSuccess: () => toast.add({ title: 'Holiday removed', type: 'success' }),
    onError: (error) => toast.add({ title: error.message, type: 'error' }),
    onSettled: refresh,
  });
}
