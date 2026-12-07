import { Check } from "lucide-react";

import { cn } from "@/lib/utils";
import { type GuideStep, type StepKey, WHO_LABEL } from "@/server/posting";

/**
 * A posting path as a guide: numbered steps down one rail, each saying who acts. Steps before
 * `current` are ticked, `current` is marked with `here` ("You are here", "Now"), and the rest
 * wait. With no `current`, every step reads the same: a path not yet started.
 */
export function PostingGuide({
  steps,
  current,
  done = false,
  here = "You are here",
  className,
}: {
  steps: GuideStep[];
  current?: StepKey;
  /** The last step is finished too. */
  done?: boolean;
  here?: string;
  className?: string;
}) {
  const at = current ? steps.findIndex((s) => s.key === current) : -1;
  return (
    <ol className={cn("flex flex-col", className)}>
      {steps.map((step, i) => {
        const past = at >= 0 && (i < at || (done && i === at));
        const now = at >= 0 && i === at && !done;
        const later = at >= 0 && i > at;
        return (
          <li key={step.key} className="relative flex gap-3 pb-5 last:pb-0" aria-current={now ? "step" : undefined}>
            {/* The rail from this step to the next. */}
            {i < steps.length - 1 && (
              <span aria-hidden className={cn("absolute top-7 bottom-1 left-3 w-px -translate-x-1/2", past ? "bg-primary/60" : "bg-border")} />
            )}
            <span
              className={cn(
                "relative grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold tabular-nums",
                past && "bg-primary text-primary-foreground",
                now && "bg-primary text-primary-foreground ring-4 ring-primary/20",
                !past && !now && "bg-primary-soft text-primary-soft-foreground",
                later && "opacity-70",
              )}
            >
              {past ? <Check className="size-3.5" aria-label="Done" /> : i + 1}
            </span>
            <div className={cn("flex min-w-0 flex-col gap-0.5", later && "opacity-70")}>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-primary">
                {WHO_LABEL[step.who]}
                {now && <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] text-primary-soft-foreground">{here}</span>}
              </p>
              <p className="text-sm font-medium">{step.title}</p>
              <p className="text-sm leading-relaxed text-muted-foreground">{step.body}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
