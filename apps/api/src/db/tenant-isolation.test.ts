import { sql, type SQL } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createOrganizationRepository } from '../modules/organizations';
import { createRoleRepository } from '../modules/roles';
import { createTestDatabase } from '../test/database';
import { findRuntimeRoleProblem } from './runtime-role';
import { demoEmail, seedDatabase } from './seeds/seed-database';
import { createTenantContext } from './tenant-context';

const database = createTestDatabase();
const { withTenant, withUser } = createTenantContext(database.appDb);

/** Every table that holds tenant data. A later step that adds one must add it here. */
const TENANT_TABLES = [
  { table: 'organizations', column: 'id' },
  { table: 'roles', column: 'org_id' },
  { table: 'role_permissions', column: 'org_id' },
  { table: 'org_members', column: 'org_id' },
  { table: 'invitations', column: 'org_id' },
  { table: 'departments', column: 'org_id' },
  { table: 'member_profiles', column: 'org_id' },
  { table: 'audit_logs', column: 'org_id' },
  { table: 'attendance_records', column: 'org_id' },
  { table: 'leave_types', column: 'org_id' },
  { table: 'leave_balances', column: 'org_id' },
  { table: 'holidays', column: 'org_id' },
  { table: 'leave_requests', column: 'org_id' },
  { table: 'leave_request_events', column: 'org_id' },
] as const;

interface Tenant {
  orgId: string;
  ownerId: string;
  roleId: string;
}
let acme: Tenant;
let globex: Tenant;

async function loadTenant(slug: string): Promise<Tenant> {
  const { rows } = await database.pool.query<Tenant>(
    `select o.id as "orgId", u.id as "ownerId", r.id as "roleId"
     from organizations o
     join roles r on r.org_id = o.id and r.name = 'employee'
     join users u on u.email = $2
     where o.slug = $1`,
    [slug, demoEmail('owner', slug)],
  );
  if (!rows[0]) throw new Error(`No demo tenant ${slug}`);
  return rows[0];
}

beforeAll(async () => {
  await database.reset();
  await seedDatabase(database.appDb);
  acme = await loadTenant('acme');
  globex = await loadTenant('globex');
  for (const [index, tenant] of [acme, globex].entries()) {
    await database.pool.query(
      `insert into invitations (org_id, email, role_id, token_hash, expires_at)
       values ($1, 'guest@example.com', $2, $3, now() + interval '1 day')`,
      [tenant.orgId, tenant.roleId, String(index).repeat(64)],
    );
    await database.pool.query(
      "insert into audit_logs (org_id, action, entity_type) values ($1, 'auth.login', 'member')",
      [tenant.orgId],
    );
    await database.pool.query(
      `insert into attendance_records (org_id, member_id, work_date, check_in_at)
       select org_id, id, '2026-01-01', '2026-01-01T04:00:00Z'
       from org_members where org_id = $1 limit 1`,
      [tenant.orgId],
    );
    await database.pool.query(
      `with request as (
         insert into leave_requests
           (org_id, member_id, leave_type_id, start_date, end_date, days, reason)
         select m.org_id, m.id, t.id, '2026-01-05', '2026-01-05', 1, 'Seeded'
         from org_members m join leave_types t on t.org_id = m.org_id
         where m.org_id = $1 limit 1
         returning *
       )
       insert into leave_request_events (org_id, request_id, status, actor_member_id, actor_user_id)
       select r.org_id, r.id, 'pending', r.member_id, $2 from request r`,
      [tenant.orgId, tenant.ownerId],
    );
  }
});
afterAll(() => database.close());

const inAcme = <T>(work: Parameters<typeof withTenant<T>>[1]) =>
  withTenant({ orgId: acme.orgId, userId: acme.ownerId }, work);

async function orgIdsIn(table: string, column: string): Promise<string[]> {
  return inAcme(async (tx) => {
    const { rows } = await tx.execute(
      sql`select ${sql.identifier(column)} as org_id from ${sql.identifier(table)}`,
    );
    return rows.map((row) => row.org_id as string);
  });
}

