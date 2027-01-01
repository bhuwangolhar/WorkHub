import {
  attendanceListResponseSchema,
  attendanceRecordSchema,
  attendanceReportResponseSchema,
  todayAttendanceResponseSchema,
  type AttendanceScope,
  type CorrectAttendanceRequest,
} from '@workhub/shared';
import { api } from '@/lib/api';

const base = (orgId: string) => `/v1/orgs/${encodeURIComponent(orgId)}/attendance`;

export interface RecordsQuery {
  scope: AttendanceScope;
  from: string;
  to: string;
  page: number;
  pageSize: number;
}

export function fetchToday(orgId: string, signal: AbortSignal) {
  return api.request(`${base(orgId)}/today`, { schema: todayAttendanceResponseSchema, signal });
}

export function postSession(orgId: string, action: 'check-in' | 'check-out') {
  return api.request(`${base(orgId)}/${action}`, {
    method: 'POST',
    schema: attendanceRecordSchema,
  });
}

export function fetchRecords(orgId: string, query: RecordsQuery, signal: AbortSignal) {
  const params = new URLSearchParams({
    scope: query.scope,
    from: query.from,
    to: query.to,
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  return api.request(`${base(orgId)}?${params.toString()}`, {
    schema: attendanceListResponseSchema,
    signal,
  });
}

export function fetchReport(
  orgId: string,
  month: string,
  scope: AttendanceScope,
  signal: AbortSignal,
) {
  return api.request(`${base(orgId)}/report?month=${month}&scope=${scope}`, {
    schema: attendanceReportResponseSchema,
    signal,
  });
}

export function downloadReport(orgId: string, month: string, scope: AttendanceScope) {
  return api.download(`${base(orgId)}/report.csv?month=${month}&scope=${scope}`);
}

export function patchRecord(orgId: string, recordId: string, body: CorrectAttendanceRequest) {
  return api.request(`${base(orgId)}/${encodeURIComponent(recordId)}`, {
    method: 'PATCH',
    body,
    schema: attendanceRecordSchema,
  });
}
