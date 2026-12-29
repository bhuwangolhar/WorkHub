import type { Pool } from 'pg';

/** Returns why this connection would not be held back by Row-Level Security, or null. */
export async function findRuntimeRoleProblem(pool: Pool): Promise<string | null> {
  const { rows } = await pool.query<{ superuser: boolean; bypass: boolean; owner: boolean }>(`
    select r.rolsuper as superuser,
           r.rolbypassrls as bypass,
           exists (
             select 1 from pg_tables t
             where t.schemaname = 'public' and pg_has_role(current_user, t.tableowner, 'USAGE')
           ) as owner
    from pg_roles r
    where r.rolname = current_user`);
  const role = rows[0];
  if (!role) return 'the current role could not be read';
  if (role.superuser) return 'the role is a superuser';
  if (role.bypass) return 'the role has BYPASSRLS';
  if (role.owner) return 'the role owns tables, so it could change their policies';
  return null;
}
