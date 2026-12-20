import type { TaskStatus } from "@boreal/core";

// Where a task is on its way from payment to payout, and who moves it next. Pure, so both
// the timeline component and its tests use the same answers. The desk's transition() is the
// only thing that moves a task; this only describes it.

export const TIMELINE_STEPS = [
  { key: "paid", label: "Paid for" },
  { key: "checked", label: "Checked" },
  { key: "open", label: "Open" },
  { key: "claimed", label: "Claimed" },
  { key: "result", label: "Result sent" },
  { key: "reviewed", label: "Reviewed" },
  { key: "final", label: "Paid out" },
] as const;

export type TimelineStepKey = (typeof TIMELINE_STEPS)[number]["key"];
export type TimelineViewpoint = "worker" | "buyer";
export type TimelineReviewMode = "boreal" | "requester";
export type StepState = "done" | "current" | "upcoming" | "stopped";

interface Position {
  /** Index of the step the task is on. */
  at: number;
  /** The task ended here without reaching the end (refused, cancelled, expired, not paid). */
  stopped: boolean;
  /** Replaces the step's label while it is the current one. */
  label?: string;
}

const POSITION: Record<TaskStatus, Position> = {
  awaiting_funding: { at: 0, stopped: false },
  posted: { at: 1, stopped: false },
  refused: { at: 1, stopped: true, label: "Refused" },
  cancelled: { at: 2, stopped: true, label: "Cancelled" },
  open: { at: 2, stopped: false },
  expired: { at: 2, stopped: true, label: "Expired" },
  claimed: { at: 3, stopped: false },
  submitted: { at: 4, stopped: false },
  passed: { at: 5, stopped: false, label: "Passed" },
  failed: { at: 5, stopped: false, label: "Failed" },
  disputed: { at: 5, stopped: false, label: "Disputed" },
  final_pass: { at: 6, stopped: false, label: "Paid out" },
  final_fail: { at: 6, stopped: true, label: "Not paid" },
};

export interface TimelineStep {
  key: TimelineStepKey;
  label: string;
  state: StepState;
}

/** The seven steps with each one marked done, current, upcoming or stopped. A finished task has no current step. */
export function timelineSteps(status: TaskStatus): TimelineStep[] {
  const p = POSITION[status];
  const finished = status === "final_pass";
  return TIMELINE_STEPS.map((s, i) => {
    let state: StepState;
    if (finished) state = "done";
    else if (i < p.at) state = "done";
    else if (i === p.at) state = p.stopped ? "stopped" : "current";
    else state = "upcoming";
    return { key: s.key, label: i === p.at && p.label && !finished ? p.label : s.label, state };
  });
}

/**
 * One line on who acts next, without the "Next: " lead. Null when nothing more will happen
 * (paid, refused, cancelled, expired, not paid): say what happened instead (see `timelineEnd`).
 */
export function whoActsNext(status: TaskStatus, viewpoint: TimelineViewpoint, reviewMode: TimelineReviewMode = "boreal"): string | null {
  const buyer = viewpoint === "buyer";
  const reviewer = reviewMode === "requester" ? (buyer ? "you review it within 24 hours" : "the buyer reviews it within 24 hours") : "boreal.work's reviewer";
  switch (status) {
    case "awaiting_funding":
      return buyer ? "you pay to fund it" : "the buyer pays to fund it";
    case "posted":
      return "boreal.work checks it against the rules";
    case "open":
      return buyer ? "a worker claims it" : "a worker claims it, which could be you";
    case "claimed":
      return buyer ? "the worker sends the result" : "you send the result before the deadline";
    case "submitted":
      return reviewer;
    case "passed":
      return "boreal.work sends the payment";
    case "failed":
      return buyer ? "the worker can dispute it, or the task ends" : "you can dispute it, or the task ends";
    case "disputed":
      return "a panel of reviewers decides";
    default:
      return null;
  }
}

/** For a task that has stopped, one line on how it ended. Null while it is still moving. */
export function timelineEnd(status: TaskStatus, viewpoint: TimelineViewpoint): string | null {
  const buyer = viewpoint === "buyer";
  switch (status) {
    case "refused":
      return buyer ? "It broke a rule, so it was refused and your money was released in full." : "This task was refused and never opened.";
    case "cancelled":
      return buyer ? "You cancelled it. Money held for it went back." : "This task was cancelled.";
    case "expired":
      return buyer ? "No one finished it in time. Money held for it went back." : "This task ran out of time.";
    case "final_pass":
      return buyer ? "Done. The worker has been paid." : "Done. You've been paid.";
    case "final_fail":
      return buyer ? "Final. The result didn't pass, so the worker wasn't paid." : "Final. The result didn't pass, so it wasn't paid.";
    default:
      return null;
  }
}
