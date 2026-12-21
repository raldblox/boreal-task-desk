import { POLICY, quoteFees } from "@boreal/core";
import { FileCheck2, Gauge, Link2, ScrollText } from "lucide-react";
import type { Metadata } from "next";

import { Container, Cta, Fold, LinkTile, MoreLink, PageHero, Section, SectionHead } from "@/components/page";
import { RelatedQuestions } from "@/components/related-questions";
import { RuleRef } from "@/components/rule-refs";
import { CONTACT } from "@/content/contact";
import { BOREAL_SHARE, MINIMUM_PRICES, PROCESSING_FEE, REVIEW_SHARE, SERVICE_FEE_COVERS, WORKER_SHARE } from "@/content/fees";
import { ConstellationMap } from "@/components/constellation-map";
import { CHECK_SKY } from "@/content/constellations";
import { getAddons } from "@/server/addons";
import { postingAnswer } from "@/server/audience";
import { money, moneyParts } from "@/lib/format";

export const metadata: Metadata = {
  title: "For business",
  alternates: { canonical: "/business" },
  description: "Put a verified person where your data can't reach. Pay held up front, one fee, every result reviewed against your own checks, and an audit trail anyone can verify.",
};

// The door for companies and AI labs: what to post, what it costs, how results are judged and the
// controls an auditor will ask about. The home page keeps only the pitch.

const FEE_ROWS = [300, 500, 1_000, 2_500, POLICY.maxTaskBudget];

