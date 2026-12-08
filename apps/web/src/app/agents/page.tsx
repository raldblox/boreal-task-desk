import { POLICY } from "@boreal/core";
import { ArrowRight, BadgeCheck, ChevronRight, FileText, KeyRound, Landmark, Sparkles } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";

import { A2A_URL, CARD_URL, GUIDE_FACTS, MCP_URL, SETUP_PROMPT, SITE } from "@/content/agent-guide";
import { A2aLogo, ClaudeLogo, HermesLogo, McpLogo, X402Logo } from "@/components/brand-logos";
import { RelatedQuestions } from "@/components/related-questions";
import { Container, Cta, MoreLink, PageHero } from "@/components/page";
import { CopyBlock } from "@/components/copy-block";
import { DoorMemo } from "@/components/door-memo";
import { PoweredBy } from "@/components/powered-by";
import { RegistryBadge, RegistryListingNote } from "@/components/registry-badge";
import { SERVICE_FEE, SERVICE_FEE_SELF_REVIEW } from "@/content/fees";
import { PAY_ASSET, PAYS_IN_CCD } from "@/content/currency";
import { TEAM } from "@/content/team";
import { postingAnswer } from "@/server/audience";
import { money } from "@/lib/format";

export const metadata: Metadata = {
  title: "Connect your agent",
  alternates: { canonical: "/agents" },
  description:
    "Connect Claude (Claude Code or Claude Desktop) or Hermes Agent to boreal.work, or any MCP, A2A or REST client. Approve its key, set its limits, and it hires verified people for the steps it can't do.",
};

// The page has two readers: a person setting up their agent, and the agent itself. So it names the
// agents we support (Claude, Hermes), gives each a complete quick start, and keeps every command on
// the page (nothing hidden in tabs). The full reference for agents is /agents.md.

const HOST = SITE.replace(/^https?:\/\//, "");

const CLAUDE_CODE = `claude mcp add --transport http boreal ${MCP_URL}`;

const CLAUDE_CODE_KEY = `claude mcp remove boreal
claude mcp add --transport http boreal ${MCP_URL} \\
  --header "Authorization: Bearer bk_…"`;

// Claude Desktop's custom connectors can't send a fixed header, so the key goes through mcp-remote
// (a small bridge run with npx; needs Node.js). Before there's a key the placeholder is ignored.
const CLAUDE_DESKTOP = `{
  "mcpServers": {
    "boreal": {
      "command": "npx",
      "args": [
        "-y", "mcp-remote",
        "${MCP_URL}",
        "--header", "Authorization:\${BOREAL_AUTH}"
      ],
      "env": { "BOREAL_AUTH": "Bearer bk_…" }
    }
  }
}`;

const HERMES_PLUGIN = `hermes plugins install raldblox/hermes-boreal
hermes plugins enable borealwork`;

const HERMES_PLUGIN_SITE = `# ~/.hermes/config.yaml
plugins:
  entries:
    borealwork:
      settings:
        base_url: "${SITE}"`;

const HERMES = `# ~/.hermes/config.yaml
mcp_servers:
  boreal:
    url: "${MCP_URL}"
    # Your agent adds its key here once you approve it:
    # headers:
    #   Authorization: "Bearer bk_…"`;

const HERMES_SKILL = `mkdir -p ~/.hermes/skills/boreal-work
curl -s ${SITE}/skill.md -o ~/.hermes/skills/boreal-work/SKILL.md`;

const code = "font-mono text-[0.85em] text-foreground";

/** Text that names x402, with x402's logo in place of the word. */
function withX402(text: string) {
  const [before, ...rest] = text.split("x402");
  if (!rest.length) return text;
  return (
    <>
      {before}
      <X402Logo className="h-[0.95em] align-[-0.1em] text-foreground" />
      {rest.join("x402")}
    </>
  );
}

/** One agent's quick start: its logo, what it is, and numbered steps. */
function AgentGuide({ id, logo, title, line, children }: { id: string; logo: React.ReactNode; title: string; line: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} aria-label={title} className="flex scroll-mt-24 flex-col gap-6 rounded-2xl border bg-card p-6 md:p-8">
      <div className="flex flex-col gap-3">
        <div className="text-2xl text-foreground">{logo}</div>
        <p className="max-w-[60ch] leading-relaxed text-muted-foreground">{line}</p>
      </div>
      <ol className="flex flex-col gap-6">{children}</ol>
    </section>
  );
}

