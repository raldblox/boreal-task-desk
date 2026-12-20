import { type CaptureFinding, type CaptureRecord, TASK_KINDS, TASK_STATUSES, type TaskPlace } from "@boreal/core";
import {
  bigserial,
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const taskStatus = pgEnum("task_status", TASK_STATUSES);
export const ownerKind = pgEnum("owner_kind", ["individual", "business"]);
export const agentStatus = pgEnum("agent_status", ["active", "frozen"]);
export const resultFormat = pgEnum("result_format", ["text", "photo", "file"]);
export const taskKind = pgEnum("task_kind", TASK_KINDS);
export const ledgerAccount = pgEnum("ledger_account", [
  "requester",
  "escrow",
  "operating",
  "worker",
  "reviewer",
]);
export const ledgerStatus = pgEnum("ledger_status", ["pending", "settled", "failed"]);
export const outboxKind = pgEnum("outbox_kind", [
  "anchor",
  "payout",
  "refund",
  "webhook",
  // Holds (PayPal authorizations): take some or all of the money, or give it all back.
  "capture",
  "release",
  // A payment provider's report on a transfer (a PayPal webhook), applied to the ledger.
  "reconcile",
  // Job alerts: a task opened to workers fans out to one `push` per matching subscription.
  "job_alert",
  "push",
  // A transactional email (a verdict, pay sent) through Resend; skipped when no key is set.
  "email",
  // One message to the operator (Telegram): a failed payout, a dispute, a pause, a warning flag.
  "operator_alert",
]);
export const reviewMode = pgEnum("review_mode", ["boreal", "requester"]);
export const paymentRail = pgEnum("payment_rail", ["concordium", "paypal", "near", "evm"]);
export const marketJobState = pgEnum("market_job_state", ["posted", "started", "delivered", "closed"]);
/**
 * Who a requester is: an AI agent acting for its owner, a person posting on the website
 * themselves (their own requester, made on their first post), or a NEAR Agent Market buyer.
 */
export const agentKind = pgEnum("agent_kind", ["agent", "personal", "market"]);
/** Who may do a task: verified people only (the default), or AI agents too. */
export const fulfillers = pgEnum("fulfillers", ["people", "people_or_agents"]);
/** A worker is a person (proves who they are) or an AI agent (proves a NEAR account). */
export const workerKind = pgEnum("worker_kind", ["person", "agent"]);
/** Chains a worker can set up a self-held payout account on through boreal. */
export const walletChain = pgEnum("wallet_chain", ["near", "concordium"]);
/**
 * How an agent may use the payment method its owner saved. `ask`: the owner approves each
 * payment (or batch) before any money is held. `auto`: the agent pays on its own, within its limits.
 */
export const spendingMode = pgEnum("spending_mode", ["ask", "auto"]);
export const fundingApprovalStatus = pgEnum("funding_approval_status", ["pending", "approved", "declined", "used"]);
export const agentLinkStatus = pgEnum("agent_link_status", ["pending", "approved", "denied", "collected"]);
/** A person's place in a team: its owner (who made it), a manager, or a member. */
export const teamRole = pgEnum("team_role", ["owner", "manager", "member"]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

/** The person or company accountable for a requester agent. */
export const owners = pgTable("owners", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: ownerKind("kind").notNull(),
  /** Concordium ID pseudonym for individuals, LEI for businesses. */
  verifiedRef: text("verified_ref").notNull().unique(),
  /**
   * The company's Legal Entity Identifier (ISO 17442), when the owner posts for a business. Format
   * and check digits are checked; it is shown on the owner's accountability records, never on-chain.
   */
  lei: text("lei"),
  /**
   * Set when this owner lost `POLICY.lostDisputesBeforePause` disputes within the window: they can't
   * post or review their own tasks until an operator lifts it. Open tasks and held money are untouched.
   */
  disputePausedAt: timestamp("dispute_paused_at", { withTimezone: true }),
  ...timestamps,
});

export const agents = pgTable("agents", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => owners.id),
  registryId: text("registry_id").notNull().unique(),
  name: text("name").notNull(),
  status: agentStatus("status").notNull().default("active"),
  maxTaskBudget: integer("max_task_budget").notNull(),
  maxDailySpend: integer("max_daily_spend").notNull(),
  /** SHA-256 of the agent's API key secret; the key itself is shown once and never stored. */
  apiKeyHash: text("api_key_hash"),
  /** Concordium account that refunds go to. */
  refundAddress: text("refund_address"),
  /** The agent's own NEAR account, which it pays tasks from and its owner funds. */
  nearAccount: text("near_account"),
  /** Allowlisted for test runs: its tasks use test money and only test workers see them. */
  testMode: boolean("test_mode").notNull().default(false),
  /** Set once the owner proved they control the agent's Agent Registry entry (registryId is then its badge). */
  badgeVerifiedAt: timestamp("badge_verified_at", { withTimezone: true }),
  /** The registry network the badge lives on: testnet or mainnet. */
  badgeNetwork: text("badge_network"),
  /** The Concordium account that owns the registry entry, as proven by the owner's signature. */
  ownerAccount: text("owner_account"),
  /** When the monitor last asked the Agent Registry about the badge (`badge_checks` has every answer). */
  badgeCheckedAt: timestamp("badge_checked_at", { withTimezone: true }),
  /**
   * Set when a re-check found the badge revoked, moved to another owner or no longer matching its
   * card: the agent can't post or fund until it checks out again or its owner removes the badge.
   */
  badgeLapsedAt: timestamp("badge_lapsed_at", { withTimezone: true }),
  badgeLapseReason: text("badge_lapse_reason"),
  /**
   * A payment method the owner saved for this agent (a PayPal vault id), so later tasks are
   * funded without an approval page. Only boreal's own spending limits gate it.
   */
  paymentVaultId: text("payment_vault_id"),
  /** Whether the saved payment method is charged only after the owner approves each payment. */
  spendingMode: spendingMode("spending_mode").notNull().default("auto"),
  /** Set while the owner has paused the agent: it can read, but not post, fund, accept or review. */
  pausedAt: timestamp("paused_at", { withTimezone: true }),
  /** The owner let it hand out member invite links to their teams (off until they switch it on). */
  mayInvite: boolean("may_invite").notNull().default(false),
  /**
   * `personal` is a person's own requester: made the first time they post on the website, owned
   * by them, named after their pseudonym. It never gets a key and isn't listed among their agents.
   */
  kind: agentKind("kind").notNull().default("agent"),
  ...timestamps,
});

