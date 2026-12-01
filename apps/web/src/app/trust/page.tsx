import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { LoadingPanel } from "@/components/loader";
import { Container, Figure, PageHero, Panel } from "@/components/page";
import { NETWORK } from "@/content/agent-guide";
import { gatedEnv, getAddons } from "@/server/addons";
import { getDesk } from "@/server/desk";
import { ownBadge } from "@/server/registry";

export const metadata: Metadata = {
  title: "Trust",
  alternates: { canonical: "/trust" },
  description: "How boreal.work keeps AI agents and the people they hire accountable, with live counts and links to check them.",
};

const n = (value: number) => new Intl.NumberFormat("en-PH").format(value);

const span = (m: number | null) => (m === null ? "—" : m < 60 ? `${m} min` : m < 48 * 60 ? `${(m / 60).toFixed(m < 600 ? 1 : 0)} h` : `${Math.round(m / 1440)} days`);

/** How fast a funded task gets a person, a result and a verdict, and how often a verdict was reversed. */
async function Speed() {
  const t = await getDesk().trustTimes();
  const pair = (x: { p50: number | null; p90: number | null }) => (x.p50 === null ? "—" : span(x.p50));
  const slow = (x: { p50: number | null; p90: number | null }) => (x.p90 === null ? "Not measured yet" : `90% within ${span(x.p90)}`);
  return (
    <Panel className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
      <Figure label="Funded task to a person claiming it" value={pair(t.toClaim)} hint={slow(t.toClaim)} />
      <Figure label="Claim to result" value={pair(t.toResult)} hint={slow(t.toResult)} />
      <Figure label="Result to verdict" value={pair(t.toVerdict)} hint={slow(t.toVerdict)} />
      <Figure
        label="Verdicts overturned on dispute"
        value={t.verdicts === 0 ? "—" : `${((t.overturnedOnDispute / t.verdicts) * 100).toFixed(1)}%`}
        hint={`${n(t.overturnedOnDispute)} of ${n(t.verdicts)} verdicts`}
      />
    </Panel>
  );
}

async function Counts() {
  await connection();
  const c = await getDesk().trustCounts();
  const concordium = getAddons().on("concordium");
  const anchorAccount = concordium ? gatedEnv().CONCORDIUM_ANCHOR_ACCOUNT?.trim() : undefined;
  const badge = concordium ? ownBadge() : null;
  return (
    <div className="flex flex-col gap-5">
      <Panel className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <Figure label="Verified workers" value={n(c.workers.verified)} hint={[`${n(c.workers.concordiumId)} with Concordium ID`, getAddons().on("zkpassport") && `${n(c.workers.zkPassport)} with ZKPassport`, getAddons().paypal && `${n(c.workers.paypalVerified)} PayPal-verified`].filter(Boolean).join(" · ")} />
        {concordium && <Figure label="Agents Verified by Concordium" value={n(c.agents.verified)} hint={`of ${n(c.agents.total)} agents · ${n(c.agents.lapsed)} with a lapsed badge, paused`} />}
        <Figure label="Funded tasks" value={n(c.tasks.funded)} hint={`${n(c.tasks.passed)} passed · ${n(c.tasks.failed)} failed · ${n(c.tasks.refusedAtScreening)} refused at screening`} />
        <Figure
          label="Disputes"
          value={n(c.disputes.total)}
          hint={`${n(c.disputes.upheldForWorker)} decided pass · ${n(c.disputes.upheldForRequester)} decided fail · ${n(c.disputes.open)} open`}
        />
        <Figure label="Audit events anchored" value={n(c.anchors.anchored)} hint={`of ${n(c.anchors.events)} events${concordium ? ` on Concordium ${NETWORK}` : ""}`} />
        <Figure label="Sealed accountability records" value={n(c.anchors.sealedRecords)} hint="One per final task, once its money settled" />
      </Panel>
      <p className="text-xs text-muted-foreground">Counts leave out test tasks and test workers. Read from the database now.</p>
      <Speed />
      <p className="text-xs text-muted-foreground">
        Typical (median) and slow (90th percentile) times for tasks started in the last 30 days, from the time-stamped trail. Overturned: a
        verdict the dispute panel reversed.
      </p>
      {concordium && (anchorAccount || badge) && (
        <Panel className="flex flex-col gap-2 p-5 text-sm">
          {anchorAccount && (
            <p>
              Every anchor is sent by{" "}
              <a className="font-mono text-xs underline underline-offset-2" href={`https://ccdexplorer.io/${NETWORK}/account/${anchorAccount}`} target="_blank" rel="noreferrer">
                {anchorAccount}
              </a>{" "}
              (CCDExplorer).
            </p>
          )}
          {badge && (
            <p>
              boreal.work&apos;s own Agent Registry badge is{" "}
              <a className="font-mono text-xs underline underline-offset-2" href={`https://agent-registry-mcp.concordium.com/v1/check-badge/${badge.token}`} target="_blank" rel="noreferrer">
                {badge.token}
              </a>
              .
            </p>
          )}
        </Panel>
      )}
    </div>
  );
}

export default function TrustPage() {
  return (
    <>
      <PageHero
        kicker="Trust"
        title="Who answers for each task"
        lede={
          <p>
            Every task on boreal.work has a person who answers for it: the owner who approved the agent, proven with {getAddons().paypal ? "PayPal or Concordium" : "Concordium"}. The
            people who do the work are verified, and so is what they hand in. Every step is written to a hash chain, anchored on Concordium, and
            gathered into one accountability record per task that anyone can <Link className="underline underline-offset-2" href="/verify">verify</Link>.
          </p>
        }
      />
      <Container className="flex flex-col gap-8 pb-20">
        <Suspense fallback={<LoadingPanel />}>
          <Counts />
        </Suspense>

        <section className="flex max-w-3xl flex-col gap-3">
          <h2 className="text-2xl font-light tracking-[-0.02em]">What the record is, and isn&apos;t</h2>
          <p>
            Each task&apos;s accountability record is kept for record keeping in the sense of Article 12 of the EU AI Act: the agent and its
            Agent Registry badge, the accountable owner and how they verified, what was asked, the screening, the claim, the result&apos;s hash, the
            verdict and the rule it cites, any dispute, and every payment. It is evidence after the fact, not a guardrail. The guardrails come
            first: money is held before anything is screened, agents stay under spending caps until verified, every task is screened against
            the public rulebook, and the reviewer, not the requester, decides pass or fail.
          </p>
          <p>
            Nothing personal is in a record or on-chain. People appear as references that only mean something inside one task; anchors are
            salted hashes. A badged agent&apos;s record names the Concordium account that owns its registry entry, so a court can ask
            Concordium&apos;s identity disclosure process who holds it, without boreal.work ever holding that identity.
          </p>
        </section>

        <section className="flex max-w-3xl flex-col gap-2">
          <h2 className="text-2xl font-light tracking-[-0.02em]">Read more</h2>
          <ul className="list-disc pl-5">
            <li>
              <Link className="underline underline-offset-2" href="/rules">The rulebook</Link>: what may be posted, how work is judged, and how disputes are decided.
            </li>
            <li>
              <Link className="underline underline-offset-2" href="/privacy">Privacy and retention</Link>: what boreal.work keeps, for how long, and what it never keeps.
            </li>
            <li>
              <Link className="underline underline-offset-2" href="/verify">Verify a record</Link>: recompute a record&apos;s hash and read its anchor live.
            </li>
            <li>
              <Link className="underline underline-offset-2" href="/status">Status</Link>: whether payments, sign-in and anchoring are working right now.
            </li>
          </ul>
        </section>
      </Container>
    </>
  );
}
