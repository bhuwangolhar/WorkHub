import { DEFAULT_ROLE_PERMISSIONS, PERMISSIONS, SYSTEM_ROLES } from '@workhub/shared';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createOrganizationRepository } from '../../modules/organizations';
import { createRoleRepository } from '../../modules/roles';
import { createTestDatabase } from '../../test/database';
import { asRole, getTestDatabaseUrl } from '../../test/database-url';
import { buildSilentLogger } from '../../test/helpers';
import { createDb, createPool } from '../client';
import { DEMO_ORGANIZATIONS, seedDatabase } from './seed-database';

const database = createTestDatabase();
beforeEach(() => database.reset());
afterAll(() => database.close());

async function countRows() {
  const { rows } = await database.pool.query(`
    select (select count(*)::int from organizations) as organizations,
           (select count(*)::int from roles) as roles,
           (select count(*)::int from role_permissions) as permissions,
           (select count(*)::int from users) as users,
           (select count(*)::int from org_members) as members,
           (select count(*)::int from app_metadata) as metadata`);
  return rows[0] as Record<string, number>;
}

describe('seedDatabase', () => {
  it('runs on a single connection, as the seed command does', async () => {
    const pool = createPool({
      connectionString: asRole(getTestDatabaseUrl(), 'workhub_app'),
      max: 1,
      logger: buildSilentLogger(),
    });
    try {
      await seedDatabase(createDb(pool));
    } finally {
      await pool.end();
    }
    expect(await countRows()).toMatchObject({ organizations: 2, members: 8 });
  });

  it('creates two organizations with their default roles and permissions', async () => {
    await seedDatabase(database.appDb);

    for (const { slug } of DEMO_ORGANIZATIONS) {
      const organization = await createOrganizationRepository(database.db).findBySlug(slug);
      const roles = await createRoleRepository(database.db).listByOrg(organization?.id ?? '');

      expect(roles.map((role) => role.name)).toEqual([...SYSTEM_ROLES].sort());
      for (const role of roles) {
        const expected = DEFAULT_ROLE_PERMISSIONS[role.name as (typeof SYSTEM_ROLES)[number]];
        expect(role.isSystem).toBe(true);
        expect(role.permissions).toEqual([...expected].sort());
      }
    }
  });

  it('is idempotent', async () => {
    await seedDatabase(database.appDb);
    const first = await countRows();
    await seedDatabase(database.appDb);

    expect(await countRows()).toEqual(first);
    expect(first).toMatchObject({ organizations: 2, roles: 8, users: 8, members: 8, metadata: 1 });
    expect(first.permissions).toBeGreaterThan(2 * PERMISSIONS.length);
  });
});