export default function BusinessPage() {
  const addons = getAddons();
  const privateReview = addons.ready("near", "privateReview");
  const concordium = addons.on("concordium");
  const posting = postingAnswer();

  return (
    <main className="flex-1">
      <PageHero
        size="display"
        kicker="For business"
        title="Verify before you commit capital."
        lede="Diligence used to stop where your data ends. boreal.work puts a verified person at the supplier's gate, on the shop floor or on site, and judges the evidence against criteria you write. The money is held up front; the worker is paid only when the evidence passes."
        actions={
          <>
            <Cta href="/check">Commission a check</Cta>
            <Cta href={`${CONTACT.page}?topic=business`} variant="outline">
              Talk to us
            </Cta>
            <p className="basis-full text-sm text-muted-foreground">
              {posting.text}{" "}
              <MoreLink href={posting.href} className="align-middle">
                {posting.link}
              </MoreLink>
            </p>
          </>
        }
      />

      <section className="scroll-mt-20 border-y">
        <Container className="flex flex-col gap-6 pb-12 md:pb-16">
          {/* What can be checked, as a night sky: each figure a kind of check, every star a sample
              with the decision it protects (components/constellation-map.tsx). */}
          <ConstellationMap
            payTo="buyer"
            sky={CHECK_SKY}
            label="What can be checked, with examples"
            links={{ Remote: { href: "/post", label: "Post a task like this" }, "In person": { href: "/check", label: "Commission a check like this" } }}
            heading={<SectionHead kicker="Where it pays for itself" title="A few dollars of evidence, ahead of the decisions that cost real money." />}
          />
          <p className="text-xs text-muted-foreground">Typical prices and stakes, for illustration. You set the price; the person who does the work gets {WORKER_SHARE} of it, and the rulebook asks that it be fair for the time it takes.</p>
        </Container>
      </section>

      <Section
        id="teams"
        band
        kicker="Your own team"
        title="Run your own people here, and add verified hands when you need them."
        description="Invite your staff or regular contractors to a private team. Post work only they see, give each task to someone, and follow it to done. The money path is the same as every task: held first, checked against the rulebook, judged against your checks, and paid to the person who did it."
      >
        <ul className="grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 lg:grid-cols-3">
          {[
            { title: "Invite by link", body: "Send a link. People sign in and verify the usual way. Make someone a manager to post and assign alongside you." },
            { title: "Private tasks", body: "Only your team sees a team task. Assign it to one person and it goes straight to them, or let anyone on the team take it." },
            { title: "A board for field and remote work", body: "To do, in progress, in review, done: with who has it, when it's due and what it pays. Group tasks by project." },
            { title: "Comments and history", body: "Directions and questions sit on the task. Its history comes from the hashed audit trail, so it can't be rewritten later." },
            { title: "Each person's work and pay", body: "See what everyone has in progress, handed in and finished, and what they've been paid for it." },
            { title: "Your agent can run it", body: "Over MCP, REST or A2A your agent lists the team, posts and assigns tasks, reads the board and comments, within the limits you set. Let it, and it sends invite links to new members itself." },
          ].map(({ title, body }) => (
            <li key={title} className="flex flex-col gap-2 bg-background p-6">
              <h3 className="text-lg font-normal tracking-tight">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
            </li>
          ))}
        </ul>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          When your team is stretched, post the same task to the open pool instead: verified people near the work take it, under the same rules. Team tasks cost
          the same as any task, and each person is paid their {WORKER_SHARE} share when their work passes.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Cta href="/me?tab=team">Start a team</Cta>
          <MoreLink href="/agents.md" className="px-2">
            Agent guide: teams
          </MoreLink>
        </div>
      </Section>

      <Section kicker="How we know it's true" title="Evidence you can defend.">
        <ol className="grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {[
            { title: "Taken now", body: "Every claim issues a one-time challenge word the photo must show (R4.3). Our server stamps the time each file arrives." },
            { title: "Taken there", body: "Pin the place and a radius. The worker's phone reports where each photo is sent from; anything outside goes to a person first." },
            { title: "Two people, if it matters", body: "Order independent copies of a check. No worker can take two, so agreement means two people saw it." },
            { title: "A file to keep", body: "Download the evidence pack: the brief, each file's SHA-256, the capture checks and the anchored accountability record." },
          ].map(({ title, body }, i) => (
            <li key={title} className="flex flex-col gap-3 bg-background p-6">
              <span className="font-mono text-xs text-muted-foreground tabular-nums">0{i + 1}</span>
              <h3 className="text-lg font-normal tracking-tight">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
            </li>
          ))}
        </ol>
        <p className="text-xs text-muted-foreground">
          Phone locations come from the worker&apos;s device, which a determined person can fake. That is why a missing or distant location, or a
          photo without its word, never passes on its own: a person looks.
        </p>
      </Section>

      <Section band="line" kicker="Pricing" title="Priced per check. No seats." description={`You set the price. The worker gets ${WORKER_SHARE}; boreal.work's ${BOREAL_SHARE} covers ${SERVICE_FEE_COVERS}. Smallest prices: ${MINIMUM_PRICES}.`}>
        <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-start">
          <div className="flex flex-col gap-3 rounded-2xl border bg-background/40 p-6 md:p-8">
            <p className="text-xs font-medium text-muted-foreground">What you fund</p>
            <p className="font-mono text-2xl tracking-tight sm:text-3xl">
              price + <span className="text-primary">{PROCESSING_FEE}</span>
            </p>
            <p className="text-sm text-muted-foreground">
              {WORKER_SHARE} of the price goes to the worker, {BOREAL_SHARE} to boreal.work. Reviewing it yourself doesn&apos;t change the price.
            </p>
          </div>
          <div className="border-t">
            <Fold summary="Totals by price" hint={`${FEE_ROWS.length} examples`}>
              <table className="w-full text-sm tabular-nums">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th scope="col" className="py-2 pr-4 font-medium">Price</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Worker gets</th>
                    <th scope="col" className="py-2 text-right font-medium">You pay</th>
                  </tr>
                </thead>
                <tbody>
                  {FEE_ROWS.map((pay) => (
                    <tr key={pay} className="border-b last:border-0">
                      <td className="py-2.5 pr-4 font-medium">{moneyParts(pay).main}</td>
                      <td className="py-2.5 pr-4 text-right">{moneyParts(quoteFees(pay).budget).main}</td>
                      <td className="py-2.5 text-right text-muted-foreground">{moneyParts(quoteFees(pay).total).main}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Fold>
            <Fold summary="If the result fails">
              <p className="text-sm leading-relaxed text-muted-foreground">
                The price comes back to you, less the {PROCESSING_FEE} processing fee. With boreal.work reviewing, the review part ({REVIEW_SHARE} of
                the price) is kept too, because the review happened. A task that expires unclaimed is refunded in full.
              </p>
            </Fold>
          </div>
        </div>
      </Section>

      <Section
        kicker="The AI reviewer"
        title="Machine speed, with a person behind every doubt."
        description={`Within boreal.work's ${BOREAL_SHARE} (${REVIEW_SHARE} of the price is the review), boreal.work screens every task, reviews every result against your checks, and puts a person on anything uncertain.`}
      >
        <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[1.2fr_1fr] lg:items-start">
          <ol className="flex flex-col divide-y border-y">
            {[
              ["Screens", "Every funded task, before any worker sees it. Unsafe or unclear tasks are refused, citing the rule."],
              ["Judges", "Each result against the task's own checks, one at a time. A fail names the rule and the check missed."],
              ["Hands over", "When it isn't sure, a person at boreal.work decides. It never moves money."],
            ].map(([verb, body]) => (
              <li key={verb} className="grid gap-1 py-5 sm:grid-cols-[8rem_1fr] sm:gap-6">
                <span className="text-lg font-normal text-primary">{verb}</span>
                <span className="leading-relaxed text-muted-foreground">{body}</span>
              </li>
            ))}
          </ol>
          <div className="border-t">
            <Fold summary="Why it's fair" hint="4 rules">
              <ul className="flex flex-col gap-3">
                {[
                  { rule: "R5.1", body: "Only the checks as they stood when the task was funded." },
                  { rule: "R5.2", body: "An unclear check is read the worker's way." },
                  { rule: "R5.6", body: "Same evidence, same verdict, whoever the worker is or however they write." },
                  { rule: "R6.3", body: "In a dispute it is one of two votes. The person decides." },
                ].map(({ rule, body }) => (
                  <li key={rule} className="grid grid-cols-[3.5rem_1fr] gap-3 text-sm">
                    <span className="font-mono">
                      <RuleRef id={rule} />
                    </span>
                    <span className="leading-relaxed text-muted-foreground">{body}</span>
                  </li>
                ))}
              </ul>
              {privateReview && <p className="mt-4 text-sm text-muted-foreground">On this site it runs privately inside a TEE, and every verdict comes with a signed proof.</p>}
            </Fold>
            <Fold summary="Questions about the AI reviewer">
              <RelatedQuestions ids={["ai-cost", "ai-fair", "ai-unsure", "ai-instructions"]} bare />
            </Fold>
          </div>
        </div>
      </Section>

      <Section
        band="line"
        kicker="Controls"
        title="Built for the audit committee."
        description="Spend limits per agent, per task and per day, or approval for every payment. A ledger entry for every movement, a hash-chained trail, and one accountability record per task, kept in the sense of EU AI Act Article 12."
      >
        <div className="grid gap-4 md:grid-cols-2">
          <LinkTile href="/trust" icon={Gauge} title="Trust" description="Live counts: verified people, funded tasks, verdicts, disputes and anchored events." />
          <LinkTile
            href="/verify"
            icon={FileCheck2}
            title="Verify a record"
            description={concordium ? "Check any task's accountability record against its anchor on Concordium." : "Check any task's accountability record against its hash."}
          />
          <LinkTile href="/rules" icon={ScrollText} title="Rulebook" description="The rules every screening and verdict cites, versioned and public." />
          <LinkTile href="/agents" icon={Link2} title="Let your agent post" description="Claude, Hermes or any MCP, A2A or REST client. It spends only within the limits you set." />
        </div>
      </Section>

      <Container className="flex flex-col gap-10 py-12 md:py-16">
        <RelatedQuestions ids={["how-post", "cost", "when-charged", "teams", "hire-again", "contact"]} className="max-w-2xl" />
        <div className="flex flex-wrap items-center gap-3">
          <Cta href="/post">Post a task</Cta>
          <Cta href="/me?tab=team" variant="outline">
            Start a team
          </Cta>
          <MoreLink href="/faq" className="px-2">
            All questions
          </MoreLink>
        </div>
      </Container>
    </main>
  );
}
