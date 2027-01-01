-- Apply down files newest first, by hand. Deletes every leave request.
BEGIN;
DROP TABLE IF EXISTS leave_request_events;
DROP TABLE IF EXISTS leave_requests;
ALTER TABLE leave_balances DROP CONSTRAINT IF EXISTS ck_leave_balances_used_within_allocated;
-- btree_gist stays: a superuser may have created it before this migration.
DELETE FROM drizzle.__drizzle_migrations WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations);
COMMIT;
