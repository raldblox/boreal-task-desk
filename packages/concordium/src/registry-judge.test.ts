import { describe, expect, it } from "vitest";

import { judgeBadge } from "./registry";

const OWNER = "4K3XH1FmdHcNHjrtqZ7qy1eBokdpygFi41LGar3TFDDMnmwy9A";

/** The registry's MCP server answering check_badge with `verdict`. */
function registry(verdict: unknown, status = 200): typeof fetch {
  return (async () =>
    new Response(`event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", id: 1, result: { content: [{ type: "text", text: JSON.stringify(verdict) }] } })}\n\n`, {
      status,
    })) as unknown as typeof fetch;
}

const good = {
  on_chain: { owner_account: OWNER, status: "Active", metadata_hash_hex: "ab".repeat(32) },
  checks: { on_chain_agent_found: true, status_active: true, card_fetched: true, hash_matches_on_chain: true },
};

describe("judgeBadge", () => {
  it("passes an active entry whose card matches", async () => {
    expect(await judgeBadge("JyP9XtT2fKaQLnJ9zbkRa", "testnet", registry(good))).toMatchObject({ outcome: "valid", ownerAccount: OWNER, cardSha256: "ab".repeat(32) });
  });

  it("lapses a revoked entry and a card that stopped matching", async () => {
    const revoked = { ...good, on_chain: { ...good.on_chain, status: "Revoked" }, checks: { ...good.checks, status_active: false } };
    expect(await judgeBadge("JyP9XtT2fKaQLnJ9zbkRa", "testnet", registry(revoked))).toMatchObject({ outcome: "lapsed", detail: expect.stringMatching(/revoked/) });
    const changed = { ...good, checks: { ...good.checks, hash_matches_on_chain: false } };
    expect(await judgeBadge("JyP9XtT2fKaQLnJ9zbkRa", "testnet", registry(changed))).toMatchObject({ outcome: "lapsed" });
  });

  it("changes nothing when the registry doesn't answer", async () => {
    expect(await judgeBadge("JyP9XtT2fKaQLnJ9zbkRa", "testnet", registry({}, 503))).toMatchObject({ outcome: "unknown" });
  });
});
