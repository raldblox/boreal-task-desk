import { AccountAddress, type ConcordiumGRPCClient } from "@concordium/web-sdk";
import { describe, expect, it } from "vitest";

import { anchorPayload, readAnchor } from "./anchor-check";

const HASH = "ab".repeat(32);
const TX = "cd".repeat(32);
const SENDER = "4K3XH1FmdHcNHjrtqZ7qy1eBokdpygFi41LGar3TFDDMnmwy9A";

/** A node that knows one finalized RegisterData transaction holding `data`. */
function node(data: string, type = "registerData") {
  return {
    async getBlockItemStatus() {
      return {
        status: "finalized",
        outcome: { blockHash: "ee".repeat(32), summary: { transactionType: type, sender: AccountAddress.fromBase58(SENDER), dataRegistered: { data } } },
      };
    },
    async getBlockInfo() {
      return { blockSlotTime: new Date("2026-12-01T00:00:00Z") };
    },
  } as unknown as ConcordiumGRPCClient;
}

describe("readAnchor", () => {
  it("encodes boreal:<hash> as the CBOR text the testnet adapter registers", () => {
    // 71 bytes: major type 3 with a one-byte length (0x78 0x47).
    expect(anchorPayload(HASH).slice(0, 4)).toBe("7847");
    expect(Buffer.from(anchorPayload(HASH).slice(4), "hex").toString()).toBe(`boreal:${HASH}`);
  });

  it("confirms an anchor that registered exactly the expected hash, with its sender and time", async () => {
    const reading = await readAnchor("testnet", TX, HASH, node(anchorPayload(HASH)));
    expect(reading).toMatchObject({ status: "finalized", matches: true, anchoredHash: HASH, sender: SENDER, at: "2026-12-01T00:00:00.000Z" });
    expect(reading.explorer).toBe(`https://ccdexplorer.io/testnet/transaction/${TX}`);
  });

  it("refuses an anchor of another hash, and a transaction that isn't an anchor", async () => {
    expect(await readAnchor("testnet", TX, HASH, node(anchorPayload("00".repeat(32))))).toMatchObject({ matches: false, anchoredHash: "00".repeat(32) });
    expect(await readAnchor("testnet", TX, HASH, node(anchorPayload(HASH), "transfer"))).toMatchObject({ matches: false, anchoredHash: null });
    expect(await readAnchor("testnet", "not-a-hash", HASH, node(""))).toMatchObject({ status: "missing" });
  });
});
