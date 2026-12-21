import { POLICY } from "@boreal/core";
import { BadgeCheck, Banknote, Hand, MapPin, Monitor, Send } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { JobAlertsSlot } from "@/components/job-alerts-slot";
import { Container, Cta, Figure, MoreLink, PageHero, Section, SectionHead } from "@/components/page";
import { RelatedQuestions } from "@/components/related-questions";
import { RuleRef } from "@/components/rule-refs";
import { ConstellationMap } from "@/components/constellation-map";
import { WORK_SKY } from "@/content/constellations";
import { WORKER_SHARE } from "@/content/fees";
import { orList, payoutWays, verifyWays } from "@/server/audience";
import { getDesk } from "@/server/desk";

export const metadata: Metadata = {
  title: "Opportunities",
  alternates: { canonical: "/opportunities" },
  description:
    "Paid tasks for verified people: remote work from a screen, anywhere, and checks in person. Every task's pay is held before you see it, and paid to you when your result passes review.",
};

// The workers' door: what the work is (remote, from a screen, and in person), how to get in, how
// the money reaches you, what to expect honestly, and what protects you. Every way in and every way to be paid comes from what is switched on here (server/audience.ts).

const HOURS = (ms: number) => ms / 3_600_000;
const n = (value: number) => new Intl.NumberFormat("en-US").format(value);

function KindNote({ icon: Icon, heading, children }: { icon: typeof Monitor; heading: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary-soft-foreground">
        <Icon className="size-4" aria-hidden />
      </span>
      <p className="flex flex-col gap-1">
        <span className="font-medium">{heading}</span>
        <span className="text-sm leading-relaxed text-muted-foreground">{children}</span>
      </p>
    </div>
  );
}

/** What's open right now, before anyone signs in: a live count, never an estimate. */
async function OpenNow() {
  await connection();
  const { tasks } = await getDesk().trustCounts();
  return (
    <div className="flex w-full flex-col gap-5 rounded-2xl border bg-card/80 p-6 lg:w-80">
      <div className="grid grid-cols-2 gap-6">
        <Figure label="Open tasks now" value={n(tasks.open)} />
        <Figure label="Of them remote" value={n(tasks.openRemote)} />
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {tasks.open > 0
          ? "Live, each one already paid for. Sign in to claim one."
          : "None open this minute. Tasks come in as people post them: turn on alerts below to hear first."}
      </p>
    </div>
  );
}

