import type { MyOrganizationsResponse } from '@workhub/shared';
import { Router } from 'express';
import { getUserId } from '../../common/middleware/require-auth';
import type { Database } from '../../db/client';
import { createTenantContext } from '../../db/tenant-context';
import { listMemberships } from './memberships';

export function createMyOrganizationsRouter(db: Database): Router {
  const { withUser } = createTenantContext(db);
  const router = Router();
  router.get('/orgs', async (req, res) => {
    const userId = getUserId(req);
    const body: MyOrganizationsResponse = {
      organizations: await withUser(userId, (tx) => listMemberships(tx, userId)),
    };
    res.set('Cache-Control', 'no-store');
    res.json(body);
  });
  return router;
}
