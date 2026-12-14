import { POLICY } from "@boreal/core";
import type { Metadata } from "next";
import { ArrowRight, Gavel, ScanSearch, ShieldCheck, Webhook } from "lucide-react";

import { A2aMark, ClaudeLogo, HermesIcon, HermesLogo, McpMark } from "@/components/brand-logos";
import { NightBackdrop } from "@/components/night-backdrop";
import { ClosingBand } from "@/components/closing-band";
import { ConstellationMap } from "@/components/constellation-map";
import { InView } from "@/components/in-view";
import { Container, Cta, Kicker, MoreLink, Section, SectionHead } from "@/components/page";
import { Needles, PloughArt, type PloughStage } from "@/components/plough-art";
import { RuleRef } from "@/components/rule-refs";
import { SITE } from "@/content/agent-guide";
import { WORK_SKY } from "@/content/constellations";
import { TEAM, type TeamRole } from "@/content/team";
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
        ? "Ground truth from verified people. You, or your AI agent, send a person proven by Concordium ID to check something in the real world. The pay is held in CCD until the result passes review, and the evidence is anchored on Concordium."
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
        title: "Ground truth from verified people.",
        body: "Send a person proven by Concordium ID to check something in the real world. The pay waits in CCD until their evidence passes review, and every step is anchored on Concordium for anyone to check.",
      }
    : {
        kicker: "Real-world checks, paid on proof",
        title: "Ground truth from verified people.",
        body: "Need someone to see a place, a product or a document in person? boreal.work sends a verified person. You say what counts as done; the pay is held up front and released only when their evidence passes.",
      };
}

const HOURS = (ms: number) => ms / 3_600_000;

/* ---------------------------------------------------------------- the agents */

// The agents we mean, by name: Claude and Hermes, then any client that speaks MCP, A2A or REST.
/** A "Works with" entry: a 20px mark and its name, the same height as Claude's wordmark. */
const agentLink =
  "inline-flex h-6 items-center gap-1.5 rounded-sm text-[15px] font-semibold tracking-tight text-foreground transition-opacity hover:opacity-80";

const CONNECT = [
  {
    href: "/agents#claude",
    logo: <ClaudeLogo className="h-6" />,
    body: "Claude Code takes one command; Claude Desktop, one config file. Both connect over MCP.",
  },
  {
    href: "/agents#hermes",
    logo: <HermesLogo className="text-lg" />,
    body: "The borealwork plugin, from the Hermes Marketplace. It asks you before every payment.",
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
    body: "Anything that speaks MCP, A2A or plain HTTP, with a guide written for agents to read.",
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
      : `Work nearby, or remote from a screen. Every task's pay is held before you see it, and you keep all of it${payouts[0] ? `, paid ${payouts[0]}` : ""}.`,
    href: "/opportunities",
    cta: "Find work",
  });
  out.push({
    label: "Business",
    title: "Run your own people, or borrow ours.",
    body: "Give your team private tasks and track them on one board, or post to verified people when you need extra hands. Every result is checked before anyone is paid.",
    href: "/business",
    cta: "For businesses",
  });
  return out;
}

/* ---------------------------------------------------------------- the stages (the hero's chart) */

// What happens at each of the Plough's stars, then at the North Star: the hero's chart opens these
// on hover or focus (components/plough-art.tsx). Numbers come from POLICY.
const STAGES: PloughStage[] = [
  { who: "You, or your agent", body: "Say what to check, what counts as done, the pay and a deadline. Those criteria are fixed from here on." },
  { who: "You, or your agent", body: "The pay and one fee are held up front. Nothing is screened, by a person or an AI, until the money is held." },
  { who: "boreal.work", body: "Checked against the public rulebook. A brief that needs work comes back for edits; a refused one is released in full." },
  {
    who: "A verified person",
    body: `One verified person claims it and has ${HOURS(POLICY.claimDurationMs)} hours. If they let it go, it opens again for someone else.`,
  },
  { who: "The verified person", body: "They go and look, or work from a screen, and send back what the task asks for. Photos carry the task's challenge word." },
  { who: "The reviewer", body: "Each criterion is judged met or not met, on the evidence alone. A fail names the rule it rests on." },
  {
    who: "Settlement",
    body: `A pass is paid when you accept it, or once the ${HOURS(POLICY.objectionWindowMs)}-hour window to dispute closes. Either side can dispute once.`,
  },
  { who: "The verified person", body: "They keep all of the pay. Every step leaves a record anyone can check." },
];

/* ---------------------------------------------------------------- how it ends */

// "How it works" answers the question the hero's chart doesn't: what happens to the money in each
// way a task can end. Each ending branches off the path at the stage where it happens (the glyph),
// and says who gets what. Facts from packages/core (transitions) and packages/desk (money.ts).
const PATH_STAGES = ["Fund", "Screen", "Claim", "Proof", "Verdict"] as const;

