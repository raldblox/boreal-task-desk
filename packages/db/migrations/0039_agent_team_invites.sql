ALTER TABLE "agents" ADD COLUMN "may_invite" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "team_invites" ADD COLUMN "agent_id" uuid;--> statement-breakpoint
ALTER TABLE "team_invites" ADD COLUMN "revoked_by" uuid;--> statement-breakpoint
ALTER TABLE "team_invites" ADD COLUMN "revoked_by_agent_id" uuid;--> statement-breakpoint
ALTER TABLE "team_members" ADD COLUMN "invited_via" uuid;--> statement-breakpoint
ALTER TABLE "team_invites" ADD CONSTRAINT "team_invites_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_invites" ADD CONSTRAINT "team_invites_revoked_by_workers_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."workers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_invites" ADD CONSTRAINT "team_invites_revoked_by_agent_id_agents_id_fk" FOREIGN KEY ("revoked_by_agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_invited_via_team_invites_id_fk" FOREIGN KEY ("invited_via") REFERENCES "public"."team_invites"("id") ON DELETE no action ON UPDATE no action;