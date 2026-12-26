import { createUnitOfWork } from '../../common/unit-of-work';
import { createOrganizationRepository } from '../../modules/organizations';
import { createDefaultRoles } from '../../modules/roles';
import { createSystemRepository } from '../../modules/system';
import type { Database } from '../client';

/** Two tenants, so isolation can be demonstrated and tested. Demo users arrive with auth (Step 10). */
export const DEMO_ORGANIZATIONS = [
  { name: 'Acme Corp', slug: 'acme' },
  { name: 'Globex', slug: 'globex' },
] as const;

/** Idempotent: safe to run any number of times. */
export async function seedDatabase(db: Database): Promise<void> {
  const unitOfWork = createUnitOfWork(db);
  await unitOfWork(async (tx) => {
    const organizations = createOrganizationRepository(tx);
    for (const demo of DEMO_ORGANIZATIONS) {
      const organization = await organizations.ensureBySlug(demo);
      await createDefaultRoles(tx, organization.id);
    }
    await createSystemRepository(tx).upsert('seed.version', '1');
  });
}
