import { SYSTEM_ROLES } from '@workhub/shared';
import { createUnitOfWork } from '../../common/unit-of-work';
import { hashPassword } from '../../modules/auth';
import { createMemberRepository } from '../../modules/members';
import { createOrganizationRepository } from '../../modules/organizations';
import { createDefaultRoles } from '../../modules/roles';
import { createSystemRepository } from '../../modules/system';
import { createUserRepository } from '../../modules/users';
import type { Database } from '../client';

/** Two tenants, so isolation can be demonstrated and tested. */
export const DEMO_ORGANIZATIONS = [
  { name: 'Acme Corp', slug: 'acme' },
  { name: 'Globex', slug: 'globex' },
] as const;

/** Public on purpose: these accounts exist so that anyone can try the demo. */
export const DEMO_PASSWORD = 'workhub-demo-2026';

export const demoEmail = (role: string, slug: string) => `${role}@${slug}.example`;

/** Idempotent: safe to run any number of times. */
export async function seedDatabase(db: Database): Promise<void> {
  const unitOfWork = createUnitOfWork(db);
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  await unitOfWork(async (tx) => {
    const organizations = createOrganizationRepository(tx);
    const users = createUserRepository(tx);
    const members = createMemberRepository(tx);

    for (const demo of DEMO_ORGANIZATIONS) {
      const organization = await organizations.ensureBySlug(demo);
      const roleIds = await createDefaultRoles(tx, organization.id);
      for (const role of SYSTEM_ROLES) {
        const email = demoEmail(role, demo.slug);
        const user =
          (await users.createIfEmailFree({
            email,
            fullName: `${demo.name} ${role}`,
            passwordHash,
          })) ?? (await users.findByEmail(email));
        if (!user) throw new Error('Demo user could not be created');
        await members.add({ orgId: organization.id, userId: user.id, roleId: roleIds[role] });
      }
    }
    await createSystemRepository(tx).upsert('seed.version', '1');
  });
}
