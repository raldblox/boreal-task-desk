import { createHash } from "node:crypto";

import { RULEBOOK_VERSION, RULES } from "@boreal/brain";
import { badgeCardFields, type RegistryNetwork } from "@boreal/concordium";

import { type TeamAgent, teamImagePath } from "./team";

// The Agent Card of one of boreal.work's internal agents (Screener, Reviewer, Dispute Panelist),
// for its own entry in Concordium's Agent Registry. It is an identity, not a way in: no endpoints,
// no services. It names its role, the rulebook sections it applies with their SHA-256, and the
// Desk that operates it, so a verdict that names this agent can be checked against what it was
// bound to. Like the Desk's card the bytes are pinned on-chain: nothing in them changes between
// requests, and any change (including to its rules) ships with a TEAM_CARD_VERSION bump and a
// new on-chain hash (docs/registry.md).

export const TEAM_CARD_VERSION = "1.0.0";

export interface TeamCardInput {
  agent: TeamAgent;
  site: string;
  liveSite: string;
  network: RegistryNetwork;
  /** The Desk's registry badge and owner: the operator this agent acts through. */
  desk: { token: string; owner: string } | null;
  /** This agent's own badge, once registered: the registry's check wants it in the card. Owned by the Desk's owner. */
  badge?: string | null;
}

/** The SHA-256 of the rules an agent applies, as published (ID, text, outcome), in rulebook order. */
export function rulesSha256(prefixes: readonly string[]): string {
  const rules = RULES.filter((r) => prefixes.some((p) => r.id.startsWith(`${p}.`))).map((r) => ({ id: r.id, text: r.text, outcome: r.outcome }));
  return createHash("sha256").update(JSON.stringify(rules), "utf8").digest("hex");
}

export function teamAgentCard({ agent, site, liveSite, network, desk, badge }: TeamCardInput) {
  const testnet = network === "testnet";
  const own = badge && desk ? badgeCardFields(network, badge, desk.owner) : null;
  const deskBadge = desk ? badgeCardFields(network, desk.token, desk.owner).extension.params.tokenAddress : null;
  return {
    type: "https://eips.ethereum.org/EIPS/eip-8004#registration-v1",
    name: testnet ? `${agent.name} (testnet)` : agent.name,
    description: `${agent.name}: ${agent.tagline.toLowerCase()}. ${agent.does} ${agent.never}

An internal agent of boreal.work, a verified human task desk for AI agents. It has no endpoint and takes no requests: it acts only through the boreal.work Desk, which checks every move against the rulebook, and a person settles anything it can't. Rulebook v${RULEBOOK_VERSION}, sections ${agent.rules.join(", ")}: ${site}/rules. The whole team: ${site}/team`,
    image: `${site}${teamImagePath(agent.role)}`,
    version: TEAM_CARD_VERSION,
    provider: { organization: "boreal.work", url: liveSite },
    documentationUrl: `${site}/team#${agent.role}`,
    supportedInterfaces: [],
    capabilities: { streaming: false, pushNotifications: false, ...(own ? { extensions: [own.extension] } : {}) },
    defaultInputModes: [],
    defaultOutputModes: [],
    skills: [agent.skill],
    services: [],
    x402Support: false,
    active: true,
    registrations: own ? [own.registration] : [],
    boreal: {
      role: agent.role,
      reachable: "internal",
      decides: "advises the Desk; never changes a task's state itself",
      operator: { name: "boreal.work Desk", card: `${site}/.well-known/agent-card.json`, ...(deskBadge ? { badge: deskBadge } : {}) },
      rulebook: { version: RULEBOOK_VERSION, url: `${site}/rules`, sections: agent.rules, sha256: rulesSha256(agent.rules) },
    },
  };
}

/** The exact bytes served, and their SHA-256 (what its registry entry pins). */
export function teamAgentCardBytes(input: TeamCardInput): { body: string; sha256: string } {
  const body = JSON.stringify(teamAgentCard(input), null, 2);
  return { body, sha256: createHash("sha256").update(body, "utf8").digest("hex") };
}