/**
 * An agent asking to be linked to an owner. The agent holds a secret poll token; the owner
 * approves the short code on boreal.work, and the agent collects its key once.
 */
export const agentLinks = pgTable(
  "agent_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** What the owner types or opens, like K7QM-2XPA. */
    code: text("code").notNull().unique(),
    /** SHA-256 of the agent's poll token. */
    pollTokenHash: text("poll_token_hash").notNull().unique(),
    agentName: text("agent_name").notNull(),
    agentDescription: text("agent_description"),
    /** The NEAR account the agent says it pays from, shown to its owner to fund. */
    nearAccount: text("near_account"),
    /** The Agent Registry badge the agent says is its own; its owner still proves it by signing. */
    registryBadge: text("registry_badge"),
    /**
     * The Agent Card boreal.work hosts for this agent at /agents/card/<link id>, when its owner registers
     * it in the Agent Registry while approving. Written once: its SHA-256 is pinned on-chain.
     */
    registryCard: text("registry_card"),
    status: agentLinkStatus("status").notNull().default("pending"),
    ownerId: uuid("owner_id").references(() => owners.id),
    agentId: uuid("agent_id").references(() => agents.id),
    /** SHA-256 of the requester's IP, for rate limiting; never the IP itself. */
    clientHash: text("client_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("agent_links_client_idx").on(t.clientHash, t.createdAt)],
);

/** What Log in with PayPal shares about an account, beyond its email and verified status. */
export interface PayPalProfile {
  name?: string;
  givenName?: string;
  familyName?: string;
  phone?: string;
  address?: { street?: string; city?: string; region?: string; postalCode?: string; country?: string };
  /** PayPal's age bracket, like "18-24". */
  ageRange?: string;
  /** PERSONAL, PREMIER or BUSINESS. */
  accountType?: string;
}

/**
 * Workers are known only by a pseudonym and the attributes they proved. A worker signs in with
 * PayPal and/or Concordium ID; each identity is a keyed hash, and each belongs to one worker.
 */
export const workers = pgTable("workers", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** The worker's ID: the hash of whichever identity they first signed in with. Never changes. */
  pseudonym: text("pseudonym").notNull().unique(),
  /** Proven by Concordium ID (age, residency, …); empty until the worker adds Concordium ID. */
  provenAttributes: jsonb("proven_attributes").$type<Record<string, string>>().notNull(),
  /** Concordium ID identity (`ccdid:<hmac>`): set means the Verified by Concordium badge. */
  concordiumRef: text("concordium_ref").unique(),
  /** PayPal identity: `pp:<hmac>` of the PayPal payer_id, which is never stored itself. */
  paypalRef: text("paypal_ref").unique(),
  /** PayPal's `verified_account` claim, from the worker's latest Log in with PayPal. */
  paypalVerified: boolean("paypal_verified").notNull().default(false),
  /**
   * What PayPal shares about the account at Log in with PayPal, when the site asks for it
   * (`PAYPAL_LOGIN_PROFILE=on`): name, address, phone, age range, account type. Never the date of
   * birth. Not proven attributes: tasks never gate on it. Never on-chain; deleted when the account closes.
   */
  paypalProfile: jsonb("paypal_profile").$type<PayPalProfile>(),
  /**
   * `cw:` plus a keyed hash of the Concordium wallet account that answered the worker's
   * latest identity proof. Signing a message with that account signs them in again without a
   * new proof (and its on-chain anchor). Never the account address itself.
   */
  concordiumWalletRef: text("concordium_wallet_ref").unique(),
  /**
   * `ccdp:` plus a keyed hash of the person's name and date of birth from their Concordium ID
   * proof: one person, one account, whichever document or identity provider they prove with.
   * The name and date themselves are never stored.
   */
  personRef: text("person_ref").unique(),
  maxActiveClaims: integer("max_active_claims").notNull().default(1),
  /** Concordium account that payouts go to. */
  payoutAddress: text("payout_address"),
  /** PayPal email for payouts on the PayPal rail; never on-chain, never shown to agents. */
  paypalEmail: text("paypal_email"),
  /** NEAR account that payouts go to on the NEAR rail. */
  nearAccount: text("near_account"),
  /** EVM address (0x…, checksummed) that payouts go to on the EVM rail. */
  evmAddress: text("evm_address"),
  kind: workerKind("kind").notNull().default("person"),
  /** Agent workers only: hash of their `bw_` API key's secret. */
  apiKeyHash: text("api_key_hash"),
  /** Agent workers only: when the key was last issued; an older sign-in signature can't issue another. */
  apiKeyIssuedAt: timestamp("api_key_issued_at", { withTimezone: true }),
  /** Signed in with a test invite; sees and claims only test tasks. */
  testMode: boolean("test_mode").notNull().default(false),
  /**
   * Set when the person closed their account: every identity, email and payout address is gone,
   * and the pseudonym became `closed:<id>`, so signing in again starts a new, empty account.
   */
  /**
   * Kinds of notification about their own work this worker turned off (`verdict`, `dispute`,
   * `paid`, `assigned`, `hire`), for every browser they have alerts in. Empty: all on.
   */
  pushMuted: jsonb("push_muted").$type<string[]>().notNull().default([]),
  closedAt: timestamp("closed_at", { withTimezone: true }),
  /**
   * The worker chose to show a public profile at `/workers/<profileHandle>`: counts and records of
   * their passed public tasks, nothing personal. Off by default.
   */
  publicProfile: boolean("public_profile").notNull().default(false),
  /** Short handle for the profile, derived from the pseudonym (never the pseudonym itself). Cleared when the account closes. */
  profileHandle: text("profile_handle").unique(),
  /** Whether posters they worked for (or who found their profile) may invite them back: to a team, or with a task offered to them. */
  hireInvites: boolean("hire_invites").notNull().default(true),
  ...timestamps,
});

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    agentId: uuid("agent_id")
      .notNull()
      .references(() => agents.id),
    status: taskStatus("status").notNull().default("awaiting_funding"),
    description: text("description").notNull(),
    /** Optional: what the task is for, in the poster's words, so the worker knows who it helps. Screened with the task; never judged. */
    purpose: text("purpose"),
    acceptanceCriteria: jsonb("acceptance_criteria").$type<string[]>().notNull(),
    requiredAttributes: jsonb("required_attributes")
      .$type<{ attribute: string; value?: string }[]>()
      .notNull(),
    resultFormat: resultFormat("result_format").notNull(),
    budget: integer("budget").notNull(),
    platformFee: integer("platform_fee").notNull(),
    reviewFee: integer("review_fee").notNull(),
    /**
     * The $0.50 processing fee the buyer pays on top of the price (0 on tasks posted before it).
     * Refunded if nobody ever claimed the task, paid to the worker if the buyer cancels their
     * claim, otherwise kept by boreal.work.
     */
    processingFee: integer("processing_fee").notNull().default(0),
    /** In person: the worker must send a short video (up to 15 s) with the photos. Always on for site checks. */
    videoRequired: boolean("video_required").notNull().default(false),
    rulebookVersion: text("rulebook_version").notNull(),
    deadline: timestamp("deadline", { withTimezone: true }).notNull(),
    fundedAt: timestamp("funded_at", { withTimezone: true }),
    fundingTxHash: text("funding_tx_hash"),
    /** On rails that hold funds (a PayPal authorization id): captured or released once the task is final. */
    fundingHold: text("funding_hold"),
    /**
     * On rails that settle at once (NEAR, Concordium): the account the funding came from, which
     * a refund goes back to. Null on PayPal, where the hold itself is released.
     */
    fundingPayer: text("funding_payer"),
    /** The rail the task was funded on; its payouts and refunds settle on the same rail. Null for test money. */
    paymentRail: paymentRail("payment_rail"),
    /** What the funding was paid in (CCD, a token id, USD, USDC), as the rail reported it. Null for test money. */
    fundingAsset: text("funding_asset"),
    /**
     * Token units per minor unit at funding (microCCD per cent at the CCD rate), as a decimal
     * string. Payouts and refunds use it, so a later rate change never pays out more or less
     * than was held. Null on rails with a fixed scale (PayPal) and for older tasks.
     */
    fundingUnitsPerMinor: text("funding_units_per_minor"),
    claimedBy: uuid("claimed_by").references(() => workers.id),
    claimExpiresAt: timestamp("claim_expires_at", { withTimezone: true }),
    /** When the current claim began: photos are checked against it (R4.3). */
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    /** Issued at each claim; a photo result shows it (R4.3). */
    challengeWord: text("challenge_word"),
    /**
     * In person (somewhere a worker goes) or remote (from a screen, anywhere). A remote task has
     * no place and a text or file result; see `isRemoteTask` in @boreal/core.
     */
    kind: taskKind("kind").notNull().default("in_person"),
    /** Where an in-person task is done; photos are checked against it. Null when it has no single place, and always for a remote task. */
    place: jsonb("place").$type<TaskPlace>(),
    /** Tasks posted together as independent checks of one thing: no worker may take two of them. */
    groupId: uuid("group_id"),
    /** Reviewer whose verdict stands; paid the review fee once the task is final. */
    reviewerRef: text("reviewer_ref"),
    verdictAt: timestamp("verdict_at", { withTimezone: true }),
    disputeUsed: boolean("dispute_used").notNull().default(false),
    /** Test task: test money, test workers only, never paid out on-chain. */
    test: boolean("test").notNull().default(false),
    /** Who judges the result: boreal's reviewer, or the requester itself (worker can still dispute). */
    reviewMode: reviewMode("review_mode").notNull().default("boreal"),
    fulfillers: fulfillers("fulfillers").notNull().default("people"),
    /** Set when the AI reviewer can't decide; a human reviewer takes it from there. */
    needsHuman: boolean("needs_human").notNull().default(false),
    humanReason: text("human_reason"),
    /** Failed AI attempts for the current step, and when to try again. */
    aiAttempts: integer("ai_attempts").notNull().default(0),
    aiRetryAt: timestamp("ai_retry_at", { withTimezone: true }),
    /** A team's private task: only its members see or claim it. Null for tasks open to everyone. */
    teamId: uuid("team_id").references(() => teams.id),
    /** The team project it's filed under, if any. */
    projectId: uuid("project_id").references(() => teamProjects.id),
    /**
     * The team member it's assigned to. Once screened it goes straight to them (no open claim);
     * cleared if they hand it back or a manager takes it off them.
     */
    assigneeId: uuid("assignee_id").references(() => workers.id),
    /**
     * Hire again: a private task offered to one worker. Only they see it once it's screened; they
     * accept it (a claim) or decline it, and a decline or a lapsed claim releases the money in full.
     */
    offeredTo: uuid("offered_to").references(() => workers.id),
    /** An offered task's answer window: set when it opens to its worker; unaccepted by then, it closes and the money is released. */
    offerAnswerBy: timestamp("offer_answer_by", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("tasks_status_idx").on(t.status),
    index("tasks_agent_idx").on(t.agentId),
    index("tasks_kind_idx").on(t.kind),
    index("tasks_team_idx").on(t.teamId),
  ],
);

