CREATE TABLE "holidays" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"holiday_date" date NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pk_holidays" PRIMARY KEY("id"),
	CONSTRAINT "uq_holidays_org_id_id" UNIQUE("org_id","id"),
	CONSTRAINT "uq_holidays_org_id_holiday_date" UNIQUE("org_id","holiday_date"),
	CONSTRAINT "ck_holidays_name_not_blank" CHECK (length(trim("holidays"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "leave_balances" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"leave_type_id" uuid NOT NULL,
	"year" integer NOT NULL,
	"allocated_days" numeric(5, 2) NOT NULL,
	"used_days" numeric(5, 2) DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pk_leave_balances" PRIMARY KEY("id"),
	CONSTRAINT "uq_leave_balances_org_id_id" UNIQUE("org_id","id"),
	CONSTRAINT "uq_leave_balances_org_id_member_id_leave_type_id_year" UNIQUE("org_id","member_id","leave_type_id","year"),
	CONSTRAINT "ck_leave_balances_used_not_negative" CHECK ("leave_balances"."used_days" >= 0),
	CONSTRAINT "ck_leave_balances_allocated_not_negative" CHECK ("leave_balances"."allocated_days" >= 0)
);
--> statement-breakpoint
CREATE TABLE "leave_types" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"name" "citext" NOT NULL,
	"annual_quota_days" numeric(5, 2) NOT NULL,
	"is_paid" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pk_leave_types" PRIMARY KEY("id"),
	CONSTRAINT "uq_leave_types_org_id_id" UNIQUE("org_id","id"),
	CONSTRAINT "uq_leave_types_org_id_name" UNIQUE("org_id","name"),
	CONSTRAINT "ck_leave_types_name_not_blank" CHECK (length(trim("leave_types"."name")) > 0),
	CONSTRAINT "ck_leave_types_quota" CHECK ("leave_types"."annual_quota_days" between 0 and 366)
);
--> statement-breakpoint
ALTER TABLE "holidays" ADD CONSTRAINT "fk_holidays_org_id" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_balances" ADD CONSTRAINT "fk_leave_balances_org_id" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_balances" ADD CONSTRAINT "fk_leave_balances_org_id_member_id" FOREIGN KEY ("org_id","member_id") REFERENCES "public"."org_members"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_balances" ADD CONSTRAINT "fk_leave_balances_org_id_leave_type_id" FOREIGN KEY ("org_id","leave_type_id") REFERENCES "public"."leave_types"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_types" ADD CONSTRAINT "fk_leave_types_org_id" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_leave_balances_org_id_leave_type_id" ON "leave_balances" USING btree ("org_id","leave_type_id");
--> statement-breakpoint
-- Hand-written from here on.
CREATE TRIGGER trg_leave_types_set_updated_at
BEFORE UPDATE ON leave_types
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
ALTER TABLE leave_types ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE leave_types FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON leave_types
  USING (org_id = app_current_org_id())
  WITH CHECK (org_id = app_current_org_id());
--> statement-breakpoint
CREATE TRIGGER trg_leave_balances_set_updated_at
BEFORE UPDATE ON leave_balances
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
ALTER TABLE leave_balances ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE leave_balances FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON leave_balances
  USING (org_id = app_current_org_id())
  WITH CHECK (org_id = app_current_org_id());
--> statement-breakpoint
CREATE TRIGGER trg_holidays_set_updated_at
BEFORE UPDATE ON holidays
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
ALTER TABLE holidays ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE holidays FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON holidays
  USING (org_id = app_current_org_id())
  WITH CHECK (org_id = app_current_org_id());
