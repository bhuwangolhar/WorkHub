-- Local development only. Runs once, when the database volume is first created.
-- Production creates workhub_app with scripts/neon-init.sql instead.
CREATE ROLE workhub_owner LOGIN PASSWORD 'workhub-owner-local-only';
CREATE ROLE workhub_app LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD 'workhub-app-local-only';
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- The owner runs migrations. It must own the database to create schemas and trusted extensions.
DO $$
BEGIN
  EXECUTE format('ALTER DATABASE %I OWNER TO workhub_owner', current_database());
END $$;
