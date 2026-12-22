import { minimumPrice, POLICY, quoteFees } from "@boreal/core";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { ClaudeLogo, HermesIcon, McpMark } from "@/components/brand-logos";
import { NightBackdrop } from "@/components/night-backdrop";
import { ClosingBand } from "@/components/closing-band";
import { SiteFooter } from "@/components/site-header";
import { ConstellationMap } from "@/components/constellation-map";
import { InView } from "@/components/in-view";
import { Container, Cta, Kicker, MoreLink, Section, SectionHead } from "@/components/page";
import { PageDeck, type DeckSlide } from "@/components/page-deck";
import { PloughArt } from "@/components/plough-art";
import { StarGuide } from "@/components/star-guide";
import { SITE } from "@/content/agent-guide";
import { WORK_SKY } from "@/content/constellations";
import { PROCESSING_FEE, WORKER_SHARE } from "@/content/fees";
import { moneyParts } from "@/lib/format";
import { concordiumFirst, payoutWays, postingAnswer } from "@/server/audience";

export const metadata: Metadata = { alternates: { canonical: "/" } };

// The home page says one thing and routes three kinds of visitor. One promise (the hero), then
// for each audience one hook, one proof and one action: people and businesses who need something
// checked (/check), people who want to earn (/opportunities) and people building agents (/agents).
// The detail lives on those pages. No live counts here: early on they undersell what the
// structure guarantees. Every number comes from POLICY or the fee rules, never typed in.

const jsonLd = (concordium: boolean) => ({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", name: "boreal.work", url: SITE, logo: `${SITE}/icon.svg` },
    {
      "@type": "WebSite",
      name: "boreal.work",
      url: SITE,
      description: concordium
        ? "Send a real person. Pay only for proof. A person proven by Concordium ID goes and looks; the pay is held in CCD until their evidence passes review."
        : "Send a real person. Pay only for proof. A verified person goes and looks for you or your AI agent; the pay is held up front and released only when the evidence passes review.",
    },
  ],
});

const HOURS = (ms: number) => ms / 3_600_000;

/** A worker's pay on the smallest remote task, from the fee rules: "$2.40". */
const smallestPay = () => moneyParts(quoteFees(minimumPrice("remote")).budget).main;

/* ---------------------------------------------------------------- the three audiences */

type Audience = {
  id: string;
  label: string;
  hook: string;
  proof: string;
  action: { href: string; label: string };
  more?: { href: string; label: string };
};

function audiences(concordium: boolean): Audience[] {
  const payouts = payoutWays();
  const self = postingAnswer().href === "/post";
  return [
    {
      id: "buyers",
      label: "Checking before you pay",
      hook: "Don't send the deposit until someone has looked.",
      proof:
        "Photos, a short video and answers to your questions, taken at the address and reviewed against what you asked. Your payment is held, not spent, until the check passes.",
      action: self ? { href: "/check", label: "Get a place checked" } : { href: "/agents", label: "Order through your agent" },
      more: { href: "/check/sample", label: "See a sample report" },
    },
    {
      id: "workers",
      label: "Earning",
      hook: "Get paid to go and look.",
      proof: `Checks near you, or tasks from a screen anywhere. Every task's pay is held before you see it, and paid ${payouts[0] ?? "to you"} when your result passes review: ${WORKER_SHARE} of the price${concordium ? "" : `, from ${smallestPay()} a task`}.`,
      action: { href: "/opportunities", label: "Find work" },
      more: { href: "/tasks", label: "See open tasks" },
    },
    {
      id: "builders",
      label: "Building agents",
      hook: "Your agent can't go and look. Someone can.",
      proof:
        "Connect Claude, Hermes Agent or any MCP client with one command. It posts the step it can't do, spends only within the limits you set, and gets back evidence judged against its own criteria.",
      action: { href: "/agents", label: "Connect your agent" },
      more: { href: "/team", label: "Meet the agents that run the desk" },
    },
  ];
}

/* ---------------------------------------------------------------- how a check works */

function steps() {
  return [
    {
      title: "Say what to check, and set the price",
      body: "The place, what to look for and what counts as done. The money is held up front, not spent.",
    },
    {
      title: "A verified person goes and records it",
      body: "Photos and video taken on the spot, with a one-time word, the time and the location checked against your pin.",
    },
    {
      title: "Pass, and they're paid. Fail, and your money comes back",
      body: `Judged against your checks only. On a fail the price comes back to you, less the review part and the ${PROCESSING_FEE} processing fee. Either side can dispute once within ${HOURS(POLICY.objectionWindowMs)} hours, and a person decides.`,
    },
  ];
}

/* ---------------------------------------------------------------- page */

/** The home page's slides, in order, with the names the rail shows. */
const SLIDES: DeckSlide[] = [
  { id: "hero", label: "Start" },
  { id: "audiences", label: "Who it's for" },
  { id: "work", label: "The work" },
  { id: "how", label: "How it works" },
  { id: "finale", label: "Get started" },
  { id: "footer", label: "Everything else" },
];

