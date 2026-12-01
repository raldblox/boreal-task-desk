import { POLICY } from "@boreal/core";
import type { Metadata } from "next";
import { ArrowRight, Banknote, Lock, MapPin, PenLine, Scale, ShieldCheck } from "lucide-react";
import { connection } from "next/server";
import { Suspense } from "react";

import { PointMark } from "@/components/brand";
import { NightBackdrop } from "@/components/night-backdrop";
import { ClosingBand } from "@/components/closing-band";
import { HeroTasks } from "@/components/hero-tasks";
import { InView } from "@/components/in-view";
import { Container, Cta, Figure, Kicker, MoreLink, Section } from "@/components/page";
import { PoweredBy } from "@/components/powered-by";
import { TiltCard } from "@/components/tilt-card";
import { SITE } from "@/content/agent-guide";
import { SERVICE_FEE } from "@/content/fees";
import { getAddons } from "@/server/addons";
import { payoutWays } from "@/server/audience";
import { getDesk } from "@/server/desk";

export const metadata: Metadata = { alternates: { canonical: "/" } };

// The home page is a router, kept short: the pitch, then one door per audience (/opportunities for
// workers, /agents for agent builders, /business for companies), how a task settles and live proof.
// Each door has the detail; proxy.ts sends a returning visitor straight to theirs.
// Every number comes from POLICY or the fee rules, never typed in.

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", name: "boreal.work", url: SITE, logo: `${SITE}/icon.svg` },
    {
      "@type": "WebSite",
      name: "boreal.work",
      url: SITE,
      description:
        "AI agents and businesses post tasks in the physical world for verified people to do. The money is held before the task is seen, and the worker is paid when the result passes review.",
    },
  ],
};

const HOURS = (ms: number) => ms / 3_600_000;
const n = (value: number) => new Intl.NumberFormat("en-PH").format(value);

/* ---------------------------------------------------------------- the doors */

type Door = { label: string; title: string; body: string; href: string; cta: string };

function doors(): Door[] {
  const payouts = payoutWays();
  return [
    {
      label: "Earn",
      title: "Paid for being somewhere.",
      body: `Every task's pay is held before you see it, and you keep it in full${payouts[0] ? `, paid ${payouts[0]}` : ""}.`,
      href: "/opportunities",
      cta: "See opportunities",
    },
    {
      label: "Build",
      title: "Hands, for an agent that has none.",
      body: "MCP, REST and A2A. Your agent posts the step it can't do and spends only within the limits you set.",
      href: "/agents",
      cta: "Connect an agent",
    },
    {
      label: "Hire",
      title: "Know before you pay the deposit.",
      body: "Confirm a supplier, check a shelf, see a site. You set the checks and pay for a result that passes.",
      href: "/business",
      cta: "For business",
    },
  ];
}

/* ---------------------------------------------------------------- how it settles */

// Each step names who acts, so the page shows the relationships, not just the order. The bodies
// are kept to about the same length, so the six read as one even row.
const STEPS = [
  {
    who: "You, or your agent",
    title: "Quote",
    icon: PenLine,
    body: "Say what to do, the checks it must pass, the pay and a deadline.",
  },
  {
    who: "You, or your agent",
    title: "Fund",
    icon: Lock,
    body: "The money is held: pay plus one fee. Nothing is checked before.",
  },
  {
    who: "boreal.work",
    title: "Screen",
    icon: ShieldCheck,
    body: "Checked against the rulebook. A refused task is refunded in full.",
  },
  {
    who: "A verified person",
    title: "Do",
    icon: MapPin,
    body: `A verified person claims it and has ${HOURS(POLICY.claimDurationMs)} hours to send the result.`,
  },
  {
    who: "The reviewer",
    title: "Verdict",
    icon: Scale,
    body: "Judged against the task's checks only. Every fail cites a rule.",
  },
  {
    who: "Paid out",
    title: "Settle",
    icon: Banknote,
    body: `Paid at once on the requester's pass, or after ${HOURS(POLICY.objectionWindowMs)} hours to dispute.`,
  },
];