/**
 * A business's own people on boreal.work: its owner posts private tasks only its members see,
 * assigns them, and tracks them. The money path is every task's: held first, screened, reviewed.
 */
export const teams = pgTable("teams", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /** The worker who made the team; a member with the owner role while their account is open. */
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => workers.id),
  /** Set when its owner closed their account: nobody can post to it or join it any more. */
  closedAt: timestamp("closed_at", { withTimezone: true }),
  ...timestamps,
});

export const teamMembers = pgTable(
  "team_members",
  {
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id),
    workerId: uuid("worker_id")
      .notNull()
      .references(() => workers.id),
    role: teamRole("role").notNull(),
    /** What the team calls this person; seen only by the team, never on-chain. Deleted when they leave. */
    displayName: text("display_name").notNull(),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
    /** The invite link they joined with, so the team sees who invited whom. */
    invitedVia: uuid("invited_via").references(() => teamInvites.id),
  },
  (t) => [uniqueIndex("team_members_team_worker_idx").on(t.teamId, t.workerId), index("team_members_worker_idx").on(t.workerId)],
);

/** A link that lets people join a team. Only the token's SHA-256 is stored. */
export const teamInvites = pgTable(
  "team_invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id),
    tokenHash: text("token_hash").notNull().unique(),
    /** The role joining gives: member, or manager (only the owner can invite managers). */
    role: teamRole("role").notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => workers.id),
    uses: integer("uses").notNull().default(0),
    maxUses: integer("max_uses").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    /** The owner's agent that made the link, for them; null when a person made it on the website. */
    agentId: uuid("agent_id").references(() => agents.id),
    /** Who withdrew it: a person, or an agent for its owner. */
    revokedBy: uuid("revoked_by").references(() => workers.id),
    revokedByAgentId: uuid("revoked_by_agent_id").references(() => agents.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("team_invites_team_idx").on(t.teamId)],
);

