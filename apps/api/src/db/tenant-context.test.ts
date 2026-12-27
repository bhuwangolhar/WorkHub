import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Transaction } from '../common/unit-of-work';
import { createSystemRepository } from '../modules/system';
import { createTestDatabase } from '../test/database';
import { getTestDatabaseUrl } from '../test/database-url';
import { buildSilentLogger } from '../test/helpers';
import { createDb, createPool } from './client';
import { createTenantContext } from './tenant-context';

const database = createTestDatabase();
// One connection, so the next query is certain to reuse it.
const pool = createPool({
  connectionString: getTestDatabaseUrl(),
  max: 1,
  logger: buildSilentLogger(),
});
const db = createDb(pool);
const { withTenant, withUser } = createTenantContext(db);

beforeEach(() => database.reset());
afterAll(async () => {
  await pool.end();
  await database.close();
});

async function readSettings(executor: Transaction | typeof db) {
  const { rows } = await executor.execute(sql`
    select nullif(current_setting('app.current_org_id', true), '') as org,
           nullif(current_setting('app.current_user_id', true), '') as "user"`);
  return rows[0];
}

describe('tenant context', () => {
  it('sets both ids for the transaction only', async () => {
    const ids = { orgId: randomUUID(), userId: randomUUID() };

    await expect(withTenant(ids, readSettings)).resolves.toEqual({
      org: ids.orgId,
      user: ids.userId,
    });
    await expect(readSettings(db)).resolves.toEqual({ org: null, user: null });
  });

  it('sets only the user for lookups made before an organization is chosen', async () => {
    const userId = randomUUID();
    await expect(withUser(userId, readSettings)).resolves.toEqual({ org: null, user: userId });
  });

  it('rolls back and clears the context when the work fails', async () => {
    await expect(
      withTenant({ orgId: randomUUID(), userId: randomUUID() }, async (tx) => {
        await createSystemRepository(tx).upsert('lost', '1');
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    await expect(createSystemRepository(db).findByKey('lost')).resolves.toBeUndefined();
    await expect(readSettings(db)).resolves.toEqual({ org: null, user: null });
  });
});
