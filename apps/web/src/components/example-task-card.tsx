import { quoteFees, type TaskTemplate } from "@boreal/core";
import { Check } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { usd } from "@/lib/format";

const VIDEO_NOTE = {
  no: null,
  optional: "A short video is optional. It can help your result pass.",
  required: "A short video is required, recorded in the page.",
} as const;

/** What the worker would get for a price range: 80% of the price the buyer sets. */
function payRange(min: number, max: number): string {
  const low = quoteFees(min).budget;
  const high = quoteFees(max).budget;
  return low === high ? usd(low) : `${usd(low)}–${usd(high)}`;
}

/**
 * A sample of the work, not a task anyone can claim. Built from a task template, so it shows the
 * kind of brief, the checks a result must pass, and what a passing result looks like.
 */
export function ExampleTaskCard({ template }: { template: TaskTemplate }) {
  const video = VIDEO_NOTE[template.video];
  return (
    <article className="flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline">Example</Badge>
        <Badge variant="secondary">{template.kind === "remote" ? "Remote" : "In person"}</Badge>
      </div>
      <div className="flex flex-col gap-1.5">
        <h3 className="text-lg font-medium tracking-tight text-balance">{template.title}</h3>
        <p className="text-sm text-muted-foreground">{template.summary}</p>
      </div>
      <p className="text-sm">
        <span className="text-muted-foreground">Typical pay to you: </span>
        <span className="font-medium tabular-nums">{payRange(template.suggested.min, template.suggested.max)}</span>
      </p>
      <div className="flex flex-col gap-1.5">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Sample brief</p>
        <p className="text-sm leading-relaxed break-words">{template.brief}</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Your result is checked for</p>
        <ul className="flex flex-col gap-1.5 text-sm">
          {template.acceptanceCriteria.map((check) => (
            <li key={check} className="flex gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0 break-words">{check}</span>
            </li>
          ))}
        </ul>
      </div>
      {video && <p className="text-sm text-muted-foreground">{video}</p>}
      <div className="flex flex-col gap-1.5 rounded-xl bg-muted/60 p-3.5">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Sample passing result</p>
        <p className="text-sm leading-relaxed break-words">{template.samplePass}</p>
      </div>
      <p className="text-xs text-muted-foreground">An example to show what the work looks like. You can&apos;t claim it.</p>
    </article>
  );
}

/** All the example cards, one column on a phone and two on a wide screen. */
export function ExampleTaskGrid({ templates }: { templates: readonly TaskTemplate[] }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {templates.map((template) => (
        <ExampleTaskCard key={template.id} template={template} />
      ))}
    </div>
  );
}
