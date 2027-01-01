import type { Pool } from 'pg';

/**
 * Makes two requests overlap for certain. Writes to one table are held back (reads and row
 * locks still work) until both requests are waiting on a lock, then both are released.
 */
export async function runOverlapping<T>(
  pool: Pool,
  start: () => Promise<T>[],
  table: 'org_members' | 'member_profiles' | 'leave_balances' | 'leave_requests' = 'org_members',
): Promise<T[]> {
  const gate = await pool.connect();
  try {
    await gate.query('begin');
    await gate.query(`lock table ${table} in share mode`);
    const running = Promise.all(start());

    for (let attempt = 0; ; attempt += 1) {
      const { rows } = await pool.query<{ waiting: number }>(
        `select count(*)::int as waiting from pg_stat_activity
         where datname = current_database() and wait_event_type = 'Lock'`,
      );
      if ((rows[0]?.waiting ?? 0) >= 2) break;
      if (attempt > 250) throw new Error('The requests never overlapped');
      await new Promise((resolve) => setTimeout(resolve, 20));
    }

    await gate.query('commit');
    return await running;
  } finally {
    // Harmless after a commit; after a failure it releases the lock.
    await gate.query('rollback');
    gate.release();
  }
}
