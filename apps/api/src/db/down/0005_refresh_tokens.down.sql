-- Apply down files newest first, by hand.
BEGIN;
-- Signs every user out.
DROP TABLE IF EXISTS refresh_tokens;
DELETE FROM drizzle.__drizzle_migrations WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations);
COMMIT;