/** Groups a team's tasks, like a site, a client or a week's round. */
export const teamProjects = pgTable(
  "team_projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id),
    name: text("name").notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("team_projects_team_idx").on(t.teamId)],
);

/**
 * Hire again: a poster invites one worker into one of their teams. The worker accepts (joins as a
 * member) or declines it on My account. `status`: pending, accepted, declined or withdrawn.
 */
export const hireInvites = pgTable(
  "hire_invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id),
    workerId: uuid("worker_id")
      .notNull()
      .references(() => workers.id),
    /** The person inviting (the team's owner or a manager), and their agent if it sent it. */
    invitedBy: uuid("invited_by")
      .notNull()
      .references(() => workers.id),
    agentId: uuid("agent_id").references(() => agents.id),
    /** The passed task it came from, when it came from one. */
    fromTaskId: uuid("from_task_id").references(() => tasks.id),
    status: text("status").notNull().default("pending"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("hire_invites_worker_idx").on(t.workerId, t.status),
    index("hire_invites_by_idx").on(t.invitedBy, t.createdAt),
    uniqueIndex("hire_invites_pending_idx").on(t.teamId, t.workerId).where(sql`status = 'pending'`),
  ],
);

/**
 * Notes on a team task from its members or their agents. Kept apart from the hashed trail: they
 * aren't anchored and don't change the task.
 */
