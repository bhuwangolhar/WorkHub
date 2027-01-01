/** Drizzle wraps the driver's error, so the Postgres code is on the cause. */
function hasCode(error: unknown, code: string): boolean {
  const cause = error instanceof Error ? error.cause : undefined;
  return typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === code;
}

export const isForeignKeyViolation = (error: unknown) => hasCode(error, '23503');
export const isExclusionViolation = (error: unknown) => hasCode(error, '23P01');
