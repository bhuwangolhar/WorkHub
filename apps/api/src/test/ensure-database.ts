import { Client } from 'pg';

async function withAdminClient(url: string, work: (client: Client, name: string) => Promise<void>) {
  const name = new URL(url).pathname.slice(1);
  // Identifiers can't be query parameters, so allow only a strict pattern.
  if (!/^[a-z0-9_-]+[_-]test$/.test(name)) {
    throw new Error(`Refusing to manage database "${name}"`);
  }
  const adminUrl = new URL(url);
  adminUrl.pathname = '/postgres';
  const client = new Client({ connectionString: adminUrl.toString() });
  await client.connect();
  try {
    await work(client, name);
  } finally {
    await client.end();
  }
}

/** Creates the two database roles if this server doesn't have them yet (as in CI). */
export async function ensureRoles(url: string): Promise<void> {
  await withAdminClient(url, async (client) => {
    await client.query(`do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'workhub_owner') then
        create role workhub_owner nologin;
      end if;
      if not exists (select 1 from pg_roles where rolname = 'workhub_app') then
        create role workhub_app nologin nobypassrls;
      end if;
    end $$`);
  });
}

export async function ensureDatabase(url: string, owner?: 'workhub_owner'): Promise<void> {
  await withAdminClient(url, async (client, name) => {
    const existing = await client.query('select 1 from pg_database where datname = $1', [name]);
    if (existing.rowCount === 0) {
      await client.query(`create database "${name}"${owner ? ` owner ${owner}` : ''}`);
    }
  });
}

export async function dropDatabase(url: string): Promise<void> {
  await withAdminClient(url, async (client, name) => {
    await client.query(`drop database if exists "${name}" with (force)`);
  });
}