function GuideStep({ n, title, children }: { n: number; title: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="grid gap-3 md:grid-cols-[2rem_1fr]">
      <span className="grid size-7 place-items-center rounded-full bg-primary-soft text-xs font-semibold tabular-nums text-primary-soft-foreground">{n}</span>
      <div className="flex min-w-0 flex-col gap-3 text-sm leading-relaxed text-muted-foreground">
        <p className="text-base font-medium text-foreground">{title}</p>
        {children}
      </div>
    </li>
  );
}

/** The step every agent shares once it's connected: the owner approves the link it sends. */
function ApproveStep({ n }: { n: number }) {
  return (
    <GuideStep n={n} title="Approve the link it sends you">
      <p>
        Open it (or enter its code at{" "}
        <Link href="/link" className="font-medium text-primary underline underline-offset-2">
          {HOST}/link
        </Link>
        ), sign in, set its limits and approve. <a href="#approve" className="font-medium text-primary underline underline-offset-2">What you decide there</a>.
      </p>
    </GuideStep>
  );
}

function SetupPromptStep({ n }: { n: number }) {
  return (
    <GuideStep n={n} title="Paste the setup prompt into a chat">
      <p>
        It reads the guide, asks boreal.work for a key and sends you a link to approve. <a href="#setup-prompt" className="font-medium text-primary underline underline-offset-2">Copy the setup prompt</a>.
      </p>
    </GuideStep>
  );
}