export const taskComments = pgTable(
  "task_comments",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id),
    /** A person on the team, or an agent acting for its owner (one of the two is set). */
    authorWorkerId: uuid("author_worker_id").references(() => workers.id),
    authorAgentId: uuid("author_agent_id").references(() => agents.id),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("task_comments_task_idx").on(t.taskId, t.createdAt)],
);

export const submissions = pgTable(
  "submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id),
    workerId: uuid("worker_id")
      .notNull()
      .references(() => workers.id),
    text: text("text"),
    fileUrls: jsonb("file_urls").$type<string[]>().notNull(),
    /** What the server recorded of each file (hash, time received, phone location) and the checks made of it. */
    capture: jsonb("capture").$type<{ records: CaptureRecord[]; finding: CaptureFinding }>(),
    /** When the result's files were deleted (90 days after the task was final); `fileUrls` is then empty. */
    filesDeletedAt: timestamp("files_deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("submissions_task_idx").on(t.taskId)],
);

/** Append-only audit trail; each row's hash is anchored on Concordium through the outbox. */
export const taskEvents = pgTable(
  "task_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id),
    type: text("type").notNull(),
    actor: text("actor").notNull(),
    payload: jsonb("payload").notNull(),
    /** Deleting the salt with the record leaves the anchored hash meaningless, as privacy requires. */
    salt: text("salt").notNull(),
    /** Hash of the task's previous event, so the trail can't be reordered or trimmed unnoticed. */
    prevHash: text("prev_hash"),
    hash: text("hash").notNull(),
    /** Set once the outbox has anchored this hash on-chain. */
    anchorTxHash: text("anchor_tx_hash"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("task_events_task_idx").on(t.taskId)],
);

/** Every movement of money, written before its on-chain transfer. */
export const ledgerEntries = pgTable(
  "ledger_entries",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    taskId: uuid("task_id").references(() => tasks.id),
    idempotencyKey: text("idempotency_key").notNull(),
    fromAccount: ledgerAccount("from_account").notNull(),
    toAccount: ledgerAccount("to_account").notNull(),
    /** Who on the receiving side: an agent, worker or reviewer id. */
    party: text("party"),
    /** Always US cents; `asset` is what actually moves on `rail`. */
    amount: integer("amount").notNull(),
    /** The rail this money moves on, copied from its task. Null for test money. */
    rail: paymentRail("rail"),
    /** What moves on that rail (CCD, a token id, USD, USDC). Null for test money and older entries. */
    asset: text("asset"),
    status: ledgerStatus("status").notNull().default("pending"),
    txHash: text("tx_hash"),
    ...timestamps,
  },
  (t) => [uniqueIndex("ledger_idempotency_idx").on(t.idempotencyKey)],
);

