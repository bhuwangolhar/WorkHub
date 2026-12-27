import { eq, inArray } from 'drizzle-orm';
import type { DbExecutor } from '../../common/unit-of-work';
import { organizations } from './organization.schema';

export type OrganizationRow = typeof organizations.$inferSelect;

export function createOrganizationRepository(db: DbExecutor) {
  return {
    async findBySlug(slug: string): Promise<OrganizationRow | undefined> {
      const rows = await db.select().from(organizations).where(eq(organizations.slug, slug));
      return rows[0];
    },

    async findById(id: string): Promise<OrganizationRow | undefined> {
      const rows = await db.select().from(organizations).where(eq(organizations.id, id));
      return rows[0];
    },

    async update(
      id: string,
      changes: {
        name?: string | undefined;
        timezone?: string | undefined;
        workingDays?: number[] | undefined;
      },
    ): Promise<OrganizationRow | undefined> {
      const rows = await db
        .update(organizations)
        .set(changes)
        .where(eq(organizations.id, id))
        .returning();
      return rows[0];
    },

    async findByIds(ids: readonly string[]): Promise<OrganizationRow[]> {
      if (ids.length === 0) return [];
      return db
        .select()
        .from(organizations)
        .where(inArray(organizations.id, [...ids]));
    },

    /** Returns undefined when the slug is already taken. */
    async createIfSlugFree(input: {
      name: string;
      slug: string;
      createdByUserId: string;
    }): Promise<OrganizationRow | undefined> {
      const rows = await db
        .insert(organizations)
        .values(input)
        .onConflictDoNothing({ target: organizations.slug })
        .returning();
      return rows[0];
    },

    /** Creates the organization unless the slug is taken, then returns the stored row. */
    async ensureBySlug(input: { name: string; slug: string }): Promise<OrganizationRow> {
      await db.insert(organizations).values(input).onConflictDoNothing({
        target: organizations.slug,
      });
      const row = await this.findBySlug(input.slug);
      if (!row) throw new Error('Organization could not be created');
      return row;
    },
  };
}
