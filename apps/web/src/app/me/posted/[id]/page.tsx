import { RULES } from "@boreal/brain";
import { isConcordiumCcdRequirement, walletFundingMemoHex } from "@boreal/concordium";
import { ccdText } from "@boreal/concordium/wallet";
import { POLICY } from "@boreal/core";
import type { Task } from "@boreal/db";
import { DeskError, taskTotal } from "@boreal/desk";
import { ArrowLeft, CircleCheck } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import { Suspense } from "react";

import { acceptResult, cancelTask, disputeAsPoster, payTask, reviewResult } from "@/app/post/actions";
import { PayWithNear } from "@/components/connect-wallet";
import { PayTasksWithConcordium } from "@/components/pay-with-concordium";
import { PostingGuide } from "@/components/posting-guide";
import { PrivateReviewNote } from "@/components/private-review";
import { TxLink } from "@/components/tx-link";
import { Eyebrow } from "@/components/brand";
import { Container, Fold, PAGE_TOP } from "@/components/page";
import { ReviewForm } from "@/components/poster-forms";
import { ActionButton, DisputeForm } from "@/components/worker-forms";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { RuleRefs } from "@/components/rule-refs";
import { CaptureSummary } from "@/components/capture-summary";
import { TrackRecordLine } from "@/components/track-record";
import { HireAgain } from "@/components/hire-again";
import { LoadingPanel } from "@/components/loader";
import { attributeLabel, money, moneyParts, posterStatus, SHOWS_CCD, usd, when } from "@/lib/format";
import { gatedEnv } from "@/server/addons";
import { getDesk, getRails } from "@/server/desk";
import { EXPLORER, txUrl } from "@/server/explorer";
import { kickMonitorSoon } from "@/server/monitor";
import { posterFromSession } from "@/server/poster";
import { selfPaysWithConcordiumWallet, selfSteps, stepOf } from "@/server/posting";
import { BOREAL_SHARE, PROCESSING_FEE, REVIEW_SHARE, SERVICE_FEE_COVERS, WORKER_SHARE } from "@/content/fees";
import { StickyActionBar } from "@/components/sticky-action-bar";
import { SubmissionFiles } from "@/components/submission-files";
import { TaskTimeline } from "@/components/task-timeline";
import { When } from "@/components/when";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ posted?: string; funded?: string; pair?: string }> };

// The rules a requester's fail can cite: the review rules a result can break.
const REVIEW_RULES = RULES.filter((r) => r.stage === "review" && r.id !== "R4.4").map(({ id, text }) => ({ id, text }));

/** Where screening happens: the AI reviewer within minutes, or boreal's team when there's no AI key. */
/** How long screening takes here: the AI screens when one is set up and not switched off. */
function screeningNote(): string {
  const ai = (process.env.ANTHROPIC_API_KEY || gatedEnv().NEAR_AI_API_KEY) && process.env.AI_SCREENING !== "off";
  return ai
    ? "boreal.work checks it against its rulebook, usually within a minute."
    : "boreal.work's reviewers check it against the rulebook by hand; this can take a few hours.";
}

function Cancel({ task, note }: { task: Task; note: string }) {
  return (
    <div className="flex flex-col gap-2 border-t pt-5">
      <p className="text-sm text-muted-foreground">{note}</p>
      <ActionButton action={cancelTask.bind(null, task.id)} variant="outline" size="sm">
        Cancel task
      </ActionButton>
    </div>
  );
}

