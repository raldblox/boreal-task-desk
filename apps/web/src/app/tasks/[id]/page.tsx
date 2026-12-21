import { isRemoteTask, POLICY } from "@boreal/core";
import { type Caller, DeskError, type RequesterKind } from "@boreal/desk";
import type { Task } from "@boreal/db";
import { ArrowLeft, BadgeCheck } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { claimTask, disputeVerdict, releaseTask, submitResult } from "@/app/actions";
import { declineOffer } from "@/app/hire/actions";
import { TeamActionForm } from "@/components/team-forms";
import { PointMark } from "@/components/brand";
import { RelatedQuestions } from "@/components/related-questions";
import { PrivateReviewNote } from "@/components/private-review";
import { TxLink } from "@/components/tx-link";
import { StickyActionBar } from "@/components/sticky-action-bar";
import { SubmissionFiles } from "@/components/submission-files";
import { TaskTimeline } from "@/components/task-timeline";
import { Container, Fold, PAGE_TOP } from "@/components/page";
import { CaptureSummary } from "@/components/capture-summary";
import { ActionButton, DisputeForm, SubmitForm } from "@/components/worker-forms";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { RuleRefs } from "@/components/rule-refs";
import { LoadingPanel } from "@/components/loader";
import { attributeLabel, money, moneyParts, when, WORKER_STATUS } from "@/lib/format";
import { canBePaidOn, RAIL_LABEL } from "@/lib/rails";
import { getDesk } from "@/server/desk";
import { workerFromSession } from "@/server/session";
import { getAddons } from "@/server/addons";
import { EXPLORER, txUrl } from "@/server/explorer";
import { When } from "@/components/when";

function FindAnother() {
  return (
    <Link href="/tasks" className={buttonVariants({ variant: "outline", className: "w-full sm:w-fit" })}>
      Find another task
    </Link>
  );
}

