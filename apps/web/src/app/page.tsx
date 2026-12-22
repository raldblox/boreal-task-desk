import { minimumPrice, POLICY, quoteFees } from "@boreal/core";
import type { Metadata } from "next";
import Link from "next/link";

import { ClaudeLogo, HermesIcon, McpMark } from "@/components/brand-logos";
import { NightBackdrop } from "@/components/night-backdrop";
import { ClosingBand } from "@/components/closing-band";
import { SiteFooter } from "@/components/site-header";
import { ConstellationMap } from "@/components/constellation-map";
import { InView } from "@/components/in-view";
import { Container, Cta, Kicker, MoreLink } from "@/components/page";
import { PageDeck, type DeckSlide } from "@/components/page-deck";
import { PloughArt } from "@/components/plough-art";
import { MoonStory } from "@/components/moon-story";
import { SITE } from "@/content/agent-guide";
import { HOME_SKY, HOME_VIEW } from "@/content/constellations";
import { PROCESSING_FEE, WORKER_SHARE } from "@/content/fees";
import { moneyParts } from "@/lib/format";
import { concordiumFirst, payoutWays, postingAnswer } from "@/server/audience";

export const metadata: Metadata = { alternates: { canonical: "/" } };

// The home page tells one story: the promise (the hero), the problem, someone going, the proof, the
// money, the kinds of work, and then a way in for each visitor: people and businesses who need
// something checked (/check), people who want to earn (/opportunities), people building agents (/agents).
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

/* ---------------------------------------------------------------- the story, one slide each */

/** A slide told by the moon (components/moon-story.tsx): the words on the left, the sky on the
 *  right; on phones the sky above and the words under it. */
function SkySlide({ id, kicker, title, body, sky, children }: { id: string; kicker: string; title: string; body: string; sky?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section data-deck={id} className="relative flex min-h-[calc(100svh-var(--header-h))] max-lg:items-start max-lg:pt-[52svh] max-lg:pb-10 lg:items-center">
      <Container>
        <div data-words className="flex max-w-[30rem] flex-col gap-4 lg:gap-6">
          <Kicker>{kicker}</Kicker>
          <h2 className="text-[2.1rem] leading-[1.05] font-light tracking-[-0.035em] text-balance sm:text-5xl lg:text-6xl">{title}</h2>
          <p className="leading-relaxed text-foreground/80 lg:text-lg">{body}</p>
          {children}
        </div>
      </Container>
      {sky}
    </section>
  );
}

/** What comes back with every check, and where on the lit moon each is marked. */
const EVIDENCE = [
  { label: "Photos and video", at: "-0.32,-0.17" },
  { label: "The time", at: "0.33,-0.5" },
  { label: "The location", at: "0.42,0.12" },
  { label: "A one-time word", at: "-0.13,0.62" },
];

/* ---------------------------------------------------------------- page */

/** The home page's slides, in order, with the names the rail shows. */
const SLIDES: DeckSlide[] = [
  { id: "hero", label: "Start" },
  { id: "problem", label: "The problem" },
  { id: "goes", label: "Someone goes" },
  { id: "proof", label: "The proof" },
  { id: "money", label: "The money" },
  { id: "work", label: "The work" },
  { id: "finale", label: "Get started" },
  { id: "footer", label: "Everything else" },
];

/** A "works with" entry: a small mark and its name. */
const agentLink = "inline-flex h-6 items-center gap-1.5 rounded-sm font-medium text-foreground/90 transition-colors hover:text-foreground";

