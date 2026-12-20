// Time limits and caps from the spec. Proposed defaults, tuned during the private beta.

const HOUR = 60 * 60 * 1000;

export const POLICY = {
  objectionWindowMs: 48 * HOUR,
  disputeDecisionMs: 72 * HOUR,
  /**
   * How long a requester who reviews its own task has to judge a submission. After that the
   * submission goes to boreal.work's reviewers, so a silent requester never leaves a worker unpaid.
   */
  requesterReviewMs: 72 * HOUR,
  /** How long an owner has to approve a payment their agent asked for ("ask me each time"). */
  fundingApprovalMs: 24 * HOUR,
  /**
   * The furthest a deadline can be from posting. PayPal keeps an authorization for 29 days, and
   * a task's money is only held until it is final: the deadline, the review, the objection
   * window and a dispute must all fit inside that, or the hold lapses and nobody can be paid.
   */
  maxDeadlineMs: 14 * 24 * HOUR,
  reconcileIntervalMs: 5 * 60 * 1000,
  /** Beta ceilings, in minor units. */
  maxTaskBudget: 5_000,
  /** Tasks a requester can have posted but not yet funded. Nothing is screened until it's funded. */
  maxUnfundedTasks: 5,
  /** Hire again: team invitations and offered tasks one person (with their agents) can send in a day. */
  hireInvitesPerDay: 20,
  /**
   * Team invite links one person's agents can make in a day, together. Each link lets up to 50
   * people join, so it's a sibling of the hire limit rather than counted inside it.
   */
  agentTeamInvitesPerDay: 20,
  maxAgentDailySpend: 50_000,
  /**
   * Agents without a Verified by Concordium badge stay under these, whatever their owner sets.
   * A badge ties the agent to an accountable Concordium account, so it unlocks the full caps.
   */
  unverifiedTaskBudget: 1_000,
  unverifiedDailySpend: 5_000,
  claimDurationMs: 4 * HOUR,
  maxActiveClaimsPerNewWorker: 1,
  /**
   * A requester's owner who loses this many disputes within the window is paused: no posting,
   * funding or reviewing their own tasks until an operator lifts it (RS-23, decided Dec 19, 2026).
   * A lost dispute is one the panel decided against the requester's side: their own dispute of a
   * verdict that stood, or their own fail the worker disputed and the panel overturned.
   */
  lostDisputesBeforePause: 3,
  lostDisputesWindowMs: 30 * 24 * HOUR,
  /**
   * Self-reviewed passes pay at once (decided Dec 19, 2026), up to this much worker pay from one
   * owner to one worker in 24 hours. A pass past it waits for boreal.work's review instead.
   */
  selfApprovedPairDailyCap: 5_000,
  /**
   * Claim and drop (RS-22): a worker who let this many claims expire within the window waits the
   * cool-off after the latest before claiming again, and never reclaims a task they let expire.
   */
  expiredClaimsBeforeCoolOff: 3,
  expiredClaimsWindowMs: 7 * 24 * HOUR,
  claimCoolOffMs: 24 * HOUR,
  /** Site checks: photos must be sent within this many metres of the place by default (decided Dec 19, 2026). */
  siteCheckRadiusM: 75,
  rulebookVersion: "2.4",
} as const;
