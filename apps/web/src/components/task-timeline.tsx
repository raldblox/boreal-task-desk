import type { TaskStatus } from "@boreal/core";
import { Check, X } from "lucide-react";

import {
  TIMELINE_STEPS,
  timelineEnd,
  timelineSteps,
  type TimelineReviewMode,
  type TimelineStepKey,
  type TimelineViewpoint,
  whoActsNext,
} from "@/lib/task-timeline";
import { cn } from "@/lib/utils";
import { When } from "@/components/when";

export { timelineSteps, whoActsNext, timelineEnd } from "@/lib/task-timeline";
export type { TimelineViewpoint, TimelineReviewMode, TimelineStepKey } from "@/lib/task-timeline";

const STATE_WORD = { done: "done", current: "current step", upcoming: "to come", stopped: "ended here" } as const;

/**
 * The whole road a task takes, from payment to payout, with the step it is on and one line on who
 * acts next. An ordered list; the current step carries aria-current="step". Reads the same on
 * phones (steps stack) and from `sm:` up (steps sit in a row).
 */
export function TaskTimeline({
  status,
  viewpoint,
  reviewMode = "boreal",
  times,
  className,
}: {
  status: TaskStatus;
  viewpoint: TimelineViewpoint;
  /** Who reviews: the buyer ("requester") or boreal.work's reviewer. Default boreal.work. */
  reviewMode?: TimelineReviewMode;
  /** When each step happened, where known. Shown under the step. */
  times?: Partial<Record<TimelineStepKey, Date | string | null>>;
  className?: string;
}) {
  const steps = timelineSteps(status);
  const next = whoActsNext(status, viewpoint, reviewMode);
  const end = timelineEnd(status, viewpoint);
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <ol className="grid gap-3 sm:grid-cols-7 sm:gap-2" aria-label="Where this task is">
        {steps.map((step, i) => {
          const at = times?.[TIMELINE_STEPS[i]!.key];
          const bar =
            step.state === "stopped" ? "bg-destructive" : step.state === "upcoming" ? "bg-muted" : "bg-primary";
          return (
            <li
              key={step.key}
              aria-current={step.state === "current" ? "step" : undefined}
              className="flex items-center gap-3 sm:flex-col sm:items-stretch sm:gap-2"
            >
              <span className={cn("h-8 w-1.5 shrink-0 rounded-full sm:h-1.5 sm:w-auto", bar)} aria-hidden />
              <span className="flex min-w-0 flex-col">
                <span
                  className={cn(
                    "flex items-center gap-1 text-xs",
                    step.state === "current" || step.state === "stopped" ? "font-semibold text-foreground" : step.state === "done" ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {step.state === "done" && <Check className="size-3 shrink-0 text-primary" aria-hidden />}
                  {step.state === "stopped" && <X className="size-3 shrink-0 text-destructive" aria-hidden />}
                  {step.label}
                  <span className="sr-only"> ({STATE_WORD[step.state]})</span>
                </span>
                {at && <span className="text-[11px] text-muted-foreground"><When date={at} /></span>}
              </span>
            </li>
          );
        })}
      </ol>
      {next ? (
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">Next:</span> {next}.
        </p>
      ) : (
        end && <p className="text-sm text-muted-foreground">{end}</p>
      )}
    </div>
  );
}
