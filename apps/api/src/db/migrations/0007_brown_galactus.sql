CREATE TABLE "invitations" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"email" "citext" NOT NULL,
	"role_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"invited_by_member_id" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pk_invitations" PRIMARY KEY("id"),
	CONSTRAINT "uq_invitations_token_hash" UNIQUE("token_hash"),
	CONSTRAINT "uq_invitations_org_id_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_invitations_token_hash_format" CHECK ("invitations"."token_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "ck_invitations_email_format" CHECK (position('@' in "invitations"."email") > 1),
	CONSTRAINT "ck_invitations_not_accepted_and_revoked" CHECK ("invitations"."accepted_at" is null or "invitations"."revoked_at" is null)
);
--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "fk_invitations_org_id" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "fk_invitations_org_id_role_id" FOREIGN KEY ("org_id","role_id") REFERENCES "public"."roles"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "fk_invitations_org_id_invited_by_member_id" FOREIGN KEY ("org_id","invited_by_member_id") REFERENCES "public"."org_members"("org_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_invitations_org_id_email_open" ON "invitations" USING btree ("org_id","email") WHERE "invitations"."accepted_at" is null and "invitations"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "idx_invitations_org_id_role_id" ON "invitations" USING btree ("org_id","role_id");--> statement-breakpoint
CREATE INDEX "idx_invitations_org_id_invited_by_member_id" ON "invitations" USING btree ("org_id","invited_by_member_id");
--> statement-breakpoint
-- Hand-written from here on. Removing a member must clear only the inviter, never org_id.
ALTER TABLE invitations DROP CONSTRAINT fk_invitations_org_id_invited_by_member_id;
--> statement-breakpoint
ALTER TABLE invitations ADD CONSTRAINT fk_invitations_org_id_invited_by_member_id
  FOREIGN KEY (org_id, invited_by_member_id) REFERENCES org_members (org_id, id)
  ON DELETE SET NULL (invited_by_member_id);
--> statement-breakpoint
CREATE TRIGGER trg_invitations_set_updated_at
BEFORE UPDATE ON invitations
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
ALTER TABLE invitations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE invitations FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON invitations
  USING (org_id = app_current_org_id())
  WITH CHECK (org_id = app_current_org_id());
--> statement-breakpoint
-- Accepting starts with no organization: the holder of a token may read that one invitation.
CREATE POLICY token_lookup ON invitations FOR SELECT
  USING (
    app_current_org_id() IS NULL
    AND token_hash = nullif(current_setting('app.invite_token_hash', true), '')
  );
--> statement-breakpoint
-- security_invoker: the caller's Row-Level Security applies, not the view owner's.
CREATE VIEW member_directory WITH (security_invoker = true) AS
SELECT m.id, m.org_id, m.user_id, u.full_name, u.email, r.name AS role_name, m.status, m.joined_at
FROM org_members m
JOIN users u ON u.id = m.user_id
JOIN roles r ON r.org_id = m.org_id AND r.id = m.role_id;
--> statement-breakpoint
GRANT SELECT ON member_directory TO workhub_app;
