CREATE TYPE "public"."task_kind" AS ENUM('in_person', 'remote');--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "kind" "task_kind" DEFAULT 'in_person' NOT NULL;--> statement-breakpoint
CREATE INDEX "tasks_kind_idx" ON "tasks" USING btree ("kind");