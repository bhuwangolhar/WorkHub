CREATE TABLE "departments" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"name" "citext" NOT NULL,
	"head_member_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pk_departments" PRIMARY KEY("id"),
	CONSTRAINT "uq_departments_org_id_id" UNIQUE("org_id","id"),
	CONSTRAINT "uq_departments_org_id_name" UNIQUE("org_id","name"),
	CONSTRAINT "ck_departments_name_not_blank" CHECK (length(trim("departments"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "member_profiles" (
	"member_id" uuid NOT NULL,
	"org_id" uuid NOT NULL,
	"job_title" text,
	"department_id" uuid,
	"manager_member_id" uuid,
	"phone" text,
	"date_of_joining" date,
	"employment_type" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pk_member_profiles" PRIMARY KEY("member_id"),
	CONSTRAINT "uq_member_profiles_org_id_member_id" UNIQUE("org_id","member_id"),
	CONSTRAINT "ck_member_profiles_not_own_manager" CHECK ("member_profiles"."manager_member_id" <> "member_profiles"."member_id"),
	CONSTRAINT "ck_member_profiles_employment_type" CHECK ("member_profiles"."employment_type" in ('full_time', 'part_time', 'contract', 'intern'))
);
--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "fk_departments_org_id" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "fk_departments_org_id_head_member_id" FOREIGN KEY ("org_id","head_member_id") REFERENCES "public"."org_members"("org_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_profiles" ADD CONSTRAINT "fk_member_profiles_org_id_member_id" FOREIGN KEY ("org_id","member_id") REFERENCES "public"."org_members"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_profiles" ADD CONSTRAINT "fk_member_profiles_org_id_department_id" FOREIGN KEY ("org_id","department_id") REFERENCES "public"."departments"("org_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_profiles" ADD CONSTRAINT "fk_member_profiles_org_id_manager_member_id" FOREIGN KEY ("org_id","manager_member_id") REFERENCES "public"."org_members"("org_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_departments_org_id_head_member_id" ON "departments" USING btree ("org_id","head_member_id");--> statement-breakpoint
CREATE INDEX "idx_member_profiles_org_id_department_id" ON "member_profiles" USING btree ("org_id","department_id");--> statement-breakpoint
CREATE INDEX "idx_member_profiles_org_id_manager_member_id" ON "member_profiles" USING btree ("org_id","manager_member_id");
--> statement-breakpoint
-- Hand-written from here on. Deleting a parent must clear only the reference, never org_id.
ALTER TABLE departments DROP CONSTRAINT fk_departments_org_id_head_member_id;
--> statement-breakpoint
ALTER TABLE departments ADD CONSTRAINT fk_departments_org_id_head_member_id
  FOREIGN KEY (org_id, head_member_id) REFERENCES org_members (org_id, id) ON DELETE SET NULL (head_member_id);
--> statement-breakpoint
ALTER TABLE member_profiles DROP CONSTRAINT fk_member_profiles_org_id_department_id;
--> statement-breakpoint
ALTER TABLE member_profiles ADD CONSTRAINT fk_member_profiles_org_id_department_id
  FOREIGN KEY (org_id, department_id) REFERENCES departments (org_id, id) ON DELETE SET NULL (department_id);
--> statement-breakpoint
ALTER TABLE member_profiles DROP CONSTRAINT fk_member_profiles_org_id_manager_member_id;
--> statement-breakpoint
ALTER TABLE member_profiles ADD CONSTRAINT fk_member_profiles_org_id_manager_member_id
  FOREIGN KEY (org_id, manager_member_id) REFERENCES org_members (org_id, id) ON DELETE SET NULL (manager_member_id);
--> statement-breakpoint
CREATE TRIGGER trg_departments_set_updated_at
BEFORE UPDATE ON departments
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
ALTER TABLE departments ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE departments FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON departments
  USING (org_id = app_current_org_id())
  WITH CHECK (org_id = app_current_org_id());
--> statement-breakpoint
CREATE TRIGGER trg_member_profiles_set_updated_at
BEFORE UPDATE ON member_profiles
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
ALTER TABLE member_profiles ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE member_profiles FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON member_profiles
  USING (org_id = app_current_org_id())
  WITH CHECK (org_id = app_current_org_id());
--> statement-breakpoint
-- New columns go last, so the view can be replaced in place. The option must be repeated.
CREATE OR REPLACE VIEW member_directory WITH (security_invoker = true) AS
SELECT m.id, m.org_id, m.user_id, u.full_name, u.email, r.name AS role_name, m.status, m.joined_at,
       p.job_title, p.department_id, d.name::text AS department_name,
       p.manager_member_id, mu.full_name AS manager_name
FROM org_members m
JOIN users u ON u.id = m.user_id
JOIN roles r ON r.org_id = m.org_id AND r.id = m.role_id
LEFT JOIN member_profiles p ON p.org_id = m.org_id AND p.member_id = m.id
LEFT JOIN departments d ON d.org_id = p.org_id AND d.id = p.department_id
LEFT JOIN org_members mm ON mm.org_id = p.org_id AND mm.id = p.manager_member_id
LEFT JOIN users mu ON mu.id = mm.user_id;