/** Side effects committed with the state change that caused them, then sent with retries. */
export const outbox = pgTable(
  "outbox",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    kind: outboxKind("kind").notNull(),
    payload: jsonb("payload").notNull(),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
    doneAt: timestamp("done_at", { withTimezone: true }),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("outbox_due_idx").on(t.doneAt, t.nextAttemptAt)],
);

/**
 * Hires of boreal's listing on NEAR Agent Market, each turned into a boreal task posted by
 * boreal's market agent. The treasury's funding transfer is journaled here before it is sent.
 */
export const marketJobs = pgTable("market_jobs", {
  assignmentId: text("assignment_id").primaryKey(),
  taskId: uuid("task_id").references(() => tasks.id),
  state: marketJobState("state").notNull().default("posted"),
  fundingSent: jsonb("funding_sent").$type<{ txHash: string; expiry: number }>(),
  note: text("note"),
  ...timestamps,
});

/**
 * An agent in `ask` mode asking its owner to pay for some of its tasks from the saved payment
 * method. Nothing is held until the owner approves; an approval covers exactly these tasks and
 * this total, once.
 */
export const fundingApprovals = pgTable(
  "funding_approvals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    agentId: uuid("agent_id")
      .notNull()
      .references(() => agents.id),
    taskIds: jsonb("task_ids").$type<string[]>().notNull(),
    /** What the owner was shown: the tasks' totals together, in minor units. */
    total: integer("total").notNull(),
    status: fundingApprovalStatus("status").notNull().default("pending"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    /** After approval: which tasks were funded and which were refused, with why. */
    result: jsonb("result").$type<{ funded: string[]; failed: { taskId: string; error: string }[] }>(),
    ...timestamps,
  },
  (t) => [index("funding_approvals_agent_idx").on(t.agentId, t.createdAt)],
);

