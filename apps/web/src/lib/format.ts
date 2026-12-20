import type { TaskStatus } from "@boreal/core";

/** An amount in dollars, always: the unit prices, limits and the ledger are kept in. */
export const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

// On a site that moves native CCD (concordium.boreal.work), amounts show in CCD first. The rate is
// settled per build in next.config.ts, so server and browser agree; elsewhere it's empty.
const CCD_PER_USD = Number(process.env.BOREAL_CCD_PER_USD_SHOWN) || 0;

/** This site shows amounts in CCD. */
export const SHOWS_CCD = CCD_PER_USD > 0;

const ccdNumber = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/** An amount in CCD at this site's rate: "21 CCD". Only meaningful where SHOWS_CCD. */
export const ccd = (cents: number) => `${ccdNumber.format((cents / 100) * CCD_PER_USD)} CCD`;

/** An amount as this site shows it: "21 CCD (≈ $2.10)" where it moves CCD, "$2.10" elsewhere. */
export const money = (cents: number) => (SHOWS_CCD ? `${ccd(cents)} (≈ ${usd(cents)})` : usd(cents));

/** For tight spots: the amount on its own ("21 CCD" or "$2.10") and the dollars beside it, if any. */
export const moneyParts = (cents: number): { main: string; aside: string | null } =>
  SHOWS_CCD ? { main: ccd(cents), aside: `≈ ${usd(cents)}` } : { main: usd(cents), aside: null };

const dateTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  dateStyle: "medium",
  timeStyle: "short",
});

/**
 * A date in words, in UTC, for text the server writes (messages, emails, attributes). On a page,
 * use `<When date={…} />` instead: it shows the viewer's own time zone.
 */
export const when = (date: Date | string) => `${dateTime.format(new Date(date))} UTC`;

const ATTRIBUTES: Record<string, string> = {
  age_over_18: "18 or older",
  residency: "Resident",
  unique_person: "Unique person",
};

export function attributeLabel({ attribute, value }: { attribute: string; value?: string }): string {
  const label = ATTRIBUTES[attribute] ?? attribute;
  return attribute === "residency" && value ? `${label} of ${value}` : label;
}

/** Each status as the worker experiences it. */
export const WORKER_STATUS: Record<TaskStatus, { label: string; tone: "default" | "secondary" | "destructive" | "outline" }> = {
  posted: { label: "Being checked", tone: "outline" },
  refused: { label: "Refused", tone: "destructive" },
  awaiting_funding: { label: "Awaiting funding", tone: "outline" },
  cancelled: { label: "Cancelled", tone: "outline" },
  open: { label: "Open", tone: "default" },
  expired: { label: "Expired", tone: "outline" },
  claimed: { label: "Claimed by you", tone: "secondary" },
  submitted: { label: "Under review", tone: "secondary" },
  passed: { label: "Passed, paying soon", tone: "default" },
  failed: { label: "Failed", tone: "destructive" },
  disputed: { label: "Disputed", tone: "secondary" },
  final_pass: { label: "Paid", tone: "default" },
  final_fail: { label: "Not paid", tone: "destructive" },
};

/** Each status as the person who posted the task sees it. */
export function posterStatus(task: { status: TaskStatus; reviewMode: "boreal" | "requester" }): {
  label: string;
  tone: "default" | "secondary" | "destructive" | "outline";
} {
  switch (task.status) {
    case "posted":
      return { label: "Paid, being screened", tone: "outline" };
    case "refused":
      return { label: "Refused by screening", tone: "destructive" };
    case "awaiting_funding":
      return { label: "Ready to pay", tone: "default" };
    case "cancelled":
      return { label: "Cancelled", tone: "outline" };
    case "open":
      return { label: "Open to workers", tone: "secondary" };
    case "expired":
      return { label: "Expired, money released", tone: "outline" };
    case "claimed":
      return { label: "A worker is on it", tone: "secondary" };
    case "submitted":
      return task.reviewMode === "requester" ? { label: "Ready for your review", tone: "default" } : { label: "Being reviewed", tone: "secondary" };
    case "passed":
      return { label: "Passed", tone: "default" };
    case "failed":
      return { label: "Failed", tone: "destructive" };
    case "disputed":
      return { label: "Disputed", tone: "secondary" };
    case "final_pass":
      return { label: "Done, worker paid", tone: "outline" };
    case "final_fail":
      return { label: "Failed, final", tone: "outline" };
  }
}

/** A worker's pseudonym, short enough to show: the first and last four of its hash. */
export function workerHandle(pseudonym: string): string {
  const hash = /^(ccdid|pp|cw|zkp):[0-9a-f]{16,}$/.test(pseudonym) ? pseudonym.slice(pseudonym.indexOf(":") + 1) : null;
  return hash ? `${hash.slice(0, 4)}…${hash.slice(-4)}` : pseudonym;
}
