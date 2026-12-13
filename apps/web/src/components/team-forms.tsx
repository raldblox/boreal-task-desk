"use client";

import { useActionState } from "react";

import type { TeamActionState } from "@/app/teams/actions";
import { CopyBlock } from "@/components/copy-block";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Action = (prev: TeamActionState, form: FormData) => Promise<TeamActionState>;

/**
 * One team action as a form: its fields, a button, and what the desk answered. An invite's new
 * link comes back once, with a copy button.
 */
export function TeamActionForm({
  action,
  label,
  pendingLabel = "Working…",
  variant = "outline",
  size = "sm",
  inline = false,
  confirm,
  className,
  children,
}: {
  action: Action;
  label: string;
  pendingLabel?: string;
  variant?: "default" | "outline" | "ghost" | "destructive";
  size?: "sm" | "default";
  /** Fields and button on one row (a select and Save). */
  inline?: boolean;
  /** A browser confirm before it runs, for things that can't be undone. */
  confirm?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      className={cn("flex flex-col gap-3", className)}
    >
      <div className={cn(inline ? "flex flex-wrap items-end gap-2" : "flex flex-col gap-3")}>
        {children}
        <Button type="submit" size={size} variant={variant} disabled={pending} className="w-fit">
          {pending ? pendingLabel : label}
        </Button>
      </div>
      {state?.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      {state?.link && <CopyBlock text={state.link} label="invite link" />}
      {state?.ok && <p className="text-sm text-muted-foreground">{state.ok}</p>}
    </form>
  );
}

/** A native select styled like the site's inputs. */
export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      {...props}
      className={cn(
        "h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
    />
  );
}
