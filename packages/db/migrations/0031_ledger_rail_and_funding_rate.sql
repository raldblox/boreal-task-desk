ALTER TABLE "ledger_entries" ADD COLUMN "rail" "payment_rail";--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD COLUMN "asset" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "funding_asset" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "funding_units_per_minor" text;--> statement-breakpoint
-- Existing entries take their task's rail. Their asset stays unknown (null): it was never recorded.
UPDATE "ledger_entries" SET "rail" = "tasks"."payment_rail" FROM "tasks" WHERE "tasks"."id" = "ledger_entries"."task_id" AND "tasks"."payment_rail" IS NOT NULL;
