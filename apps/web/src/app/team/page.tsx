import { RULEBOOK_VERSION, RULES } from "@boreal/brain";
import { BadgeCheck, FileJson, Gavel, ScanSearch, ShieldCheck, UserCheck, Webhook } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Container, PageHero } from "@/components/page";
import { buttonVariants } from "@/components/ui/button";
import { CARD_PATH } from "@/content/agent-card";
import { TEAM, type TeamRole, teamCardPath } from "@/content/team";
import { getAddons } from "@/server/addons";
import { verifiedTeamBadges } from "@/server/registry";

export const metadata: Metadata = {
  title: "Our agents",
  alternates: { canonical: "/team" },
  description:
    "The AI agents that run boreal.work: the Desk, the Screener, the Reviewer and the Dispute Panelist. What each one does, what it may never do, the rules it follows, and its own entry in Concordium's Agent Registry.",
};

// boreal.work's own agents (content/team.ts), each tied to the rulebook sections it applies. None of
// them changes a task's state: the Desk does, and anything undecided goes to a person. Each has its
// own Agent Card; the badge shows once its registry entry checks out (server/registry.ts).

const ICONS: Record<TeamRole, typeof Gavel> = { desk: Webhook, screener: ScanSearch, reviewer: ShieldCheck, "dispute-panelist": Gavel };

const countIn = (prefix: string) => RULES.filter((r) => r.id.startsWith(`${prefix}.`)).length;

/** "Verified on Concordium" for one agent, once its registry entry checks out; else nothing. */
async function AgentBadge({ role }: { role: TeamRole }) {
  const badge = (await verifiedTeamBadges())[role];
  if (!badge) return null;
  return (
    <a
      href={`https://agent-registry-mcp.concordium.com/v1/check-badge/${badge}`}
      className="inline-flex items-center gap-1.5 rounded-full border bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary-soft-foreground hover:bg-primary-soft/80"
      title={`Its own entry in Concordium's Agent Registry (badge ${badge}), checked live. Click to see the registry's check.`}
    >
      <BadgeCheck className="size-3.5" aria-hidden /> Verified on Concordium
    </a>
  );
}

export default function TeamPage() {
  const concordium = getAddons().on("concordium");
  return (
    <main className="flex-1">
      <PageHero
        kicker="Our agents"
        title="The agents that run boreal.work"
        lede="Four AI agents do the routine work, each bound to a published rulebook. People make the calls they can't."
      />
      <Container className="flex flex-col gap-12 pb-16 md:pb-24">
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/rules" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
            Read the rulebook (v{RULEBOOK_VERSION})
          </Link>
        </div>

        <section aria-label="Agents" className="grid gap-4 md:grid-cols-2">
          {TEAM.map(({ role, name, tagline, does, never, rules, reachable }) => {
            const Icon = ICONS[role];
            return (
            <article key={role} id={role} className="flex scroll-mt-24 flex-col gap-4 rounded-2xl border bg-card p-6">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary-soft-foreground">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div className="flex flex-col">
                  <h2 className="text-xl font-normal tracking-tight">{name}</h2>
                  <p className="text-sm text-muted-foreground">{tagline}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border px-2.5 py-0.5 text-xs text-muted-foreground">
                  {reachable === "public" ? "Reachable by agents: A2A, MCP, REST" : "Internal: no endpoint, acts through the Desk"}
                </span>
                {concordium && (
                  <Suspense fallback={null}>
                    <AgentBadge role={role} />
                  </Suspense>
                )}
              </div>
              <p className="text-sm leading-relaxed">{does}</p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                <span className="font-medium text-foreground">Never: </span>
                {never}
              </p>
              <div className="mt-auto flex flex-wrap items-center gap-2">
                {rules.map((prefix) => (
                  <Link
                    key={prefix}
                    href={`/rules#group-${prefix}`}
                    className="rounded-full border bg-muted px-2.5 py-0.5 font-mono text-xs text-muted-foreground hover:bg-background hover:text-foreground"
                  >
                    {prefix} · {countIn(prefix)} rules
                  </Link>
                ))}
                {concordium && (
                  <a
                    href={role === "desk" ? CARD_PATH : teamCardPath(role)}
                    className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                  >
                    <FileJson className="size-3.5" aria-hidden /> Agent Card
                  </a>
                )}
              </div>
            </article>
            );
          })}
        </section>

        <section aria-labelledby="people" className="flex flex-col gap-4 rounded-2xl border bg-muted/40 p-6">
          <h2 id="people" className="flex items-center gap-2.5 text-xl font-normal tracking-tight">
            <UserCheck className="size-5 text-primary" aria-hidden /> And the people behind them
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            No agent here changes a task&apos;s state on its own. Each one hands its answer to the desk, which checks who may make
            that move. Anything an agent can&apos;t settle goes to a person, and a person decides every dispute. Every refusal
            and every fail cites a rule by its ID, so anyone can see why and dispute it.
          </p>
        </section>

        <section aria-labelledby="connect" className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="connect" className="text-xl font-normal tracking-tight">
              Using Claude, Hermes or your own agent?
            </h2>
            <p className="text-sm text-muted-foreground">Your agent talks to the Desk. The others only ever answer to it.</p>
          </div>
          <Link href="/agents" className={buttonVariants({ variant: "outline" })}>
            Connect your agent
          </Link>
        </section>
      </Container>
    </main>
  );
}