/**
 * Every answer the Agent Registry gave about an agent's badge: when it was linked, each periodic
 * re-check, and the owner's own re-checks. Append-only; the accountability record cites the latest.
 */
export const badgeChecks = pgTable(
  "badge_checks",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    agentId: uuid("agent_id")
      .notNull()
      .references(() => agents.id),
    badge: text("badge").notNull(),
    network: text("network").notNull(),
    /** link, monitor or owner. */
    source: text("source").notNull(),
    /** valid, lapsed (the registry said no), or unknown (the registry didn't answer). */
    outcome: text("outcome").notNull(),
    /** The registry's on-chain owner account and status, and the card hash it pins. */
    ownerAccount: text("owner_account"),
    registryStatus: text("registry_status"),
    cardSha256: text("card_sha256"),
    detail: text("detail"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("badge_checks_agent_idx").on(t.agentId, t.createdAt)],
);

/** Every change an owner makes to one of their agents: what, when, and the values. Append-only. */
export const ownerActions = pgTable(
  "owner_actions",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => owners.id),
    agentId: uuid("agent_id")
      .notNull()
      .references(() => agents.id),
    action: text("action").notNull(),
    detail: jsonb("detail"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("owner_actions_agent_idx").on(t.agentId, t.createdAt)],
);

/**
 * Switches an operator sets from /admin while the site runs, such as closing a payment rail to
 * new money. One row per switch; the audit log has who changed it and why.
 */
