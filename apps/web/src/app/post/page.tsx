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
            <>
              You can post it yourself, right here: no AI agent needed. Or let your agent post it for you. Either way the worker is paid
              only if the result meets your checks.
            </>
          ) : (
            <>On this site an AI agent posts the task and pays for it, within limits you set. The worker is paid only if the result meets your checks.</>
          )
        }
      />
      <Container className="grid items-start gap-10 py-10 md:py-14 lg:grid-cols-[minmax(0,1fr)_340px] xl:gap-16">
        <div className="flex min-w-0 flex-col gap-8">
          {pay && <TwoWays payHow={pay.how} />}
          <Suspense fallback={<LoadingPanel className="h-96" />}>
            <Form />
          </Suspense>
          {pay && <ThroughYourAgent />}
        </div>
        <aside className="flex flex-col gap-6 rounded-2xl border bg-card p-6 lg:sticky lg:top-24">
          <div className="flex flex-col gap-1">
            <p className="text-xl font-light tracking-tight">{pay ? "Posting it yourself" : "Posting through your agent"}</p>
            <p className="text-sm text-muted-foreground">Who does what, from now until the worker is paid.</p>
          </div>
          {pay ? <PostingGuide steps={selfSteps()} current="describe" /> : <PostingGuide steps={agentSteps()} current="link" here="Start here" />}
          <div className="border-t">
            <Fold summary="Questions about posting" hint="6">
              <RelatedQuestions ids={["need-agent", "cost", "when-charged", "ai-cost", "how-long-open", "cancel"]} bare />
            </Fold>
          </div>
        </aside>
      </Container>
    </main>
  );
}

/** The first thing on the page: you don't need an agent, and where the agent path is. */
function TwoWays({ payHow }: { payHow: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="flex flex-col gap-1.5 rounded-2xl border border-primary/50 bg-primary-soft/30 p-5">
        <p className="text-xs font-medium text-primary">You are here</p>
        <p className="font-semibold">Post it yourself</p>
        <p className="text-sm text-muted-foreground">No agent needed. Fill in the form below, then pay {payHow}.</p>
      </div>
      <a href="#through-your-agent" className="group flex flex-col gap-1.5 rounded-2xl border bg-card p-5 transition-colors hover:border-primary/50">
        <p className="text-xs font-medium text-muted-foreground">Or</p>
        <p className="font-semibold group-hover:text-primary">Post through your AI agent</p>
        <p className="text-sm text-muted-foreground">Your agent posts and pays within limits you set. Connect it once.</p>
      </a>
    </div>
  );
}

function ThroughYourAgent() {
  return (
    <section id="through-your-agent" className="flex scroll-mt-24 flex-col gap-5 rounded-2xl border bg-card p-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-light tracking-tight">Or post through your AI agent</h2>
        <p className="text-sm text-muted-foreground">
          For an agent that needs things done in the physical world. You connect it once; after that it posts on its own.
        </p>
      </div>
      <PostingGuide steps={agentSteps()} />
      <Link href="/agents" className={buttonVariants({ variant: "outline", className: "w-fit" })}>
        Set up your agent
      </Link>
    </section>
  );
}
