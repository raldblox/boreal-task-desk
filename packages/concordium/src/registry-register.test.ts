import { serializeTypeValue } from "@concordium/web-sdk";
import { describe, expect, it } from "vitest";

import { badgeFor, hostedAgentCard, parseRegisteredEvent, sha256Hex } from "./registry";
import { REGISTER_PARAMETER_SCHEMA, registerParameter } from "./wallet";

describe("registering an agent from the owner's wallet", () => {
  it("serializes register's parameter exactly as the registry's own build_register does", () => {
    const uri = "https://concordium.boreal.work/agents/card/abc";
    const hash = "e187d2c16a17f51280c115fd501491eaeed575f212fd0ff386bd5dee756a9d83";
    const bytes = serializeTypeValue(registerParameter(uri, hash), REGISTER_PARAMETER_SCHEMA.buffer as ArrayBuffer);
    // Captured from build_register on testnet with the same uri and hash.
    expect(Buffer.from(bytes.buffer).toString("hex")).toBe(
      "012e00000068747470733a2f2f636f6e636f726469756d2e626f7265616c2e776f726b2f6167656e74732f636172642f61626301e187d2c16a17f51280c115fd501491eaeed575f212fd0ff386bd5dee756a9d830000000000",
    );
  });

  it("reads the Registered event Hermes' registration emitted, and its badge", () => {
    // Agent #1853's Registered event on testnet (tx b5cd1b37…).
    const event =
      "f0083d070000000000000cc004b76a9898d5639d74ccade4768e8ae4c3ed6f3bfd9ffb54b6e647fd249a017100000068747470733a2f2f7261772e67697468756275736572636f6e74656e742e636f6d2f72616c64626c6f782f6865726d65732d626f7265616c2f643930663161303138383433656635333039383836636161663765353163633136323836373462392f6167656e742d636172642e6a736f6e01e6dc94b21a068908767948ad2e90299938ed640bb3acc0ef6cb2ecf862d4fe3c00791f194ea2010000";
    const parsed = parseRegisteredEvent(event)!;
    expect(parsed.tokenId).toBe(1853n);
    expect(parsed.owner).toBe("33MrsfQM5AqdKk2PT4ZSa5FtpHYJvn72WEy6VE9XxePvf2RuZd");
    expect(parsed.agentUri).toMatch(/hermes-boreal\/d90f1a0.*agent-card\.json$/);
    expect(parsed.metadataHashHex).toBe("e6dc94b21a068908767948ad2e90299938ed640bb3acc0ef6cb2ecf862d4fe3c");
    expect(badgeFor("testnet", parsed.tokenId)).toBe("JyP9V3CJYAncq6bSBPp3h");
    expect(parseRegisteredEvent("f1" + event.slice(2))).toBeNull();
  });

  it("builds a stable hosted card", () => {
    const card = hostedAgentCard({ name: "Hermes", description: null, site: "https://boreal.work" });
    expect(card).toBe(hostedAgentCard({ name: "Hermes", description: null, site: "https://boreal.work" }));
    expect(JSON.parse(card).name).toBe("Hermes");
    expect(sha256Hex(card)).toMatch(/^[0-9a-f]{64}$/);
  });
});
