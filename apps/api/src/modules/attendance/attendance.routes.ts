import { Router } from 'express';
import type { TenantGuards, TenantHandler } from '../tenancy';
import { streamReportCsv } from './attendance.csv';
import { correctInput, listInput, reportInput } from './attendance.schemas';
import {
  checkIn,
  checkOut,
  correctAttendance,
  listAttendance,
  monthlyReport,
  today,
} from './attendance.service';

const readToday: TenantHandler = async ({ context, tx }) => ({ body: await today(tx, context) });

const startSession: TenantHandler = async ({ context, tx }) => ({
  status: 201,
  body: await checkIn(tx, context),
});

const endSession: TenantHandler = async ({ context, tx }) => ({
  body: await checkOut(tx, context),
});

const list: TenantHandler = async ({ context, tx, req }) => ({
  body: await listAttendance(tx, context, listInput.data(req).query),
});

const report: TenantHandler = async ({ context, tx, req }) => ({
  body: await monthlyReport(tx, context, reportInput.data(req).query),
});

const reportCsv: TenantHandler = async ({ context, tx, req }) => {
  const data = await monthlyReport(tx, context, reportInput.data(req).query);
  return { stream: (res) => streamReportCsv(res, data) };
};

const correct: TenantHandler = async ({ context, tx, req }) => {
  const { params, body } = correctInput.data(req);
  return { body: await correctAttendance(tx, context, params.recordId, body) };
};

/** Mounted at /orgs/:orgId/attendance. */
export function createAttendanceRouter(guards: TenantGuards): Router {
  const router = Router({ mergeParams: true });
  // Which permission a read needs depends on its scope, so the service decides.
  router.get('/', listInput, guards.requireMember(list));
  router.get('/report', reportInput, guards.requireMember(report));
  router.get('/report.csv', reportInput, guards.requireMember(reportCsv));
  router.get('/today', guards.requirePermission('attendance:read_own', readToday));
  router.post('/check-in', guards.requirePermission('attendance:read_own', startSession));
  router.post('/check-out', guards.requirePermission('attendance:read_own', endSession));
  router.patch('/:recordId', correctInput, guards.requirePermission('attendance:correct', correct));
  return router;
}