const insertInto: Record<(typeof TENANT_TABLES)[number]['table'], () => SQL> = {
  organizations: () => sql`insert into organizations (name, slug) values ('Intruder', 'intruder')`,
  roles: () => sql`insert into roles (org_id, name) values (${globex.orgId}, 'intruder')`,
  role_permissions: () =>
    sql`insert into role_permissions (org_id, role_id, permission)
        values (${globex.orgId}, ${globex.roleId}, 'org:delete')`,
  org_members: () =>
    sql`insert into org_members (org_id, user_id, role_id)
        values (${globex.orgId}, ${acme.ownerId}, ${globex.roleId})`,
  invitations: () =>
    sql`insert into invitations (org_id, email, role_id, token_hash, expires_at)
        values (${globex.orgId}, 'intruder@example.com', ${globex.roleId}, ${'f'.repeat(64)}, now())`,
  departments: () =>
    sql`insert into departments (org_id, name) values (${globex.orgId}, 'Intruders')`,
  member_profiles: () =>
    sql`insert into member_profiles (org_id, member_id)
        values (${globex.orgId}, gen_random_uuid())`,
  audit_logs: () =>
    sql`insert into audit_logs (org_id, action, entity_type)
        values (${globex.orgId}, 'auth.login', 'member')`,
  attendance_records: () =>
    sql`insert into attendance_records (org_id, member_id, work_date, check_in_at)
        values (${globex.orgId}, gen_random_uuid(), '2026-01-01', now())`,
  leave_types: () =>
    sql`insert into leave_types (org_id, name, annual_quota_days, is_paid)
        values (${globex.orgId}, 'Intruder', 1, true)`,
  leave_balances: () =>
    sql`insert into leave_balances (org_id, member_id, leave_type_id, year, allocated_days)
        values (${globex.orgId}, gen_random_uuid(), gen_random_uuid(), 2026, 1)`,
  holidays: () =>
    sql`insert into holidays (org_id, holiday_date, name)
        values (${globex.orgId}, '2030-01-01', 'Intruder')`,
  leave_requests: () =>
    sql`insert into leave_requests
          (org_id, member_id, leave_type_id, start_date, end_date, days, reason)
        values (${globex.orgId}, gen_random_uuid(), gen_random_uuid(),
                '2030-01-07', '2030-01-07', 1, 'Intruder')`,
  leave_request_events: () =>
    sql`insert into leave_request_events
          (org_id, request_id, status, actor_member_id, actor_user_id)
        values (${globex.orgId}, gen_random_uuid(), 'pending', gen_random_uuid(),
                ${globex.ownerId})`,
};

const rlsViolation = { cause: { code: '42501' } };

describe('runtime role', () => {
  it('is held back by Row-Level Security', async () => {
    await expect(findRuntimeRoleProblem(database.appPool)).resolves.toBeNull();
    await expect(findRuntimeRoleProblem(database.pool)).resolves.toMatch(/superuser/);
  });
});

describe('every tenant table', () => {
  it('is listed here', async () => {
    const { rows } = await database.pool.query<{ table_name: string }>(
      `select table_name from information_schema.columns
       join information_schema.tables using (table_schema, table_name)
       where table_schema = 'public' and column_name = 'org_id' and table_type = 'BASE TABLE'`,
    );
    const withOrgId = rows.map((row) => row.table_name);
    expect([...withOrgId, 'organizations'].sort()).toEqual(
      TENANT_TABLES.map(({ table }) => table).sort(),
    );
  });

  describe.each(TENANT_TABLES)('$table', ({ table, column }) => {
    it('has Row-Level Security enabled and forced', async () => {
      const { rows } = await database.pool.query(
        'select relrowsecurity, relforcerowsecurity from pg_class where oid = $1::regclass',
        [table],
      );
      expect(rows[0]).toEqual({ relrowsecurity: true, relforcerowsecurity: true });
    });

    it('shows only the current organization, without any WHERE clause', async () => {
      const ids = await orgIdsIn(table, column);
      expect(ids.length).toBeGreaterThan(0);
      expect(new Set(ids)).toEqual(new Set([acme.orgId]));
    });

    it('shows nothing without a context', async () => {
      const { rows } = await database.appDb.execute(sql`select 1 from ${sql.identifier(table)}`);
      expect(rows).toEqual([]);
    });

    it("refuses to insert another organization's row", async () => {
      await expect(inAcme((tx) => tx.execute(insertInto[table]()))).rejects.toMatchObject(
        rlsViolation,
      );
    });

    it("cannot update or delete another organization's rows", async () => {
      const target = sql`${sql.identifier(table)} where ${sql.identifier(column)} = ${globex.orgId}`;
      const assignment = sql`${sql.identifier(column)} = ${sql.identifier(column)}`;

      // The audit log refuses both statements outright; its own tests cover that.
      if (table === 'audit_logs' || table === 'leave_request_events') return;

      const updated = await inAcme((tx) =>
        tx.execute(
          sql`update ${sql.identifier(table)} set ${assignment}
              where ${sql.identifier(column)} = ${globex.orgId}`,
        ),
      );
      const deleted = await inAcme((tx) => tx.execute(sql`delete from ${target}`));

      expect([updated.rowCount, deleted.rowCount]).toEqual([0, 0]);
    });
  });
});

