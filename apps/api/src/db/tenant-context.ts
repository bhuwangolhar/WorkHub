import { sql } from 'drizzle-orm';
import { createUnitOfWork, type Transaction } from '../common/unit-of-work';
import type { Database } from './client';

export interface TenantIds {
  orgId: string;
  userId: string;
}

/** Sets who is asking until the current transaction ends. */
export async function setTenantContext(tx: Transaction, { orgId, userId }: TenantIds) {
  await tx.execute(sql`select set_config('app.current_org_id', ${orgId}, true),
                              set_config('app.current_user_id', ${userId}, true)`);
}

/** Lets the transaction read the one invitation whose token it was given. */
export async function setInviteTokenContext(tx: Transaction, tokenHash: string) {
  await tx.execute(sql`select set_config('app.invite_token_hash', ${tokenHash}, true)`);
}

/**
 * Runs work in one transaction that carries who is asking, for Row-Level Security to read.
 * `true` makes each setting local to the transaction, so it can't leak to the next pool user.
 */
export function createTenantContext(db: Database) {
  const unitOfWork = createUnitOfWork(db);

  return {
    withTenant: <T>(ids: TenantIds, work: (tx: Transaction) => Promise<T>): Promise<T> => {
      return unitOfWork(async (tx) => {
        await setTenantContext(tx, ids);
        return work(tx);
      });
    },

    /** For the few lookups made before an organization is chosen. */
    withUser: <T>(userId: string, work: (tx: Transaction) => Promise<T>): Promise<T> => {
      return unitOfWork(async (tx) => {
        await tx.execute(sql`select set_config('app.current_user_id', ${userId}, true)`);
        return work(tx);
      });
    },
  };
}
