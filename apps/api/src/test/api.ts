import type { SystemRole } from '@workhub/shared';
import request from 'supertest';
import { createApp } from '../app';
import { createAccessTokens } from '../common/auth/access-token';
import type { Email } from '../common/email/email-sender';
import { demoEmail, seedDatabase } from '../db/seeds/seed-database';
import type { createTestDatabase } from './database';
import { buildSilentLogger, buildTestEnv } from './helpers';

export type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** The app running as workhub_app, with a fake mailbox, plus shortcuts for the demo accounts. */
export function createApiHarness(database: ReturnType<typeof createTestDatabase>) {
  // Every test shares one app instance, so the per-IP limits are raised out of the way.
  const env = buildTestEnv({ AUTH_RATE_LIMIT_MAX: 10_000 });
  const outbox: Email[] = [];
  const app = createApp({
    env,
    logger: buildSilentLogger(),
    db: database.appDb,
    email: {
      send: (email) => {
        outbox.push(email);
        return Promise.resolve(true);
      },
    },
  });
  const tokens = createAccessTokens({ secret: env.JWT_ACCESS_SECRET, ttlSeconds: 600 });
  const orgs = { acme: '', globex: '' };

  async function value(query: string, params: unknown[] = []): Promise<string> {
    const { rows } = await database.pool.query<{ value: string }>(query, params);
    return rows[0]?.value ?? '';
  }

  const userId = (email: string) =>
    value('select id as value from users where email = $1', [email]);

  const memberId = (role: SystemRole, slug = 'acme') =>
    value(
      `select m.id as value from org_members m
       join users u on u.id = m.user_id
       join organizations o on o.id = m.org_id
       where u.email = $1 and o.slug = $2`,
      [demoEmail(role, slug), slug],
    );

  async function call(method: Method, path: string, options: { as?: string; body?: object } = {}) {
    const pending = request(app)[method](`/api/v1${path}`).set('X-Requested-With', 'test');
    if (options.as) pending.set('Authorization', `Bearer ${tokens.sign(await userId(options.as))}`);
    return options.body ? pending.send(options.body) : pending;
  }

  return {
    app,
    outbox,
    orgs,
    value,
    userId,
    memberId,
    call,
    async reset(): Promise<void> {
      outbox.length = 0;
      await database.reset();
      await seedDatabase(database.appDb);
      orgs.acme = await value("select id as value from organizations where slug = 'acme'");
      orgs.globex = await value("select id as value from organizations where slug = 'globex'");
    },
  };
}

export const errorCode = (res: { body: unknown }) =>
  (res.body as { error?: { code?: string } }).error?.code;
