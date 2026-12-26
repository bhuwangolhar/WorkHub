-- Apply down files newest first, by hand.
BEGIN;
DROP TRIGGER IF EXISTS trg_users_set_updated_at ON users;
DROP TRIGGER IF EXISTS trg_organizations_set_updated_at ON organizations;
DROP TRIGGER IF EXISTS trg_roles_set_updated_at ON roles;
DROP TRIGGER IF EXISTS trg_org_members_set_updated_at ON org_members;
DELETE FROM drizzle.__drizzle_migrations WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations);
COMMIT;
