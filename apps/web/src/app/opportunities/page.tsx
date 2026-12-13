import { POLICY } from "@boreal/core";
import { BadgeCheck, Banknote, Hand, MapPin, Monitor, Send } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { DoorMemo } from "@/components/door-memo";
import { JobAlertsSlot } from "@/components/job-alerts-slot";
import { Container, Cta, Figure, MoreLink, PageHero, Section } from "@/components/page";
import { RelatedQuestions } from "@/components/related-questions";
import { RuleRef } from "@/components/rule-refs";
import { REMOTE_USE_CASES, USE_CASES } from "@/content/use-cases";
import { orList, payoutWays, verifyWays } from "@/server/audience";
import { getDesk } from "@/server/desk";
import { moneyParts } from "@/lib/format";

export const metadata: Metadata = {
  title: "Opportunities",
  alternates: { canonical: "/opportunities" },
  description:
    "Paid tasks for verified people: remote work from a screen, anywhere, and checks in person. The money is held before you see a task, and you keep your pay in full.",
};

// The workers' door: what the work is (remote, from a screen, and in person), how to get in, how
// the money reaches you, what to expect honestly, and what protects you. Every way in and every way to be paid comes from what is switched on here (server/audience.ts).

const HOURS = (ms: number) => ms / 3_600_000;
const n = (value: number) => new Intl.NumberFormat("en-US").format(value);
/** The in-person cases; the human-judgment one is remote work and sits with those. */
const IN_PERSON_CASES = USE_CASES.filter((c) => c.title !== "A human judgment");

function CaseList({ icon: Icon, heading, note, cases }: { icon: typeof Monitor; heading: string; note: string; cases: readonly { title: string; body: string; pay: number }[] }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="flex items-center gap-2.5 text-lg font-normal tracking-tight">
        <span className="grid size-8 place-items-center rounded-lg bg-primary-soft text-primary-soft-foreground">
          <Icon className="size-4" aria-hidden />
        </span>
        {heading}
      </h3>
      <p className="text-sm text-muted-foreground">{note}</p>
      <ul className="border-t">
        {cases.map(({ title, body, pay }) => (
          <li key={title} className="flex items-baseline justify-between gap-6 border-b py-5">
            <span className="flex flex-col gap-1">
              <span className="font-medium">{title}</span>
              <span className="text-sm leading-relaxed text-muted-foreground">{body}</span>
            </span>
            <span className="shrink-0 text-xl font-light tabular-nums text-primary">{moneyParts(pay).main}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

async function LiveCounts() {
  await connection();
  const c = await getDesk().trustCounts();
  return (
    <div className="grid w-full grid-cols-2 gap-6 rounded-2xl border bg-card/80 p-6 lg:w-80">
      <Figure label="Verified people" value={n(c.workers.verified)} />
      <Figure label="Tasks passed" value={n(c.tasks.passed)} />
      <p className="col-span-2 text-xs text-muted-foreground">Live, without test accounts.</p>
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
      title: "Get paid in full",
      body: `When it passes, ${payouts.length ? orList(payouts) : "on the task's own payment rail"}. Workers pay no fees.`,
    },
  ];

  return (
    <main className="flex-1">
      <DoorMemo door="workers" />
      <PageHero
        size="display"
        kicker="Opportunities"
        title="Real work for real people, paid when it passes."
        lede="People and their AI agents need a person's eyes and judgement. Some tasks you do from a screen, anywhere: compare two options, check a fact online, transcribe, sort. Others you do in person: a supplier's address, a shelf price. You send the result, and you're paid when it passes review."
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
            <LiveCounts />
          </Suspense>
        }
      />

      <Container className="py-10">
        <Suspense fallback={null}>
          <JobAlertsSlot />
        </Suspense>
      </Container>

      <Section band="line" kicker="How it works" title="Four steps, and the money is already there.">
        <ol className="grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {steps.map(({ icon: Icon, title, body }, i) => (
            <li key={title} className="flex flex-col gap-3 bg-background p-6">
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

      <Section kicker="The work" title="Two kinds of task." action={<MoreLink href="/tasks">See open tasks</MoreLink>}>
        <div className="grid gap-12 md:grid-cols-2">
          <CaseList
            icon={Monitor}
            heading="Remote, from a screen"
            note="Anywhere you have a connection. Everything you need is in the brief: no sign-ins, nothing to install, nothing to buy."
            cases={REMOTE_USE_CASES}
          />
          <CaseList
            icon={MapPin}
            heading="In person"
            note="Somewhere you can reach. Photos are checked against the task's place and a word you get when you claim it."
            cases={IN_PERSON_CASES}
          />
        </div>
        <p className="text-xs text-muted-foreground">Typical pay, for illustration. Each task shows its own, and the rulebook asks that it be fair for the time it takes.</p>
      </Section>

      <Section band="line" kicker="Honestly" title="What to expect.">
        <ul className="grid gap-x-16 border-t md:grid-cols-2">
          {[
            { title: "Tasks come and go", body: "They appear when someone posts and funds one, and the first verified person to claim it gets it. Some days there are many, some days few. This isn't a salary." },
            { title: "Each task is paid on a pass", body: "The pay is held before you see the task, and it's yours in full when your result passes review. A fail says which check was missed and why." },
            { title: "Verified once, private always", body: `You prove you're a real person once${ways.length ? `, with ${orList(ways.map((w) => w.name))}` : ""}. Requesters see a pseudonym, never your name.` },
            { title: "Paid out to you", body: `${payouts.length ? `Pay goes ${orList(payouts)}.` : "Pay goes out on the task's own payment rail."} Workers pay no fees.` },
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
        <RelatedQuestions ids={["who-can-take-tasks", "how-paid", "when-paid", "result-fails", "what-you-keep"]} className="max-w-2xl" />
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