/** What the worker can do next, for each state. */
function NextStep({
  task,
  worker,
  needsBadge,
  needsPayout,
  needsVerification,
  postedByMe,
  reviewBy,
}: {
  task: Task;
  worker: Extract<Caller, { role: "worker" }>;
  /** The task needs proven attributes and this worker hasn't added Concordium ID yet. */
  needsBadge: boolean;
  /** The task pays on a rail this worker has no payout account for yet. */
  needsPayout: boolean;
  /** Only verified people work: this person hasn't verified with PayPal or Concordium yet. */
  needsVerification: boolean;
  /** The signed-in person posted this task themselves: they manage it, they can't claim it. */
  postedByMe: boolean;
  /** On a task its requester reviews: the latest time they have, counted from the submission. */
  reviewBy: Date | null;
}) {
  const mine = task.claimedBy === worker.workerId;
  const windowEnds = task.verdictAt ? new Date(task.verdictAt.getTime() + POLICY.objectionWindowMs) : null;

  if (postedByMe) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">You posted this task, so you can&apos;t claim it. Workers see it like this.</p>
        <Link href={`/me/posted/${task.id}`} className={buttonVariants({ className: "w-full" })}>
          Manage your task
        </Link>
      </div>
    );
  }

  switch (task.status) {
    case "open":
      if (needsVerification) {
        const concordium = getAddons().ready("concordium", "id");
        return (
          <div className="flex flex-col gap-3">
            <p className="text-sm font-medium">Only verified people work on boreal.work.</p>
            <p className="text-sm text-muted-foreground">
              {getAddons().paypal
                ? `PayPal hasn't verified the account you logged in with. Verify it with PayPal (it's free), then log in with PayPal again${concordium ? ", or add Concordium ID on My account instead: it's free, and proves you're a real person without sharing who you are" : ""}.`
                : "Add Concordium ID on My account, or sign in with a Concordium account: it's free, and proves you're a real person without sharing who you are."}
            </p>
            {concordium && (
              <Link href="/me" className={buttonVariants({ className: "w-full" })}>
                Add Concordium ID
              </Link>
            )}
            {getAddons().paypal && (
              <a href="https://www.paypal.com/myaccount/summary" target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline", className: "w-full" })}>
                Verify with PayPal
              </a>
            )}
          </div>
        );
      }
      if (needsBadge && !getAddons().ready("concordium", "id")) {
        return (
          <p className="text-sm text-muted-foreground">
            This task needs proven attributes ({task.requiredAttributes.map(attributeLabel).join(", ")}), which need the Concordium
            integration. It isn&apos;t on here, so this task can&apos;t be claimed.
          </p>
        );
      }
      if (needsBadge) {
        return (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              This task needs the Verified by Concordium badge: add Concordium ID on My account to prove what it asks for ({task.requiredAttributes.map(attributeLabel).join(", ")}), then claim it.
            </p>
            <Link href="/me" className={buttonVariants({ className: "w-full" })}>
              Add Concordium ID
            </Link>
          </div>
        );
      }
      if (needsPayout) {
        // No claim without a way to be paid: a guided setup instead, which claims once it is done.
        return (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              {task.paymentRail === "near"
                ? "This task pays in USDC on NEAR. Create a free NEAR account (about 2 minutes) and you’re paid there once it passes."
                : task.paymentRail === "concordium"
                  ? "This task pays in tokens on Concordium. Set up the Concordium ID App and add your account: you’re paid there once it passes."
                  : "This task pays via PayPal. Log in with PayPal so you’re paid there once it passes."}
            </p>
            <Link href={`/tasks/${task.id}/payout`} className={buttonVariants({ className: "w-full" })}>
              Set up and claim
            </Link>
          </div>
        );
      }
      return (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            Claiming reserves the task for you for up to {POLICY.claimDurationMs / 3_600_000} hours.
          </p>
          <ActionButton action={claimTask.bind(null, task.id)}>Claim this task</ActionButton>
        </div>
      );
    case "claimed":
      if (!mine) return null;
      return (
        <div className="flex flex-col gap-6">
          {task.claimExpiresAt && (
            <p className="text-sm text-muted-foreground">Submit by <When date={task.claimExpiresAt} /> or the task reopens.</p>
          )}
          <SubmitForm
            action={submitResult.bind(null, task.id)}
            resultFormat={task.resultFormat}
            challengeWord={task.challengeWord}
            place={task.place ? { label: task.place.label, radiusM: task.place.radiusM, lat: task.place.lat, lng: task.place.lng } : null}
            videoRequired={task.videoRequired}
          />
          <Separator />
          <div className="flex flex-col gap-2">
            <p className="text-sm text-muted-foreground">
              Can&apos;t do it? Release it so someone else can. Nothing is held against you.
            </p>
            <ActionButton action={releaseTask.bind(null, task.id)} variant="outline">
              Release task
            </ActionButton>
          </div>
        </div>
      );
    case "submitted":
      if (task.reviewMode === "requester") {
        return (
          <div className="flex flex-col gap-2 text-muted-foreground">
            <p>Submitted. The requester checks it against the checks above.</p>
            <p className="text-sm">
              {task.needsHuman
                ? "The requester didn't review in time, so boreal.work's reviewers are judging it."
                : reviewBy
                  ? `The requester reviews this by ${when(reviewBy)}. If they don't, boreal.work's reviewers decide.`
                  : "If the requester doesn't review in time, boreal.work's reviewers decide."}
            </p>
            <p className="text-sm">The verdict shows here and on My account. With <Link href="/alerts" className="font-medium text-primary underline-offset-4 hover:underline">alerts on</Link>, a notification tells you when it&apos;s decided.</p>
          </div>
        );
      }
      return (
        <p className="text-muted-foreground">
          {task.needsHuman
            ? "Submitted. The Reviewer couldn't pass it on its own, so a person at boreal.work is deciding. "
            : "Submitted. boreal.work's Reviewer is checking it against the checks above. "}
          The verdict shows here and on My account. With <Link href="/alerts" className="font-medium text-primary underline-offset-4 hover:underline">alerts on</Link>, a notification tells you when it&apos;s decided.
        </p>
      );
    case "passed":
      return (
        <div className="flex flex-col gap-1.5 text-muted-foreground">
          <p>
            Passed. Your {money(task.budget)} is held for you. It is paid when the {POLICY.objectionWindowMs / 3_600_000} hours to dispute end
            {windowEnds ? `, on ${when(windowEnds)}` : ""}, or at once if the requester accepts it early.
          </p>
          <p className="text-sm">
            Sometimes it takes up to a day more for boreal.work to send it{task.paymentRail === "paypal" ? ", then PayPal's own delivery time" : ""}.
          </p>
          <FindAnother />
        </div>
      );
    case "failed":
      if (task.disputeUsed || !windowEnds || windowEnds <= new Date()) {
        return (
          <p className="text-muted-foreground">
            {task.disputeUsed
              ? "This task's one dispute has been used, so this verdict can no longer be disputed."
              : "The time to dispute this verdict has ended. It is final."}
          </p>
        );
      }
      return (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            You can dispute this until <When date={windowEnds} />. A task has one dispute, for you or the requester, so once you
            send yours there is no other. A panel with a person on it decides, and its decision is final.
          </p>
          <DisputeForm action={disputeVerdict.bind(null, task.id)} />
        </div>
      );
    case "disputed":
      return (
        <p className="text-muted-foreground">
          Disputed. A panel with a person on it is deciding, and its decision is final. The money stays held until then. The decision shows here, and with <Link href="/alerts" className="font-medium text-primary underline-offset-4 hover:underline">alerts on</Link> a notification tells you when it&apos;s made.
        </p>
      );
    case "final_pass":
      return (
        <div className="flex flex-col gap-3">
        <p className="font-medium">
          {task.test
            ? `Paid ${money(task.budget)} in test money.`
            : `Paid ${money(task.budget)} to your ${task.paymentRail === "concordium" ? "Concordium account" : task.paymentRail === "near" ? "NEAR account" : "PayPal"}.`}{" "}
          <Link href="/me" className="font-normal text-primary underline-offset-4 hover:underline">
            See your earnings
          </Link>
          {!task.test && (task.paymentRail === "near" || task.paymentRail === "concordium") && (
            <Suspense fallback={null}>
              <span className="mt-1 block text-sm font-normal">
                <PayoutTx worker={worker} task={task} />
              </span>
            </Suspense>
          )}
        </p>
        <FindAnother />
        </div>
      );
    case "final_fail":
      return (
        <div className="flex flex-col gap-3">
          <p className="text-muted-foreground">Not paid. The verdict stands, and the money goes back to the requester.</p>
          <FindAnother />
        </div>
      );
    case "expired":
    case "cancelled":
    case "refused":
      return (
        <div className="flex flex-col gap-3">
          <p className="text-muted-foreground">
            {task.status === "expired"
              ? "This task reached its deadline before anyone took it, so it's closed."
              : task.status === "cancelled"
                ? "The requester withdrew this task, so it's closed."
                : "This task didn't pass boreal.work's checks, so it never opened."}{" "}
            Nothing is held against you.
          </p>
          <FindAnother />
        </div>
      );
    default:
      return null;
  }
}