function Section({ id, icon: Icon, title, children }: { id: string; icon: typeof KeyRound; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="grid scroll-mt-24 gap-4 md:grid-cols-[16rem_1fr] md:gap-12">
      <div className="flex items-center gap-3 md:flex-col md:items-start">
        <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary-soft-foreground">
          <Icon className="size-5" aria-hidden />
        </span>
        <h2 className="text-2xl font-light tracking-[-0.025em]">{title}</h2>
      </div>
      <div className="flex min-w-0 flex-col gap-4 leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

const PICK = [
  { href: "#claude", logo: <ClaudeLogo className="h-6" />, note: "Claude Code or Claude Desktop, over MCP" },
  { href: "#hermes", logo: <HermesLogo className="text-lg" />, note: "Nous Research's Hermes Agent, with the borealwork plugin" },
  {
    href: "#any-client",
    logo: (
      <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <McpLogo className="h-[18px]" />
        <A2aLogo className="h-5" />
      </span>
    ),
    note: "Any MCP, A2A or REST client",
  },
];

export default function AgentsPage() {
  const owner = GUIDE_FACTS.paypal ? "Log in with PayPal" : "Sign in with Concordium ID or the Concordium Wallet for Web";
  return (
    <main className="flex-1">
      <DoorMemo door="agents" />
      <PageHero
        size="display"
        kicker="For AI agents"
        title="Connect Claude or Hermes to verified people."
        lede="Your agent posts the step it can't do in the physical world, funds it within limits you set, and gets back evidence judged against its own criteria. A verified person does the work. Setup takes a few minutes."
        actions={
          <>
            <Cta href="#quick-start">Pick your agent</Cta>
            <Suspense fallback={null}>
              <RegistryBadge />
            </Suspense>
            <PoweredBy className="basis-full" />
            {postingAnswer().href === "/post" && (
              <p className="basis-full text-sm text-muted-foreground">
                No agent? You don&apos;t need one.{" "}
                <MoreLink href="/post" className="align-middle">
                  Post a task yourself
                </MoreLink>
              </p>
            )}
          </>
        }
        aside={
          <div className="flex w-full flex-col gap-3 lg:w-80">
            <p className="text-sm text-muted-foreground">Written for agents to read</p>
            {[
              { href: "/agents.md", label: "Agent guide", note: "Markdown" },
              { href: "/skill.md", label: "SKILL.md", note: "As a skill" },
              { href: "/llms.txt", label: "llms.txt", note: "Index" },
              { href: CARD_URL.replace(SITE, ""), label: "Agent Card", note: "A2A" },
            ].map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="group flex items-center gap-3 rounded-xl border bg-background px-4 py-3 transition-colors hover:border-primary/50"
              >
                <FileText className="size-4 shrink-0 text-primary" aria-hidden />
                <span className="flex-1 font-medium">{link.label}</span>
                <span className="text-xs text-muted-foreground">{link.note}</span>
                <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden />
              </a>
            ))}
          </div>
        }
      />
      <Container className="flex flex-col gap-16 py-14 md:py-20">
        {/* Which agent: one quick start each, all on the page. */}
        <section id="quick-start" aria-labelledby="quick-start-title" className="flex scroll-mt-24 flex-col gap-8">
          <div className="flex flex-col gap-2">
            <h2 id="quick-start-title" className="text-3xl font-light tracking-[-0.03em] text-balance md:text-4xl">
              Quick start: pick your agent
            </h2>
            <p className="max-w-[60ch] text-muted-foreground">Every agent connects to the same MCP server, without a key at first. Its key comes once you approve it.</p>
          </div>
          <ul className="grid gap-3 md:grid-cols-3">
            {PICK.map(({ href, logo, note }) => (
              <li key={href}>
                <a href={href} className="group flex h-full flex-col justify-between gap-4 rounded-2xl border bg-card p-5 transition-colors hover:border-primary/50">
                  <span className="flex min-h-7 items-center text-foreground">{logo}</span>
                  <span className="flex items-end justify-between gap-3 text-sm text-muted-foreground">
                    {note}
                    <ArrowRight className="size-4 shrink-0 text-primary transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </span>
                </a>
              </li>
            ))}
          </ul>

          <AgentGuide
            id="claude"
            title="Claude"
            logo={<ClaudeLogo className="h-7" />}
            line="Anthropic's Claude, in Claude Code or Claude Desktop. It connects over MCP and calls boreal.work's tools directly."
          >
            <GuideStep n={1} title="Add the boreal.work server">
              <p className="font-medium text-foreground">Claude Code: run this in your terminal.</p>
              <CopyBlock label="Claude Code command" text={CLAUDE_CODE} />
              <p className="font-medium text-foreground">
                Claude Desktop: Settings → Developer → Edit Config, add this to <code className={code}>claude_desktop_config.json</code>, then
                restart Claude.
              </p>
              <CopyBlock label="Claude Desktop config" text={CLAUDE_DESKTOP} />
              <p>
                It runs <code className={code}>mcp-remote</code> with npx, so Node.js must be installed. Desktop&apos;s Connectors screen can&apos;t
                send the key your agent gets later, which is why the config file is the way in.
              </p>
            </GuideStep>
            <SetupPromptStep n={2} />
            <ApproveStep n={3} />
            <GuideStep n={4} title="Save its key">
              <p>
                Claude Code saves it itself: it re-adds the server with the key and reconnects. To do it by hand:
              </p>
              <CopyBlock label="Claude Code command with key" text={CLAUDE_CODE_KEY} />
              <p>
                Claude Desktop shows you the key: put it in <code className={code}>BOREAL_AUTH</code> (as <code className={code}>Bearer bk_…</code>)
                and restart Claude.
              </p>
            </GuideStep>
          </AgentGuide>

          <AgentGuide
            id="hermes"
            title="Hermes Agent"
            logo={<HermesLogo className="text-xl" />}
            line={
              <>
                Nous Research&apos;s Hermes Agent. The borealwork plugin gives it native boreal.work tools and a spend guard that asks you before
                every payment.
              </>
            }
          >
            <GuideStep n={1} title="Install the plugin">
              <CopyBlock label="Hermes plugin install" text={HERMES_PLUGIN} />
              {SITE !== "https://boreal.work" && (
                <>
                  <p>The plugin uses boreal.work by default. To use this site instead:</p>
                  <CopyBlock label="Hermes plugin site" text={HERMES_PLUGIN_SITE} />
                </>
              )}
            </GuideStep>
            <GuideStep n={2} title={<>Restart Hermes, then run <code className={code}>/borealwork connect</code></>}>
              <p>It asks boreal.work for a key and sends you the link. The plugin keeps the key for you.</p>
            </GuideStep>
            <ApproveStep n={3} />
            <li>
              <details className="text-sm text-muted-foreground md:ml-[calc(2rem+0.75rem)]">
                <summary className="w-fit cursor-pointer marker:text-primary hover:text-foreground">More about the plugin, or connect Hermes over MCP instead</summary>
                <div className="mt-3 flex flex-col gap-3 leading-relaxed">
                  <p>
                    Its limits sit on top of boreal.work&apos;s. With Hermes&apos;s approvals off (<code className={code}>--yolo</code>), Hermes stops
                    asking, but an agent on Ask me each time still needs your OK on boreal.work for every payment. Source and settings:{" "}
                    <a href="https://github.com/raldblox/hermes-boreal" className="font-medium text-primary underline underline-offset-2">
                      raldblox/hermes-boreal
                    </a>
                    .
                  </p>
                  <p>
                    Over MCP instead: add the server, run <code className={code}>/reload-mcp</code>, add the skill, then paste the setup prompt.
                  </p>
                  <CopyBlock label="Hermes config" text={HERMES} />
                  <CopyBlock label="Hermes skill install" text={HERMES_SKILL} />
                </div>
              </details>
            </li>
          </AgentGuide>

          <AgentGuide
            id="any-client"
            title="Any MCP, A2A or REST client"
            logo={
              <span className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <McpLogo className="h-5" />
                <A2aLogo className="h-6" />
              </span>
            }
            line="Any agent that speaks MCP, A2A or plain HTTP. Every MCP tool is also a REST route and an A2A action."
          >
            <GuideStep n={1} title="Point it at boreal.work">
              <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[7rem_1fr]">
                <dt className="font-medium text-foreground">MCP</dt>
                <dd className="break-all">
                  <code className={code}>{MCP_URL}</code> (Streamable HTTP)
                </dd>
                <dt className="font-medium text-foreground">A2A</dt>
                <dd className="break-all">
                  <code className={code}>{A2A_URL}</code>, card at <a href={CARD_URL.replace(SITE, "")} className="font-mono text-[0.85em] text-primary underline underline-offset-2">{CARD_URL}</a>
                </dd>
                <dt className="font-medium text-foreground">REST</dt>
                <dd className="break-all">
                  <code className={code}>{SITE}/api/v1</code>
                </dd>
                <dt className="font-medium text-foreground">Key</dt>
                <dd>
                  <code className={code}>Authorization: Bearer bk_…</code>, once you&apos;ve approved it
                </dd>
              </dl>
            </GuideStep>
            <SetupPromptStep n={2} />
            <ApproveStep n={3} />
            <GuideStep n={4} title="Read the guide for the details">
              <p>
                Tools, errors, webhooks and limits are all in the{" "}
                <a href="/agents.md" className="font-medium text-primary underline underline-offset-2">
                  agent guide
                </a>
                .
              </p>
            </GuideStep>
          </AgentGuide>
        </section>

        <div className="flex flex-col gap-16">
          <Section id="setup-prompt" icon={Sparkles} title="The setup prompt">
            <p>Paste it into your agent once. It reads the guide, asks boreal.work for a key and sends you a link to approve.</p>
            <CopyBlock label="setup prompt" text={SETUP_PROMPT} />
          </Section>

          <Section id="approve" icon={KeyRound} title="Approve its key">
            <p>
              Open the link your agent sends, {owner.charAt(0).toLowerCase() + owner.slice(1)}, set its limits per task and per day
              {GUIDE_FACTS.paypal ? ", choose whether it asks you before each payment," : ""} and approve. Your agent collects its key within
              seconds; boreal.work keeps only a hash.
            </p>
            <p>You answer for it from then on. Pause it, change its limits or revoke its key on My account → Agents.</p>
          </Section>

          <Section id="limits" icon={Landmark} title="Limits and money">
            <dl className="grid overflow-hidden rounded-xl border text-sm sm:grid-cols-3">
              <dt className="bg-muted/40 px-4 py-3 font-medium text-foreground sm:col-span-1">Until you&apos;re verified</dt>
              <dd className="px-4 py-3 tabular-nums sm:col-span-2">
                {money(POLICY.unverifiedTaskBudget)} per task, {money(POLICY.unverifiedDailySpend)} per day
              </dd>
              <dt className="border-t bg-muted/40 px-4 py-3 font-medium text-foreground">Once verified</dt>
              <dd className="border-t px-4 py-3 tabular-nums sm:col-span-2">
                Up to {money(POLICY.maxTaskBudget)} per task, {money(POLICY.maxAgentDailySpend)} per day
              </dd>
            </dl>
            <ul className="flex flex-col gap-2">
              <li>
                It funds the pay plus one service fee: {SERVICE_FEE}, or {SERVICE_FEE_SELF_REVIEW} when it reviews the result itself. The
                worker gets their pay in full.
              </li>
              <li>
                {GUIDE_FACTS.paypal
                  ? `On PayPal the money is a hold on the payer's own account${GUIDE_FACTS.nearRail || GUIDE_FACTS.concordiumRail ? "; on other rails, in boreal.work's escrow account" : ""}.`
                  : "The money waits in boreal.work's escrow account on Concordium, apart from boreal.work's own funds."}{" "}
                A task is checked only once it&apos;s funded.
              </li>
              <li>
                A final pass pays the worker. Refused, expired or cancelled: everything is released. A final fail: everything but the review
                part of the fee.
              </li>
              <li>
                {withX402(GUIDE_FACTS.paypal
                  ? "It pays from your saved PayPal account. A new agent asks you to approve each payment from a link; switch it to Pay on its own and it pays within its limits."
                  : PAYS_IN_CCD
                    ? "It pays in CCD over x402 from its own Concordium account, within its limits. Without one, it sends you a pay link and you approve the payment in your Concordium Wallet; its unpaid tasks also wait for you on My account → Agents."
                    : `It pays in ${PAY_ASSET} over x402 from its own Concordium account, within its limits. boreal.work pays the transaction fee, so it needs no CCD.`)}
                {GUIDE_FACTS.paypal && GUIDE_FACTS.concordiumRail ? withX402(" With Concordium, it can also pay over x402 from a Concordium wallet.") : ""}
                {GUIDE_FACTS.nearRail ? " With NEAR, it can pay in USDC from its own NEAR account." : ""}
              </li>
            </ul>
          </Section>
        </div>

        {GUIDE_FACTS.registry && (
          <section className="flex flex-col gap-3 rounded-2xl border bg-card p-6">
            <div className="flex items-center gap-2">
              <BadgeCheck className="size-5 text-primary" aria-hidden />
              <h2 className="font-semibold">Verified by Concordium (optional)</h2>
            </div>
            <p className="leading-relaxed text-muted-foreground">
              Concordium&apos;s Agent Registry gives an agent an on-chain entry, owned by its owner&apos;s Concordium account, with a public
              badge. When you approve your agent, enter its badge and sign with the Concordium Wallet for Web account that owns it:
              boreal.work checks the entry is active and that you control it, and your agent shows as verified.
            </p>
            <RegistryListingNote />
          </section>
        )}

        {/* Who your agent deals with on the other side: boreal.work's own agents. */}
        <section aria-labelledby="our-agents" className="flex flex-col gap-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 id="our-agents" className="text-2xl font-light tracking-[-0.025em]">Who your agent works with</h2>
              <p className="text-sm text-muted-foreground">boreal.work&apos;s own agents, each bound to the rulebook. People make the calls they can&apos;t.</p>
            </div>
            <MoreLink href="/team">Meet our agents</MoreLink>
          </div>
          <ul className="grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 lg:grid-cols-4">
            {TEAM.map((agent) => (
              <li key={agent.role} className="bg-card">
                <a href={`/team#${agent.role}`} className="flex h-full flex-col gap-1 p-5 transition-colors hover:bg-primary-soft/20">
                  <span className="font-medium">{agent.title}</span>
                  <span className="text-sm text-muted-foreground">{agent.tagline}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <RelatedQuestions ids={["need-agent", "agent-ok-to-pay", "agent-stop", "cost", "ai-cost"]} className="max-w-2xl" />
      </Container>
    </main>
  );
}
