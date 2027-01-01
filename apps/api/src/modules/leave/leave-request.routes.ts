import {
  createLeaveRequestSchema,
  leaveDecisionRequestSchema,
  listLeaveRequestsQuerySchema,
  type LeaveRequest,
} from '@workhub/shared';
import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../common/middleware/validate';
import type { TenantGuards, TenantHandler } from '../tenancy';
import { prepareNotification, type Notifier } from './leave-request.notifications';
import {
  applyForLeave,
  cancelRequest,
  decideRequest,
  listRequests,
  readRequest,
} from './leave-request.service';

const params = z.object({ orgId: z.uuid(), requestId: z.uuid() });
const createInput = validate({ body: createLeaveRequestSchema });
const listInput = validate({ query: listLeaveRequestsQuerySchema });
const readInput = validate({ params });
// A decision needs no note, so an absent body is an empty one.
const decisionInput = validate({
  params,
  body: z.preprocess((body) => body ?? {}, leaveDecisionRequestSchema),
});

/** Mounted at /orgs/:orgId/leave-requests. */
export function createLeaveRequestRouter(guards: TenantGuards, notifier: Notifier): Router {
  const router = Router({ mergeParams: true });

  const replyAndNotify = async (
    context: Parameters<TenantHandler>[0],
    request: LeaveRequest,
    status = 200,
  ) => {
    const send = await prepareNotification(context.tx, notifier, context.context, request);
    return {
      status,
      // Only after the commit, so nobody is told about something that was rolled back.
      afterCommit: async () => {
        await send();
        return request;
      },
    };
  };

  const apply: TenantHandler = async (input) => {
    const { body } = createInput.data(input.req);
    const request = await applyForLeave(input.tx, input.context, body);
    return replyAndNotify(input, request, 201);
  };

  const decide = (decision: 'approved' | 'rejected'): TenantHandler => {
    return async (input) => {
      const { params: ids, body } = decisionInput.data(input.req);
      const request = await decideRequest(
        input.tx,
        input.context,
        ids.requestId,
        decision,
        body.note,
      );
      return replyAndNotify(input, request);
    };
  };

  const cancel: TenantHandler = async (input) => {
    const { params: ids, body } = decisionInput.data(input.req);
    const request = await cancelRequest(input.tx, input.context, ids.requestId, body.note);
    return replyAndNotify(input, request);
  };

  const list: TenantHandler = async ({ context, tx, req }) => ({
    body: await listRequests(tx, context, listInput.data(req).query),
  });
  const read: TenantHandler = async ({ context, tx, req }) => ({
    body: await readRequest(tx, context, readInput.data(req).params.requestId),
  });

  router.post('/', createInput, guards.requirePermission('leave:apply', apply));
  // Who may see or decide a request depends on whose it is, so the service decides.
  router.get('/', listInput, guards.requireMember(list));
  router.get('/:requestId', readInput, guards.requireMember(read));
  router.post('/:requestId/approve', decisionInput, guards.requireMember(decide('approved')));
  router.post('/:requestId/reject', decisionInput, guards.requireMember(decide('rejected')));
  router.post('/:requestId/cancel', decisionInput, guards.requireMember(cancel));
  return router;
}