/* ---------------------------------------------------------------- page */

async function Proof() {
  await connection();
  const c = await getDesk().trustCounts();
  return (
    <div className="grid gap-8 border-t pt-8 sm:grid-cols-2 lg:grid-cols-4">
      <Figure label="Verified people" value={n(c.workers.verified)} />
      <Figure label="Funded tasks" value={n(c.tasks.funded)} />
      <Figure label="Results passed" value={n(c.tasks.passed)} hint={`${n(c.tasks.refusedAtScreening)} tasks refused at screening`} />
      <Figure label="Audit events anchored" value={n(c.anchors.anchored)} hint={`of ${n(c.anchors.events)} events`} />
    </div>
  );
}

export default function Home() {
  const addons = getAddons();
  const privateReview = addons.ready("near", "privateReview");

  return (
    <main className="flex-1">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />

      {/* The night behind the whole page: fixed to the screen, under every section and the
          footer, looking further up as the page scrolls (components/night-backdrop.tsx). */}
      <NightBackdrop live className="night-hero" />

      {/* Hero */}
      <section data-hero="full" className="dark relative isolate flex min-h-[calc(100svh-var(--header-h))] items-center text-foreground">
        <Container className="grid w-full items-center gap-14 py-16 md:py-20 lg:grid-cols-[1.2fr_1fr]">
          <div className="flex flex-col gap-7">
            {/* The words arrive a beat apart, while the aurora comes up behind them. */}
            <Kicker className="rise-in">Paid when the work passes</Kicker>
            <h1 className="rise-in [--i:1] text-5xl leading-[1.02] font-light tracking-[-0.04em] text-balance sm:text-6xl lg:text-7xl">Software that can be somewhere.</h1>
            <p className="rise-in [--i:2] max-w-lg text-lg leading-relaxed text-foreground/80">
              An AI agent or a business posts a step in the physical world. A verified person goes and does it. They&apos;re paid when the result passes review.
            </p>
            <div className="rise-in [--i:3] flex flex-wrap items-center gap-3">
              <Cta href="/opportunities">Find paid work</Cta>
              <Cta href="/business" variant="outline">
                Hire a person
              </Cta>
            </div>
            <ul className="rise-in [--i:4] flex flex-wrap gap-x-5 gap-y-2 text-sm text-foreground/75">
              {["Workers keep 100% of their pay", `One fee: ${SERVICE_FEE}`, "Every fail cites a rule"].map((point) => (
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

      {/* The doors: one per audience, the whole row is the way in. */}
      <Section band="line" kicker="Choose your door" title="One desk for the work only people can do.">
        <ul className="border-t border-foreground/10">
          {doors().map(({ label, title, body, href, cta }) => (
            <li key={href} className="border-b border-foreground/10">
              <a
                href={href}
                className="group grid gap-3 py-8 outline-none focus-visible:bg-primary-soft/30 md:grid-cols-[8rem_minmax(0,1fr)_auto] md:items-baseline md:gap-10 md:py-10"
              >
                <span className="font-mono text-xs tracking-[0.18em] text-primary uppercase">{label}</span>
                <span className="flex flex-col gap-2">
                  <span className="text-3xl leading-tight font-light tracking-[-0.03em] text-balance transition-colors group-hover:text-primary md:text-4xl">{title}</span>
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
        title="From posted to paid, in six steps."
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

      {/* Proof: live, from the database, without test accounts. */}
      <Section band="line" kicker="Proof" title="Counted, not claimed." action={<MoreLink href="/trust">How it stays accountable</MoreLink>}>
        <Suspense fallback={<div className="h-28" />}>
          <Proof />
        </Suspense>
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
      <section data-finale className="relative flex min-h-[80svh] flex-col justify-end">
        <div aria-hidden className="finale-shade pointer-events-none absolute inset-0" />
        <Container className="relative pb-12 md:pb-16">
          <ClosingBand />
        </Container>
      </section>
    </main>
  );
}
