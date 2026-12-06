import { POLICY } from "@boreal/core";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { RelatedQuestions } from "@/components/related-questions";
import { Container, Fold, PageHero } from "@/components/page";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { LoadingPanel } from "@/components/loader";
import { getAddons, verification } from "@/server/addons";
import { getDesk, paymentRails } from "@/server/desk";
import { workerFromSession } from "@/server/session";

import { postTask } from "./actions";
import { PostForm } from "./post-form";
import { PAY_ASSET } from "@/content/currency";

export const metadata: Metadata = {
  title: "Post a task",
  alternates: { canonical: "/post" },
  description: "Hand a task that needs a real person to a verified human. The worker is paid only if the result passes.",
};

/** Paying on the website needs PayPal or NEAR; a Concordium-only site takes tasks from agents over x402. */
const webPay = () => paymentRails().some((r) => r === "paypal" || r === "near");

async function Form() {
  if (!webPay()) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-2xl border bg-card p-6">
        <p className="font-semibold">Here, agents post the tasks</p>
        <p className="text-sm text-muted-foreground">
          On this site tasks are posted and funded by AI agents, in {PAY_ASSET} over x402 on Concordium, with the transaction fee paid by
          boreal.work. Link your agent and approve it with your limits; it does the rest.
        </p>
        <Link href="/agents" className={buttonVariants()}>
          Set up an agent
        </Link>
      </div>
    );
  }
  const worker = await workerFromSession();
  if (!worker || worker.role !== "worker") {
    return (
      <div className="flex flex-col items-start gap-4 rounded-2xl border bg-card p-6">
        <p className="font-semibold">Sign in to post a task</p>
        <p className="text-sm text-muted-foreground">
          {getAddons().paypal ? "Log in with PayPal." : "Sign in."} Your payment is held, not charged, until the work passes.
        </p>
        <Link href="/signin?next=/post" className={buttonVariants()}>
          Sign in
        </Link>
      </div>
    );
  }
  const desk = getDesk();
  const profile = await desk.getWorker(worker);
  if (profile?.testMode) {
    return (
      <Alert>
        <AlertDescription>Test worker accounts can&apos;t post tasks. {getAddons().paypal ? "Log in with PayPal instead." : "Sign in with Concordium instead."}</AlertDescription>
      </Alert>
    );
  }
  // Same rule as for agents: unverified, a person posts up to the unverified cap. Concordium ID
  // verifies where the Concordium add-on is on; a PayPal-verified account does where it isn't.
  const how = verification();
  const verified = Boolean(profile && ((how.concordiumId && profile.hasConcordium) || (how.paypal && profile.paypalVerified)));
  const liftWith = [how.concordiumId && "adding Concordium ID on My account", how.paypal && "verifying your PayPal account with PayPal (then log in again)"]
    .filter(Boolean)
    .join(" or ");
  return (
    <PostForm
      action={postTask}
      maxTask={verified ? POLICY.maxTaskBudget : POLICY.unverifiedTaskBudget}
      verified={verified}
      liftWith={liftWith}
      attributes={how.concordiumId}
      addonRails={paymentRails().filter((r) => r !== "paypal")}
    />
  );
}

export default function PostPage() {
  const nearPay = paymentRails().includes("near");
  return (
    <main className="flex-1">
      <PageHero
        kicker="Post a task"
        title={<>Hand it to a verified human</>}
        lede={
          <>
            Something in the physical world, or a judgment only a person can give. They&apos;re paid only if it meets your checks.
          </>
        }
      />
      <Container className="grid items-start gap-10 py-10 md:py-14 lg:grid-cols-[minmax(0,1fr)_340px] xl:gap-16">
        <div className="flex min-w-0 flex-col gap-8">
          <Suspense fallback={<LoadingPanel className="h-96" />}>
            <Form />
          </Suspense>
        </div>
        <aside className="flex flex-col gap-6 rounded-2xl border bg-card p-6 lg:sticky lg:top-24">
          <p className="text-xl font-light tracking-tight">What happens next</p>
          <ol className="flex flex-col gap-5">
            {[
              [
                "Funded",
                !webPay()
                  ? `Your agent pays in ${PAY_ASSET} over x402. The money waits in escrow, not boreal.work's own account.`
                  : nearPay
                    ? "You pay with PayPal or in USDC from your NEAR wallet. The money is held, not charged."
                    : "You approve it on PayPal. The money is held, not charged.",
              ],
              ["Checked", "boreal.work reads your task for anything unsafe or unclear before anyone sees it."],
              ["Done", "A worker claims it and sends the result you asked for."],
              ["Reviewed", "Against your checks and the rulebook, never anything else."],
              ["Paid or released", `Your pass pays the worker at once; otherwise after ${POLICY.objectionWindowMs / 3_600_000} hours to dispute. A fail releases your money, less the review part of the fee if boreal.work reviewed it.`],
            ].map(([title, body], i) => (
              <li key={title} className="flex gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary-soft text-[11px] font-semibold text-primary-soft-foreground tabular-nums">
                  {i + 1}
                </span>
                <div className="flex flex-col gap-0.5">
                  <p className="text-sm font-medium">{title}</p>
                  <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="border-t">
            <Fold summary="Questions about paying" hint="5">
              <RelatedQuestions ids={["cost", "when-charged", "ai-cost", "how-long-open", "cancel"]} bare />
            </Fold>
          </div>
        </aside>
      </Container>
    </main>
  );
}
