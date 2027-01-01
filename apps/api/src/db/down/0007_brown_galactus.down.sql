-- Apply down files newest first, by hand. Deletes every invitation.
BEGIN;
DROP VIEW IF EXISTS member_directory;
DROP TABLE IF EXISTS invitations;
DELETE FROM drizzle.__drizzle_migrations WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations);
COMMIT;
