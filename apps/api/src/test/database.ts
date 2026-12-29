import { createDb, createPool } from '../db/client';
import { asRole, getTestDatabaseUrl } from './database-url';
import { buildSilentLogger } from './helpers';

export function createTestDatabase() {
  const pool = createPool({
    connectionString: getTestDatabaseUrl(),
    max: 5,
    logger: buildSilentLogger(),
  });

  // Connects as the runtime role, so that Row-Level Security applies as it does in the app.
  const appPool = createPool({
    connectionString: asRole(getTestDatabaseUrl(), 'workhub_app'),
    max: 5,
    logger: buildSilentLogger(),
  });

  return {
    /** Superuser: for arranging and inspecting data across tenants. */
    pool,
    db: createDb(pool),
    appPool,
    appDb: createDb(appPool),
    async reset(): Promise<void> {
      const { rows } = await pool.query<{ tablename: string }>(
        "select tablename from pg_tables where schemaname = 'public'",
      );
      if (rows.length === 0) return;
      const tables = rows.map((row) => `"${row.tablename}"`).join(', ');
      await pool.query(`truncate table ${tables} restart identity cascade`);
    },
    close: async () => {
      await appPool.end();
      await pool.end();
    },
  };
}
