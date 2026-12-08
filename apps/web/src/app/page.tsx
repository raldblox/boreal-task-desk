import { POLICY } from "@boreal/core";
import type { Metadata } from "next";
import { ArrowRight, Banknote, Gavel, Lock, MapPin, PenLine, Scale, ScanSearch, ShieldCheck, Webhook } from "lucide-react";

import { PointMark } from "@/components/brand";
import { A2aMark, ClaudeLogo, HermesIcon, HermesLogo, McpMark } from "@/components/brand-logos";
import { NightBackdrop } from "@/components/night-backdrop";
import { ClosingBand } from "@/components/closing-band";
import { HeroTasks } from "@/components/hero-tasks";
import { InView } from "@/components/in-view";
import { Container, Cta, Kicker, MoreLink, Section } from "@/components/page";
import { PoweredBy } from "@/components/powered-by";
import { RuleRef } from "@/components/rule-refs";
import { TiltCard } from "@/components/tilt-card";
import { SITE } from "@/content/agent-guide";
import { TEAM, type TeamRole } from "@/content/team";
import { SERVICE_FEE } from "@/content/fees";
import { getAddons } from "@/server/addons";
import { concordiumFirst, payoutWays, postingAnswer } from "@/server/audience";

export const metadata: Metadata = { alternates: { canonical: "/" } };

// The home page is a router, kept short: the pitch, then the agents (connect yours, meet ours), a
// door for each kind of person (/post to post without an agent, /opportunities to work), how a task
// settles and the guarantees that hold whatever the volume. Each door has the detail; proxy.ts sends a returning
// visitor straight to theirs. Every number comes from POLICY or the fee rules, never typed in.
// Live counts live on /trust: early on, small numbers undersell what the structure guarantees.

const jsonLd = (concordium: boolean) => ({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", name: "boreal.work", url: SITE, logo: `${SITE}/icon.svg` },
    {
      "@type": "WebSite",
      name: "boreal.work",
      url: SITE,
      description: concordium
        ? "Ground truth for AI agents, from verified people. An agent with a Verified by Concordium badge hires a person proven by Concordium ID, pays in CCD held in escrow, and gets back evidence anchored on Concordium."
        : "Field verification on demand. Businesses and AI agents send a verified person to see what is physically there; the fee is held up front and paid only when the evidence passes.",
    },
  ],
});

/* ---------------------------------------------------------------- the pitch */

// The first screen. The PayPal site keeps the neutral pitch; where Concordium is the whole story
// (concordium.boreal.work) it leads with the badge, Concordium ID, CCD and the anchors, the same
// words as the deck and the film.
function pitch(concordium: boolean) {
  return concordium
    ? {
        kicker: "Verified by Concordium, on both sides",
        title: "Ground truth for AI agents, from verified people.",
        body: "An AI agent with a Verified by Concordium badge hires a person proven by Concordium ID. It pays in CCD, held in escrow until the result passes review, and every step is anchored on Concordium for anyone to check.",
        points: ["Paid in CCD, held in escrow", "Workers proven by Concordium ID", "Every record anchored on Concordium"],
      }
    : {
        kicker: "Field verification, settled on proof",
        title: "Ground truth, on demand.",
        body: "Need eyes on something in the Philippines, from abroad or from across town? boreal.work sends a verified person to look. You, or your agent, say what counts as done. The pay is held up front and released only when the result passes.",
        points: ["Held up front, paid on pass", `One fee: ${SERVICE_FEE}`, "Every verdict cites a rule"],
      };
}

const HOURS = (ms: number) => ms / 3_600_000;

/* ---------------------------------------------------------------- the agents */

// The agents we mean, by name: Claude and Hermes, then any client that speaks MCP, A2A or REST.
/** A "Works with" entry: a 20px mark and its name, the same height as Claude's wordmark. */
const agentLink =
  "inline-flex h-6 items-center gap-2 rounded-sm text-[15px] font-semibold tracking-tight text-foreground transition-opacity hover:opacity-80";