export default function OpportunitiesPage() {
  const payouts = payoutWays();
  const ways = verifyWays();
  const steps = [
    {
      icon: BadgeCheck,
      title: "Prove you're a real person",
      body: ways.length
        ? `Once, with ${orList(ways.map((w) => w.name))}. boreal.work learns that you're verified, not who you are.`
        : "Once, with one of the ways this site offers. boreal.work learns that you're verified, not who you are.",
    },
    {
      icon: Hand,
      title: "Claim a task",
      body: `Remote from your screen, or in person near you. Its pay is already held when you see it. Hold one at a time, with ${HOURS(POLICY.claimDurationMs)} hours to finish.`,
    },
    {
      icon: Send,
      title: "Do it, send the result",
      body: "A written answer or a file for remote work; photos for in person. What the task's checks ask for, and nothing more.",
    },
    {
      icon: Banknote,
      title: "Get paid",
      body: `When it passes, your pay goes ${payouts.length ? orList(payouts) : "out on the task's own payment rail"}. Each task shows its pay to you before you claim it.`,
    },
  ];

  return (
    <main className="flex-1">
      <PageHero
        size="display"
        kicker="Opportunities"
        title="Help people and AI get the real world right."
        lede="Use the eyes and judgement you already have. Some tasks you do from a screen, anywhere: compare two options, check a fact online, transcribe, sort. Others you do in person: a supplier's address, a shelf price. Each result helps someone decide on facts instead of a guess, and you're paid when it passes review."
        actions={
          <>
            <Cta href="/tasks?kind=remote">See remote tasks</Cta>
            <Cta href="/tasks" variant="outline">
              All paid tasks
            </Cta>
            <Cta href="/signin" variant="outline">
              Get verified
            </Cta>
          </>
        }
        aside={
          <Suspense fallback={null}>
            <OpenNow />
          </Suspense>
        }
      />

      <Container className="py-10">
        <Suspense fallback={null}>
          <JobAlertsSlot />
        </Suspense>
      </Container>

      <Section band="line" kicker="How it works" title="Four steps, and the money is already there.">
        <ol className="reveal-list grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {steps.map(({ icon: Icon, title, body }, i) => (
            <li key={title} className="flex flex-col gap-3 bg-background p-6" style={{ "--i": i } as React.CSSProperties}>
              <span className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary-soft-foreground">
                  <Icon className="size-5" />
                </span>
                <span className="font-mono text-xs text-muted-foreground">{i + 1}</span>
              </span>
              <h3 className="text-lg font-normal tracking-tight">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
            </li>
          ))}
        </ol>
      </Section>

      <section className="scroll-mt-20">
        <Container className="flex flex-col gap-8 pb-12 md:pb-16">
          {/* The kinds of work as a night sky: remote across the top, in person below, every star a
              sample with its typical pay (components/constellation-map.tsx). */}
          <ConstellationMap
            sky={WORK_SKY}
            label="Kinds of paid work, with examples"
            links={{ Remote: { href: "/tasks?kind=remote", label: "See remote tasks" }, "In person": { href: "/tasks?kind=in_person", label: "See tasks in person" } }}
            heading={<SectionHead kicker="The work" title="Two kinds of task." action={<MoreLink href="/tasks">See open tasks</MoreLink>} />}
          />
          <div className="grid gap-6 border-t pt-6 md:grid-cols-2 md:gap-12">
            <KindNote icon={Monitor} heading="Remote, from a screen">
              Anywhere you have a connection. Everything you need is in the brief: no sign-ins, nothing to install, nothing to buy.
            </KindNote>
            <KindNote icon={MapPin} heading="In person">
              Somewhere you can reach. Photos are checked against the task&apos;s place and a word you get when you claim it.
            </KindNote>
          </div>
          <p className="text-xs text-muted-foreground">Typical pay to you, for illustration. Each task shows its own, and the rulebook asks that it be fair for the time it takes.</p>
        </Container>
      </section>

      {/* Purpose: who a result helps. Examples of who posts, never claims about how many. */}
      <Section band="line" kicker="Why it matters" title="Who your work helps.">
        <ul className="grid gap-x-16 border-t md:grid-cols-3">
          {[
            { title: "A business about to decide", body: "Is the supplier really at that address? Is the shop still open? Your check comes before they spend money on it." },
            { title: "Someone far away", body: "A person checking a listing, a place or a price before they pay, who can't go and look themselves." },
            { title: "An AI assistant that needs a fact", body: "When an assistant can't know for sure, it asks a person instead of guessing. Your answer is the one it can trust." },
          ].map(({ title, body }) => (
            <li key={title} className="flex flex-col gap-1 border-b py-5">
              <span className="font-medium">{title}</span>
              <span className="text-sm leading-relaxed text-muted-foreground">{body}</span>
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">A task can also say what it&apos;s for, in the poster&apos;s own words, so you know who you&apos;re helping before you claim it.</p>
      </Section>

      <Section band="line" kicker="Honestly" title="What to expect.">
        <ul className="grid gap-x-16 border-t md:grid-cols-2">
          {[
            { title: "Tasks come and go", body: "They appear when someone posts and funds one, and the first verified person to claim it gets it. Some days there are many, some days few. This isn't a salary." },
            { title: "Each task is paid on a pass", body: `The pay to you (${WORKER_SHARE} of the task's price) is held before you see the task, and sent when your result passes review. A fail says which check was missed and why.` },
            { title: "Verified once, private always", body: `You prove you're a real person once${ways.length ? `, with ${orList(ways.map((w) => w.name))}` : ""}. Requesters see a pseudonym, never your name.` },
            { title: "Paid out to you", body: `${payouts.length ? `Pay goes ${orList(payouts)}.` : "Pay goes out on the task's own payment rail."} The amount on each task is what reaches you.` },
            { title: "Remote work is judged on the checks", body: "An opinion is judged on whether it has the form and reasons asked for, never on whether the reviewer agrees." },
            { title: "Pay is per task, not per hour", body: "Each task shows its pay and deadline before you claim it. Take the ones worth your time." },
          ].map(({ title, body }) => (
            <li key={title} className="flex flex-col gap-1 border-b py-5">
              <span className="font-medium">{title}</span>
              <span className="text-sm leading-relaxed text-muted-foreground">{body}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section band="line" kicker="Your side" title="Rules that protect the person doing the work.">
        <ul className="grid gap-x-16 border-t md:grid-cols-2">
          {[
            { rule: "R5.1", title: "Judged on the checks, nothing else", body: "Only the checks as they stood when the task was funded. No moving the goalposts." },
            { rule: "R5.2", title: "An unclear check is read your way", body: "If a check could mean two things, the meaning that favours you wins." },
            { rule: "R6.3", title: "A person decides a dispute", body: `You have ${HOURS(POLICY.objectionWindowMs)} hours to dispute a fail. The AI votes; a person decides.` },
            { rule: "R5.6", title: "Same evidence, same verdict", body: "Whoever you are, wherever you're from, however you write." },
            { rule: "R5.9", title: "Your opinion isn't graded", body: "When a task asks what you think, the reviewer checks the answer has what was asked for, not that it agrees." },
            { rule: "R2.9", title: "Your accounts stay yours", body: "No remote task may ask you to sign in to or hand over your own accounts, or post in your name." },
          ].map(({ rule, title, body }) => (
            <li key={rule} className="grid grid-cols-[3.5rem_1fr] gap-3 border-b py-5">
              <span className="font-mono text-sm">
                <RuleRef id={rule} />
              </span>
              <span className="flex flex-col gap-1">
                <span className="font-medium">{title}</span>
                <span className="text-sm leading-relaxed text-muted-foreground">{body}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">
          Your name and documents never reach a requester or the chain: they see a pseudonym and what you proved, such as &ldquo;18 or over&rdquo;.
        </p>
      </Section>

      <Container className="flex flex-col gap-10 py-12 md:py-16">
        <RelatedQuestions ids={["how-start", "is-it-a-job", "who-can-take-tasks", "when-paid", "result-fails", "job-alerts"]} className="max-w-2xl" />
        <div className="flex flex-wrap gap-3">
          <Cta href="/tasks?kind=remote">See remote tasks</Cta>
          <Cta href="/tasks" variant="outline">
            All paid tasks
          </Cta>
        </div>
      </Container>
    </main>
  );
}
