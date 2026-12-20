import { describe, expect, it } from "vitest";

import { type Actor, type TaskEvent, type TaskSnapshot, transition, TransitionError } from "./task";

const at = (status: TaskSnapshot["status"], disputeUsed = false): TaskSnapshot => ({
  status,
  disputeUsed,
});

function run(start: TaskSnapshot, steps: [TaskEvent, Actor][]): TaskSnapshot {
  return steps.reduce((task, [event, actor]) => transition(task, event, actor), start);
}

describe("transition", () => {
  it("walks the happy path to a final pass", () => {
    const end = run(at("awaiting_funding"), [
      [{ type: "fund" }, "requester"],
      [{ type: "screen_ok" }, "reviewer"],
      [{ type: "claim", workerId: "w1" }, "worker"],
      [{ type: "submit" }, "worker"],
      [{ type: "verdict_pass", ruleIds: ["R4.2"] }, "reviewer"],
      [{ type: "window_closed" }, "system"],
    ]);
    expect(end.status).toBe("final_pass");
  });

  it("finalises a fail when the window closes without a dispute", () => {
    expect(transition(at("failed"), { type: "window_closed" }, "system").status).toBe("final_fail");
  });

  it("never lets the requester overrule a pass", () => {
    expect(() =>
      transition(at("passed"), { type: "verdict_fail", ruleIds: [] }, "requester"),
    ).toThrow(TransitionError);
  });

  it("lets the requester accept a pass early", () => {
    expect(transition(at("passed"), { type: "accept_early" }, "requester").status).toBe(
      "final_pass",
    );
  });

  it("allows one dispute per task", () => {
    const disputed = transition(
      at("failed"),
      { type: "dispute", by: "worker", reason: "photo shows the item" },
      "worker",
    );
    expect(disputed).toEqual({ status: "disputed", disputeUsed: true });
    expect(() =>
      transition(
        at("passed", true),
        { type: "dispute", by: "requester", reason: "second try" },
        "requester",
      ),
    ).toThrow(/one dispute has already been used/);
  });

  it("rejects a dispute filed on behalf of the other side", () => {
    expect(() =>
      transition(at("failed"), { type: "dispute", by: "worker", reason: "not mine" }, "requester"),
    ).toThrow(/cannot dispute as worker/);
  });

  it("lets the requester withdraw a task before it is funded", () => {
    expect(transition(at("posted"), { type: "cancel" }, "requester").status).toBe("cancelled");
    // Once claimed it can still be cancelled (the worker then gets the $0.50 processing fee), but never once a result is in.
    expect(transition(at("claimed"), { type: "cancel" }, "requester").status).toBe("cancelled");
    expect(() => transition(at("submitted"), { type: "cancel" }, "requester")).toThrow(TransitionError);
  });

  it("reopens a task when a claim expires", () => {
    expect(transition(at("claimed"), { type: "claim_expired" }, "system").status).toBe("open");
  });

  it("closes an offered task when its worker declines it or their claim lapses", () => {
    for (const from of ["awaiting_funding", "posted", "open", "claimed"] as const) {
      expect(transition(at(from), { type: "decline_offer" }, "worker").status).toBe("cancelled");
    }
    expect(() => transition(at("open"), { type: "decline_offer" }, "requester")).toThrow(/cannot decline_offer/);
    expect(() => transition(at("submitted"), { type: "decline_offer" }, "worker")).toThrow(TransitionError);
    expect(transition(at("claimed"), { type: "offer_lapsed" }, "system").status).toBe("cancelled");
    expect(() => transition(at("claimed"), { type: "offer_lapsed" }, "worker")).toThrow(TransitionError);
    expect(transition(at("open"), { type: "offer_unanswered" }, "system").status).toBe("cancelled");
    expect(() => transition(at("claimed"), { type: "offer_unanswered" }, "system")).toThrow(TransitionError);
  });

  it("refuses moves out of terminal states", () => {
    expect(() => transition(at("final_pass"), { type: "claim", workerId: "w1" }, "worker")).toThrow(
      /not allowed from final_pass/,
    );
  });
});

describe("fund before screening", () => {
  it("screens nothing until it's funded", () => {
    expect(() => transition({ status: "awaiting_funding", disputeUsed: false }, { type: "screen_ok" }, "reviewer")).toThrow(/not allowed from awaiting_funding/);
    expect(transition({ status: "awaiting_funding", disputeUsed: false }, { type: "fund" }, "requester").status).toBe("posted");
  });

  it("opens a funded task on a clean screening and refuses it otherwise", () => {
    expect(transition({ status: "posted", disputeUsed: false }, { type: "screen_ok" }, "reviewer").status).toBe("open");
    expect(transition({ status: "posted", disputeUsed: false }, { type: "screen_refused", ruleIds: ["R2.2"] }, "reviewer").status).toBe("refused");
  });

  it("lets a funded task in screening be cancelled or expire", () => {
    expect(transition({ status: "posted", disputeUsed: false }, { type: "cancel" }, "requester").status).toBe("cancelled");
    expect(transition({ status: "posted", disputeUsed: false }, { type: "deadline_passed" }, "system").status).toBe("expired");
  });
});

describe("team assignment", () => {
  it("assigns only a screened, open task, and never as a worker or reviewer", () => {
    expect(transition(at("open"), { type: "assign", workerId: "w" }, "system").status).toBe("claimed");
    expect(transition(at("open"), { type: "assign", workerId: "w" }, "requester").status).toBe("claimed");
    expect(() => transition(at("posted"), { type: "assign", workerId: "w" }, "system")).toThrow(TransitionError);
    expect(() => transition(at("open"), { type: "assign", workerId: "w" }, "worker")).toThrow(TransitionError);
    expect(() => transition(at("open"), { type: "assign", workerId: "w" }, "reviewer")).toThrow(TransitionError);
  });

  it("lets the requester take back assigned work only before the result is in", () => {
    expect(transition(at("claimed"), { type: "unassign" }, "requester").status).toBe("open");
    expect(() => transition(at("submitted"), { type: "unassign" }, "requester")).toThrow(TransitionError);
    expect(() => transition(at("claimed"), { type: "unassign" }, "worker")).toThrow(TransitionError);
  });
});
