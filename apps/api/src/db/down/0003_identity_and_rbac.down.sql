-- Apply down files newest first, by hand.
BEGIN;
-- Destroys all accounts and organizations.
DROP TABLE IF EXISTS role_permissions, org_members, roles, organizations, users;
DELETE FROM drizzle.__drizzle_migrations WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations);
COMMIT;
