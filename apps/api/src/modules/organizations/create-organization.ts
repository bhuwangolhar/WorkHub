import { randomBytes } from 'node:crypto';
import type { DbExecutor } from '../../common/unit-of-work';
import { createOrganizationRepository, type OrganizationRow } from './organization.repository';

const MAX_ATTEMPTS = 5;

export function toSlug(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 50)
    .replace(/^-+|-+$/g, '');
  // Names in non-Latin scripts can leave nothing to use.
  return slug.length >= 3 ? slug : `org-${slug || 'workspace'}`;
}

/** Call inside a tenant transaction for `input.id`. Adds a random suffix when the slug is taken. */
export async function createOrganizationWithUniqueSlug(
  db: DbExecutor,
  input: { id: string; name: string; createdByUserId: string },
): Promise<OrganizationRow> {
  const repository = createOrganizationRepository(db);
  const base = toSlug(input.name);
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const slug = attempt === 0 ? base : `${base}-${randomBytes(3).toString('hex')}`;
    const row = await repository.createIfSlugFree({ ...input, slug });
    if (row) return row;
  }
  throw new Error('Could not find a free organization slug');
}
