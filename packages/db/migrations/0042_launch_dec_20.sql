ALTER TYPE "public"."outbox_kind" ADD VALUE 'email';--> statement-breakpoint
ALTER TYPE "public"."outbox_kind" ADD VALUE 'operator_alert';--> statement-breakpoint
CREATE TABLE "warning_flags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"kind" text NOT NULL,
	"owner_id" uuid,
	"worker_id" uuid,
	"details" jsonb NOT NULL,
	"dismissed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "owners" ADD COLUMN "dispute_paused_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "processing_fee" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "video_required" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "warning_flags" ADD CONSTRAINT "warning_flags_owner_id_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."owners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warning_flags" ADD CONSTRAINT "warning_flags_worker_id_workers_id_fk" FOREIGN KEY ("worker_id") REFERENCES "public"."workers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "warning_flags_key_idx" ON "warning_flags" USING btree ("key");