const CONNECT = [
  {
    href: "/agents#claude",
    logo: <ClaudeLogo className="h-6" />,
    body: "Claude Code or Claude Desktop, over MCP. One command, or one config file.",
  },
  {
    href: "/agents#hermes",
    logo: <HermesLogo className="text-lg" />,
    body: "The borealwork plugin: native tools, and it asks you before every payment.",
  },
  {
    href: "/agents#any-client",
    logo: (
      <span className="flex items-center gap-4">
        <span className="inline-flex items-center gap-2 text-lg font-semibold tracking-tight">
          <McpMark title="" className="size-6" />
          MCP
        </span>
        <span className="inline-flex items-center gap-2 text-lg font-semibold tracking-tight">
          <A2aMark title="" className="size-6" />
          A2A
        </span>
      </span>
    ),
    body: "Any MCP, A2A or REST client, with a guide written for agents to read.",
  },
];

const TEAM_ICONS: Record<TeamRole, typeof Gavel> = { desk: Webhook, screener: ScanSearch, reviewer: ShieldCheck, "dispute-panelist": Gavel };

/* ---------------------------------------------------------------- the doors */

type Door = { label: string; title: string; body: string; href: string; cta: string };

// The ways in for people: posting without an agent, and doing the work.
function doors(concordium: boolean): Door[] {
  const payouts = payoutWays();
  const out: Door[] = [];
  if (postingAnswer().href === "/post") {
    out.push({
      label: "Post",
      title: "No agent? Post a task yourself.",
      body: `Need eyes on something far away? A verified person goes, checks and sends back evidence, and is paid only when it passes your checks.${concordium ? " Pay from your Concordium Wallet." : ""}`,
      href: "/post",
      cta: "Post a task",
    });
  }
  out.push({
    label: "Earn",
    title: "Get paid to be the eyes on the ground.",
    body: concordium
      ? `Sign in with Concordium ID and prove only what a task needs. Every task's pay is held before you see it, and you keep all of it${payouts[0] ? `, paid ${payouts[0]}` : ""}.`
      : `Every task's pay is held before you see it, and you keep all of it${payouts[0] ? `, paid ${payouts[0]}` : ""}.`,
    href: "/opportunities",
    cta: "Find work",
  });
  return out;
}

/* ---------------------------------------------------------------- how it settles */

// Each step names who acts, so the page shows the relationships, not just the order. The bodies
// are kept to about the same length, so the six read as one even row.
const STEPS = [
  {
    who: "You, or your agent",
    title: "Brief",
    icon: PenLine,
    body: "What to verify, the criteria it must meet, the pay and a deadline.",
  },
  {
    who: "You, or your agent",
    title: "Fund",
    icon: Lock,
    body: "Pay plus one fee, held up front. Nothing is screened before.",
  },
  {
    who: "boreal.work",
    title: "Screen",
    icon: ShieldCheck,
    body: "Checked against the rulebook. A refused brief is released in full.",
  },
  {
    who: "A verified person",
    title: "Verify",
    icon: MapPin,
    body: `Claimed by one verified person, with ${HOURS(POLICY.claimDurationMs)} hours to return the evidence.`,
  },
  {
    who: "The reviewer",
    title: "Verdict",
    icon: Scale,
    body: "Judged on the criteria alone. Every fail names the rule it rests on.",
  },
  {
    who: "Settlement",
    title: "Settle",
    icon: Banknote,
    body: `Paid on your pass, or once the ${HOURS(POLICY.objectionWindowMs)}-hour dispute window closes.`,
  },
];

/* ---------------------------------------------------------------- guarantees */

