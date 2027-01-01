CREATE TABLE "attendance_records" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"work_date" date NOT NULL,
	"check_in_at" timestamp with time zone NOT NULL,
	"check_out_at" timestamp with time zone,
	"source" text DEFAULT 'web' NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pk_attendance_records" PRIMARY KEY("id"),
	CONSTRAINT "uq_attendance_records_org_id_id" UNIQUE("org_id","id"),
	CONSTRAINT "uq_attendance_records_org_id_member_id_work_date" UNIQUE("org_id","member_id","work_date"),
	CONSTRAINT "ck_attendance_records_check_out_after_check_in" CHECK ("attendance_records"."check_out_at" is null or "attendance_records"."check_out_at" > "attendance_records"."check_in_at"),
	CONSTRAINT "ck_attendance_records_source" CHECK ("attendance_records"."source" in ('web', 'admin_correction'))
);
--> statement-breakpoint
ALTER TABLE "attendance_records" ADD CONSTRAINT "fk_attendance_records_org_id" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_records" ADD CONSTRAINT "fk_attendance_records_org_id_member_id" FOREIGN KEY ("org_id","member_id") REFERENCES "public"."org_members"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_attendance_records_org_id_member_id_open" ON "attendance_records" USING btree ("org_id","member_id") WHERE "attendance_records"."check_out_at" is null;--> statement-breakpoint
CREATE INDEX "idx_attendance_records_org_id_work_date" ON "attendance_records" USING btree ("org_id","work_date");
--> statement-breakpoint
-- Hand-written from here on.
CREATE TRIGGER trg_attendance_records_set_updated_at
BEFORE UPDATE ON attendance_records
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
ALTER TABLE attendance_records ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE attendance_records FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON attendance_records
  USING (org_id = app_current_org_id())
  WITH CHECK (org_id = app_current_org_id());