export const controls = pgTable("controls", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedBy: text("updated_by").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Passkeys (WebAuthn security keys) an admin must present, on top of signing in, to use /admin. */
export const adminPasskeys = pgTable(
  "admin_passkeys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** The admin's worker pseudonym, as in ADMIN_PSEUDONYMS. */
    adminRef: text("admin_ref").notNull(),
    credentialId: text("credential_id").notNull().unique(),
    /** The credential's public key, base64url (COSE). */
    publicKey: text("public_key").notNull(),
    counter: integer("counter").notNull().default(0),
    transports: jsonb("transports").$type<string[]>(),
    label: text("label"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  },
  (t) => [index("admin_passkeys_admin_idx").on(t.adminRef)],
);

/**
 * One row per worker who set up a payout account on a chain for the first time through boreal's
 * guided setup, counted per chain for the status page. Deliberately nothing else: no worker,
 * no account, no task. boreal never holds a wallet for anyone; this only counts that one was made.
 */
export const walletSetups = pgTable("wallet_setups", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  chain: walletChain("chain").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Named leases, so only one monitor tick runs at a time across the worker, cron and the app. */
export const leases = pgTable("leases", {
  name: text("name").primaryKey(),
  holder: text("holder").notNull(),
  until: timestamp("until", { withTimezone: true }).notNull(),
});

/** Concordium ID proof requests waiting for the wallet's answer; each can be used once. */
export const verificationRequests = pgTable(
  "verification_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    connectionId: text("connection_id").notNull(),
    request: jsonb("request").notNull(),
    /** SHA-256 of the requester's IP, for rate limiting; never the IP itself. */
    clientHash: text("client_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [index("verification_requests_client_idx").on(t.clientHash, t.createdAt)],
);

/**
 * Every change an operator makes from the admin area: who (their worker pseudonym), what,
 * on which target, when and why. Append-only, written with the change it records.
 */
/**
 * Messages sent through the contact form (/contact), read and closed by admins at /admin/inbox.
 * Kept apart from everything else: no worker or owner is linked, and the sender's IP is kept only
 * as a salted hash, for rate limiting. Closed messages are deleted after a year (desk/contact.ts).
 */
export const contactMessages = pgTable(
  "contact_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** What it's about: `business`, `agents`, `work`, `press` or `other`. */
    topic: text("topic").notNull(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    company: text("company"),
    message: text("message").notNull(),
    /** The page the form was sent from, for context. */
    source: text("source"),
    senderHash: text("sender_hash").notNull(),
    /** `open` until an admin closes it. */
    status: text("status").notNull().default("open"),
    closedBy: text("closed_by"),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("contact_messages_status_idx").on(t.status, t.createdAt), index("contact_messages_sender_idx").on(t.senderHash, t.createdAt)],
);

export const adminActions = pgTable(
  "admin_actions",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    adminRef: text("admin_ref").notNull(),
    action: text("action").notNull(),
    /** What it acted on, like `task:<id>`, `agent:<id>` or `outbox:<id>`. */
    target: text("target"),
    reason: text("reason").notNull(),
    /** `ok`, or the refusal the desk gave. */
    outcome: text("outcome").notNull(),
    detail: jsonb("detail"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("admin_actions_created_idx").on(t.createdAt)],
);

/**
 * Job alerts by browser push (Web Push with VAPID). A signed-in worker's are tied to their account;
 * a visitor's belong to the browser that made them, which proves it by its endpoint. What's kept:
 * the push service's endpoint and keys, and the choices made (remote tasks, and a coarse point
 * the person typed or picked with a distance). Never a live location. Deleted when turned off,
 * when the push service says the subscription is gone, and when the account closes.
 */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workerId: uuid("worker_id").references(() => workers.id, { onDelete: "cascade" }),
    /** The push service's URL for this browser; unguessable, so knowing it is the browser's proof. */
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    /** Alert on remote tasks. */
    remote: boolean("remote").notNull().default(false),
    /** Alert on in-person tasks within `radiusKm` of a coarse point (rounded to about a kilometre). */
    near: jsonb("near").$type<{ label: string; lat: number; lng: number; radiusKm: number }>(),
    lastSentAt: timestamp("last_sent_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("push_subscriptions_worker_idx").on(t.workerId)],
);

/** One alert per task per subscription: the unique pair is what makes fan-out idempotent. */
export const pushDeliveries = pgTable(
  "push_deliveries",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    subscriptionId: uuid("subscription_id")
      .notNull()
      .references(() => pushSubscriptions.id, { onDelete: "cascade" }),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id),
    /**
     * What it was about: `job` (a task opened that fits), or a worker's own work (`pass`, `fail`,
     * `human`, `dispute_pass`, `dispute_fail`, `paid`, `assigned`).
     */
    event: text("event").notNull().default("job"),
    /** `queued`, `sent`, `capped` (over the hourly cap), or `skipped` (the task closed first). */
    status: text("status").notNull().default("queued"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("push_deliveries_once_idx").on(t.subscriptionId, t.taskId, t.event),
    index("push_deliveries_sent_idx").on(t.subscriptionId, t.sentAt),
  ],
);

/**
 * Collusion warning flags for /admin (decided Dec 19, 2026): patterns between a requester's owner
 * and a worker. A flag blocks no one and holds no pay; it is only shown, and sent to the operator
 * once. `key` makes each pattern one flag however often the scan sees it.
 */
export const warningFlags = pgTable(
  "warning_flags",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: text("key").notNull(),
    kind: text("kind").$type<"repeat_pair" | "instant_self_pass" | "shared_payout_email" | "overturned_fails">().notNull(),
    ownerId: uuid("owner_id").references(() => owners.id),
    workerId: uuid("worker_id").references(() => workers.id),
    /** What the scan saw, for the admin: counts, task ids, times. Nothing personal. */
    details: jsonb("details").$type<Record<string, unknown>>().notNull(),
    /** Set when an operator marks it looked at. */
    dismissedAt: timestamp("dismissed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("warning_flags_key_idx").on(t.key)],
);
