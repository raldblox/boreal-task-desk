import type { Metadata } from "next";

import { TASK_TEMPLATES } from "@boreal/core";

import { ExampleTaskGrid } from "@/components/example-task-card";
import { Container, Cta, PageHero } from "@/components/page";

export const metadata: Metadata = {
  title: "Example tasks",
  description: "Eight examples of the paid work on boreal.work: what the brief says, what it pays, how your result is checked and what a pass looks like.",
  alternates: { canonical: "/tasks/examples" },
};

export default function ExampleTasksPage() {
  return (
    <main className="flex-1">
      <PageHero
        kicker="Examples"
        title="What the work looks like"
        lede="These are samples, not open tasks. Real tasks look like these: a clear brief, written checks, a price, and a result that passes or fails against the checks. The pay shown is what you get."
      />
      <Container className="flex flex-col gap-8 py-10 md:py-14">
        <ExampleTaskGrid templates={TASK_TEMPLATES} />
        <div>
          <Cta href="/tasks">See open tasks</Cta>
        </div>
      </Container>
    </main>
  );
}
