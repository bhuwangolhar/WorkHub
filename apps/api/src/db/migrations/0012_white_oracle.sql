CREATE TABLE "leave_request_events" (
	"id" bigint GENERATED ALWAYS AS IDENTITY (sequence name "leave_request_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"org_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"status" text NOT NULL,
	"actor_member_id" uuid NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pk_leave_request_events" PRIMARY KEY("id")
);
--> statement-breakpoint
CREATE TABLE "leave_requests" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"leave_type_id" uuid NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"days" numeric(5, 2) NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"decided_by_member_id" uuid,
	"decided_at" timestamp with time zone,
	"decision_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pk_leave_requests" PRIMARY KEY("id"),
	CONSTRAINT "uq_leave_requests_org_id_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_leave_requests_end_after_start" CHECK ("leave_requests"."end_date" >= "leave_requests"."start_date"),
	CONSTRAINT "ck_leave_requests_days_positive" CHECK ("leave_requests"."days" > 0),
	CONSTRAINT "ck_leave_requests_status" CHECK ("leave_requests"."status" in ('pending', 'approved', 'rejected', 'cancelled'))
);
--> statement-breakpoint
ALTER TABLE "leave_request_events" ADD CONSTRAINT "fk_leave_request_events_org_id" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_request_events" ADD CONSTRAINT "fk_leave_request_events_org_id_request_id" FOREIGN KEY ("org_id","request_id") REFERENCES "public"."leave_requests"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_request_events" ADD CONSTRAINT "fk_leave_request_events_actor_user_id" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "fk_leave_requests_org_id" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "fk_leave_requests_org_id_member_id" FOREIGN KEY ("org_id","member_id") REFERENCES "public"."org_members"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "fk_leave_requests_org_id_decided_by_member_id" FOREIGN KEY ("org_id","decided_by_member_id") REFERENCES "public"."org_members"("org_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "fk_leave_requests_org_id_leave_type_id" FOREIGN KEY ("org_id","leave_type_id") REFERENCES "public"."leave_types"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_leave_request_events_org_id_request_id" ON "leave_request_events" USING btree ("org_id","request_id");--> statement-breakpoint
CREATE INDEX "idx_leave_request_events_actor_user_id" ON "leave_request_events" USING btree ("actor_user_id");--> statement-breakpoint
CREATE INDEX "idx_leave_requests_org_id_member_id" ON "leave_requests" USING btree ("org_id","member_id");--> statement-breakpoint
CREATE INDEX "idx_leave_requests_org_id_leave_type_id" ON "leave_requests" USING btree ("org_id","leave_type_id");--> statement-breakpoint
CREATE INDEX "idx_leave_requests_org_id_decided_by_member_id" ON "leave_requests" USING btree ("org_id","decided_by_member_id");--> statement-breakpoint
CREATE INDEX "idx_leave_requests_org_id_status_start_date" ON "leave_requests" USING btree ("org_id","status","start_date");--> statement-breakpoint
ALTER TABLE "leave_balances" ADD CONSTRAINT "ck_leave_balances_used_within_allocated" CHECK ("leave_balances"."used_days" <= "leave_balances"."allocated_days");
--> statement-breakpoint
-- Hand-written from here on. btree_gist lets an exclusion constraint compare a uuid with "=".
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
-- One member can't hold two live requests covering the same day, however they are created.
ALTER TABLE leave_requests ADD CONSTRAINT ex_leave_requests_member_id_dates
  EXCLUDE USING gist (member_id WITH =, daterange(start_date, end_date, '[]') WITH &&)
  WHERE (status IN ('pending', 'approved'));
--> statement-breakpoint
ALTER TABLE leave_requests DROP CONSTRAINT fk_leave_requests_org_id_decided_by_member_id;
--> statement-breakpoint
ALTER TABLE leave_requests ADD CONSTRAINT fk_leave_requests_org_id_decided_by_member_id
  FOREIGN KEY (org_id, decided_by_member_id) REFERENCES org_members (org_id, id)
  ON DELETE SET NULL (decided_by_member_id);
--> statement-breakpoint
CREATE TRIGGER trg_leave_requests_set_updated_at
BEFORE UPDATE ON leave_requests
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
ALTER TABLE leave_requests ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE leave_requests FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON leave_requests
  USING (org_id = app_current_org_id())
  WITH CHECK (org_id = app_current_org_id());
--> statement-breakpoint
ALTER TABLE leave_request_events ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE leave_request_events FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON leave_request_events
  USING (org_id = app_current_org_id())
  WITH CHECK (org_id = app_current_org_id());
--> statement-breakpoint
REVOKE UPDATE, DELETE, TRUNCATE ON leave_request_events FROM workhub_app;