// What holds for every task, whatever the volume. Each one is enforced in code and cites its rule.
function guarantees(concordium: boolean) {
  return [
    {
      title: "Funded before it is seen",
      body: "No brief reaches screening, or a worker, until its money is held. A refused brief is released in full.",
      rule: null,
    },
    {
      title: "One standard of evidence",
      body: "Only the criteria as they stood when the task was funded. No moved goalposts, on either side.",
      rule: "R5.1",
    },
    {
      title: "A person has the last word",
      body: "A dispute goes to a panel of two. The AI votes; a person decides. One dispute per task.",
      rule: "R6.3",
    },
    {
      title: "A record you can check yourself",
      body: concordium
        ? "Every step is hash-chained and anchored on Concordium. Each task closes with one record anyone can verify."
        : "Every step is hash-chained. Each task closes with one record anyone can verify.",
      rule: null,
    },
  ];
}

/* ---------------------------------------------------------------- page */

export default function Home() {
  const addons = getAddons();
  const privateReview = addons.ready("near", "privateReview");
  const concordium = concordiumFirst();
  const hero = pitch(concordium);

  return (
    <main className="flex-1">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(concordium)) }} />

      {/* The night behind the whole page: fixed to the screen, under every section and the
          footer, looking further up as the page scrolls (components/night-backdrop.tsx). */}
      <NightBackdrop live className="night-hero" />

      {/* Hero */}
      <section data-hero="full" className="dark relative isolate flex min-h-[calc(100svh-var(--header-h))] items-center text-foreground">
        <Container className="grid w-full items-center gap-14 py-16 md:py-20 lg:grid-cols-[1.2fr_1fr]">
          <div className="flex flex-col gap-7">
            {/* The words arrive a beat apart, while the aurora comes up behind them. */}
            <Kicker className="rise-in">{hero.kicker}</Kicker>
            <h1 className="rise-in [--i:1] text-5xl leading-[1.02] font-light tracking-[-0.04em] text-balance sm:text-6xl lg:text-7xl">{hero.title}</h1>
            <p className="rise-in [--i:2] max-w-lg text-lg leading-relaxed text-foreground/80">{hero.body}</p>
            <div className="rise-in [--i:3] flex flex-wrap items-center gap-3">
              {concordium ? (
                <>
                  <Cta href="/agents">Connect your agent</Cta>
                  <Cta href="/opportunities" variant="outline">
                    Find paid work
                  </Cta>
                </>
              ) : (
                <>
                  <Cta href="/post">Post a task</Cta>
                  <Cta href="/agents" variant="outline">
                    Connect your agent
                  </Cta>
                </>
              )}
            </div>
            {/* The agents we mean, by name and logo, each straight to its quick start. */}
            <div className="rise-in [--i:3] flex flex-wrap items-center gap-x-5 gap-y-3 text-sm text-foreground/75">
              <span>Works with</span>
              {/* Each is a 20px mark beside a name at the same height, so the three read as equals. */}
              <a href="/agents#claude" className="inline-flex h-6 items-center rounded-sm text-foreground transition-opacity hover:opacity-80">
                <ClaudeLogo className="h-[19px]" />
              </a>
              <a href="/agents#hermes" className={agentLink}>
                <HermesIcon title="" className="size-5 rounded-[5px]" />
                Hermes Agent
              </a>
              <a href="/agents#any-client" className={agentLink}>
                <McpMark title="" />
                Any MCP client
              </a>
            </div>
            {concordium ? (
              <MoreLink href={postingAnswer().href} className="rise-in [--i:3] w-fit">
                No agent? Post a task yourself
              </MoreLink>
            ) : (
              <MoreLink href="/opportunities" className="rise-in [--i:3] w-fit">
                Looking for paid work? See opportunities
              </MoreLink>
            )}
            <ul className="rise-in [--i:4] flex flex-wrap gap-x-5 gap-y-2 text-sm text-foreground/75">
              {hero.points.map((point) => (
                <li key={point} className="flex items-center gap-2">
                  <PointMark className="h-2.5 w-1.25 text-primary" />
                  {point}
                </li>
              ))}
            </ul>
            <PoweredBy />
          </div>
          <div className="rise-in [--i:3] relative mx-auto w-full max-w-md">
            <div className="hero-float">
              <TiltCard>
                <HeroTasks privateReview={privateReview} />
              </TiltCard>
            </div>
          </div>
        </Container>
      </section>

      {/* The agents: connect yours, and meet the ones that run the desk. */}
      <Section
        band="line"
        kicker="Agents"
        title="Your agent posts the task. Ours run the desk."
        action={<MoreLink href="/agents">Connect your agent</MoreLink>}
      >
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div className="flex flex-col gap-4">
            <h3 className="text-xl font-light tracking-[-0.015em]">Connect yours</h3>
            <p className="max-w-[56ch] text-sm leading-relaxed text-muted-foreground">
              It posts the step it can&apos;t do in the physical world, funds it within limits you set, and gets back evidence judged
              against its own criteria.
            </p>
            <ul className="border-t border-foreground/10">
              {CONNECT.map(({ href, logo, body }) => (
                <li key={href} className="border-b border-foreground/10">
                  <a href={href} className="group grid items-center gap-2 py-5 outline-none focus-visible:bg-primary-soft/30 sm:grid-cols-[11rem_minmax(0,1fr)_auto] sm:gap-6">
                    <span className="flex h-8 items-center text-foreground">{logo}</span>
                    <span className="text-sm leading-relaxed text-muted-foreground group-hover:text-foreground">{body}</span>
                    <ArrowRight className="hidden size-4 text-primary transition-transform duration-300 ease-out group-hover:translate-x-1 sm:block" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col gap-4">
            <h3 className="text-xl font-light tracking-[-0.015em]">Meet ours</h3>
            <p className="max-w-[56ch] text-sm leading-relaxed text-muted-foreground">
              Four AI agents do the routine work, each bound to the public rulebook. People make the calls they can&apos;t.
            </p>
            <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border">
              {TEAM.map(({ role, title, tagline }) => {
                const Icon = TEAM_ICONS[role];
                return (
                  <li key={role} className="bg-background/85">
                    <a href={`/team#${role}`} className="group flex h-full flex-col gap-2 p-4 transition-colors hover:bg-primary-soft/20 sm:p-5">
                      <Icon className="size-5 text-primary" aria-hidden />
                      <span className="text-lg font-normal tracking-tight group-hover:text-primary">{title}</span>
                      <span className="text-sm leading-relaxed text-muted-foreground">{tagline}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
            <MoreLink href="/team" className="w-fit">
              What each one does, and may never do
            </MoreLink>
          </div>
        </div>
      </Section>

      {/* The doors for people: the whole row is the way in. */}
      <Section kicker="For people" title="Post a task yourself, or get paid to do one.">
        <ul className="border-t border-foreground/10">
          {doors(concordium).map(({ label, title, body, href, cta }) => (
            <li key={href} className="border-b border-foreground/10">
              <a
                href={href}
                className="group grid gap-2 py-6 outline-none focus-visible:bg-primary-soft/30 md:grid-cols-[8rem_minmax(0,1fr)_auto] md:items-baseline md:gap-10 md:py-7"
              >
                <span className="font-mono text-xs tracking-[0.18em] text-primary uppercase">{label}</span>
                <span className="flex flex-col gap-2">
                  <span className="text-2xl leading-tight font-light tracking-[-0.025em] text-balance transition-colors group-hover:text-primary md:text-3xl">{title}</span>
                  <span className="max-w-[60ch] leading-relaxed text-muted-foreground">{body}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-primary">
                  {cta}
                  <ArrowRight className="size-4 transition-transform duration-300 ease-out group-hover:translate-x-1" aria-hidden />
                </span>
              </a>
            </li>
          ))}
        </ul>
      </Section>

      {/* How it settles */}
      <Section
        kicker="How it works"
        title="From brief to settlement, in six steps."
        action={<MoreLink href="/rules">Read the rulebook</MoreLink>}
      >
        {/* One journey, from posted to paid: a single track through six stops. When it comes on
            screen a token (a needle on its side) travels it, lighting each stop as it arrives, then
            goes round again (globals.css, "the journey"). Across on wide screens, down on phones. */}
        <InView className="journey relative rounded-3xl border bg-background/45 px-5 py-8 sm:px-8 lg:px-4 lg:py-10" threshold={0.35}>
          <div aria-hidden className="journey-rail">
            <span className="journey-track" />
            <span className="journey-fill" />
            <span className="journey-runner">
              <svg viewBox="0 0 17.5 3" className="journey-token" aria-hidden>
                <path d="M0 1.5L10.5 0L17.5 1.5L10.5 3Z" fill="currentColor" />
              </svg>
            </span>
          </div>
          <ol className="relative grid auto-rows-fr gap-0 lg:grid-cols-6">
            {STEPS.map(({ who, title, icon: Icon, body }, i) => (
              <li key={title} className="journey-step" style={{ "--i": i } as React.CSSProperties}>
                <span aria-hidden className="journey-node">
                  <span className="journey-lit" />
                  <Icon className="journey-icon size-5" />
                </span>
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-primary">{who}</span>
                  <h3 className="journey-title flex items-baseline gap-2 text-lg font-normal tracking-tight lg:justify-center">
                    <span className="text-sm tabular-nums text-muted-foreground">{i + 1}</span>
                    {title}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </InView>
      </Section>

      {/* Guarantees: what holds for every task, enforced in code. Live numbers are on /trust. */}
      <Section band="line" kicker="Guarantees" title="What holds on every task, at any volume." action={<MoreLink href="/trust">See the live numbers</MoreLink>}>
        <ol className="grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {guarantees(addons.on("concordium")).map(({ title, body, rule }, i) => (
            <li key={title} className="flex flex-col gap-3 bg-background/85 p-6">
              <span className="flex items-center justify-between font-mono text-xs text-muted-foreground">
                <span className="tabular-nums">0{i + 1}</span>
                {rule && <RuleRef id={rule} />}
              </span>
              <h3 className="text-lg font-normal tracking-tight text-balance">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* Everything else has its own page. */}
      <Section kicker="Go deeper" title="Everything, in detail.">
        <ul className="grid border-t sm:grid-cols-2 lg:grid-cols-4">
          {[
            { href: "/features", title: "Features", body: "Everything that exists today." },
            { href: "/rules", title: "Rulebook", body: "The rules every verdict cites." },
            { href: "/faq", title: "FAQ", body: "Money, review, privacy and agents." },
            { href: "/roadmap", title: "Roadmap", body: "What comes next, not built yet." },
          ].map(({ href, title, body }) => (
            <li key={href} className="border-b sm:[&:nth-child(odd)]:border-r lg:border-r lg:last:border-r-0">
              <a href={href} className="group flex h-full flex-col gap-1 p-5">
                <span className="flex items-center gap-1 text-lg font-light tracking-[-0.015em] group-hover:text-primary">
                  {title}
                  <ArrowRight className="size-4 transition-transform duration-300 ease-out group-hover:translate-x-1" aria-hidden />
                </span>
                <span className="text-sm text-muted-foreground">{body}</span>
              </a>
            </li>
          ))}
        </ul>
      </Section>

      {/* The finale: the page's last screen. Its top is only the sky (the night has looked all
          the way up, and at the very end the aurora breaks out overhead); toward the bottom it
          darkens a little into the footer's shade, which carries it on without a seam, and the
          closing words sit there. */}
      <section data-finale className="relative flex min-h-[52svh] flex-col justify-end">
        <div aria-hidden className="finale-shade pointer-events-none absolute inset-0" />
        <Container className="relative pb-12 md:pb-16">
          <ClosingBand />
        </Container>
      </section>
    </main>
  );
}