describe('the member_directory view', () => {
  it('shows only the current organization, without any WHERE clause', async () => {
    const ids = await orgIdsIn('member_directory', 'org_id');
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids)).toEqual(new Set([acme.orgId]));
  });

  it('shows nothing without a context', async () => {
    const { rows } = await database.appDb.execute(sql`select 1 from member_directory`);
    expect(rows).toEqual([]);
  });

  // Neon's owner role has BYPASSRLS. A view that ran with its owner's rights would leak there.
  it('stays isolated when its owner is not held by Row-Level Security', async () => {
    await database.pool.query('alter view member_directory owner to current_user');
    try {
      expect(new Set(await orgIdsIn('member_directory', 'org_id'))).toEqual(new Set([acme.orgId]));
    } finally {
      await database.pool.query('alter view member_directory owner to workhub_owner');
    }
  });
});

describe('the invitation token lookup', () => {
  const visibleWith = (tokenHash: string) =>
    database.appDb.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.invite_token_hash', ${tokenHash}, true)`);
      const { rows } = await tx.execute(sql`select org_id from invitations`);
      return rows.map((row) => row.org_id as string);
    });

  it('reveals only the invitation that matches the token', async () => {
    await expect(visibleWith('1'.repeat(64))).resolves.toEqual([globex.orgId]);
    await expect(visibleWith('e'.repeat(64))).resolves.toEqual([]);
  });

  it('adds nothing while an organization is set', async () => {
    const ids = await inAcme(async (tx) => {
      await tx.execute(sql`select set_config('app.invite_token_hash', ${'1'.repeat(64)}, true)`);
      const { rows } = await tx.execute(sql`select org_id from invitations`);
      return rows.map((row) => row.org_id as string);
    });
    expect(ids).toEqual([acme.orgId]);
  });
});

describe('repository functions that filter by id only', () => {
  it('still cannot return another tenant', async () => {
    const found = await inAcme(async (tx) => ({
      organizations: await createOrganizationRepository(tx).findByIds([acme.orgId, globex.orgId]),
      roles: await createRoleRepository(tx).findNamesByIds([acme.roleId, globex.roleId]),
    }));

    expect(found.organizations.map((organization) => organization.id)).toEqual([acme.orgId]);
    expect([...found.roles.keys()]).toEqual([acme.roleId]);
  });
});

describe('an account that belongs to both organizations', () => {
  beforeAll(async () => {
    await database.pool.query(
      'insert into org_members (org_id, user_id, role_id) values ($1, $2, $3)',
      [globex.orgId, acme.ownerId, globex.roleId],
    );
  });

  it('sees only the organization it is working in', async () => {
    for (const { table, column } of TENANT_TABLES) {
      expect(new Set(await orgIdsIn(table, column))).toEqual(new Set([acme.orgId]));
    }
  });

  it('can list both while none is chosen, but cannot write', async () => {
    const visible = await withUser(acme.ownerId, async (tx) => {
      const { rows } = await tx.execute(sql`select id from organizations`);
      return rows.map((row) => row.id as string);
    });
    expect(new Set(visible)).toEqual(new Set([acme.orgId, globex.orgId]));

    const updated = await withUser(acme.ownerId, (tx) =>
      tx.execute(sql`update organizations set name = 'Changed'`),
    );
    expect(updated.rowCount).toBe(0);
  });
});