export default function Home() {
  const concordium = concordiumFirst();
  const self = postingAnswer().href === "/post";
  const payouts = payoutWays();

  return (
    <main className="flex-1">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(concordium)) }} />

      {/* The night behind the whole page: fixed to the screen, under every section and the
          footer, looking further up as the page scrolls (components/night-backdrop.tsx). */}
      <NightBackdrop live className="night-hero" />

      {/* The page turns like a deck of slides, one section to a screen (components/page-deck.tsx). */}
      <PageDeck slides={SLIDES} />
      {/* The one drawing behind the story: what it becomes is what each slide says. */}
      <MoonStory />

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

      {/* The story, told by one cloud of stars: a dark moon, a comet, the moon lit, an eclipse. */}
      <SkySlide
        id="problem"
        kicker="The problem"
        title="You can't see it from here."
        body="The listing looks right and the photos look right. But nobody you trust has stood in front of it, and you're about to pay."
      >
        <p className="text-foreground/60">Is it really there? Is it open? Is it what they said it is?</p>
      </SkySlide>
      <SkySlide
        id="goes"
        kicker="Someone goes"
        title="So a real person goes and looks."
        body="You say what to check and set the price. A verified person nearby takes the task and goes, or answers from a screen when nobody needs to travel."
      >
        <p className="text-foreground/60">Only verified people take tasks. One account each.</p>
      </SkySlide>
      <SkySlide
        id="proof"
        kicker="The proof"
        title="Now you can see it."
        body="They record it on the spot, and it's reviewed only against the checks you set when you paid. Every verdict cites the rulebook."
        sky={
          <ul className="hidden lg:block" aria-label="What comes back with a check">
            {EVIDENCE.map(({ label, at }) => (
              <li key={label} data-moon-at={at} className="moon-mark absolute">
                {label}
              </li>
            ))}
          </ul>
        }
      >
        <p className="text-foreground/60 lg:hidden">Photos and video, with the time, the location and a one-time word.</p>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <MoreLink href="/check/sample">See a sample report</MoreLink>
          <MoreLink href="/rules">Read the rulebook</MoreLink>
        </div>
      </SkySlide>
      <SkySlide
        id="money"
        kicker="The money"
        title="The money waits for the proof."
        body="Nobody starts until it's held, and nobody is paid until the evidence passes."
      >
        <dl className="money-states flex flex-col text-sm leading-relaxed lg:text-base">
          <div data-state="held">
            <dt>Held</dt>
            <dd>Before anyone sees the task.</dd>
          </div>
          <div data-state="paid">
            <dt>Pass</dt>
            <dd>
              They&apos;re paid {payouts[0] ?? "directly"}: {WORKER_SHARE} of the price{concordium ? "" : `, from ${smallestPay()} a task`}.
            </dd>
          </div>
          <div data-state="back">
            <dt>Fail</dt>
            <dd>
              The price comes back to you, less the review part and the {PROCESSING_FEE} processing fee. Either side can dispute once within{" "}
              {HOURS(POLICY.objectionWindowMs)} hours.
            </dd>
          </div>
        </dl>
      </SkySlide>

      {/* The work, as a galaxy: each cluster a kind of task, each bright star an example with its
          typical pay to the person who does it (components/constellation-map.tsx). */}
      <section data-deck="work" className="scroll-mt-20">
        <Container>
          <ConstellationMap
            sky={HOME_SKY}
            galaxy={HOME_VIEW}
            label="Kinds of paid work, with examples"
            links={{ Remote: { href: "/tasks?kind=remote", label: "See remote tasks" }, "In person": { href: "/tasks?kind=in_person", label: "See tasks in person" } }}
            heading={
              <div className="flex flex-col items-start gap-4">
                <Kicker>The work</Kicker>
                <h2 className="text-[2.1rem] leading-[1.05] font-light tracking-[-0.035em] text-balance sm:text-5xl">What people get paid to check.</h2>
                <p data-spare className="leading-relaxed text-foreground/80">Each cluster is a kind of work, and each star a task. Point at one to see it and what it pays.</p>
                <MoreLink href="/opportunities">Find work</MoreLink>
              </div>
            }
          />
        </Container>
      </section>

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
          <Container className="relative flex flex-1 flex-col pt-[22svh] pb-12 md:pb-16 lg:pt-[19svh]">
            <ClosingBand />
          </Container>
        </section>
        <SiteFooter cover />
      </div>
    </main>
  );
}
