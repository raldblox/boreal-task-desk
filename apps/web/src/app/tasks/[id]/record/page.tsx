import { type AccountabilityRecord, DeskError, RECORD_NOTICE } from "@boreal/desk";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { Container, PageHero, Panel } from "@/components/page";
import { LoadingPanel } from "@/components/loader";
import { TxLink } from "@/components/tx-link";
import { buttonVariants } from "@/components/ui/button";
import { money } from "@/lib/format";
import { getDesk } from "@/server/desk";
import { When } from "@/components/when";

export const metadata: Metadata = {
  title: "Accountability record",
  description: "One task's record: who asked, who was accountable, how it was screened, checked and paid, and its anchor on Concordium.",
  robots: { index: false, follow: false },
};

type Props = { params: Promise<{ id: string }> };

const VERIFIED_WITH: Record<string, string> = {
  concordium_id: "Concordium ID",
  concordium_account: "a Concordium account",
  paypal_verified: "a PayPal account PayPal verified",
  paypal: "PayPal (not verified by PayPal)",
  near_account_signature: "a NEAR account signature",
};
const methods = (list: string[]) => (list.length ? list.map((m) => VERIFIED_WITH[m] ?? m).join(", ") : "nothing yet");

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-2.5 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Panel className="p-5 md:p-6">
      <h2 className="mb-2 text-xl font-light tracking-[-0.015em]">{title}</h2>
      <dl className="divide-y">{children}</dl>
    </Panel>
  );
}

const mono = (text: string | null | undefined) => (text ? <span className="font-mono text-xs break-all">{text}</span> : "—");
const PAYMENT: Record<string, string> = {
  funding: "Funding into escrow",
  payout_worker: "Payout to the worker",
  payout_reviewer: "Review fee to the reviewer",
  platform_fee: "boreal.work's fee",
  refund: "Refund to the requester",
};