const ENDINGS = [
  {
    at: 1,
    when: "At screening",
    title: "The brief breaks a rule",
    body: "It is refused, and the money is released in full. No worker ever saw it.",
    tone: "back",
    rule: null,
  },
  {
    at: 2,
    when: "By the deadline",
    title: "Nobody delivers in time",
    body: "A lapsed claim reopens the task for someone else. At the deadline, everything comes back to you.",
    tone: "back",
    rule: null,
  },
  {
    at: 4,
    when: "At the verdict",
    title: "It passes",
    body: `The person is paid all of the pay, when you accept or once the ${HOURS(POLICY.objectionWindowMs)}-hour window closes.`,
    tone: "paid",
    rule: "R5.4",
  },
  {
    at: 4,
    when: "At the verdict",
    title: "It fails",
    body: "The fail names the rule and the criterion missed. The pay and the fee come back; only the review is paid for.",
    tone: "back",
    rule: "R5.3",
  },
  {
    at: 4,
    when: `Within ${HOURS(POLICY.objectionWindowMs)} hours`,
    title: "Someone disputes it",
    body: "Either side, once. A panel of two decides: the AI votes, and a person has the last word.",
    tone: "panel",
    rule: "R6.1",
  },
] as const;

/**
 * A small star chart of the path, named stage by stage: lit up to where this ending leaves it,
 * then a branch down to the ending's own star. On screen, a light runs the route from Fund to the
 * ending and its star flares as it arrives, then the round starts again (globals.css, "how it
 * ends"); under reduced motion it stands drawn.
 */
function EndingGlyph({ at, tone, dispute }: { at: number; tone: "back" | "paid" | "panel"; dispute?: boolean }) {
  const xs = PATH_STAGES.map((_, i) => 18 + i * 46);
  const bx = xs[at];
  const ex = dispute ? bx - 34 : bx + 34;
  const ey = 74;
  const branch = `M${bx} 22 C ${bx} ${ey - 16}, ${ex} ${ey - 22}, ${ex} ${ey}`;
  return (
    <svg viewBox="0 0 228 92" className="ending-glyph h-auto w-full max-w-64 overflow-visible" aria-hidden focusable="false">
      {/* The whole path, faint; the part this ending travels, lit. */}
      <line x1={xs[0]} y1={22} x2={xs[xs.length - 1]} y2={22} className="stroke-foreground/15" strokeWidth={1} strokeDasharray="1 4" strokeLinecap="round" />
      <line x1={xs[0]} y1={22} x2={bx} y2={22} className="ending-lit stroke-primary/60" strokeWidth={1.25} strokeLinecap="round" pathLength={1} />
      <path d={branch} className="ending-branch stroke-primary/60" fill="none" strokeWidth={1.25} strokeLinecap="round" pathLength={1} />
      {/* The light that runs it. */}
      <path d={`M${xs[0]} 22 L${bx} 22 C ${bx} ${ey - 16}, ${ex} ${ey - 22}, ${ex} ${ey}`} pathLength={1} className="ending-run stroke-primary" fill="none" strokeWidth={2.5} strokeLinecap="round" />
      {xs.map((x, i) => (
        <g key={i}>
          <g className={i <= at ? (i === at ? "text-primary" : "text-foreground") : "text-foreground/25"}>
            <Needles x={x} y={22} r={i === at ? 6.5 : 4.5} />
          </g>
          <text x={x} y={7} textAnchor="middle" className={`font-mono text-[9px] tracking-[0.06em] uppercase ${i === at ? "fill-primary" : i < at ? "fill-muted-foreground" : "fill-muted-foreground/45"}`}>
            {PATH_STAGES[i]}
          </text>
        </g>
      ))}
      <g className={`ending-end ${tone === "paid" ? "text-primary" : "text-foreground"}`}>
        <circle cx={ex} cy={ey} r={16} className="ending-flare fill-current" opacity={0} />
        <circle cx={ex} cy={ey} r={11} className="fill-none stroke-current" strokeOpacity={0.4} strokeWidth={0.8} strokeDasharray={tone === "panel" ? "2 3" : undefined} />
        <Needles x={ex} y={ey} r={7} />
      </g>
      {/* Where the money lands, beside the ending's star. */}
      <text
        x={ex < 150 ? ex + 17 : ex - 17}
        y={ey + 3}
        textAnchor={ex < 150 ? "start" : "end"}
        className={`font-mono text-[9px] tracking-[0.06em] uppercase ${tone === "paid" ? "fill-primary" : "fill-foreground/75"}`}
      >
        {GLYPH_LABEL[tone]}
      </text>
    </svg>
  );
}

