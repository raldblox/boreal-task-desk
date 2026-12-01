ALTER TABLE "submissions" ADD COLUMN "capture" jsonb;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "claimed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "challenge_word" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "place" jsonb;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "group_id" uuid;