async function Record({ params }: Props) {
  await connection();
  const { id } = await params;
  let data: AccountabilityRecord;
  try {
    data = await getDesk().accountabilityRecord(id);
  } catch (error) {
    if (error instanceof DeskError && error.code === "not_found") notFound();
    throw error;
  }
  const r = data.record;
  const seal = data.integrity.seal;
  const registry = r.requester.agentRegistry;
  return (
    <div className="flex flex-col gap-5">
      <Panel className="flex flex-col gap-3 p-5 md:p-6">
        <p className="text-sm text-muted-foreground">Record hash (SHA-256)</p>
        <p className="font-mono text-sm break-all">{data.integrity.recordSha256}</p>
        <p className="text-sm">
          {seal
            ? seal.anchorTxHash
              ? "Sealed and anchored on Concordium. "
              : "Sealed; its anchor transaction is on its way. "
            : "Not sealed yet: it's sealed and anchored once the task is final and its money has settled, so this hash can still change. "}
          {seal?.explorer && <TxLink href={seal.explorer}>Anchor on CCDExplorer</TxLink>}
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <Link className={buttonVariants({ size: "sm" })} href={`/verify?task=${r.task.id}`}>
            Verify it
          </Link>
          <a className={buttonVariants({ size: "sm", variant: "outline" })} href={`/api/v1/tasks/${r.task.id}/record`}>
            JSON
          </a>
        </div>
      </Panel>

      <Block title="What was asked">
        <Row label="Task">{r.task.description}</Row>
        <Row label="Done when">
          <ul className="list-disc pl-5">
            {r.task.acceptanceCriteria.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </Row>
        <Row label="Required proofs">{r.task.requiredAttributes.length ? r.task.requiredAttributes.map((a) => `${a.attribute}${a.value ? ` = ${a.value}` : ""}`).join(", ") : "none"}</Row>
        <Row label="Pay">
          {money(r.task.amounts.budget)} to the worker, {money(r.task.amounts.platformFee)} platform fee, {money(r.task.amounts.reviewFee)} review fee
        </Row>
        <Row label="Posted"><When date={new Date(r.task.postedAt)} /> · rulebook v{r.task.rulebookVersion}</Row>
        <Row label="Outcome">{r.outcome.replace("_", " ")}</Row>
      </Block>

      <Block title="Who asked, and who answers for it">
        <Row label="Requester">{r.requester.kind === "personal" ? "A person, posting themselves" : r.requester.kind === "market" ? "A NEAR Agent Market buyer" : "An AI agent"}</Row>
        <Row label="Agent Registry">
          {registry ? (
            <>
              {registry.state === "verified" ? "Verified by Concordium" : "Badge lapsed"} · badge {mono(registry.badge)} ({registry.standard} {registry.contract}, {registry.network})
              {registry.lastCheck && (
                <span className="block text-sm text-muted-foreground">
                  Last checked <When date={new Date(registry.lastCheck.at)} />: {registry.lastCheck.outcome} ({registry.lastCheck.registryStatus ?? "no status"})
                </span>
              )}
            </>
          ) : (
            "No Agent Registry badge"
          )}
        </Row>
        <Row label="Owner">
          {mono(r.owner.ref)} · verified with {methods(r.owner.verifiedWith)}
          {r.owner.lei && <span className="block text-sm">LEI {mono(r.owner.lei)}</span>}
        </Row>
        <Row label="Route to a person">{r.owner.disclosureRoute}</Row>
      </Block>

      <Block title="How it was checked">
        <Row label="Funding">
          {r.funding ? (
            <>
              {r.funding.amount !== null ? money(r.funding.amount) : ""} on {r.funding.rail ?? "test money"}, <When date={new Date(r.funding.at)} /> <TxLink href={r.funding.explorer} />
            </>
          ) : (
            "Not funded"
          )}
        </Row>
        <Row label="Screening">
          {r.screening ? `${r.screening.outcome === "ok" ? "Passed" : "Refused"} by ${r.screening.by}${r.screening.rulesCited.length ? `, citing ${r.screening.rulesCited.map((x) => x.id).join(", ")}` : ""}` : "—"}
        </Row>
        <Row label="Claim">{r.claim ? <>{mono(r.claim.workerRef)} · {r.claim.workerKind === "agent" ? "an AI agent" : "a person"} verified with {methods(r.claim.verifiedWith)}{r.claim.provenRequired.length > 0 && ` · proved ${r.claim.provenRequired.filter((p) => p.proven).map((p) => p.attribute).join(", ") || "none"}`}</> : "—"}</Row>
        <Row label="Result">{r.result ? <>{mono(r.result.sha256)} <span className="block text-xs text-muted-foreground">{r.result.hashOf}{r.result.files.some((f) => f.sha256) ? "; each file's bytes are hashed in the JSON" : ""}</span></> : "—"}</Row>
        <Row label="Verdict">
          {r.verdict ? (
            <>
              {r.verdict.outcome === "pass" ? "Pass" : "Fail"} by {r.verdict.by}
              {r.verdict.model ? ` (${r.verdict.model})` : ""}
              {r.verdict.rulesCited.map((rule) => (
                <span key={rule.id} className="block text-sm">
                  <span className="font-mono">{rule.id}</span> {rule.text}
                </span>
              ))}
            </>
          ) : (
            "—"
          )}
        </Row>
        <Row label="Dispute">{r.dispute ? `Raised by the ${r.dispute.by}; ${r.dispute.outcome === "pending" ? "the panel hasn't decided" : `the panel decided ${r.dispute.outcome}`}` : "None"}</Row>
      </Block>

      <Block title="Payments">
        {r.payments.length === 0 && <Row label="—">No money moved</Row>}
        {r.payments.map((p) => (
          <Row key={`${p.kind}-${p.at}`} label={PAYMENT[p.kind] ?? p.kind}>
            {money(p.amount)} · {p.status} {p.explorer ? <TxLink href={p.explorer} /> : p.txHash ? mono(p.txHash) : null}
          </Row>
        ))}
      </Block>

      <Block title="Trail">
        {r.trail.map((e, i) => {
          const anchor = data.integrity.anchors.find((a) => a.eventHash === e.hash);
          return (
            <Row key={e.hash} label={`${i + 1}. ${e.type.replaceAll("_", " ")}`}>
              {mono(e.hash)} <span className="text-xs text-muted-foreground"><When date={new Date(e.at)} /> · {e.actor}</span> {anchor?.explorer && <TxLink href={anchor.explorer}>anchor</TxLink>}
            </Row>
          );
        })}
      </Block>
    </div>
  );
}

export default function RecordPage(props: Props) {
  return (
    <>
      <PageHero
        kicker="Accountability record"
        title="What happened on this task"
        lede={<p>{RECORD_NOTICE}</p>}
      />
      <Container className="pb-20">
        <Suspense fallback={<LoadingPanel />}>
          <Record {...props} />
        </Suspense>
      </Container>
    </>
  );
}
