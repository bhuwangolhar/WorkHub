CREATE TABLE "org_members" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pk_org_members" PRIMARY KEY("id"),
	CONSTRAINT "uq_org_members_org_id_user_id" UNIQUE("org_id","user_id"),
	CONSTRAINT "uq_org_members_org_id_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_org_members_status" CHECK ("org_members"."status" in ('active', 'deactivated'))
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"plan" text DEFAULT 'free' NOT NULL,
	"timezone" text DEFAULT 'Asia/Kolkata' NOT NULL,
	"working_days" smallint[] DEFAULT '{1,2,3,4,5}'::smallint[] NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pk_organizations" PRIMARY KEY("id"),
	CONSTRAINT "uq_organizations_slug" UNIQUE("slug"),
	CONSTRAINT "ck_organizations_name_not_blank" CHECK (length(trim("organizations"."name")) > 0),
	CONSTRAINT "ck_organizations_slug_format" CHECK ("organizations"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length("organizations"."slug") between 3 and 63),
	CONSTRAINT "ck_organizations_plan" CHECK ("organizations"."plan" in ('free', 'pro')),
	CONSTRAINT "ck_organizations_working_days" CHECK (cardinality("organizations"."working_days") between 1 and 7 and "organizations"."working_days" <@ '{1,2,3,4,5,6,7}'::smallint[])
);
--> statement-breakpoint
CREATE TABLE "role_permissions" (
	"org_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	"permission" text NOT NULL,
	CONSTRAINT "pk_role_permissions" PRIMARY KEY("role_id","permission"),
	CONSTRAINT "ck_role_permissions_permission_format" CHECK ("role_permissions"."permission" ~ '^[a-z]+:[a-z_]+$')
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"name" text NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pk_roles" PRIMARY KEY("id"),
	CONSTRAINT "uq_roles_org_id_name" UNIQUE("org_id","name"),
	CONSTRAINT "uq_roles_org_id_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_roles_name_not_blank" CHECK (length(trim("roles"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"email" "citext" NOT NULL,
	"password_hash" text NOT NULL,
	"full_name" text NOT NULL,
	"email_verified_at" timestamp with time zone,
	"is_active" boolean DEFAULT true NOT NULL,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pk_users" PRIMARY KEY("id"),
	CONSTRAINT "uq_users_email" UNIQUE("email"),
	CONSTRAINT "ck_users_email_format" CHECK (position('@' in "users"."email") > 1),
	CONSTRAINT "ck_users_full_name_not_blank" CHECK (length(trim("users"."full_name")) > 0)
);
--> statement-breakpoint
ALTER TABLE "org_members" ADD CONSTRAINT "fk_org_members_org_id" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_members" ADD CONSTRAINT "fk_org_members_user_id" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_members" ADD CONSTRAINT "fk_org_members_org_id_role_id" FOREIGN KEY ("org_id","role_id") REFERENCES "public"."roles"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "fk_organizations_created_by_user_id" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "fk_role_permissions_org_id_role_id" FOREIGN KEY ("org_id","role_id") REFERENCES "public"."roles"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roles" ADD CONSTRAINT "fk_roles_org_id" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_org_members_user_id" ON "org_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_org_members_org_id_role_id" ON "org_members" USING btree ("org_id","role_id");--> statement-breakpoint
CREATE INDEX "idx_organizations_created_by_user_id" ON "organizations" USING btree ("created_by_user_id");--> statement-breakpoint
CREATE INDEX "idx_role_permissions_org_id_role_id" ON "role_permissions" USING btree ("org_id","role_id");