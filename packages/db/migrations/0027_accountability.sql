CREATE TABLE "badge_checks" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"agent_id" uuid NOT NULL,
	"badge" text NOT NULL,
	"network" text NOT NULL,
	"source" text NOT NULL,
	"outcome" text NOT NULL,
	"owner_account" text,
	"registry_status" text,
	"card_sha256" text,
	"detail" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agent_links" ADD COLUMN "registry_badge" text;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "badge_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "badge_lapsed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "badge_lapse_reason" text;--> statement-breakpoint
ALTER TABLE "owners" ADD COLUMN "lei" text;--> statement-breakpoint
ALTER TABLE "badge_checks" ADD CONSTRAINT "badge_checks_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "badge_checks_agent_idx" ON "badge_checks" USING btree ("agent_id","created_at");