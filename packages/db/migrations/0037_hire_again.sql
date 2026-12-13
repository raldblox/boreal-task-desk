CREATE TABLE "hire_invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"worker_id" uuid NOT NULL,
	"invited_by" uuid NOT NULL,
	"agent_id" uuid,
	"from_task_id" uuid,
	"status" text DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "offered_to" uuid;--> statement-breakpoint
ALTER TABLE "workers" ADD COLUMN "public_profile" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "workers" ADD COLUMN "profile_handle" text;--> statement-breakpoint
ALTER TABLE "workers" ADD COLUMN "hire_invites" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "hire_invites" ADD CONSTRAINT "hire_invites_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hire_invites" ADD CONSTRAINT "hire_invites_worker_id_workers_id_fk" FOREIGN KEY ("worker_id") REFERENCES "public"."workers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hire_invites" ADD CONSTRAINT "hire_invites_invited_by_workers_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."workers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hire_invites" ADD CONSTRAINT "hire_invites_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hire_invites" ADD CONSTRAINT "hire_invites_from_task_id_tasks_id_fk" FOREIGN KEY ("from_task_id") REFERENCES "public"."tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "hire_invites_worker_idx" ON "hire_invites" USING btree ("worker_id","status");--> statement-breakpoint
CREATE INDEX "hire_invites_by_idx" ON "hire_invites" USING btree ("invited_by","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "hire_invites_pending_idx" ON "hire_invites" USING btree ("team_id","worker_id") WHERE status = 'pending';--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_offered_to_workers_id_fk" FOREIGN KEY ("offered_to") REFERENCES "public"."workers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workers" ADD CONSTRAINT "workers_profile_handle_unique" UNIQUE("profile_handle");