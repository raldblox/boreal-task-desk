DROP INDEX "push_deliveries_pair_idx";--> statement-breakpoint
ALTER TABLE "push_deliveries" ADD COLUMN "event" text DEFAULT 'job' NOT NULL;--> statement-breakpoint
ALTER TABLE "workers" ADD COLUMN "push_muted" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "push_deliveries_once_idx" ON "push_deliveries" USING btree ("subscription_id","task_id","event");