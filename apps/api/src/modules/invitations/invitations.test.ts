import type {
  AcceptInvitationResponse,
  CreatedInvitation,
  InvitationListResponse,
  InvitationPreview,
} from '@workhub/shared';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { demoEmail } from '../../db/seeds/seed-database';
import { createApiHarness, errorCode } from '../../test/api';
import { createTestDatabase } from '../../test/database';
import { runOverlapping } from '../../test/overlap';

const database = createTestDatabase();
const api = createApiHarness(database);
const { orgs } = api;

beforeEach(() => api.reset());
afterAll(() => database.close());

const owner = demoEmail('owner', 'acme');
const admin = demoEmail('admin', 'acme');
const newcomer = 'new.person@example.com';
const account = { fullName: 'New Person', password: 'a-long-password' };

const invite = (email = newcomer, role = 'employee', as = owner) =>
  api.call('post', `/orgs/${orgs.acme}/invitations`, { as, body: { email, role } });

async function tokenFor(email = newcomer, role = 'employee', as = owner): Promise<string> {
  const res = await invite(email, role, as);
  expect(res.status).toBe(201);
  return (res.body as CreatedInvitation).inviteUrl.split('#token=')[1] ?? '';
}

const accept = (token: string, body: object = account, as?: string) =>
  api.call('post', '/invitations/accept', { body: { token, ...body }, ...(as ? { as } : {}) });

const preview = (token: string) => api.call('post', '/invitations/preview', { body: { token } });

const listInvitations = async () =>
  (await api.call('get', `/orgs/${orgs.acme}/invitations`, { as: owner }))
    .body as InvitationListResponse;

const memberCount = async (email: string) =>
  Number(
    await api.value(
      `select count(*) as value from org_members m join users u on u.id = m.user_id
       where u.email = $1 and m.org_id = $2`,
      [email, orgs.acme],
    ),
  );

describe('inviting', () => {
  it('returns a copyable link, mails it and stores only a hash', async () => {
    const res = await invite();
    const body = res.body as CreatedInvitation;
    const token = body.inviteUrl.split('#token=')[1] ?? '';

    expect(body).toMatchObject({ email: newcomer, role: 'employee', status: 'pending' });
    expect(body.emailSent).toBe(true);
    expect(body.inviteUrl.startsWith('http://localhost:5173/accept-invite#token=')).toBe(true);
    expect(api.outbox).toHaveLength(1);
    expect(api.outbox[0]).toMatchObject({ to: newcomer });
    expect(api.outbox[0]?.text).toContain(body.inviteUrl);

    const stored = await api.value('select row_to_json(i)::text as value from invitations i');
    expect(stored).not.toContain(token);
  });

  it('expires after seven days', async () => {
    await invite();
    const days = await api.value(
      'select round(extract(epoch from expires_at - created_at) / 86400) as value from invitations',
    );
    expect(Number(days)).toBe(7);
  });

  it('replaces the previous link when the same address is invited again', async () => {
    const first = await tokenFor();
    const second = await tokenFor(newcomer.toUpperCase());

    expect(errorCode(await accept(first))).toBe('INVITATION_REVOKED');
    expect((await listInvitations()).items).toHaveLength(1);
    expect((await accept(second)).status).toBe(200);
  });

  it('refuses someone who is already a member, even a deactivated one', async () => {
    await database.pool.query("update org_members set status = 'deactivated'");
    await database.pool.query(
      `update org_members set status = 'active'
       where user_id = (select id from users where email = $1)`,
      [owner],
    );
    const res = await invite(demoEmail('employee', 'acme'));
    expect([res.status, errorCode(res)]).toEqual([409, 'ALREADY_MEMBER']);
    expect(api.outbox).toHaveLength(0);
  });

  it('needs members:invite, and an owner to invite an owner', async () => {
    const byManager = await invite(newcomer, 'employee', demoEmail('manager', 'acme'));
    const ownerByAdmin = await invite(newcomer, 'owner', admin);
    expect([byManager.status, ownerByAdmin.status]).toEqual([403, 403]);
    expect((await invite(newcomer, 'owner', owner)).status).toBe(201);
  });

  it('lists and revokes open invitations', async () => {
    const token = await tokenFor();
    const [item] = (await listInvitations()).items;
    const path = `/orgs/${orgs.acme}/invitations/${item?.id ?? ''}`;

    expect((await api.call('delete', path, { as: admin })).status).toBe(204);
    expect((await api.call('delete', path, { as: admin })).status).toBe(404);
    expect((await listInvitations()).items).toEqual([]);
    expect(errorCode(await accept(token))).toBe('INVITATION_REVOKED');
  });
});

describe('accepting as a new user', () => {
  it('creates the account, joins with the invited role and signs in', async () => {
    const token = await tokenFor(newcomer, 'manager');
    const res = await accept(token);
    const body = res.body as AcceptInvitationResponse;

    expect(res.status).toBe(200);
    expect(body.orgId).toBe(orgs.acme);
    expect(res.headers['set-cookie']?.[0]).toMatch(/^wh_refresh=.+HttpOnly/);
    expect(body.session?.user.email).toBe(newcomer);
    const me = await api.call('get', `/orgs/${orgs.acme}`, { as: newcomer });
    expect(me.body).toMatchObject({ role: 'manager' });
  });

  it('works only once', async () => {
    const token = await tokenFor();
    await accept(token);
    const again = await accept(token);
    expect([again.status, errorCode(again)]).toEqual([409, 'INVITATION_USED']);
    expect(await memberCount(newcomer)).toBe(1);
  });

  it('asks for a name and a password, and creates nothing without them', async () => {
    const res = await accept(await tokenFor(), {});
    expect([res.status, errorCode(res)]).toEqual([400, 'VALIDATION_ERROR']);
    expect(await api.userId(newcomer)).toBe('');
  });

  it('makes an existing account sign in first', async () => {
    const existing = demoEmail('owner', 'globex');
    const res = await accept(await tokenFor(existing));
    expect([res.status, errorCode(res)]).toEqual([409, 'EMAIL_TAKEN']);
    expect(await memberCount(existing)).toBe(0);
  });
});

