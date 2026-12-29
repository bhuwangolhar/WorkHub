import { SYSTEM_ROLES } from '@workhub/shared';
import { randomUUID } from 'node:crypto';
import { hashPassword } from '../../modules/auth';
import { createMemberRepository } from '../../modules/members';
import { createOrganizationRepository } from '../../modules/organizations';
import { createDefaultRoles } from '../../modules/roles';
import { createSystemRepository } from '../../modules/system';
import { listMemberships } from '../../modules/tenancy';
import { createUserRepository } from '../../modules/users';
import { createUnitOfWork, type DbExecutor } from '../../common/unit-of-work';
import type { Database } from '../client';
import { createTenantContext } from '../tenant-context';

/** Two tenants, so isolation can be demonstrated and tested. */
export const DEMO_ORGANIZATIONS = [
  { name: 'Acme Corp', slug: 'acme' },
  { name: 'Globex', slug: 'globex' },
] as const;

/** Public on purpose: these accounts exist so that anyone can try the demo. */
export const DEMO_PASSWORD = 'workhub-demo-2026';

export const demoEmail = (role: string, slug: string) => `${role}@${slug}.example`;

/**
 * Idempotent: safe to run any number of times. It obeys Row-Level Security like the app does, so
 * each organization is written inside its own tenant transaction.
 */
export async function seedDatabase(db: Database): Promise<void> {
  const unitOfWork = createUnitOfWork(db);
  const { withTenant, withUser } = createTenantContext(db);
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  // Takes the caller's executor: inside a transaction, asking the pool for a second connection
  // would deadlock when the pool has only one (as the seed command does).
  async function ensureUser(executor: DbExecutor, email: string, fullName: string) {
    const users = createUserRepository(executor);
    const user =
      (await users.createIfEmailFree({ email, fullName, passwordHash })) ??
      (await users.findByEmail(email));
    if (!user) throw new Error('Demo user could not be created');
    return user.id;
  }

  for (const demo of DEMO_ORGANIZATIONS) {
    const ownerId = await ensureUser(db, demoEmail('owner', demo.slug), `${demo.name} owner`);
    // Without a tenant, only the owner's own memberships are visible: enough to find the id.
    const existing = await withUser(ownerId, async (tx) =>
      (await listMemberships(tx, ownerId)).find((membership) => membership.orgSlug === demo.slug),
    );
    const orgId = existing?.orgId ?? randomUUID();

    await withTenant({ orgId, userId: ownerId }, async (tx) => {
      if (!existing) {
        const created = await createOrganizationRepository(tx).createIfSlugFree({
          id: orgId,
          ...demo,
          createdByUserId: ownerId,
        });
        if (!created) {
          throw new Error(`The slug "${demo.slug}" belongs to another organization`);
        }
      }
      const roleIds = await createDefaultRoles(tx, orgId);
      for (const role of SYSTEM_ROLES) {
        const userId = await ensureUser(tx, demoEmail(role, demo.slug), `${demo.name} ${role}`);
        await createMemberRepository(tx).add({ orgId, userId, roleId: roleIds[role] });
      }
    });
  }

  await unitOfWork((tx) => createSystemRepository(tx).upsert('seed.version', '1'));
}
