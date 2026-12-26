import { eq, sql } from 'drizzle-orm';
import type { DbExecutor } from '../../common/unit-of-work';
import { users } from './user.schema';

export type UserRow = typeof users.$inferSelect;

export interface NewUser {
  email: string;
  fullName: string;
  passwordHash: string;
}

export function createUserRepository(db: DbExecutor) {
  return {
    async findByEmail(email: string): Promise<UserRow | undefined> {
      const rows = await db.select().from(users).where(eq(users.email, email));
      return rows[0];
    },

    async findById(id: string): Promise<UserRow | undefined> {
      const rows = await db.select().from(users).where(eq(users.id, id));
      return rows[0];
    },

    /** Returns undefined when the email is already registered. */
    async createIfEmailFree(input: NewUser): Promise<UserRow | undefined> {
      const rows = await db
        .insert(users)
        .values(input)
        .onConflictDoNothing({ target: users.email })
        .returning();
      return rows[0];
    },

    async recordLogin(id: string): Promise<void> {
      await db
        .update(users)
        .set({ lastLoginAt: sql`now()` })
        .where(eq(users.id, id));
    },
  };
}