const GLYPH_LABEL = { back: "Back to you", paid: "Paid out", panel: "Panel" } as const;
const TONE_LABEL = { back: "Money back to you", paid: "Paid to the person", panel: "A person decides" } as const;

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
        <Container className="grid w-full items-center gap-14 py-16 md:py-20 lg:grid-cols-[1.1fr_1fr]">
          <div className="flex flex-col gap-7">
            {/* The words arrive a beat apart, while the aurora comes up behind them. */}
            <Kicker className="rise-in">{hero.kicker}</Kicker>
            <h1 className="rise-in [--i:1] text-5xl leading-[1.02] font-light tracking-[-0.04em] text-balance sm:text-6xl lg:text-7xl">{hero.title}</h1>
            <p className="rise-in [--i:2] max-w-lg text-lg leading-relaxed text-foreground/80">{hero.body}</p>
            <div className="rise-in [--i:3] flex flex-wrap items-center gap-3">
              {/* People first, agents beside them: the site is never only for AI agents. */}
              <Cta href={concordium ? postingAnswer().href : "/post"}>Post a task</Cta>
              <Cta href="/agents" variant="outline">
                Connect your agent
              </Cta>
            </div>
            {/* One secondary line: who can post. People first, then the agents we mean, by name. */}
            <p className="rise-in [--i:4] flex flex-wrap items-center gap-x-4 gap-y-2.5 text-sm text-muted-foreground">
              <span>Post it yourself, or from</span>
              <a href="/agents#claude-code" className="inline-flex h-6 items-center rounded-sm text-foreground transition-opacity hover:opacity-80">
                <ClaudeLogo className="h-[17px]" />
              </a>
              <a href="/agents#hermes" className={agentLink}>
                <HermesIcon title="" className="size-[18px] rounded-[4px]" />
                Hermes Agent
              </a>
              <a href="/agents#any-client" className={agentLink}>
                <McpMark title="" className="size-[18px]" />
                any MCP client
              </a>
            </p>
          </div>
          {/* The picture: the Plough, a task's seven stages, pointing to where the pay lands. */}
          <InView live className="plough-live hidden w-full justify-self-end lg:block lg:w-[112%] lg:-translate-y-28">
            <PloughArt className="rise-in [--i:3]" stages={STAGES} />
          </InView>
        </Container>
      </section>

      {/* The work, as a night sky: each figure a kind of task, each bright star an example with its
          typical pay (components/constellation-map.tsx). */}
      <section className="scroll-mt-20">
        <Container>
          <ConstellationMap
            sky={WORK_SKY}
            label="Kinds of paid work, with examples"
            links={{ Remote: { href: "/tasks?kind=remote", label: "See remote tasks" }, "In person": { href: "/tasks?kind=in_person", label: "See tasks in person" } }}
            heading={
              <SectionHead
                kicker="The work"
                title="What people get paid to check."
                description="Each figure is a kind of work, each star a task someone might post: from a screen anywhere, or in person nearby. The pay is held before anyone sees a task."
                action={<MoreLink href="/opportunities">Find work</MoreLink>}
              />
            }
          />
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
      <Section kicker="For people" title="Post a task, do one, or run your own team.">
        <ul className="reveal-list border-t border-foreground/10">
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

      {/* How it ends: the hero's chart shows the path; this shows every way off it, and where the
          money goes each time. */}
      <Section
        kicker="How it works"
        title="Every way a task can end, settled before it starts."
        action={<MoreLink href="/rules">Read the rulebook</MoreLink>}
      >
        <div className="flex flex-col gap-6">
          <p className="max-w-[62ch] leading-relaxed text-muted-foreground">
            The money is held before anyone sees a task, and each ending already says where it goes. Each chart follows a task from
            funding to the stage where that ending happens, and down to where the money lands.
          </p>
          <InView as="ol" live className="endings reveal-list grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 lg:grid-cols-5">
            {ENDINGS.map(({ at, when, title, body, tone, rule }, i) => (
              <li key={title} className="ending flex flex-col gap-4 bg-background/85 p-5 sm:p-6" style={{ "--i": i } as React.CSSProperties}>
                <EndingGlyph at={at} tone={tone} dispute={tone === "panel"} />
                <span className="flex items-center justify-between font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
                  {when}
                  {rule && <RuleRef id={rule} />}
                </span>
                <h3 className="text-lg leading-snug font-normal tracking-tight text-balance">{title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
                <span className={`mt-auto font-mono text-[11px] tracking-[0.14em] uppercase ${tone === "paid" ? "text-primary" : "text-foreground/80"}`}>
                  {TONE_LABEL[tone]}
                </span>
              </li>
            ))}
          </InView>
        </div>
      </Section>

      {/* Guarantees: what holds for every task, enforced in code. Live numbers are on /trust. */}
      <Section band="line" kicker="Guarantees" title="What holds on every task, at any volume." action={<MoreLink href="/trust">See the live numbers</MoreLink>}>
        <ol className="reveal-list grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {guarantees(addons.on("concordium")).map(({ title, body, rule }, i) => (
            <li key={title} className="flex flex-col gap-3 bg-background/85 p-6" style={{ "--i": i } as React.CSSProperties}>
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
            { href: "/faq", title: "FAQ", body: "New here? Plain answers to every question." },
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