/** The worker's payout for this task on its chain's explorer, once it has settled. */
async function PayoutTx({ worker, task }: { worker: Extract<Caller, { role: "worker" }>; task: Task }) {
  const { payouts } = await getDesk().getWorkerEarnings(worker);
  const payout = payouts.find((p) => p.taskId === task.id && p.status === "settled");
  const rail = task.paymentRail === "near" || task.paymentRail === "concordium" ? task.paymentRail : null;
  if (!payout || !rail) return null;
  return <TxLink href={txUrl(rail, payout.txHash)}>See the payment on {EXPLORER[rail]}</TxLink>;
}

async function TaskDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const worker = await workerFromSession();
  if (!worker || worker.role !== "worker") {
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="text-muted-foreground">Sign in to see this task. You&apos;ll come straight back here.</p>
        <Link href={`/signin?next=/tasks/${encodeURIComponent(id)}`} className={buttonVariants()}>
          Sign in
        </Link>
      </div>
    );
  }

  const desk = getDesk();
  let task: Task & { requesterKind: RequesterKind; agentBadge: string | null; fulfilledBy: "person" | "agent" | null };
  try {
    task = await desk.getTask(worker, id);
  } catch (error) {
    if (error instanceof DeskError && error.code === "not_found") notFound();
    throw error;
  }
  const [submission, verdict, profile, mine, proof, myHandle] = await Promise.all([
    desk.getSubmission(worker, id),
    desk.getVerdict(worker, id),
    desk.getWorker(worker),
    desk.findPersonalRequester(worker.workerId),
    desk.getReviewProof(worker, id),
    // The worker line links to their public profile, if they turned it on.
    task.claimedBy === worker.workerId ? desk.publicHandleOf(worker.workerId) : Promise.resolve(null),
  ]);
  const offeredToMe = task.offeredTo === worker.workerId && ["posted", "open", "claimed"].includes(task.status);
  const needsBadge = task.requiredAttributes.length > 0 && !!profile && !profile.testMode && !profile.hasConcordium;
  const needsPayout = !task.test && !canBePaidOn(profile, task.paymentRail);
  const needsVerification =
    !!profile && profile.kind === "person" && !profile.testMode && !profile.paypalVerified && !profile.hasConcordium && !profile.hasConcordiumAccount;
  const status = WORKER_STATUS[task.status];
  // The one action a phone keeps in reach at the bottom of the screen, when there is one.
  const barAction =
    task.status === "open" && mine?.id !== task.agentId
      ? { label: "Claim", caption: "Pay to you, if the result passes" }
      : task.status === "claimed" && task.claimedBy === worker.workerId
        ? { label: "Send result", caption: "Claimed by you" }
        : null;
  const reviewBy = submission ? new Date(new Date(submission.createdAt).getTime() + POLICY.requesterReviewMs) : null;

  const verdictTitle =
    verdict?.by === "panel" ? "Panel decision" : task.reviewMode === "requester" ? "Requester verdict" : "Reviewer verdict";

  return (
    <div className={`grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px] ${barAction ? "pb-24 lg:pb-0" : ""}`}>
      {barAction && <StickyActionBar amount={moneyParts(task.budget).main} caption={barAction.caption} action={barAction.label} />}
      <aside className="flex flex-col gap-5 rounded-2xl border bg-card p-5 lg:sticky lg:top-20 lg:order-2">
        <div className="flex items-baseline justify-between gap-3">
          <p className="flex flex-col gap-1">
            <span className="text-5xl font-light tracking-[-0.04em] tabular-nums text-primary">{moneyParts(task.budget).main}</span>
            <span className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">Pay to you</span>
          </p>
          {moneyParts(task.budget).aside && <p className="-mt-1 text-sm text-muted-foreground tabular-nums">{moneyParts(task.budget).aside}</p>}
          <Badge variant={status.tone}>{status.label}</Badge>
        </div>
        <TaskTimeline status={task.status} viewpoint="worker" reviewMode={task.reviewMode} />
        {offeredToMe && (
          <div className="flex flex-col gap-3 rounded-xl bg-primary-soft/40 p-4">
            <p className="text-sm">
              <span className="font-semibold">Offered to you.</span> A poster you worked for asked you to do this one; nobody else sees it.{" "}
              {task.status === "claimed"
                ? "You accepted it."
                : task.offerAnswerBy
                  ? `Accept it by taking it below, by ${when(task.offerAnswerBy)}; after that it closes.`
                  : "Accept it by taking it below."}{" "}
              If you decline, it closes and their money goes back to them.
            </p>
            <TeamActionForm action={declineOffer.bind(null, task.id)} label="Decline" variant="outline" confirm="Decline this task? It closes, and the poster's money goes back to them." />
          </div>
        )}
        <div id="next-step" className="scroll-mt-24 border-t pt-5">
          <NextStep task={task} worker={worker} needsBadge={needsBadge} needsPayout={needsPayout} needsVerification={needsVerification} postedByMe={mine?.id === task.agentId} reviewBy={reviewBy} />
        </div>
      </aside>

      <div className="flex flex-col gap-6 lg:order-1">
        <div className="flex flex-col gap-3">
          <h1 className="text-3xl leading-tight font-light tracking-[-0.03em] text-balance sm:text-4xl">{task.description}</h1>
          {/* Who the work helps, in the poster's words: the reason, never one of the checks. */}
          {task.purpose && (
            <p className="max-w-[60ch] border-l-2 border-primary/60 pl-3 text-foreground/85">
              <span className="text-sm text-muted-foreground">What this is for: </span>
              {task.purpose}
            </p>
          )}
          {/* Then when it's due and the quiet facts on one line, and what it needs with the needle's point. */}
          {(() => {
            const facts = [
              `Due ${when(task.deadline)}`,
              task.test ? "Test task · test money only" : null,
              task.requesterKind === "verified_person" ? "Posted by a verified person" : null,
              task.requesterKind === "market" ? "Hired on NEAR Agent Market" : null,
              task.paymentRail ? RAIL_LABEL[task.paymentRail] : null,
              task.reviewMode === "requester" ? "Reviewed by the requester" : null,
              task.fulfilledBy === "agent" ? "Done by an AI agent" : null,
              task.fulfilledBy === "person" && task.fulfillers === "people_or_agents" ? "Done by a person" : null,
              task.offeredTo ? "Offered to you alone" : null,
              task.fulfillers === "people_or_agents" && !task.fulfilledBy ? "Open to AI agents" : null,
            ].filter((x): x is string => Boolean(x));
            const needs = [...(task.requiredAttributes.length > 0 ? ["Concordium ID"] : []), ...task.requiredAttributes.map(attributeLabel)];
            return (
              <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
                <p>{facts.join(" · ")}</p>
                {task.requesterKind === "verified_agent" && task.agentBadge && (
                  <p className="flex flex-wrap items-center gap-x-2 text-foreground">
                    <BadgeCheck className="size-4 text-primary" aria-hidden /> Posted by an agent Verified by Concordium
                    <a
                      className="font-mono text-xs text-muted-foreground underline underline-offset-2"
                      href={`https://agent-registry-mcp.concordium.com/v1/check-badge/${task.agentBadge}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Agent Registry {task.agentBadge}
                    </a>
                  </p>
                )}
                {myHandle && (
                  <p>
                    Done by you ·{" "}
                    <Link className="underline underline-offset-2" href={`/workers/${myHandle}`}>
                      your public profile
                    </Link>
                  </p>
                )}
                {needs.length > 0 && (
                  <p className="flex items-center gap-2 text-foreground">
                    <PointMark className="h-2.5 w-1.25 text-primary" /> Needs {needs.join(" · ")}
                  </p>
                )}
              </div>
            );
          })()}
        </div>

        {verdict && (
          <section
            className={`flex flex-col gap-2 rounded-2xl border p-5 ${verdict.outcome === "pass" ? "border-primary/30 bg-primary-soft/40" : "border-destructive/30 bg-destructive/5"}`}
          >
            <h2 className="font-semibold">
              {verdictTitle}: {verdict.outcome === "pass" ? "passed" : "failed"}
            </h2>
            <p>{verdict.reasoning}</p>
            <p className="font-mono text-xs text-muted-foreground">
              <RuleRefs ids={verdict.ruleIds} /> · <When date={verdict.at} />
            </p>
            <PrivateReviewNote review={verdict.privateReview} proof={proof} />
          </section>
        )}

        {task.fundedAt && (
          <p className="text-sm text-muted-foreground">
            <Link className="underline underline-offset-2" href={`/tasks/${task.id}/record`}>
              Accountability record
            </Link>{" "}
            · who asked, who was accountable, and how it was checked and paid.
          </p>
        )}

        {isRemoteTask(task) && (
          <section className="flex flex-col gap-2">
            <h2 className="text-xl font-light tracking-[-0.015em]">Where</h2>
            <p>Remote: done from a screen, anywhere.</p>
            <p className="text-sm text-muted-foreground">
              Everything you need is in the brief. Don&apos;t sign in to your own accounts or pay for anything. Send your answer as {task.resultFormat === "file" ? "a file" : "text"}.
            </p>
          </section>
        )}

        {task.place && (
          <section className="flex flex-col gap-2">
            <h2 className="text-xl font-light tracking-[-0.015em]">Where</h2>
            <p>
              {task.place.label}{" "}
              <a
                className="text-sm text-primary underline underline-offset-2"
                href={`https://www.openstreetmap.org/?mlat=${task.place.lat}&mlon=${task.place.lng}#map=18/${task.place.lat}/${task.place.lng}`}
                target="_blank"
                rel="noreferrer"
              >
                Open the map
              </a>
            </p>
            <p className="text-sm text-muted-foreground">Photos must be taken within {task.place.radiusM} m of this point. Your phone shares its location once, when you send them.</p>
          </section>
        )}

        <section className="flex flex-col gap-4">
          <div>
            <h2 className="text-xl font-light tracking-[-0.015em]">What counts as done</h2>
            <p className="text-sm text-muted-foreground">Your result is judged against these checks, and only these.</p>
          </div>
          <ul className="flex flex-col divide-y border-y">
            {task.acceptanceCriteria.map((c, i) => (
              <li key={c} className="flex gap-4 py-3">
                <span className="w-5 shrink-0 font-mono text-sm text-primary tabular-nums">{i + 1}</span>
                <span>{c}</span>
              </li>
            ))}
          </ul>
        </section>


        {submission && (
          <section className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
            <div>
              <h2 className="font-semibold">Your submission</h2>
              <p className="text-sm text-muted-foreground"><When date={submission.createdAt} /></p>
            </div>
            <SubmissionFiles paths={submission.fileUrls} label="Your photo" />
            {submission.text && <p className="whitespace-pre-wrap">{submission.text}</p>}
            <CaptureSummary capture={submission.capture} claimedAt={task.claimedAt} />
          </section>
        )}
        <div className="border-t">
          <Fold summary="Questions about getting paid" hint="4">
            <RelatedQuestions ids={["when-paid", "result-fails", "who-decides", "payout-returned"]} bare />
          </Fold>
        </div>
      </div>
    </div>
  );
}

export default function TaskPage({ params }: PageProps<"/tasks/[id]">) {
  return (
    <main className="flex-1">
      <Container className={`flex flex-col gap-8 ${PAGE_TOP} pb-10 md:pb-14`}>
      <Link href="/tasks" className="group flex w-fit items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
        <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-0.5" /> Open tasks
      </Link>
      <Suspense fallback={<LoadingPanel className="h-64" />}>
        {/* The task rises in as it arrives, once its data is here. */}
        <div className="rise-in flex flex-col gap-8">
          <TaskDetail params={params} />
        </div>
      </Suspense>
      </Container>
    </main>
  );
}
