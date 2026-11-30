import { randomUUID } from "node:crypto";

import { agents, and, badgeChecks, type Database, desc, eq, isNotNull, isNull, lt, or, ownerActions, owners, type Transaction, workers } from "@boreal/db";

import { DeskError } from "./errors";

// Badge-checked hiring. An agent's Verified by Concordium badge is its entry in Concordium's
// Agent Registry (CIS-8004). The owner proves it once, at linking, by signing with the account
// that owns the entry; after that the monitor asks the registry again every few hours. A badge
// that was revoked, moved to another account or stopped matching its card "lapses": the agent
// can't post or fund (already-funded tasks carry on), it counts as unverified, and its owner is
// told on My account. A later check that passes, from the monitor or the owner, restores it.

/** How often the monitor asks the registry about each badge. */
export const BADGE_RECHECK_MS = 6 * 60 * 60 * 1000;

/** The registry's answer about one badge, judged (see `judgeBadge` in @boreal/concordium). */
export interface BadgeCheckResult {
  /** valid: active, owned by the account on file, card matches its hash. lapsed: the registry said no. unknown: no answer. */
  outcome: "valid" | "lapsed" | "unknown";
  ownerAccount: string | null;
  registryStatus: string | null;
  cardSha256: string | null;
  detail: string | null;
}

/** Asks the registry about a badge on a network. Never throws for a "no": that's `lapsed`. */
export type BadgeChecker = (badge: string, network: "testnet" | "mainnet") => Promise<BadgeCheckResult>;

type Agent = typeof agents.$inferSelect;
type Source = "link" | "monitor" | "owner";

/** Whether an agent's badge counts right now: proven at linking and not lapsed since. */
export function badgeHolds(agent: Pick<Agent, "badgeVerifiedAt" | "badgeLapsedAt">): boolean {
  return agent.badgeVerifiedAt !== null && agent.badgeLapsedAt === null;
}

/** The refusal an agent with a lapsed badge gets when it tries to spend. */
export function lapsedRefusal(agent: Pick<Agent, "badgeLapsedAt" | "badgeLapseReason">): DeskError | null {
  if (!agent.badgeLapsedAt) return null;
  return new DeskError(
    "forbidden",
    `your Verified by Concordium badge stopped checking out (${agent.badgeLapseReason ?? "the Agent Registry said no"}), so new spending is paused; your owner can re-check or remove the badge on My account`,
  );
}

/**
 * Applies one registry answer to an agent, in the caller's transaction: logs it, and lapses or
 * restores the badge. An owner account that differs from the one proven at linking counts as a
 * lapse, whatever the registry says about the entry itself.
 */
export async function applyBadgeCheck(tx: Transaction, agent: Agent, source: Source, result: BadgeCheckResult, at: Date) {
  const badge = agent.registryId;
  const network = (agent.badgeNetwork ?? "testnet") as "testnet" | "mainnet";
  let { outcome, detail } = result;
  if (outcome === "valid" && agent.ownerAccount && result.ownerAccount && result.ownerAccount !== agent.ownerAccount) {
    outcome = "lapsed";
    detail = "the registry entry now belongs to another account";
  }
  await tx.insert(badgeChecks).values({
    agentId: agent.id,
    badge,
    network,
    source,
    outcome,
    ownerAccount: result.ownerAccount,
    registryStatus: result.registryStatus,
    cardSha256: result.cardSha256,
    detail,
    createdAt: at,
  });
  const patch: Partial<Agent> = { badgeCheckedAt: at, updatedAt: at };
  let change: "lapsed" | "restored" | null = null;
  if (outcome === "lapsed" && !agent.badgeLapsedAt) {
    Object.assign(patch, { badgeLapsedAt: at, badgeLapseReason: detail ?? "the Agent Registry said no" });
    change = "lapsed";
  } else if (outcome === "valid" && agent.badgeLapsedAt) {
    Object.assign(patch, { badgeLapsedAt: null, badgeLapseReason: null });
    change = "restored";
  }
  await tx.update(agents).set(patch).where(eq(agents.id, agent.id));
  if (change) {
    // The owner's activity feed on My account is where they hear about it.
    await tx.insert(ownerActions).values({
      ownerId: agent.ownerId,
      agentId: agent.id,
      action: change === "lapsed" ? "badge_lapsed" : "badge_restored",
      detail: { badge, network, by: source, reason: detail },
      createdAt: at,
    });
  }
  return { outcome, change };
}