/** What the poster can do next, for each state: the desk's requester commands. */
/** The task's money on its chain: funding, payout and refund, each linked to its explorer. */
async function OnChain({ requester, task }: { requester: { role: "requester"; agentId: string }; task: Task }) {
  const rail = task.paymentRail === "near" || task.paymentRail === "concordium" ? task.paymentRail : null;
  if (!rail) return null;
  const entries = await getDesk().getLedger(requester, { taskId: task.id });
  const rows = entries
    .flatMap((e) => {
      const what =
        e.from === "requester" ? "Funded into escrow" : e.to === "worker" ? "Paid to the worker" : e.to === "requester" ? "Refunded to you" : null;
      const url = e.status === "settled" ? txUrl(rail, e.txHash) : null;
      return what && url ? [{ what, amount: e.amount, url, at: e.at }] : [];
    })
    .reverse();
  if (rows.length === 0) return null;
  return (
    <div className="flex flex-col gap-2 border-t pt-4 text-sm">
      <p className="text-muted-foreground">On {rail === "near" ? "NEAR" : "Concordium"}</p>
      <ul className="flex flex-col gap-1.5">
        {rows.map((r) => (
          <li key={r.url} className="flex items-center justify-between gap-3">
            <span>
              {r.what} <span className="tabular-nums text-muted-foreground">{moneyParts(r.amount).main}</span>
            </span>
            <TxLink href={r.url}>{EXPLORER[rail]}</TxLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The Concordium Wallet transfer that pays this task, where a person pays in CCD here. */
async function concordiumWalletPay(task: Task) {
  const concordium = getRails().concordium;
  if (!concordium || !selfPaysWithConcordiumWallet()) return null;
  const requirement = await concordium.createPaymentRequest(task.id, taskTotal(task));
  if (!isConcordiumCcdRequirement(requirement)) return null; // the stand-in rail pays over x402 only
  return {
    taskId: task.id,
    payTo: requirement.payTo,
    amount: requirement.amount,
    memoHex: walletFundingMemoHex(task.id),
    label: SHOWS_CCD ? `${ccdText(requirement.amount)} CCD (≈ ${usd(taskTotal(task))})` : `${usd(taskTotal(task))} (${ccdText(requirement.amount)} test CCD)`,
  };
}

async function NextStep({ task, requester }: { task: Task; requester: { role: "requester"; agentId: string } }) {
  const desk = getDesk();
  const windowEnds = task.verdictAt ? new Date(task.verdictAt.getTime() + POLICY.objectionWindowMs) : null;
  const canDispute = !task.disputeUsed && windowEnds !== null && windowEnds > new Date();
  switch (task.status) {
    case "posted":
      return (
        <div className="flex flex-col gap-5">
          <p className="text-sm text-muted-foreground">
            Paid and being screened. {screeningNote()} If it&apos;s refused, your payment is released in full.
          </p>
          <Cancel task={task} note="Changed your mind? Cancel and your payment is released in full." />
        </div>
      );
    case "refused": {
      const refusal = await desk.getRefusal(requester, task.id);
      return (
        <div className="flex flex-col gap-3">
          <p className="text-sm">
            This task broke boreal.work&apos;s rulebook, so it won&apos;t open.{" "}
            {task.fundedAt ? "Your payment was released in full." : "Nothing was paid."}
          </p>
          {refusal && (
            <p className="rounded-lg bg-muted p-3 text-sm">
              {refusal.reasoning ?? "No reason given."}{" "}
              <span className="font-mono text-xs text-muted-foreground"><RuleRefs ids={refusal.ruleIds} empty="" /></span>
            </p>
          )}
          <Link href="/post" className="text-sm text-primary underline-offset-4 hover:underline">
            Post a corrected task
          </Link>
        </div>
      );
    }
    case "awaiting_funding": {
      const account = await desk.getAgentAccount(requester);
      const paypal = getRails().paypal;
      const near = Boolean(getRails().near);
      const wallet = await concordiumWalletPay(task);
      const saved = account.savedPaymentMethod && Boolean(paypal?.vault);
      const overDay = taskTotal(task) > account.leftToday;
      const ways = [paypal && "with PayPal", near && "in USDC on NEAR", wallet && "in test CCD from your Concordium Wallet"].filter(Boolean).join(", or ");
      return (
        <div className="flex flex-col gap-5">
          <p className="text-sm text-muted-foreground">
            Your turn: pay {moneyParts(taskTotal(task)).main}
            {ways ? ` ${ways}` : ""}. It&apos;s held until the work passes. Once it&apos;s paid, boreal.work checks the task against its
            rulebook and opens it to workers.
          </p>
          {overDay && (
            <Alert variant="destructive">
              <AlertDescription>
                That&apos;s more than you can pay today ({money(account.leftToday)} left of your daily limit). Get verified on{" "}
                <Link href="/me" className="underline underline-offset-2">
                  My account
                </Link>{" "}
                to raise it, or pay tomorrow.
              </AlertDescription>
            </Alert>
          )}
          {paypal && (
            <ActionButton action={payTask.bind(null, task.id)}>
              {saved ? `Pay ${usd(taskTotal(task))} with your saved PayPal` : `Pay ${usd(taskTotal(task))} with PayPal`}
            </ActionButton>
          )}
          {near && <PayWithNear taskId={task.id} total={usd(taskTotal(task))} />}
          {wallet && !overDay && (
            <PayTasksWithConcordium agentName="" own total={wallet.label} transfers={[wallet]} />
          )}
          {!paypal && !near && !wallet && (
            <Alert>
              <AlertDescription>
                {selfPaysWithConcordiumWallet()
                  ? "Paying from a Concordium Wallet isn't ready on this site: its Concordium payments run on test stand-ins."
                  : "There's no way to pay on the website here yet."}{" "}
                Cancel this task, or have{" "}
                <Link href="/agents" className="underline underline-offset-2">
                  an agent
                </Link>{" "}
                post and pay for it instead.
              </AlertDescription>
            </Alert>
          )}
          <Cancel task={task} note="Nothing has been paid yet." />
        </div>
      );
    }
    case "open":
      return (
        <div className="flex flex-col gap-5">
          <p className="text-sm text-muted-foreground">
            Paid and open to workers until <When date={task.deadline} />. If nobody claims it by then, you get everything back.
          </p>
          <Cancel
            task={task}
            note={`Cancel before anyone claims it and ${task.paymentRail === "paypal" ? "the PayPal hold is released" : "you're refunded"} in full.`}
          />
        </div>
      );
    case "claimed":
      return (
        <div className="flex flex-col gap-5">
          <p className="text-sm text-muted-foreground">
            A worker claimed it{task.claimExpiresAt ? ` and has until ${when(task.claimExpiresAt)} to send the result` : ""}. If
            they don&apos;t, it reopens for others.
          </p>
          <Cancel
            task={task}
            note={`Someone may already be on the way. If you cancel now, the price is refunded and the ${PROCESSING_FEE} processing fee goes to the worker for their trouble.`}
          />
        </div>
      );
    case "submitted":
      if (task.reviewMode === "requester") {
        const submission = await desk.getSubmission(requester, task.id);
        const reviewBy = submission ? new Date(new Date(submission.createdAt).getTime() + POLICY.requesterReviewMs) : null;
        return (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">The result is in. Judge it against your checks only.</p>
            <p className="rounded-lg bg-muted p-3 text-sm">
              {task.needsHuman
                ? "Your review time ran out, so boreal.work's reviewers are judging it. You can still send your verdict until theirs lands."
                : reviewBy
                  ? `Review by ${when(reviewBy)}. After that boreal.work's reviewers decide.`
                  : `You have ${POLICY.requesterReviewMs / 3_600_000} hours from the submission. After that boreal.work's reviewers decide.`}
            </p>
            <ReviewForm action={reviewResult.bind(null, task.id)} rules={REVIEW_RULES} />
          </div>
        );
      }
      return (
        <p className="text-sm text-muted-foreground">
          {task.needsHuman
            ? "The result is in. The Reviewer couldn't pass it on its own, so a person at boreal.work decides. Nobody is paid until then."
            : "The result is in. boreal.work's Reviewer is checking it against your checks."}
        </p>
      );
    case "passed":
      return (
        <div className="flex flex-col gap-5">
          <p className="text-sm text-muted-foreground">
            Passed. The worker is paid when the {POLICY.objectionWindowMs / 3_600_000} hours to dispute end
            {windowEnds ? `, on ${when(windowEnds)}` : ""}, sometimes up to a day later. Accept now to pay them straight away. You
            can&apos;t overrule a pass, but you can dispute it. A task has one dispute, for you or the worker.
          </p>
          <ActionButton action={acceptResult.bind(null, task.id)}>Accept and pay now</ActionButton>
          {canDispute && (
            <div className="flex flex-col gap-2 border-t pt-5">
              <p className="text-sm text-muted-foreground">A panel with a person on it decides, and its decision is final.</p>
              <DisputeForm action={disputeAsPoster.bind(null, task.id)} />
            </div>
          )}
        </div>
      );
    case "failed":
      // The poster's own fail is theirs to stand by; the worker may dispute it.
      if (task.reviewMode === "requester") {
        return (
          <p className="text-sm text-muted-foreground">
            You failed it. Unless the worker disputes it to the panel, it becomes final
            {windowEnds ? ` on ${when(windowEnds)}` : ""} and the price is released; only the {PROCESSING_FEE} processing fee is kept.
          </p>
        );
      }
      return (
        <div className="flex flex-col gap-5">
          <p className="text-sm text-muted-foreground">
            Failed. It becomes final{windowEnds ? ` on ${when(windowEnds)}` : ""}, and the price is released except the review
            part ({REVIEW_SHARE} of the price); the {PROCESSING_FEE} processing fee is kept. A task has one dispute, for you or the worker.
          </p>
          {canDispute && <DisputeForm action={disputeAsPoster.bind(null, task.id)} />}
        </div>
      );
    case "disputed":
      return <p className="text-sm text-muted-foreground">With the dispute panel. Its decision is final, and the money stays held until then. The decision shows here; nothing is sent to you.</p>;
    case "final_pass":
      return <p className="text-sm">Done. The worker was paid {money(task.budget)}.</p>;
    case "final_fail":
      return (
        <p className="text-sm">
          Not paid. {task.reviewMode === "requester" ? "Everything you paid was released." : "What you paid was released, except the review part of the fee."}
        </p>
      );
    case "expired":
      return <p className="text-sm">Nobody claimed it before the deadline. Everything you paid was released.</p>;
    case "cancelled":
      return <p className="text-sm">Cancelled. Anything held was released.</p>;
  }
}

async function PostedTask({ params, searchParams }: Props) {
  const { id } = await params;
  const poster = await posterFromSession();
  if (!poster) redirect(`/signin?next=/me/posted/${encodeURIComponent(id)}`);
  if (!poster.requester) notFound();
  const desk = getDesk();
  let task;
  try {
    task = await desk.getTask(poster.requester, id);
  } catch (error) {
    if (error instanceof DeskError && error.code === "not_found") notFound();
    throw error;
  }
  // Someone is watching their task: move timers and payouts along now.
  after(kickMonitorSoon);
  const [submission, verdict, query, proof, trackRecord, others, workerHandle] = await Promise.all([
    desk.getSubmission(poster.requester, id),
    desk.getVerdict(poster.requester, id),
    searchParams,
    desk.getReviewProof(poster.requester, id),
    task.claimedBy ? desk.workerTrackRecord(task.claimedBy) : Promise.resolve(null),
    task.groupId ? desk.independentChecks(poster.requester, id) : Promise.resolve([]),
    // Their public profile, if they turned it on.
    task.claimedBy ? desk.publicHandleOf(task.claimedBy) : Promise.resolve(null),
  ]);
  const status = posterStatus(task);
  const step = stepOf(task.status);
  // The one action a phone keeps in reach at the bottom of the screen, when there is one.
  const barAction =
    task.status === "awaiting_funding"
      ? { label: "Pay", caption: "Held until the work passes" }
      : task.status === "submitted" && task.reviewMode === "requester"
        ? { label: "Review", caption: "The result is in" }
        : task.status === "passed"
          ? { label: "Accept", caption: "Passed review" }
          : null;

  return (
    <div className={`grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px] ${barAction ? "pb-24 lg:pb-0" : ""}`}>
      {barAction && <StickyActionBar amount={moneyParts(taskTotal(task)).main} caption={barAction.caption} action={barAction.label} />}
      <aside className="flex flex-col gap-5 rounded-2xl border bg-card p-5 lg:sticky lg:top-20 lg:order-2">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-5xl font-light tracking-[-0.04em] tabular-nums">{moneyParts(taskTotal(task)).main}</p>
          {moneyParts(taskTotal(task)).aside && <p className="-mt-1 text-sm text-muted-foreground tabular-nums">{moneyParts(taskTotal(task)).aside}</p>}
          <Badge variant={status.tone}>{status.label}</Badge>
        </div>
        <dl className="grid gap-1 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Price</dt>
            <dd className="tabular-nums">{moneyParts(task.budget + task.platformFee + task.reviewFee).main}</dd>
          </div>
          <div className="flex justify-between pl-3">
            <dt className="text-muted-foreground">The worker gets ({WORKER_SHARE})</dt>
            <dd className="tabular-nums">{moneyParts(task.budget).main}</dd>
          </div>
          <div className="flex justify-between pl-3">
            <dt className="text-muted-foreground" title={`Covers ${SERVICE_FEE_COVERS}.`}>
              boreal.work ({BOREAL_SHARE})
            </dt>
            <dd className="tabular-nums">{moneyParts(task.platformFee + task.reviewFee).main}</dd>
          </div>
          {task.processingFee > 0 && (
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Processing fee</dt>
              <dd className="tabular-nums">{moneyParts(task.processingFee).main}</dd>
            </div>
          )}
        </dl>
        <TaskTimeline status={task.status} viewpoint="buyer" reviewMode={task.reviewMode} />
        {!task.test && (task.paymentRail === "near" || task.paymentRail === "concordium") && (
          <Suspense fallback={null}>
            <OnChain requester={poster.requester} task={task} />
          </Suspense>
        )}
        <div id="next-step" className="scroll-mt-24 border-t pt-5">
          <NextStep task={task} requester={poster.requester} />
        </div>
      </aside>

      <div className="flex flex-col gap-6 lg:order-1">
        {query.posted && task.status === "awaiting_funding" && (
          <Alert>
            <AlertDescription>
              Posted. Next is step 2: pay for it, and boreal.work checks it before workers see it.
              {query.pair === "1" && " Your second, independent check is posted too: fund it from the list below."}
              {query.pair === "failed" && " The second, independent check couldn't be posted (you may have too many tasks waiting for payment)."}
            </AlertDescription>
          </Alert>
        )}
        {others.length > 0 && (
          <section className="flex flex-col gap-2 rounded-2xl border bg-card p-5">
            <h2 className="font-semibold">Independent checks of the same thing</h2>
            <p className="text-sm text-muted-foreground">Each is done by a different person, who can&apos;t see the others&apos; results.</p>
            <ul className="flex flex-col gap-1 text-sm">
              {others.map((o, i) => (
                <li key={o.id}>
                  <Link className="text-primary underline underline-offset-4" href={`/me/posted/${o.id}`}>
                    Check {i + 2}
                  </Link>{" "}
                  <span className="text-muted-foreground">· {o.fundedAt ? o.status.replaceAll("_", " ") : "waiting for payment"}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {query.funded && (task.status === "posted" || task.status === "open") && (
          <Alert>
            <AlertDescription>
              Paid. {task.paymentRail === "paypal" ? "PayPal holds" : "boreal.work's escrow holds"} {money(taskTotal(task))} until the work passes.{" "}
              {task.status === "open" ? "Your task is open to workers." : screeningNote()}
            </AlertDescription>
          </Alert>
        )}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline">{task.reviewMode === "requester" ? "You review it" : "boreal.work reviews it"}</Badge>
            {task.requiredAttributes.map((a) => (
              <Badge key={a.attribute} variant="outline">
                {attributeLabel(a)}
              </Badge>
            ))}
          </div>
          <h1 className="text-3xl leading-tight font-light tracking-[-0.03em] text-balance sm:text-4xl">{task.description}</h1>
          {task.purpose && (
            <p className="max-w-[60ch] border-l-2 border-primary/60 pl-3 text-foreground/85">
              <span className="text-sm text-muted-foreground">What this is for: </span>
              {task.purpose}
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            Posted <When date={task.createdAt} /> · deadline <When date={task.deadline} />
          </p>
        </div>

        {step && (
          <Fold summary={step.done ? "Every step is done" : "Where your task is"} hint={step.done ? undefined : `Step ${selfSteps().findIndex((x) => x.key === step.current) + 1} of ${selfSteps().length}`} open={!step.done} className="rounded-2xl border bg-card px-5">
            <PostingGuide steps={selfSteps()} current={step.current} done={step.done} here={task.status === "awaiting_funding" || (task.status === "submitted" && task.reviewMode === "requester") ? "Your turn" : "Now"} className="pb-2" />
          </Fold>
        )}

        <section className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
          <h2 className="font-semibold">What counts as done</h2>
          <ul className="flex flex-col gap-2">
            {task.acceptanceCriteria.map((c) => (
              <li key={c} className="flex gap-2.5">
                <CircleCheck className="mt-0.5 size-4 shrink-0 text-primary" />
                <span>{c}</span>
              </li>
            ))}
          </ul>
        </section>

        {verdict && (
          <section
            className={`flex flex-col gap-2 rounded-2xl border p-5 ${verdict.outcome === "pass" ? "border-primary/30 bg-primary-soft/40" : "border-destructive/30 bg-destructive/5"}`}
          >
            <h2 className="font-semibold">
              {verdict.by === "panel" ? "Panel decision" : task.reviewMode === "requester" ? "Your verdict" : "Reviewer verdict"}:{" "}
              {verdict.outcome === "pass" ? "passed" : "failed"}
            </h2>
            <p>{verdict.reasoning}</p>
            <p className="font-mono text-xs text-muted-foreground">
              <RuleRefs ids={verdict.ruleIds} /> · <When date={verdict.at} />
            </p>
            <PrivateReviewNote review={verdict.privateReview} proof={proof} />
          </section>
        )}

        {submission && (
          <section className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
            <div>
              <h2 className="font-semibold">The worker&apos;s result</h2>
              <p className="text-sm text-muted-foreground"><When date={submission.createdAt} /></p>
            </div>
            <SubmissionFiles paths={submission.fileUrls} />
            {submission.text && <p className="whitespace-pre-wrap">{submission.text}</p>}
            <CaptureSummary capture={submission.capture} claimedAt={task.claimedAt} />
            <TrackRecordLine record={trackRecord} />
            {workerHandle && (
              <p className="text-sm">
                <Link className="underline underline-offset-2" href={`/workers/${workerHandle}`}>
                  Their public profile
                </Link>{" "}
                · every figure links to a task record.
              </p>
            )}
            <a href={`/api/v1/tasks/${task.id}/evidence`} className="w-fit text-sm font-medium text-primary underline-offset-4 hover:underline">
              Download the evidence pack (JSON)
            </a>
          </section>
        )}
        {task.offeredTo && (
          <section className="flex flex-col gap-2 rounded-2xl border bg-card p-5">
            <h2 className="text-xl font-light tracking-[-0.015em]">Offered to one person</h2>
            <p className="text-sm text-muted-foreground">
              {task.status === "awaiting_funding" || task.status === "posted"
                ? "Only the worker you offered it to will see it. Once it's paid for and checked, they have 48 hours to accept it; if they don't, or they decline, your money is released in full."
                : task.status === "open"
                  ? `Only they can see it. They have until ${when(task.offerAnswerBy ?? task.deadline)} to accept; if they don't, or they decline, your money is released in full.`
                  : task.status === "cancelled"
                    ? "They didn't take it (declined, or the time to accept or do it ran out), so it closed and your money was released."
                    : "They accepted it."}
            </p>
          </section>
        )}
        {task.status === "final_pass" && !task.test && task.claimedBy && (
          <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
            <h2 className="text-xl font-light tracking-[-0.015em]">Hire them again</h2>
            <HireAgain target={{ taskId: task.id }} signInNext={`/me/posted/${task.id}`} />
          </section>
        )}
      </div>
    </div>
  );
}

export default function PostedTaskPage(props: Props) {
  return (
    <main className="flex-1">
      <Container className={`flex flex-col gap-8 ${PAGE_TOP} pb-10 md:pb-14`}>
      <Link href="/me?tab=posted" className="group flex w-fit items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
        <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-0.5" /> Tasks you posted
      </Link>
      <Eyebrow>Your task</Eyebrow>
      <Suspense fallback={<LoadingPanel className="h-64" />}>
        <PostedTask {...props} />
      </Suspense>
      </Container>
    </main>
  );
}
