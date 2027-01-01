import { createApp } from './app';
import { createSmtpEmailSender, noEmailSender } from './common/email/email-sender';
import { toLogSafeError } from './common/errors/log-safe-error';
import { createLogger } from './common/logger';
import { createShutdownHandler } from './common/shutdown';
import { loadEnvOrExit } from './config/load-env';
import { createDb, createPool } from './db/client';
import { createDatabaseReadinessCheck } from './db/readiness';
import { runMigrations } from './db/run-migrations';
import { findRuntimeRoleProblem } from './db/runtime-role';

const env = loadEnvOrExit();
const logger = createLogger(env);

if (env.RUN_MIGRATIONS_ON_BOOT) {
  try {
    await runMigrations(env.DATABASE_DIRECT_URL);
    logger.info('Migrations applied');
  } catch (err) {
    logger.fatal({ err }, 'Migration failed');
    process.exit(1);
  }
}

const pool = createPool({ connectionString: env.DATABASE_URL, max: env.DB_POOL_MAX, logger });
// Row-Level Security does nothing for a superuser or BYPASSRLS role, so refuse to run as one.
try {
  const problem = await findRuntimeRoleProblem(pool);
  if (problem) {
    logger.fatal({ problem }, 'Unsafe database role in DATABASE_URL');
    process.exit(1);
  }
} catch (err) {
  // An unreachable database is reported by /api/ready; it is not a reason to stop.
  logger.warn({ err: toLogSafeError(err) }, 'Could not check the database role');
}

const email = env.SMTP_URL
  ? createSmtpEmailSender({ url: env.SMTP_URL, from: env.MAIL_FROM, logger })
  : noEmailSender;

const app = createApp({
  env,
  logger,
  email,
  db: createDb(pool),
  readinessChecks: [createDatabaseReadinessCheck(pool)],
});

const server = app.listen(env.PORT, (error?: Error) => {
  if (error) {
    logger.fatal({ err: error }, 'Failed to start server');
    process.exit(1);
  }
  logger.info({ port: env.PORT }, 'API listening');
});

const shutdown = createShutdownHandler({
  server,
  logger,
  cleanups: [
    async () => {
      await pool.end();
      logger.info('Database pool closed');
    },
  ],
});
process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: toLogSafeError(reason) }, 'Unhandled promise rejection');
  process.exit(1);
});
process.on('uncaughtException', (err) => {
  logger.fatal({ err: toLogSafeError(err) }, 'Uncaught exception');
  process.exit(1);
});
