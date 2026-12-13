import type { Metadata } from "next";
import { Suspense } from "react";

import { JobAlertsSlot } from "@/components/job-alerts-slot";
import { LoadingPanel } from "@/components/loader";
import { Container, MoreLink, PageHero } from "@/components/page";

export const metadata: Metadata = {
  title: "Job alerts",
  description: "Get a notification in your browser when a paid task opens that fits you, and turn it off any time.",
  alternates: { canonical: "/alerts" },
  robots: { index: false },
};

// Where every alert's "Stop or change alerts" leads: this browser's alerts, with a switch to change
// or turn them off. Works signed out too, since a visitor's alerts belong to their browser.

export default function AlertsPage() {
  return (
    <main className="flex-1">
      <PageHero
        kicker="Job alerts"
        title="Hear about new tasks first."
        lede="A notification in this browser when a paid task opens that fits you. Change what you get, or turn it off, here."
      />
      <Container className="flex max-w-3xl flex-col gap-6 py-10 md:py-14">
        <Suspense fallback={<LoadingPanel className="h-40" />}>
          <JobAlertsSlot title="Your job alerts" saySoWhenOff withWorkSwitches />
        </Suspense>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Alerts say only a task&apos;s pay and how it matched you. boreal.work keeps this browser&apos;s push address and your choices, and deletes them when you turn alerts off.
        </p>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <MoreLink href="/tasks">See open tasks now</MoreLink>
          <MoreLink href="/opportunities">How the work goes</MoreLink>
          <MoreLink href="/privacy">How boreal.work handles your data</MoreLink>
        </div>
      </Container>
    </main>
  );
}
