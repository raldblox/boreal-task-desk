import type { TrackRecord } from "@boreal/desk";

const PROOF: Record<NonNullable<TrackRecord["proof"]>, string> = {
  concordium_id: "Concordium ID",
  passport: "their passport (ZKPassport)",
  paypal: "a PayPal-verified account",
  concordium_account: "a Concordium account",
  tester: "a tester invite",
};

/** The worker's record beside their result: counts only, never who they are or what else they did. */
export function TrackRecordLine({ record }: { record: TrackRecord | null }) {
  if (!record) return null;
  const done = record.passed + record.failed;
  return (
    <div className="flex flex-col gap-1 rounded-xl border bg-background/60 p-4 text-sm">
      <p className="font-medium">This worker&apos;s record</p>
      <p className="text-muted-foreground">
        {done === 0 ? "This is their first result here." : `${record.passed} passed and ${record.failed} failed of ${done} final results`}
        {record.lapsed > 0 ? `; ${record.lapsed} claim${record.lapsed === 1 ? "" : "s"} handed back or lapsed` : ""}
        {record.overturnedAgainst > 0 ? `; ${record.overturnedAgainst} pass${record.overturnedAgainst === 1 ? "" : "es"} reversed on dispute` : ""}.
        {record.proof ? ` Verified with ${PROOF[record.proof]}` : ""}
        {record.verifiedSince ? ` since ${record.verifiedSince.toLocaleDateString("en-PH", { month: "short", year: "numeric" })}.` : ""}
      </p>
    </div>
  );
}
