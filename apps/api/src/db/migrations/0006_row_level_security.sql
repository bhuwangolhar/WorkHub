-- Who is asking, as set by the application for one transaction. NULL when not set, so that every
-- policy below fails closed: no context, no rows.
CREATE FUNCTION app_current_org_id() RETURNS uuid
LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('app.current_org_id', true), '')::uuid $$;
--> statement-breakpoint
CREATE FUNCTION app_current_user_id() RETURNS uuid
LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('app.current_user_id', true), '')::uuid $$;
--> statement-breakpoint
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE organizations FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE roles FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE role_permissions FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE org_members ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE org_members FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON organizations
  USING (id = app_current_org_id())
  WITH CHECK (id = app_current_org_id());
--> statement-breakpoint
CREATE POLICY tenant_isolation ON roles
  USING (org_id = app_current_org_id())
  WITH CHECK (org_id = app_current_org_id());
--> statement-breakpoint
CREATE POLICY tenant_isolation ON role_permissions
  USING (org_id = app_current_org_id())
  WITH CHECK (org_id = app_current_org_id());
--> statement-breakpoint
CREATE POLICY tenant_isolation ON org_members
  USING (org_id = app_current_org_id())
  WITH CHECK (org_id = app_current_org_id());
--> statement-breakpoint
-- Read-only exceptions for "which organizations am I in?", asked before one is chosen.
-- "app_current_org_id() IS NULL" matters: policies are OR-ed, so without it a user who belongs to
-- A and B would also see B while working in A.
CREATE POLICY own_memberships ON org_members FOR SELECT
  USING (app_current_org_id() IS NULL AND user_id = app_current_user_id());
--> statement-breakpoint
CREATE POLICY member_lookup ON organizations FOR SELECT
  USING (
    app_current_org_id() IS NULL
    AND EXISTS (
      SELECT 1 FROM org_members m
      WHERE m.org_id = organizations.id
        AND m.user_id = app_current_user_id()
        AND m.status = 'active'
    )
  );
--> statement-breakpoint
CREATE POLICY member_lookup ON roles FOR SELECT
  USING (
    app_current_org_id() IS NULL
    AND EXISTS (
      SELECT 1 FROM org_members m
      WHERE m.role_id = roles.id
        AND m.user_id = app_current_user_id()
        AND m.status = 'active'
    )
  );
--> statement-breakpoint
-- The runtime role gets data access only. The role itself is created outside migrations.
GRANT USAGE ON SCHEMA public TO workhub_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO workhub_app;
--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO workhub_app;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO workhub_app;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO workhub_app;