export function badgeCommands(db: Database, now: () => Date) {
  /** One of the owner's badged agents, locked, or a refusal. */
  async function ownersBadgedAgent(tx: Transaction, workerId: string, agentId: string) {
    if (!/^[0-9a-f-]{36}$/i.test(agentId)) throw new DeskError("forbidden", "that agent isn't yours");
    const [found] = await tx
      .select({ agent: agents })
      .from(agents)
      .innerJoin(owners, eq(owners.id, agents.ownerId))
      .innerJoin(workers, eq(workers.pseudonym, owners.verifiedRef))
      .where(and(eq(agents.id, agentId), eq(workers.id, workerId)))
      .for("update", { of: agents });
    if (!found || found.agent.kind === "personal") throw new DeskError("forbidden", "that agent isn't yours");
    if (!found.agent.badgeVerifiedAt) throw new DeskError("conflict", "that agent has no Verified by Concordium badge");
    return found.agent;
  }

  return {
    /**
     * The monitor's re-check: asks the registry about badges not checked for `BADGE_RECHECK_MS`,
     * oldest first. A badge the registry couldn't answer for is tried again next time and
     * changes nothing.
     */
    async recheckAgentBadges(check: BadgeChecker, options: { limit?: number } = {}) {
      const at = now();
      const due = await db
        .select()
        .from(agents)
        .where(
          and(
            isNotNull(agents.badgeVerifiedAt),
            or(isNull(agents.badgeCheckedAt), lt(agents.badgeCheckedAt, new Date(at.getTime() - BADGE_RECHECK_MS))),
          ),
        )
        .orderBy(agents.badgeCheckedAt)
        .limit(options.limit ?? 10);
      const report = { checked: 0, lapsed: 0, restored: 0, unknown: 0 };
      for (const candidate of due) {
        const result = await check(candidate.registryId, (candidate.badgeNetwork ?? "testnet") as "testnet" | "mainnet").catch(
          (error): BadgeCheckResult => ({ outcome: "unknown", ownerAccount: null, registryStatus: null, cardSha256: null, detail: error instanceof Error ? error.message : String(error) }),
        );
        await db.transaction(async (tx) => {
          const [agent] = await tx.select().from(agents).where(eq(agents.id, candidate.id)).for("update");
          if (!agent?.badgeVerifiedAt) return;
          const { outcome, change } = await applyBadgeCheck(tx, agent, "monitor", result, now());
          report.checked++;
          if (outcome === "unknown") report.unknown++;
          if (change === "lapsed") report.lapsed++;
          if (change === "restored") report.restored++;
        });
      }
      return report;
    },

    /** The owner asks the registry again now, say after fixing their entry. */
    async ownerRecheckBadge(workerId: string, agentId: string, check: BadgeChecker) {
      const peek = await db.transaction((tx) => ownersBadgedAgent(tx, workerId, agentId));
      const result = await check(peek.registryId, (peek.badgeNetwork ?? "testnet") as "testnet" | "mainnet");
      return db.transaction(async (tx) => {
        const agent = await ownersBadgedAgent(tx, workerId, agentId);
        const applied = await applyBadgeCheck(tx, agent, "owner", result, now());
        return { outcome: applied.outcome, detail: result.detail };
      });
    },

    /**
     * The owner removes the badge: the agent goes back to the unverified caps and can spend
     * again under them. Its past checks stay in `badge_checks` and in its tasks' records.
     */
    async ownerRemoveBadge(workerId: string, agentId: string) {
      return db.transaction(async (tx) => {
        const agent = await ownersBadgedAgent(tx, workerId, agentId);
        const at = now();
        await tx
          .update(agents)
          .set({ registryId: `unbadged-${randomUUID()}`, badgeVerifiedAt: null, badgeNetwork: null, ownerAccount: null, badgeCheckedAt: null, badgeLapsedAt: null, badgeLapseReason: null, updatedAt: at })
          .where(eq(agents.id, agent.id));
        await tx.insert(ownerActions).values({ ownerId: agent.ownerId, agentId: agent.id, action: "badge_removed", detail: { badge: agent.registryId, network: agent.badgeNetwork }, createdAt: at });
        return { removed: agent.registryId };
      });
    },

    /** An agent's badge as it stands, with the registry's latest answer. For get_me, REST and records. */
    async agentBadgeStatus(agentId: string) {
      const [agent] = await db.select().from(agents).where(eq(agents.id, agentId));
      if (!agent) throw new DeskError("not_found", "agent not found");
      return badgeStatusOf(db, agent);
    },

    /**
     * Public: whether an agent on boreal.work holds this badge, and the registry's latest answer.
     * Says nothing about the agent beyond that.
     */
    async badgeStatusByBadge(badge: string) {
      const [agent] = await db.select().from(agents).where(and(eq(agents.registryId, badge.trim()), isNotNull(agents.badgeVerifiedAt)));
      if (!agent) return { badge: badge.trim(), linked: false as const };
      const status = await badgeStatusOf(db, agent);
      return { linked: true as const, ...status, ownerAccount: undefined };
    },
  };
}

/** The shape every surface shows: state, the proven owner account, and the latest check. */
export async function badgeStatusOf(q: Pick<Database, "select">, agent: Agent) {
  if (!agent.badgeVerifiedAt) return { badge: null, state: "none" as const };
  const [last] = await q
    .select()
    .from(badgeChecks)
    .where(eq(badgeChecks.agentId, agent.id))
    .orderBy(desc(badgeChecks.id))
    .limit(1);
  return {
    badge: agent.registryId,
    network: agent.badgeNetwork,
    state: agent.badgeLapsedAt ? ("lapsed" as const) : ("verified" as const),
    ownerAccount: agent.ownerAccount,
    verifiedAt: agent.badgeVerifiedAt,
    lapsedAt: agent.badgeLapsedAt,
    lapseReason: agent.badgeLapseReason,
    lastCheck: last
      ? { at: last.createdAt, source: last.source, outcome: last.outcome, registryStatus: last.registryStatus, cardSha256: last.cardSha256, detail: last.detail }
      : null,
  };
}
