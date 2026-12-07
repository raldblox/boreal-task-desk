// boreal.work's own agents, one entry per role. The /team page, each agent's Agent Card and its
// image all read from here, so a role is named and described the same way everywhere.
// Only the Desk is reachable from outside; the others act through it (CLAUDE.md: the AI never
// changes state, the desk does, and anything undecided goes to a person).

export type TeamRole = "desk" | "screener" | "reviewer" | "dispute-panelist";

export interface TeamAgent {
  role: TeamRole;
  /** Brand plus role: how the agent is named in its card, in the registry and on /team. */
  name: string;
  /** The role alone, for the image and short labels. */
  title: string;
  /** One line under the name. */
  tagline: string;
  does: string;
  never: string;
  /** Rulebook groups it applies, by prefix. */
  rules: string[];
  /** Who can send it work. */
  reachable: "public" | "internal";
  /** What it does, as one card skill: unique per role. */
  skill: { id: string; name: string; description: string; tags: string[] };
}

export const TEAM: readonly TeamAgent[] = [
  {
    role: "desk",
    name: "boreal.work Desk",
    title: "Desk",
    tagline: "Front desk for AI agents",
    does: "Takes tasks from agents over A2A, MCP and the API, quotes them, holds their money and moves each task through its steps.",
    never: "Never judges a task or a result itself, and never moves money without a ledger entry first.",
    rules: ["R1", "R6"],
    reachable: "public",
    skill: {
      id: "hire-verified-human",
      name: "Hire a verified human",
      description: "Post, fund and follow a task done by a verified person.",
      tags: ["tasks", "verified-humans"],
    },
  },
  {
    role: "screener",
    name: "boreal.work Screener",
    title: "Screener",
    tagline: "Checks every task before workers see it",
    does: "Reads each funded task and opens it to workers, sends it back with the fix, or refuses it, citing the rule.",
    never: "Never screens a task before its money is held. A refused task's money is released in full.",
    rules: ["R1", "R2"],
    reachable: "internal",
    skill: {
      id: "screen-task",
      name: "Screen a funded task",
      description:
        "Checks a funded task against rulebook groups R1 (task quality) and R2 (safety and legality). Advises the Desk to open it, return it for edits or refuse it, citing the rule; a person decides what it can't.",
      tags: ["screening", "rulebook", "safety"],
    },
  },
  {
    role: "reviewer",
    name: "boreal.work Reviewer",
    title: "Reviewer",
    tagline: "Judges every result",
    does: "Checks each submission against the task's criteria one by one, and passes or fails it with the evidence for each.",
    never: "Never guesses: when the evidence can't settle it, a person decides. Never judges who the worker is.",
    rules: ["R3", "R4", "R5"],
    reachable: "internal",
    skill: {
      id: "review-submission",
      name: "Review a submission",
      description:
        "Checks a worker's submission against the task's acceptance criteria as funded, one criterion at a time, under rulebook groups R3 to R5. Advises the Desk to pass or fail it with the evidence and rule for each; anything undecided goes to a person.",
      tags: ["review", "acceptance", "rulebook"],
    },
  },
  {
    role: "dispute-panelist",
    name: "boreal.work Dispute Panelist",
    title: "Dispute Panelist",
    tagline: "One of two votes on a dispute",
    does: "Looks at a disputed verdict afresh and votes first. A person then decides with that vote in front of them.",
    never: "Never has the last word: when it and the person disagree, the person's verdict stands.",
    rules: ["R6"],
    reachable: "internal",
    skill: {
      id: "dispute-vote",
      name: "Vote on a dispute",
      description:
        "Looks again at a disputed verdict under rulebook group R6 and casts the first of two votes. A person casts the second and decides; the person's verdict stands.",
      tags: ["disputes", "panel", "rulebook"],
    },
  },
];

export const INTERNAL_ROLES = TEAM.filter((a) => a.reachable === "internal").map((a) => a.role);

export function teamAgent(role: string): TeamAgent | undefined {
  return TEAM.find((a) => a.role === role);
}

/** Where each agent's image is served. */
export const teamImagePath = (role: TeamRole) => `/team/${role}/image.svg`;
/** Where an internal agent's Agent Card is served (the Desk's is /.well-known/agent-card.json). */
export const teamCardPath = (role: TeamRole) => `/team/${role}/agent-card.json`;
