import { POLICY } from "@boreal/core";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { type HireTarget, offerTask } from "@/app/hire/actions";
import { PostForm } from "@/app/post/post-form";
import { LoadingPanel } from "@/components/loader";
import { Container, PageHero } from "@/components/page";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { SERVICE_FEE_COVERS } from "@/content/fees";
import { getAddons, verification } from "@/server/addons";
import { getDesk, paymentRails } from "@/server/desk";
import { selfPay } from "@/server/posting";
import { workerFromSession } from "@/server/session";

// Hire again: a task offered to one worker, from a passed task of yours or their public profile.
// The same form, limits and money path as /post; only they see it once it's checked.

export const metadata: Metadata = { title: "Offer a task", robots: { index: false, follow: false } };

type Props = { searchParams: Promise<{ task?: string; handle?: string }> };

async function Form({ searchParams }: Props) {
  const { task, handle } = await searchParams;
  const target: HireTarget | null = task ? { taskId: task } : handle ? { handle } : null;
  const next = `/hire/offer?${task ? `task=${task}` : `handle=${handle ?? ""}`}`;
  const worker = await workerFromSession();
  if (!worker || worker.role !== "worker") {
    return (
      <Link href={`/signin?next=${encodeURIComponent(next)}`} className={buttonVariants({ className: "w-fit" })}>
        Sign in to offer a task
      </Link>
    );
  }
  const pay = selfPay();
  if (!target || !pay) {
    return (
      <Alert>
        <AlertDescription>{!target ? "Open this from a passed task of yours or a worker's profile." : "Tasks are posted through an AI agent on this site."}</AlertDescription>
      </Alert>
    );
  }
  const desk = getDesk();
  const [options, profile] = await Promise.all([desk.hireOptions(worker, target), desk.getWorker(worker)]);
  if (!options.canHire) {
    return (
      <Alert>
        <AlertDescription>You can&apos;t offer them a task: {options.reason}.</AlertDescription>
      </Alert>
    );
  }
  const how = verification();
  const verified = Boolean(profile && ((how.concordiumId && profile.hasConcordium) || (how.paypal && profile.paypalVerified)));
  const liftWith = [how.concordiumId && "adding Concordium ID on My account", how.paypal && "verifying your PayPal account with PayPal (then log in again)"]
    .filter(Boolean)
    .join(" or ");
  return (
    <PostForm
      action={offerTask.bind(null, target)}
      maxTask={verified ? POLICY.maxTaskBudget : POLICY.unverifiedTaskBudget}
      verified={verified}
      liftWith={liftWith}
      attributes={how.concordiumId}
      addonRails={getAddons().paypal ? paymentRails().filter((r) => r !== "paypal") : []}
      payHow={pay.how}
      payHeld={pay.held}
      feeCovers={SERVICE_FEE_COVERS}
      independent={false}
    />
  );
}

export default function OfferPage(props: Props) {
  return (
    <main className="flex-1">
      <PageHero
        kicker="Hire again"
        title="Offer a task to someone who did good work"
        lede={
          <>
            Only they see it once it&apos;s paid for and checked. They have 48 hours to accept; if they don&apos;t, decline, or their claim runs out,
            your money is released in full. A pass pays them in full, as on any task.
          </>
        }
      />
      <Container className="max-w-3xl pb-20">
        <Suspense fallback={<LoadingPanel className="h-96" />}>
          <Form {...props} />
        </Suspense>
      </Container>
    </main>
  );
}
