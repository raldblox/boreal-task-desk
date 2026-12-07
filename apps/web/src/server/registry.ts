import "server-only";

import { BadgeError, registryBadgeVerdict } from "@boreal/concordium";
import { cacheLife } from "next/cache";

import { agentCardBytes } from "@/content/agent-card";
import { INTERNAL_ROLES, type TeamRole, teamAgent, teamCardPath } from "@/content/team";
import { teamAgentCardBytes } from "@/content/team-card";
import { CARD_URL, LIVE_SITE, NETWORK, SITE } from "@/content/agent-guide";

import { gatedEnv, getAddons } from "./addons";
import { getRails } from "./desk";

// boreal.work's own listing in Concordium's Agent Registry: the card this deployment serves,
// and whether the registry agrees with it. BOREAL_REGISTRY_BADGE (the badge's token address)
// and BOREAL_REGISTRY_OWNER (the account that registered it) are set once boreal is registered.

/** boreal's own badge, when this deployment has one. */
export function ownBadge(): { token: string; owner: string } | null {
  const token = gatedEnv().BOREAL_REGISTRY_BADGE?.trim();
  const owner = gatedEnv().BOREAL_REGISTRY_OWNER?.trim();
  return token && owner ? { token, owner } : null;
}

let served: { body: string; sha256: string } | undefined;

/** The card this deployment serves, built once per process. */
export function servedCard(): { body: string; sha256: string } {
  served ??= agentCardBytes({
    site: SITE,
    liveSite: LIVE_SITE,
    network: NETWORK,
    x402: "concordium" in getRails(),
    badge: ownBadge(),
    // Listing A2A changes the pinned bytes: turn it on together with the new on-chain hash.
    a2a: process.env.A2A_IN_CARD === "1",
    paypal: getAddons().paypal,
    // The Desk as one of the team (CARD_VERSION_TEAM): also a re-pin, so switch it on with it.
    team: process.env.BOREAL_TEAM_CARDS === "1",
  });
  return served;
}

export type Listing =
  | { state: "unregistered" }
  | { state: "verified"; badge: string }
  | { state: "mismatch"; badge: string; detail: string }
  | { state: "unknown"; badge: string; detail: string };

/** Asks the registry (check_badge) whether boreal's entry is active and pins the card served here. */
export async function registryListing(): Promise<Listing> {
  const badge = ownBadge();
  if (!badge) return { state: "unregistered" };
  try {
    const verdict = await registryBadgeVerdict(badge.token, NETWORK);
    const checks = verdict.checks ?? {};
    const local = servedCard().sha256;
    const pinned = verdict.on_chain?.metadata_hash_hex;
    if (!checks.on_chain_agent_found) return { state: "mismatch", badge: badge.token, detail: `The badge isn't registered on ${NETWORK}` };
    if (!checks.status_active) return { state: "mismatch", badge: badge.token, detail: "The registry entry has been revoked" };
    if (verdict.on_chain?.agent_uri !== CARD_URL) {
      return { state: "mismatch", badge: badge.token, detail: `The entry points at ${verdict.on_chain?.agent_uri ?? "no card"}, not ${CARD_URL}` };
    }
    if (pinned !== local || !checks.hash_matches_on_chain) {
      return { state: "mismatch", badge: badge.token, detail: `On-chain hash ${pinned?.slice(0, 12) ?? "none"}… differs from the served card ${local.slice(0, 12)}…; pin the new hash` };
    }
    return { state: "verified", badge: badge.token };
  } catch (error) {
    if (!(error instanceof BadgeError)) console.error("[registry] check_badge failed", error);
    return { state: "unknown", badge: badge.token, detail: error instanceof BadgeError ? error.message : "The Agent Registry didn't answer" };
  }
}

/** boreal's badge when it checks out (else null), cached for an hour; pages show "Verified by Concordium" with it. */
export async function verifiedBadge(): Promise<string | null> {
  "use cache";
  cacheLife("hours");
  const listing = await registryListing();
  return listing.state === "verified" ? listing.badge : null;
}

/* ---------------------------------------------------------------- the team's own entries */

// The Screener, Reviewer and Dispute Panelist each have an identity-only entry in the registry
// (content/team-card.ts). BOREAL_REGISTRY_TEAM lists their badges once registered:
// "screener=<badge>,reviewer=<badge>,dispute-panelist=<badge>". Each must be owned by the
// Desk's owner (BOREAL_REGISTRY_OWNER), so one operator answers for all four.

const servedTeam = new Map<TeamRole, { body: string; sha256: string }>();

/** An internal agent's card as this deployment serves it; null for the Desk or an unknown role. */
export function servedTeamCard(role: string): { body: string; sha256: string } | null {
  const agent = teamAgent(role);
  if (!agent || agent.reachable !== "internal") return null;
  let card = servedTeam.get(agent.role);
  if (!card) {
    card = teamAgentCardBytes({ agent, site: SITE, liveSite: LIVE_SITE, network: NETWORK, desk: ownBadge(), badge: teamBadges()[agent.role] });
    servedTeam.set(agent.role, card);
  }
  return card;
}

/** The team badges set here, by role. Malformed pairs are skipped. */
export function teamBadges(): Partial<Record<TeamRole, string>> {
  const out: Partial<Record<TeamRole, string>> = {};
  for (const pair of (gatedEnv().BOREAL_REGISTRY_TEAM ?? "").split(",")) {
    const [role, badge] = pair.split("=").map((p) => p.trim());
    if (role && badge && (INTERNAL_ROLES as string[]).includes(role)) out[role as TeamRole] = badge;
  }
  return out;
}

/** Whether one internal agent's entry is active, owned by the Desk's owner, and pins the card served here. */
async function teamListing(role: TeamRole, badge: string): Promise<boolean> {
  const card = servedTeamCard(role);
  const owner = ownBadge()?.owner;
  if (!card || !owner) return false;
  try {
    const verdict = await registryBadgeVerdict(badge, NETWORK);
    const checks = verdict.checks ?? {};
    return (
      !!checks.on_chain_agent_found &&
      !!checks.status_active &&
      verdict.on_chain?.owner_account === owner &&
      verdict.on_chain?.agent_uri === `${SITE}${teamCardPath(role)}` &&
      verdict.on_chain?.metadata_hash_hex === card.sha256
    );
  } catch (error) {
    if (!(error instanceof BadgeError)) console.error("[registry] team check_badge failed", role, error);
    return false;
  }
}

/** Every agent's badge that checks out right now, by role (the Desk's included), cached for an hour. */
export async function verifiedTeamBadges(): Promise<Partial<Record<TeamRole, string>>> {
  "use cache";
  cacheLife("hours");
  const out: Partial<Record<TeamRole, string>> = {};
  const desk = await registryListing();
  if (desk.state === "verified") out.desk = desk.badge;
  const set = teamBadges();
  await Promise.all(
    (Object.entries(set) as [TeamRole, string][]).map(async ([role, badge]) => {
      if (await teamListing(role, badge)) out[role] = badge;
    }),
  );
  return out;
}
