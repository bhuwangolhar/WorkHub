import { and, asc, eq } from 'drizzle-orm';
import type { DbExecutor } from '../../common/unit-of-work';
import { departments } from './department.schema';

export function createDepartmentRepository(db: DbExecutor) {
  const inOrg = (orgId: string, id: string) =>
    and(eq(departments.orgId, orgId), eq(departments.id, id));

  return {
    async list(orgId: string) {
      return db
        .select()
        .from(departments)
        .where(eq(departments.orgId, orgId))
        .orderBy(asc(departments.name));
    },

    async findById(orgId: string, id: string) {
      const rows = await db.select().from(departments).where(inOrg(orgId, id));
      return rows[0];
    },

    async findByName(orgId: string, name: string) {
      const rows = await db
        .select()
        .from(departments)
        .where(and(eq(departments.orgId, orgId), eq(departments.name, name)));
      return rows[0];
    },

    /** Returns undefined when the name is taken. */
    async create(input: { orgId: string; name: string; headMemberId: string | null }) {
      const rows = await db
        .insert(departments)
        .values(input)
        .onConflictDoNothing({ target: [departments.orgId, departments.name] })
        .returning();
      return rows[0];
    },

    async update(
      orgId: string,
      id: string,
      changes: { name?: string; headMemberId?: string | null },
    ): Promise<void> {
      await db.update(departments).set(changes).where(inOrg(orgId, id));
    },

    async remove(orgId: string, id: string): Promise<boolean> {
      const rows = await db
        .delete(departments)
        .where(inOrg(orgId, id))
        .returning({ id: departments.id });
      return rows.length > 0;
    },
  };
}
