import { describe, expect, it } from "vitest";

import { agentCard } from "./agent-card";
import { INTERNAL_ROLES, TEAM } from "./team";
import { rulesSha256, TEAM_CARD_VERSION, teamAgentCard, teamAgentCardBytes } from "./team-card";

// Each internal agent's registry entry pins its card's hash, so its bytes must not drift: record
// the new hashes here (and pin them on-chain, docs/registry.md) with each TEAM_CARD_VERSION bump.
// A rulebook change to an agent's sections changes its card too, on purpose.
const SITE = { site: "https://concordium.boreal.work", liveSite: "https://boreal.work", network: "testnet" as const };
const DESK = { token: "JyP9V5PGQDnUVM4wqocSM", owner: "33MrsfQM5AqdKk2PT4ZSa5FtpHYJvn72WEy6VE9XxePvf2RuZd" };

describe("team agent cards", () => {
  it("gives each agent its own brand-and-role name, image, skill and card", () => {
    const cards = TEAM.filter((a) => a.reachable === "internal").map((agent) => teamAgentCard({ agent, ...SITE, desk: DESK }));
    const desk = agentCard({ ...SITE, x402: true, badge: DESK, paypal: false, team: true });
    const all = [desk, ...cards];
    for (const card of all) expect(card.name).toMatch(/^boreal\.work (Desk|Screener|Reviewer|Dispute Panelist) \(testnet\)$/);
    expect(new Set(all.map((c) => c.name)).size).toBe(4);
    expect(new Set(all.map((c) => c.image)).size).toBe(4);
    expect(new Set(cards.map((c) => c.skills[0]!.id)).size).toBe(3);
    expect(new Set(cards.map((c) => c.boreal.rulebook.sha256)).size).toBe(3);
    expect(new Set(cards.map((c) => JSON.stringify(c))).size).toBe(3);
  });

  it("exposes no way in on an internal agent, and names the Desk as its operator", () => {
    for (const role of INTERNAL_ROLES) {
      const agent = TEAM.find((a) => a.role === role)!;
      const card = teamAgentCard({ agent, ...SITE, desk: DESK });
      expect(card.supportedInterfaces).toEqual([]);
      expect(card.services).toEqual([]);
      expect(card.x402Support).toBe(false);
      expect(JSON.stringify(card)).not.toMatch(/\/api\//);
      expect(card.boreal.reachable).toBe("internal");
      expect(card.boreal.operator.badge).toBe(`ccd:4221332d34e1694168c2a0c0b3fd0f27/cis-2:${DESK.token}`);
      expect(card.description.length).toBeLessThanOrEqual(2048);
    }
  });

  it("lists A2A first on the Desk's team card and points at the other three", () => {
    const desk = agentCard({ ...SITE, x402: true, badge: DESK, paypal: false, team: true });
    expect(desk.supportedInterfaces.map((i) => i.protocolBinding)).toEqual(["JSONRPC", "MCP", "REST"]);
    expect(desk.boreal?.team.map((t) => t.card)).toEqual(INTERNAL_ROLES.map((r) => `${SITE.site}/team/${r}/agent-card.json`));
    expect(desk.description).not.toMatch(/not an AI agent/);
    expect(desk.description.length).toBeLessThanOrEqual(2048);
  });

  it(`keeps version ${TEAM_CARD_VERSION}'s bytes stable`, () => {
    const hashes = Object.fromEntries(
      TEAM.filter((a) => a.reachable === "internal").map((agent) => [agent.role, teamAgentCardBytes({ agent, ...SITE, desk: DESK }).sha256]),
    );
    expect({ version: TEAM_CARD_VERSION, rules: rulesSha256(["R1", "R2", "R3", "R4", "R5", "R6"]), hashes }).toMatchSnapshot();
  });
});
