import type { Metadata } from "next";
import { Check } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { TASK_TEMPLATES } from "@boreal/core";

import { ExampleTaskGrid } from "@/components/example-task-card";
import { JobAlertsSlot } from "@/components/job-alerts-slot";
import { LoadingPanel } from "@/components/loader";
import { Container, Cta, PageHero } from "@/components/page";
import { buttonVariants } from "@/components/ui/button";
import { getDesk } from "@/server/desk";
import { workerFromSession } from "@/server/session";

export const metadata: Metadata = {
  title: "Welcome",
  robots: { index: false, follow: false },
};

const SAFETY = [
  "Go to public places only.",
  "Work in daylight.",
  "Don't take photos of people or number plates.",
  "If it feels unsafe, leave. No task is worth it.",
];

async function Verification() {
  const worker = await workerFromSession();
  if (!worker || worker.role !== "worker") redirect("/signin?next=/welcome");
  const profile = await getDesk().getWorker(worker).catch(() => null);
  if (!profile) redirect("/signin?next=/welcome");
  const verified = profile.kind !== "person" || profile.testMode || profile.paypalVerified || profile.hasConcordium || profile.hasConcordiumAccount;
  return verified ? (
    <p className="flex items-center gap-2 font-medium">
      <Check className="size-5 text-primary" aria-hidden />
      You&apos;re verified.
    </p>
  ) : (
    <div className="flex flex-col items-start gap-3">
      <p>Verify your PayPal account so you can claim tasks.</p>
      <Link href="/guide/paypal-verification" className={buttonVariants({ variant: "outline", size: "lg" })}>
        Show me how
      </Link>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="flex items-center gap-3 text-2xl font-light tracking-tight">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-medium text-primary-soft-foreground tabular-nums">{n}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function WelcomePage() {
  return (
    <main className="flex-1">
      <PageHero
        kicker="Welcome"
        title="You're in. Here's what the work looks like."
        lede="Tasks come and go. Some days there are several near you, some days none. It's paid work when it's there, not a salary."
      />
      <Container className="flex flex-col gap-12 py-10 md:py-14">
        <Step n={1} title="Verification">
          <Suspense fallback={<LoadingPanel label="Checking your account" />}>
            <Verification />
          </Suspense>
        </Step>

        <Step n={2} title="The work">
          <p className="max-w-2xl text-muted-foreground">Eight examples. Real tasks look like these.</p>
          <ExampleTaskGrid templates={TASK_TEMPLATES} />
        </Step>

        <Step n={3} title="Alerts">
          <p className="max-w-2xl text-muted-foreground">Turn on alerts and we&apos;ll tell you the moment a task near you is funded.</p>
          <Suspense fallback={null}>
            <JobAlertsSlot />
          </Suspense>
        </Step>

        <section className="flex flex-col gap-3 rounded-2xl border bg-card p-5 sm:p-6">
          <h2 className="text-lg font-medium">Staying safe in the field</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {SAFETY.map((rule) => (
              <li key={rule} className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                {rule}
              </li>
            ))}
          </ul>
        </section>

        <div className="flex flex-col items-start gap-4">
          <p className="text-muted-foreground">The pay shown on a task is what you get, paid to your PayPal when your result passes.</p>
          <Cta href="/tasks">See open tasks</Cta>
        </div>
      </Container>
    </main>
  );
}
