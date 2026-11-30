"use client";

import { CircleAlert, CircleCheck, CircleX } from "lucide-react";
import { useEffect, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

// The verifier's form: sends what was pasted to POST /api/v1/verify and shows each check.

type Reading = { txHash: string; status: string; matches: boolean; anchoredHash: string | null; sender: string | null; at: string | null; explorer: string };
type Result = {
  taskId: string | null;
  offline: { ok: boolean; computedSha256: string; sealEventHash: string | null; problems: string[] };
  anchor: { state: "checked"; anchorAccount: string | null; fromBoreal: boolean; reading: Reading } | { state: "not_sealed" | "not_anchored_yet" | "anchors_off" | "error"; detail: string };
  matchesServed: boolean | null;
  verdict: "verified" | "intact_unanchored" | "failed";
};

const HEADLINE = {
  verified: { icon: CircleCheck, tone: "text-primary", title: "Verified", text: "The record recomputes to its hash, and that hash is anchored on Concordium by boreal.work's anchor account." },
  intact_unanchored: { icon: CircleAlert, tone: "text-amber-600 dark:text-amber-400", title: "Intact, not anchored yet", text: "The record recomputes to its hash; its anchor on Concordium couldn't be confirmed yet." },
  failed: { icon: CircleX, tone: "text-destructive", title: "Doesn't check out", text: "Something in the record or its anchor doesn't match. See below." },
} as const;

function Check({ ok, children }: { ok: boolean | null; children: React.ReactNode }) {
  const Icon = ok === null ? CircleAlert : ok ? CircleCheck : CircleX;
  return (
    <li className="flex items-start gap-2 py-2">
      <Icon className={`mt-0.5 size-4 shrink-0 ${ok === null ? "text-muted-foreground" : ok ? "text-primary" : "text-destructive"}`} aria-hidden />
      <span className="min-w-0 break-words">{children}</span>
    </li>
  );
}

export function VerifyForm({ initial }: { initial: string }) {
  const [input, setInput] = useState(initial);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function run(value: string) {
    setPending(true);
    setError(null);
    setResult(null);
    try {
      const text = value.trim();
      const body = text.startsWith("{") ? { record: JSON.parse(text) } : { taskId: text };
      const res = await fetch("/api/v1/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json();
      if (!res.ok) setError(json.message ?? "That didn't work.");
      else setResult(json);
    } catch {
      setError("That isn't a task ID or a record's JSON.");
    } finally {
      setPending(false);
    }
  }

  useEffect(() => {
    // A link that names a task checks it at once.
    if (initial) void run(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const head = result ? HEADLINE[result.verdict] : null;
  const anchor = result?.anchor;
  return (
    <div className="flex flex-col gap-5">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run(input);
        }}
      >
        <Label htmlFor="record">A task ID, a record link, or a record&apos;s JSON</Label>
        <Textarea id="record" value={input} onChange={(e) => setInput(e.target.value)} rows={6} className="font-mono text-xs" placeholder="3f2c9a10-… or the record's JSON" />
        <Button type="submit" disabled={pending || !input.trim()} className="w-fit">
          {pending ? "Checking on Concordium…" : "Verify"}
        </Button>
      </form>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {result && head && anchor && (
        <div className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
          <Alert>
            <head.icon className={head.tone} />
            <AlertTitle>{head.title}</AlertTitle>
            <AlertDescription>{head.text}</AlertDescription>
          </Alert>
          <ul className="divide-y text-sm">
            <Check ok={!result.offline.problems.some((p) => p.includes("hashes to"))}>
              Record hash recomputed here: <span className="font-mono text-xs">{result.offline.computedSha256}</span>
            </Check>
            <Check ok={!result.offline.problems.some((p) => p.includes("trail"))}>Each trail event follows the one before it</Check>
            <Check ok={result.offline.sealEventHash === null ? null : !result.offline.problems.some((p) => p.includes("seal"))}>
              {result.offline.sealEventHash ? (
                <>
                  Seal event recomputed: <span className="font-mono text-xs">{result.offline.sealEventHash}</span>
                </>
              ) : (
                "Not sealed yet"
              )}
            </Check>
            {anchor.state === "checked" ? (
              <>
                <Check ok={anchor.reading.status === "finalized" && anchor.reading.matches}>
                  {anchor.reading.status === "finalized" ? (
                    <>
                      Anchor transaction final on Concordium{anchor.reading.at ? ` at ${anchor.reading.at}` : ""}, registering{" "}
                      <span className="font-mono text-xs">{anchor.reading.anchoredHash ?? "something that isn't a boreal.work anchor"}</span>.{" "}
                    </>
                  ) : anchor.reading.status === "pending" ? (
                    "The anchor transaction is on Concordium but not final yet. "
                  ) : (
                    "Concordium has no such transaction. "
                  )}
                  <a className="text-primary underline-offset-4 hover:underline" href={anchor.reading.explorer} target="_blank" rel="noreferrer">
                    View on CCDExplorer
                  </a>
                </Check>
                <Check ok={anchor.fromBoreal}>
                  Sent by <span className="font-mono text-xs">{anchor.reading.sender ?? "unknown"}</span>
                  {anchor.fromBoreal ? ", boreal.work's anchor account" : `, not boreal.work's anchor account (${anchor.anchorAccount ?? "not configured"})`}
                </Check>
              </>
            ) : (
              <Check ok={null}>{anchor.detail}</Check>
            )}
            {result.matchesServed !== null && (
              <Check ok={result.matchesServed}>
                {result.matchesServed ? "Matches the record boreal.work holds for this task" : "Differs from the record boreal.work holds for this task"}
              </Check>
            )}
            {result.offline.problems.map((p) => (
              <Check key={p} ok={false}>
                {p}
              </Check>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
