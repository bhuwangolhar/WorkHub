import { eq } from 'drizzle-orm';
import type { DbExecutor } from '../../common/unit-of-work';
import { appMetadata } from './system.schema';

export type AppMetadataRow = typeof appMetadata.$inferSelect;

export function createSystemRepository(db: DbExecutor) {
  return {
    async findByKey(key: string): Promise<AppMetadataRow | undefined> {
      const rows = await db.select().from(appMetadata).where(eq(appMetadata.key, key)).limit(1);
      return rows[0];
    },

    async upsert(key: string, value: string): Promise<AppMetadataRow> {
      const rows = await db
        .insert(appMetadata)
        .values({ key, value })
        .onConflictDoUpdate({ target: appMetadata.key, set: { value } })
        .returning();
      const row = rows[0];
      if (!row) throw new Error('Upsert returned no row');
      return row;
    },
  };
}

export type SystemRepository = ReturnType<typeof createSystemRepository>;
