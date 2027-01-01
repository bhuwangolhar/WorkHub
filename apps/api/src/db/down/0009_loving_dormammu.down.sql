-- Apply down files newest first, by hand. Deletes the whole audit history.
BEGIN;
DROP TABLE IF EXISTS audit_logs;
DELETE FROM drizzle.__drizzle_migrations WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations);
COMMIT;
