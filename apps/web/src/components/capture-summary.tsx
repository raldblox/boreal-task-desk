import type { CaptureFinding, CaptureRecord } from "@boreal/core";
import { MapPin, ShieldAlert, ShieldCheck } from "lucide-react";

import { When } from "@/components/when";

/**
 * What boreal.work recorded about how a result's files arrived: the challenge word, the time each
 * file reached the server, its SHA-256, and how far from the task's place the phone was. Shown to
 * the worker and the requester alike, so both see the record the reviewer saw.
 */
export function CaptureSummary({ capture, claimedAt }: { capture: { records: CaptureRecord[]; finding: CaptureFinding } | null; claimedAt: Date | null }) {
  if (!capture) return null;
  const { records, finding } = capture;
  const ok = finding.concerns.length === 0;
  const Icon = ok ? ShieldCheck : ShieldAlert;
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-background/60 p-4 text-sm">
      <p className="flex items-center gap-2 font-medium">
        <Icon className={ok ? "size-4 text-primary" : "size-4 text-destructive"} aria-hidden />
        {ok ? "Capture checks out" : "A person checks this capture before any verdict"}
      </p>
      <ul className="flex flex-col gap-1.5 text-muted-foreground">
        {finding.challengeWord && (
          <li>
            Challenge word issued at the claim: <span className="font-mono text-foreground">{finding.challengeWord}</span>
          </li>
        )}
        {finding.place && (
          <li className="flex items-start gap-1.5">
            <MapPin className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
            <span>
              {finding.distanceM === null
                ? `No usable location came with the photos (the place is ${finding.place.label}).`
                : `Sent ${finding.distanceM} m from ${finding.place.label}, ${finding.inArea ? "inside" : "outside"} its ${finding.place.radiusM} m radius.`}
            </span>
          </li>
        )}
        {records.map((r, i) => (
          <li key={r.path} className="break-all">
            File {i + 1}: received <When date={new Date(r.receivedAt)} />
            {claimedAt ? `, ${Math.max(0, Math.round((new Date(r.receivedAt).getTime() - claimedAt.getTime()) / 60_000))} min after the claim` : ""} · SHA-256{" "}
            <span className="font-mono text-xs">{r.sha256.slice(0, 16)}…</span>
          </li>
        ))}
        {finding.concerns.map((c) => (
          <li key={c} className="text-destructive">
            {c.charAt(0).toUpperCase() + c.slice(1)}.
          </li>
        ))}
      </ul>
    </div>
  );
}