describe('accepting while signed in', () => {
  const existing = demoEmail('owner', 'globex');

  it('joins a second organization with the same account', async () => {
    const res = await accept(await tokenFor(existing), {}, existing);
    expect(res.body).toEqual({ orgId: orgs.acme, session: null });
    expect(res.headers['set-cookie']).toBeUndefined();
    const mine = await api.call('get', '/me/orgs', { as: existing });
    expect((mine.body as { organizations: unknown[] }).organizations).toHaveLength(2);
  });

  it('works only once when two requests arrive together', async () => {
    const token = await tokenFor(existing);
    const results = await runOverlapping(database.pool, () => [
      accept(token, {}, existing),
      accept(token, {}, existing),
    ]);

    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
    expect(results.map(errorCode)).toContain('INVITATION_USED');
    expect(await memberCount(existing)).toBe(1);
  });

  it('refuses a different email, and leaves the invitation usable', async () => {
    const token = await tokenFor(existing);
    const wrong = await accept(token, {}, demoEmail('employee', 'globex'));
    expect([wrong.status, errorCode(wrong)]).toEqual([403, 'INVITATION_EMAIL_MISMATCH']);
    expect((await accept(token, {}, existing)).status).toBe(200);
  });

  it('rejects a bad access token instead of treating the caller as a visitor', async () => {
    const token = await tokenFor();
    const res = await request(api.app)
      .post('/api/v1/invitations/accept')
      .set('X-Requested-With', 'test')
      .set('Authorization', 'Bearer nonsense')
      .send({ token, ...account });
    expect(res.status).toBe(401);
    expect(await api.userId(newcomer)).toBe('');
  });

  it('needs the X-Requested-With header', async () => {
    const res = await request(api.app).post('/api/v1/invitations/accept').send({ token: 'x' });
    expect(res.status).toBe(403);
  });
});

describe('links that cannot be used', () => {
  it('reports an expired invitation', async () => {
    const token = await tokenFor();
    await database.pool.query("update invitations set expires_at = now() - interval '1 second'");
    const res = await accept(token);
    expect([res.status, errorCode(res)]).toEqual([422, 'INVITATION_EXPIRED']);
    expect((await listInvitations()).items[0]?.status).toBe('expired');
  });

  it('reports an unknown token', async () => {
    const res = await accept('x'.repeat(43));
    expect([res.status, errorCode(res)]).toEqual([404, 'INVITATION_INVALID']);
  });

  it.each([
    ['deactivated', "update org_members set status = 'deactivated' where id = $1"],
    ['removed', 'delete from org_members where id = $1'],
  ])('dies when the inviter is %s', async (_label, statement) => {
    const token = await tokenFor(newcomer, 'employee', admin);
    await database.pool.query(statement, [await api.memberId('admin')]);
    expect(errorCode(await accept(token))).toBe('INVITATION_REVOKED');
    expect(await api.userId(newcomer)).toBe('');
  });

  it('dies when the inviter loses the right to send it', async () => {
    await database.pool.query(
      `update org_members set role_id = (select id from roles where org_id = $1 and name = 'owner')
       where id = $2`,
      [orgs.acme, await api.memberId('admin')],
    );
    const token = await tokenFor(newcomer, 'owner', admin);
    await api.call('patch', `/orgs/${orgs.acme}/members/${await api.memberId('admin')}`, {
      as: owner,
      body: { role: 'admin' },
    });
    expect(errorCode(await accept(token))).toBe('INVITATION_REVOKED');
  });
});

describe('preview', () => {
  it('describes the invitation without using it', async () => {
    const token = await tokenFor();
    const res = await preview(token);
    expect(res.body as InvitationPreview).toMatchObject({
      orgName: 'Acme Corp',
      email: newcomer,
      role: 'employee',
      accountExists: false,
    });
    expect((await accept(token)).status).toBe(200);
    expect(errorCode(await preview(token))).toBe('INVITATION_USED');
  });

  it('says when the account already exists', async () => {
    const res = await preview(await tokenFor(demoEmail('owner', 'globex')));
    expect((res.body as InvitationPreview).accountExists).toBe(true);
  });
});

describe('cross-tenant ids', () => {
  it("cannot list, create or revoke another organization's invitations", async () => {
    const globexOwner = demoEmail('owner', 'globex');
    const created = await api.call('post', `/orgs/${orgs.globex}/invitations`, {
      as: globexOwner,
      body: { email: newcomer, role: 'employee' },
    });
    const { id } = created.body as CreatedInvitation;
    const path = (orgId: string) => `/orgs/${orgId}/invitations`;

    const listed = await api.call('get', path(orgs.globex), { as: owner });
    const forged = await api.call('post', path(orgs.globex), {
      as: owner,
      body: { email: 'x@example.com', role: 'employee' },
    });
    const throughForeign = await api.call('delete', `${path(orgs.globex)}/${id}`, { as: owner });
    const throughOwn = await api.call('delete', `${path(orgs.acme)}/${id}`, { as: owner });

    expect([listed, forged, throughForeign, throughOwn].map((res) => res.status)).toEqual([
      404, 404, 404, 404,
    ]);
  });
});
