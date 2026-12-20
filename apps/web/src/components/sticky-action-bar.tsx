import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

/**
 * On a phone, the task's next action stays in reach: a bar fixed to the bottom of the screen with
 * the amount and one button that jumps to the step. Hidden from lg up, where the side panel stays
 * in view. Pages that show it add bottom padding so it never covers the last lines.
 */
export function StickyActionBar({ amount, caption, action, href = "#next-step" }: { amount: string; caption: string; action: string; href?: string }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="text-lg font-medium tabular-nums">{amount}</span>
          <span className="truncate text-xs text-muted-foreground">{caption}</span>
        </div>
        <Link href={href} className={buttonVariants({ size: "lg", className: "shrink-0" })}>
          {action}
        </Link>
      </div>
    </div>
  );
}
