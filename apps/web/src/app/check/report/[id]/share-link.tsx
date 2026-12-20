"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

/** Copies the report's share link; anyone holding it can read this one report. */
export function ShareLink({ path }: { path: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).toString());
      setState("copied");
    } catch {
      setState("failed");
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="button" variant="outline" className="h-11" onClick={copy}>
        Copy share link
      </Button>
      <span className="text-sm text-muted-foreground" aria-live="polite">
        {state === "copied" ? "Copied. Anyone with the link can read this report." : state === "failed" ? "Couldn't copy. Select the address bar instead." : "Anyone with the link can read this report."}
      </span>
    </div>
  );
}
