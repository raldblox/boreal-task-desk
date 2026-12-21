import { POLICY } from "@boreal/core";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { PointMark } from "@/components/brand";
import { Container, MoreLink, PageHero } from "@/components/page";
import { LoadingPanel } from "@/components/loader";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { verification } from "@/server/addons";
import { getDesk } from "@/server/desk";
import { selfPay } from "@/server/posting";
import { workerFromSession } from "@/server/session";

import { askNearby, orderSiteCheck } from "./actions";
import { CheckForm } from "./check-form";
import { NearbyForm } from "./nearby-form";

export const metadata: Metadata = {
  title: "Site check: get a place checked before you pay",
  alternates: { canonical: "/check" },
  description:
    "Before you send a deposit, a reservation fee or a payment for goods, have a verified person go and look. Photos, a short video and written answers, taken at the address.",
};

const GET = [
  "Up to 4 photos and a 15-second video, taken at the address",
  "Written answers to up to 3 questions you choose",
  "A record of when and where the photos were taken",
  "A reviewer's verdict against the checks you set",
];

const STEPS = [
  { title: "Drop a pin and say what to check", body: "Pick the kind of check, give the address and the spot on the map, and add up to 3 questions." },
  { title: "Set your price and pay with PayPal", body: "We suggest $25 to $40. Your payment is held, not spent." },
  { title: "A verified person goes within 72 hours", body: "They record the challenge word, the place and a street sign, then answer your questions." },
  { title: "Read the report and share it", body: "You get a page with the verdict, the photos and the video, and a link you can send to anyone." },
];

async function Order() {
  const pay = selfPay();
  if (!pay) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-2xl border bg-card p-6">
        <p className="font-semibold">Ordering here needs PayPal</p>
        <p className="text-sm text-muted-foreground">This site can&apos;t take payment on the website yet. Your AI agent can order a check for you instead.</p>
        <Link href="/agents" className={buttonVariants()}>
          Set up your agent
        </Link>
      </div>
    );
  }
  const worker = await workerFromSession();
  // Signed out, the form still works: fill it in and see the total; signing in comes at "pay".
  if (!worker || worker.role !== "worker") return <CheckForm action={orderSiteCheck} maxPrice={POLICY.maxTaskBudget} signedIn={false} />;
  const profile = await getDesk().getWorker(worker);
  if (profile?.testMode) {
    return (
      <Alert>
        <AlertDescription>Test worker accounts can&apos;t order checks.</AlertDescription>
      </Alert>
    );
  }
  const how = verification();
  const verified = Boolean(profile && ((how.concordiumId && profile.hasConcordium) || (how.paypal && profile.paypalVerified)));
  const maxPrice = verified ? POLICY.maxTaskBudget : POLICY.unverifiedTaskBudget;
  return (
    <div className="flex flex-col gap-5">
      {!verified && (
        <Alert>
          <AlertDescription>
            Until you&apos;re verified, a task can cost up to ${(maxPrice / 100).toFixed(0)}. Verify on{" "}
            <Link href="/me" className="underline underline-offset-4">
              My account
            </Link>{" "}
            to raise it to ${(POLICY.maxTaskBudget / 100).toFixed(0)}.
          </AlertDescription>
        </Alert>
      )}
      <CheckForm action={orderSiteCheck} maxPrice={maxPrice} />
    </div>
  );
}

export default function CheckPage() {
  return (
    <main className="flex-1">
      <PageHero
        kicker="Site check · in beta"
        title="Get a place checked, wherever it is, before you pay."
        lede="Before you send a deposit, a reservation fee or a payment for goods, have someone you can trust go and look."
      />
      <Container className="grid items-start gap-10 py-10 md:py-14 lg:grid-cols-[minmax(0,1fr)_360px] xl:gap-16">
        <div className="flex min-w-0 flex-col gap-10">
          <section className="flex flex-col gap-4">
            <h2 className="text-2xl font-light tracking-tight">What you get</h2>
            <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
              {GET.map((g) => (
                <li key={g} className="flex gap-3 border-t pt-3 text-sm leading-relaxed">
                  <PointMark className="mt-1.5 h-2.5 w-1.25 shrink-0 text-primary" />
                  {g}
                </li>
              ))}
            </ul>
            <MoreLink href="/check/sample" className="w-fit">
              See a sample report
            </MoreLink>
          </section>

          <section className="flex flex-col gap-4">
            <h2 className="text-2xl font-light tracking-tight">How it works</h2>
            <ol className="flex flex-col gap-4">
              {STEPS.map((s, i) => (
                <li key={s.title} className="flex gap-4">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-primary/40 font-mono text-xs text-primary tabular-nums">{i + 1}</span>
                  <span className="flex flex-col">
                    <span className="font-medium">{s.title}</span>
                    <span className="text-sm text-muted-foreground">{s.body}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-2xl font-light tracking-tight">If something goes wrong</h2>
            <p>If nobody takes your check in time, you get everything back.</p>
            <p>If the check is done but fails review, you get back everything except the review part and the $0.50 processing fee.</p>
          </section>

          <section id="nearby" className="flex scroll-mt-24 flex-col gap-4 rounded-2xl border bg-card/60 p-5 sm:p-6">
            <div className="flex flex-col gap-1.5">
              <h2 className="text-xl font-light tracking-tight">Not sure anyone is near?</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Tell us the address and we&apos;ll email you when a verified person is near it. No account needed, and nothing is ordered.
              </p>
            </div>
            <NearbyForm action={askNearby} />
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-2xl font-light tracking-tight">What a check is not</h2>
            <p>We check from public places: the street, a lobby, a shop counter. We don&apos;t enter private homes, photograph people, sign anything or pay anyone for you.</p>
            <p className="text-sm text-muted-foreground">An independent pilot, in beta.</p>
          </section>
        </div>

        <div id="order" className="flex min-w-0 scroll-mt-24 flex-col gap-5 rounded-2xl border bg-card p-5 sm:p-6 lg:sticky lg:top-24">
          <h2 className="text-xl font-light tracking-tight">Order a check</h2>
          <Suspense fallback={<LoadingPanel className="h-96" />}>
            <Order />
          </Suspense>
        </div>
      </Container>
    </main>
  );
}
