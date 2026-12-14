import { POLICY } from "@boreal/core";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { RelatedQuestions } from "@/components/related-questions";
import { Container, Fold, MoreLink, PageHero } from "@/components/page";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { LoadingPanel } from "@/components/loader";
import { getAddons, verification } from "@/server/addons";
import { getDesk, paymentRails } from "@/server/desk";
import { workerFromSession } from "@/server/session";

import { postTask } from "./actions";
import { PostForm } from "./post-form";
import { PostingGuide } from "@/components/posting-guide";
import { SERVICE_FEE_COVERS } from "@/content/fees";
import { agentSteps, selfPay, selfSteps } from "@/server/posting";

export const metadata: Metadata = {
  title: "Post a task",
  alternates: { canonical: "/post" },
  description: "Hand a task that needs a real person to a verified human. The worker is paid only if the result passes.",
};

async function Form() {
  const pay = selfPay();
  if (!pay) {
    // No rail a person can pay on from the website: only agents post here.
    return (
      <div className="flex flex-col items-start gap-4 rounded-2xl border bg-card p-6">
        <p className="font-semibold">Here, tasks are posted through an AI agent</p>
        <p className="text-sm text-muted-foreground">
          This site has no way to pay on the website yet, so your agent posts and pays for the task. Set it up once, with the limits it
          may spend.
        </p>
        <Link href="/agents" className={buttonVariants()}>
          Set up your agent
        </Link>
      </div>
    );
  }
  const worker = await workerFromSession();
  if (!worker || worker.role !== "worker") {
    return (
      <div className="flex flex-col items-start gap-4 rounded-2xl border bg-card p-6">
        <p className="font-semibold">First, sign in</p>
        <p className="text-sm text-muted-foreground">
          {getAddons().paypal
            ? "Log in with PayPal, then fill in the task here."
            : "Sign in with your Concordium Wallet or Concordium ID, then fill in the task here."}{" "}
          Nothing is paid until you post it, and the money is held until the work passes.
        </p>
        <Link href="/signin?next=/post" className={buttonVariants()}>
          Sign in to post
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
      addonRails={getAddons().paypal ? paymentRails().filter((r) => r !== "paypal") : []}
      payHow={pay.how}
      payHeld={pay.held}
      feeCovers={SERVICE_FEE_COVERS}
    />
  );
}

export default function PostPage() {
  const pay = selfPay();
  return (
    <main className="flex-1">
      <PageHero
        kicker="Post a task"
        title={<>Hand it to a verified human</>}
        lede={
          pay ? (
            <>Say what to check and what counts as done. The money is held when you post, and the worker is paid only if the result meets your checks.</>
          ) : (
            <>On this site an AI agent posts the task and pays for it, within limits you set. The worker is paid only if the result meets your checks.</>
          )
        }
        actions={
          pay && (
            // Agents have their own page; this is the one pointer to it.
            <MoreLink href="/agents">Using Claude or Hermes? Let it post for you</MoreLink>
          )
        }
      />
      <Container className="grid items-start gap-10 py-10 md:py-14 lg:grid-cols-[minmax(0,1fr)_340px] xl:gap-16">
        <div className="rise-in flex min-w-0 flex-col gap-8 [--i:3]">
          <Suspense fallback={<LoadingPanel className="h-96" />}>
            <Form />
          </Suspense>
        </div>
        <aside className="rise-in flex flex-col gap-6 rounded-2xl border bg-card p-6 [--i:4] lg:sticky lg:top-24">
          <div className="flex flex-col gap-1">
            <p className="text-xl font-light tracking-tight">{pay ? "What happens next" : "Posting through your agent"}</p>
            <p className="text-sm text-muted-foreground">Who does what, from now until the worker is paid.</p>
          </div>
          {pay ? <PostingGuide steps={selfSteps()} current="describe" /> : <PostingGuide steps={agentSteps()} current="link" here="Start here" />}
          <div className="border-t">
            <Fold summary="Questions about posting" hint="6">
              <RelatedQuestions ids={["how-post", "cost", "when-charged", "need-agent", "how-long-open", "cancel"]} bare />
            </Fold>
          </div>
          <div className="flex flex-col gap-2 border-t pt-4">
            <MoreLink href="/rules">What a brief may ask</MoreLink>
            <MoreLink href="/business">For your own team, or many tasks</MoreLink>
          </div>
        </aside>
      </Container>
    </main>
  );
}