/** Which of the hero's stars sit on a row of three cards (components/star-guide.tsx): along the top
 *  edge, and along the foot. */
const TOP_STARS = [6, 4, 0];
const FOOT_STARS = [5, 2, 1];

/** The Plough as the sky shows it from the ground, in percent of its box: Dubhe to Alkaid. */
const SKY_PLOUGH = [[100, 31], [95.4, 92.6], [65.3, 100], [63.3, 45.6], [44.4, 22], [30.1, 0], [0, 16.2]];

/** A "works with" entry: a small mark and its name. */
const agentLink = "inline-flex h-6 items-center gap-1.5 rounded-sm font-medium text-foreground/90 transition-colors hover:text-foreground";

export default function Home() {
  const concordium = concordiumFirst();
  const self = postingAnswer().href === "/post";
  const doors = audiences(concordium);

  return (
    <main className="flex-1">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(concordium)) }} />

      {/* The night behind the whole page: fixed to the screen, under every section and the
          footer, looking further up as the page scrolls (components/night-backdrop.tsx). */}
      <NightBackdrop live className="night-hero" />

      {/* The page turns like a deck of slides, one section to a screen (components/page-deck.tsx). */}
      <PageDeck slides={SLIDES} />
      {/* The hero's seven stars, which fly on to each slide and take a place there. */}
      <StarGuide />

      {/* Hero: the one promise, and a way in for whoever needs something checked and whoever wants to earn. */}
      <section data-hero="full" data-deck="hero" className="dark relative isolate flex min-h-[calc(100svh-var(--header-h))] items-center text-foreground">
        <Container className="grid w-full items-center gap-14 py-16 md:py-20 lg:grid-cols-[1.1fr_1fr]">
          <div className="flex max-w-2xl flex-col gap-7">
            <Kicker className="rise-in">{concordium ? "Verified by Concordium, on both sides" : "Real-world checks, paid on proof"}</Kicker>
            <h1 className="rise-in [--i:1] text-[2.75rem] leading-[1.02] sm:text-6xl font-light tracking-[-0.04em] text-balance lg:text-7xl">
              Send a real person. Pay only for proof.
            </h1>
            <p className="rise-in [--i:2] max-w-lg text-lg leading-relaxed text-foreground/80">
              A verified person goes and looks: an address, a shelf, a site, or a question only a person can answer. Their pay is held up front and
              released only when the evidence passes review.
            </p>
            <div className="rise-in [--i:3] flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center [&>a]:justify-between sm:[&>a]:justify-center">
              <Cta href={self ? "/check" : "/agents"}>{self ? "Get a place checked" : "Order through your agent"}</Cta>
              <Cta href="/opportunities" variant="outline">
                Earn: find work
              </Cta>
            </div>
            {/* The agent builders' way in: one quiet line, with the agents we mean, by name. */}
            <p className="rise-in [--i:4] flex flex-wrap items-center gap-x-4 gap-y-2.5 border-t border-white/10 pt-5 text-sm text-muted-foreground">
              <span>Or let your agent send someone:</span>
              <Link href="/agents#claude" className={agentLink} aria-label="Claude">
                <ClaudeLogo className="h-[16px]" />
              </Link>
              <Link href="/agents#hermes" className={agentLink}>
                <HermesIcon title="" className="size-[16px] rounded-[4px]" />
                Hermes Agent
              </Link>
              <Link href="/agents#any-client" className={agentLink}>
                <McpMark title="" className="size-[16px]" />
                any MCP client
              </Link>
            </p>
          </div>
          {/* The picture: the Plough in three dimensions, each star a step of a task. */}
          <InView live className="plough-live relative mb-16 aspect-[800/480] w-full lg:absolute lg:top-1/2 lg:-translate-y-1/2 lg:right-[max(1.5rem,calc(50vw-720px))] lg:mb-0 lg:w-[min(50vw,780px)] lg:max-h-[60svh]">
            <PloughArt />
          </InView>
        </Container>
      </section>

      {/* One promise, one proof and one action for each audience. */}
      <Section deck="audiences" kicker="Who it's for" title="Three ways in, one set of rules.">
        <ul className="reveal-list grid gap-px overflow-hidden rounded-2xl border bg-border md:grid-cols-3">
          {doors.map(({ id, label, hook, proof, action, more }, i) => (
            <li key={id} data-seat-host={TOP_STARS[i]} className="relative flex flex-col gap-5 bg-background/90 p-6 sm:p-8" style={{ "--i": i } as React.CSSProperties}>
              <span aria-hidden data-seat={TOP_STARS[i]} className="absolute top-8 left-0 md:top-0 md:left-1/2" />
              <span aria-hidden data-seat={FOOT_STARS[i]} data-seat-r="1.7" className="absolute right-0 bottom-8 md:right-auto md:bottom-0 md:left-1/2" />
              <span className="flex items-center gap-3 font-mono text-[11px] tracking-[0.16em] text-primary uppercase">
                <span className="tabular-nums text-muted-foreground">0{i + 1}</span>
                {label}
              </span>
              <h3 className="text-2xl leading-[1.15] font-light tracking-[-0.025em] text-balance md:min-h-[2.3em] lg:text-[1.75rem]">{hook}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{proof}</p>
              <div className="mt-auto flex flex-col items-start gap-3 pt-2">
                <Link
                  href={action.href}
                  className="group inline-flex items-center gap-2 rounded-sm text-base font-medium text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {action.label}
                  <ArrowRight className="size-4 transition-transform duration-300 ease-out group-hover:translate-x-1" aria-hidden />
                </Link>
                {more && (
                  <Link href={more.href} className="text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline">
                    {more.label}
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
        {/* Where the three ways' lines meet: the one set of rules. */}
        <Link
          href="/rules"
          data-seat-host={3}
          className="relative mx-auto -mb-6 flex flex-col items-center pt-12 font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase transition-colors outline-none hover:text-foreground focus-visible:text-foreground"
        >
          <span aria-hidden data-seat={3} data-seat-r="3" className="absolute top-6 left-1/2" />
          The rulebook
        </Link>
      </Section>

      {/* The work, as a night sky: each figure a kind of task, each bright star an example with its
          typical pay to the person who does it (components/constellation-map.tsx). */}
      <section data-deck="work" className="scroll-mt-20">
        <Container>
          <ConstellationMap
            sky={WORK_SKY}
            label="Kinds of paid work, with examples"
            links={{ Remote: { href: "/tasks?kind=remote", label: "See remote tasks" }, "In person": { href: "/tasks?kind=in_person", label: "See tasks in person" } }}
            heading={
              <SectionHead
                kicker="The work"
                title="What people get paid to check."
                description="Each figure is a kind of work, each star an example: from a screen anywhere, or in person nearby. The amounts are typical pay to the person who does it."
                action={<MoreLink href="/opportunities">Find work</MoreLink>}
              />
            }
          />
        </Container>
      </section>

      {/* How a check works, in three steps, and what holds on every one. */}
      <Section deck="how" kicker="How it works" title="Paid on proof, from start to finish." action={<MoreLink href="/rules">Read the rulebook</MoreLink>}>
        <ol className="reveal-list grid gap-px overflow-hidden rounded-2xl border bg-border md:grid-cols-3">
          {steps().map(({ title, body }, i) => (
            <li key={title} data-seat-host={TOP_STARS[i]} className="relative flex flex-col gap-3 bg-background/90 p-6 sm:p-8" style={{ "--i": i } as React.CSSProperties}>
              <span aria-hidden data-seat={TOP_STARS[i]} className="absolute top-8 left-0 md:top-0 md:left-1/2" />
              <span className="font-mono text-xs tabular-nums text-primary">0{i + 1}</span>
              <h3 className="text-xl leading-snug font-light tracking-[-0.015em] text-balance">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
            </li>
          ))}
        </ol>
        <ul className="grid gap-x-10 gap-y-3 text-sm text-foreground/80 sm:grid-cols-3">
          {[
            "No task reaches anyone until its money is held.",
            "Judged only on the checks set when it was funded.",
            "Only verified people take tasks. One account each.",
          ].map((line, i) => (
            <li key={line} data-seat-host={FOOT_STARS[i]} className="relative flex gap-3 border-t border-white/10 pt-3">
              {/* A star takes the bullet's place when there is one to take it. */}
              <span aria-hidden data-seat={FOOT_STARS[i]} data-seat-r="1.9" className="absolute top-[1.4rem] left-[3px]" />
              <span aria-hidden className="seat-dot mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
              {line}
            </li>
          ))}
        </ul>
      </Section>

      {/* The finale: the page's last slide, where the aurora breaks out overhead in its full form.
          It stays pinned (sticky) while the footer, the deck's last slide, rises over it like a cover. */}
      <div className="relative">
        <section
          data-finale
          data-deck="finale"
          data-deck-sticky
          className="finale relative flex min-h-[100svh] flex-col lg:sticky lg:top-[var(--header-h)] lg:min-h-[calc(100svh-var(--header-h))]"
        >
          <div aria-hidden className="finale-shade pointer-events-none absolute inset-0" />
          {/* The Plough again, back up in the sky: where its stars come to rest. */}
          <div aria-hidden className="pointer-events-none absolute top-[7%] left-[19%] aspect-[196/68] w-[62%] lg:top-[11%] lg:left-[6%] lg:w-[21%]">
            {SKY_PLOUGH.map(([x, y], i) => (
              <span key={i} data-seat={i} data-seat-r="2.7" className="absolute" style={{ left: `${x}%`, top: `${y}%` }} />
            ))}
          </div>
          <Container className="relative flex flex-1 flex-col pt-[22svh] pb-12 md:pb-16 lg:pt-[19svh]">
            <ClosingBand />
          </Container>
        </section>
        <SiteFooter cover />
      </div>
    </main>
  );
}
