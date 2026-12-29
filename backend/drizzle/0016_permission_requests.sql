CREATE TABLE "permission_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"care_link_id" uuid NOT NULL,
	"ask" jsonb NOT NULL,
	"note" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	CONSTRAINT "permission_requests_status_chk" CHECK ("permission_requests"."status" in ('pending', 'approved', 'declined', 'withdrawn'))
);
--> statement-breakpoint
ALTER TABLE "notification_outbox" DROP CONSTRAINT "notification_outbox_kind_chk";--> statement-breakpoint
ALTER TABLE "permission_requests" ADD CONSTRAINT "permission_requests_care_link_id_care_links_id_fk" FOREIGN KEY ("care_link_id") REFERENCES "public"."care_links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "permission_requests_pending_uq" ON "permission_requests" USING btree ("care_link_id") WHERE status = 'pending';--> statement-breakpoint
CREATE INDEX "permission_requests_link_idx" ON "permission_requests" USING btree ("care_link_id","created_at");--> statement-breakpoint
ALTER TABLE "notification_outbox" ADD CONSTRAINT "notification_outbox_kind_chk" CHECK ("notification_outbox"."kind" in ('alert', 'update', 'escalation', 'care_digest', 'care_rule', 'sharing'));