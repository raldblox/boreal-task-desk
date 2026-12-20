import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { TASK_KINDS, type TaskKind } from "@boreal/core";

import { BookOpen, ClipboardList, PenLine } from "lucide-react";

import { JobAlertsSlot } from "@/components/job-alerts-slot";
import { NextSteps } from "@/components/next-steps";
import { LoadingPanel } from "@/components/loader";
import { RelatedQuestions } from "@/components/related-questions";
import { Container, Cta, EmptyState, PageHero } from "@/components/page";
import { TaskCard } from "@/components/task-card";
import { canBePaidOn } from "@/lib/rails";
import { getDesk } from "@/server/desk";
import { workerFromSession } from "@/server/session";

export const metadata: Metadata = {
  title: "Find tasks",
  description: "Paid tasks for verified people, in person or remote from a screen: checks, photos, judgements and transcriptions. Funded before they appear, paid when they pass.",
  alternates: { canonical: "/tasks" },
};


type TasksQuery = { payable?: string; kind?: string };

/** /tasks with these filters, leaving out the defaults. */
function tasksHref(q: { payable: boolean; kind: TaskKind | null }) {
  const params = new URLSearchParams();
  if (q.kind) params.set("kind", q.kind);
  if (q.payable) params.set("payable", "1");
  const query = params.toString();
  return query ? `/tasks?${query}` : "/tasks";
}

function Segmented({ label, options }: { label: string; options: { href: string; label: string; on: boolean }[] }) {
  return (
    <div role="group" aria-label={label} className="inline-flex w-fit rounded-lg border bg-card p-1 text-sm">
      {options.map((option) => (
        <Link
          key={option.href}
          href={option.href}
          aria-current={option.on ? "true" : undefined}
          className={`rounded-md px-3.5 py-2 transition-colors ${option.on ? "bg-primary-soft font-medium text-primary-soft-foreground" : "text-muted-foreground hover:text-foreground"}`}
        >
          {option.label}
        </Link>
      ))}
    </div>
  );
}

async function OpenTasks({ searchParams }: { searchParams: Promise<TasksQuery> }) {
  const query = await searchParams;
  const payable = query.payable === "1";
  const kind: TaskKind | null = (TASK_KINDS as readonly string[]).includes(query.kind ?? "") ? (query.kind as TaskKind) : null;
  const worker = await workerFromSession();
  if (!worker) {
    return (
      <EmptyState title="Sign in to see paid tasks" action={<Cta href="/signin?next=/tasks">Sign in</Cta>}>
        Every task here is funded already. Sign in to claim one, and get paid when your work passes.
      </EmptyState>
    );
  }
  const [all, profile] = await Promise.all([getDesk().browseOpenTasks(worker, kind ? { kind } : {}), getDesk().getWorker(worker)]);
  // Off by default: tasks on a rail the worker isn't set up for show too, with a guided setup.
  const tasks = payable ? all.filter((t) => t.test || canBePaidOn(profile, t.paymentRail)) : all;
  // Filters, as segmented toggles: the current option marked.
  const filter = (
    <div className="flex flex-wrap gap-3">
      <Segmented
        label="Where the work is done"
        options={[
          { href: tasksHref({ payable, kind: null }), label: "All", on: kind === null },
          { href: tasksHref({ payable, kind: "remote" }), label: "Remote", on: kind === "remote" },
          { href: tasksHref({ payable, kind: "in_person" }), label: "In person", on: kind === "in_person" },
        ]}
      />
      <Segmented
        label="Which tasks"
        options={[
          { href: tasksHref({ payable: false, kind }), label: "All open tasks", on: !payable },
          { href: tasksHref({ payable: true, kind }), label: "Only tasks I can get paid for", on: payable },
        ]}
      />
    </div>
  );
  if (tasks.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        {(all.length > 0 || kind) && filter}
        <EmptyState
          title={
            payable && all.length > 0
              ? "No tasks you can get paid for yet"
              : kind === "remote"
                ? "No remote tasks open right now"
                : kind === "in_person"
                  ? "No in-person tasks open right now"
                  : "No open tasks right now"
          }
          action={<Cta href="/me?tab=work" variant="outline">Your claimed tasks</Cta>}
        >
          No open tasks near you right now. Tasks appear the moment someone funds one. Turn on alerts to hear first.
          <span className="mt-2 block">
            <Link href="/tasks/examples" className="text-primary underline-offset-4 hover:underline">See example tasks</Link>
          </span>
        </EmptyState>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        {filter}
        <p className="rounded-full border bg-card px-3 py-1 text-sm text-muted-foreground tabular-nums">
          {tasks.length} open {tasks.length === 1 ? "task" : "tasks"} for you
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {/* The cards arrive one after another. */}
        {tasks.map((task, i) => (
          <div key={task.id} className="rise-in" style={{ "--i": i + 2 } as React.CSSProperties}>
            <TaskCard task={task} />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function TasksPage({ searchParams }: PageProps<"/tasks">) {
  return (
    <main className="flex-1">
      <PageHero
        kicker="Open tasks"
        title={<>Find a task</>}
        lede={
          <>
            Every task is funded before it appears here. Some are in person, some are remote and done from a screen. You&apos;re paid when your result passes review.
          </>
        }
      />
      <Container className="flex flex-col gap-8 py-10 md:py-14">
      <Suspense fallback={<LoadingPanel label="Finding open tasks" />}>
        <OpenTasks searchParams={searchParams as Promise<TasksQuery>} />
      </Suspense>
      <p className="text-sm text-muted-foreground">
        New here?{" "}
        <Link href="/tasks/examples" className="text-primary underline-offset-4 hover:underline">See what example tasks look like</Link>.
      </p>
      {/* Tasks come and go: alerts are how someone hears of the next one, above all when the list is empty. */}
      <Suspense fallback={null}>
        <JobAlertsSlot />
      </Suspense>
      <RelatedQuestions ids={["how-start", "who-can-take-tasks", "remote-or-in-person", "when-paid", "result-fails"]} className="max-w-2xl" />
      <NextSteps
        steps={[
          { href: "/opportunities", icon: BookOpen, title: "How the work goes", description: "What tasks look like, what they pay, and the rules on your side." },
          { href: "/me?tab=work", icon: ClipboardList, title: "Your claimed tasks", description: "Send evidence, see verdicts and follow your pay." },
          { href: "/post", icon: PenLine, title: "Need something done?", description: "Post a task of your own. It's checked before anyone is paid." },
        ]}
      />
      </Container>
    </main>
  );
}
