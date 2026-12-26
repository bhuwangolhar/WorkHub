import { eq, sql } from 'drizzle-orm';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { orgMembers } from '../modules/members/member.schema';
import { organizations } from '../modules/organizations/organization.schema';
import { createDefaultRoles } from '../modules/roles';
import { rolePermissions, roles } from '../modules/roles/role.schema';
import { users } from '../modules/users/user.schema';
import { createTestDatabase } from '../test/database';

const database = createTestDatabase();
const { db } = database;
beforeEach(() => database.reset());
afterAll(() => database.close());

const violates = (constraint: string) => ({ cause: { constraint } });

async function createOrg(slug: string) {
  const [org] = await db.insert(organizations).values({ name: slug, slug }).returning();
  if (!org) throw new Error('no organization');
  return { ...org, roleIds: await createDefaultRoles(db, org.id) };
}

async function createUser(email: string) {
  const [user] = await db
    .insert(users)
    .values({ email, passwordHash: 'not-used-here', fullName: 'Test User' })
    .returning();
  if (!user) throw new Error('no user');
  return user;
}

describe('tenant boundaries in the schema', () => {
  it('rejects a member whose role belongs to another organization', async () => {
    const acme = await createOrg('acme');
    const globex = await createOrg('globex');
    const user = await createUser('a@example.com');

    await expect(
      db.insert(orgMembers).values({
        orgId: acme.id,
        userId: user.id,
        roleId: globex.roleIds.employee,
      }),
    ).rejects.toMatchObject(violates('fk_org_members_org_id_role_id'));
  });

  it("rejects a permission attached to another organization's role", async () => {
    const acme = await createOrg('acme');
    const globex = await createOrg('globex');

    await expect(
      db.insert(rolePermissions).values({
        orgId: acme.id,
        roleId: globex.roleIds.employee,
        permission: 'audit:read',
      }),
    ).rejects.toMatchObject(violates('fk_role_permissions_org_id_role_id'));
  });

  it('allows one account in two organizations, but only once in each', async () => {
    const acme = await createOrg('acme');
    const globex = await createOrg('globex');
    const user = await createUser('a@example.com');
    const join = (org: typeof acme) =>
      db.insert(orgMembers).values({ orgId: org.id, userId: user.id, roleId: org.roleIds.owner });

    await join(acme);
    await join(globex);
    await expect(join(acme)).rejects.toMatchObject(violates('uq_org_members_org_id_user_id'));
  });

  it('keeps role names unique within one organization only', async () => {
    const acme = await createOrg('acme');
    await createOrg('globex'); // also has a role called "owner"

    await expect(db.insert(roles).values({ orgId: acme.id, name: 'owner' })).rejects.toMatchObject(
      violates('uq_roles_org_id_name'),
    );
  });

  it('deletes roles and memberships together with their organization', async () => {
    const acme = await createOrg('acme');
    const user = await createUser('a@example.com');
    await db
      .insert(orgMembers)
      .values({ orgId: acme.id, userId: user.id, roleId: acme.roleIds.owner });

    await db.delete(organizations).where(eq(organizations.id, acme.id));

    await expect(db.select().from(roles)).resolves.toEqual([]);
    await expect(db.select().from(orgMembers)).resolves.toEqual([]);
    await expect(db.select().from(users)).resolves.toHaveLength(1);
  });

  it('refuses to delete a role that a member still has', async () => {
    const acme = await createOrg('acme');
    const user = await createUser('a@example.com');
    await db
      .insert(orgMembers)
      .values({ orgId: acme.id, userId: user.id, roleId: acme.roleIds.owner });

    await expect(db.delete(roles).where(eq(roles.id, acme.roleIds.owner))).rejects.toMatchObject(
      violates('fk_org_members_org_id_role_id'),
    );
  });
});

describe('column rules', () => {
  it('treats emails as case-insensitive', async () => {
    await createUser('Person@Example.com');
    await expect(createUser('person@example.com')).rejects.toMatchObject(
      violates('uq_users_email'),
    );
  });

  it('applies organization defaults', async () => {
    const acme = await createOrg('acme');
    expect(acme).toMatchObject({
      plan: 'free',
      timezone: 'Asia/Kolkata',
      workingDays: [1, 2, 3, 4, 5],
      settings: {},
    });
  });

  it.each([
    ['ck_organizations_slug_format', sql`slug = 'Bad Slug'`],
    ['ck_organizations_plan', sql`plan = 'gold'`],
    ['ck_organizations_working_days', sql`working_days = '{0,8}'`],
    ['ck_organizations_working_days', sql`working_days = '{}'`],
  ])('enforces %s', async (constraint, assignment) => {
    await createOrg('acme');
    await expect(db.execute(sql`update organizations set ${assignment}`)).rejects.toMatchObject(
      violates(constraint),
    );
  });

  it('advances updated_at on update', async () => {
    const acme = await createOrg('acme');
    await sleep(10);
    const [renamed] = await db
      .update(organizations)
      .set({ name: 'Acme Ltd' })
      .where(eq(organizations.id, acme.id))
      .returning();
    expect(renamed?.updatedAt.getTime()).toBeGreaterThan(acme.updatedAt.getTime());
  });
});
