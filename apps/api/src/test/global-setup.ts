import { runMigrations } from '../db/run-migrations';
import { asRole, getTestDatabaseUrl } from './database-url';
import { dropDatabase, ensureDatabase, ensureRoles } from './ensure-database';

export default async function globalSetup(): Promise<void> {
  const url = getTestDatabaseUrl();
  try {
    await ensureRoles(url);
    // Recreated on every run, so that the migrations are applied by the owner role each time.
    await dropDatabase(url);
    await ensureDatabase(url, 'workhub_owner');
  } catch (error) {
    throw new Error('Cannot reach Postgres. Run: docker compose up -d --wait postgres', {
      cause: error,
    });
  }
  await runMigrations(asRole(url, 'workhub_owner'));
}
