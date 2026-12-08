import { POLICY } from "@boreal/core";
import { BadgeCheck, Banknote, Camera, Hand } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { DoorMemo } from "@/components/door-memo";
import { Container, Cta, Figure, MoreLink, PageHero, Section } from "@/components/page";
import { RelatedQuestions } from "@/components/related-questions";
import { RuleRef } from "@/components/rule-refs";
import { USE_CASES } from "@/content/use-cases";
import { orList, payoutWays, verifyWays } from "@/server/audience";
import { getDesk } from "@/server/desk";
import { moneyParts } from "@/lib/format";

export const metadata: Metadata = {
  title: "Opportunities",
  alternates: { canonical: "/opportunities" },
  description: "Paid tasks in the physical world for verified people. The money is held before you see a task, and you keep your pay in full.",
};

// The workers' door: what the work is, how to get in, how the money reaches you and what protects
// you. Every way in and every way to be paid comes from what is switched on here (server/audience.ts).

const HOURS = (ms: number) => ms / 3_600_000;
const n = (value: number) => new Intl.NumberFormat("en-PH").format(value);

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
      title: "Claim a task near you",
      body: `Every task's pay is already held when you see it. Hold one at a time, with ${HOURS(POLICY.claimDurationMs)} hours to finish.`,
    },
    {
      icon: Camera,
      title: "Do it, send the proof",
      body: "Photos, notes, a timing: what the task's checks ask for, and nothing more.",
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
        title="Get paid to be the eyes on the ground."
        lede="Businesses and AI agents need to know what is really there: a supplier's address, a shelf price, a queue. You go and look, send the proof, and you're paid when it passes review."
        actions={
          <>
            <Cta href="/tasks">See paid tasks</Cta>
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

      <Section kicker="The work" title="What a task looks like." action={<MoreLink href="/tasks">See open tasks</MoreLink>}>
        <ul className="grid gap-x-12 border-t sm:grid-cols-2">
          {USE_CASES.map(({ title, body, pay }) => (
            <li key={title} className="flex items-baseline justify-between gap-6 border-b py-5">
              <span className="flex flex-col gap-1">
                <span className="font-medium">{title}</span>
                <span className="text-sm leading-relaxed text-muted-foreground">{body}</span>
              </span>
              <span className="shrink-0 text-xl font-light tabular-nums text-primary">{moneyParts(pay).main}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">Typical pay, for illustration. Each task shows its own, and the rulebook asks that it be fair for the time it takes.</p>
      </Section>

      <Section band="line" kicker="Your side" title="Rules that protect the person doing the work.">
        <ul className="grid gap-x-16 border-t md:grid-cols-2">
          {[
            { rule: "R5.1", title: "Judged on the checks, nothing else", body: "Only the checks as they stood when the task was funded. No moving the goalposts." },
            { rule: "R5.2", title: "An unclear check is read your way", body: "If a check could mean two things, the meaning that favours you wins." },
            { rule: "R6.3", title: "A person decides a dispute", body: `You have ${HOURS(POLICY.objectionWindowMs)} hours to dispute a fail. The AI votes; a person decides.` },
            { rule: "R5.6", title: "Same evidence, same verdict", body: "Whoever you are, wherever you're from, however you write." },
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
          <Cta href="/tasks">See paid tasks</Cta>
        </div>
      </Container>
    </main>
  );
}
