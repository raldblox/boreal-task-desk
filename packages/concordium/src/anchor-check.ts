import { AccountAddress, type ConcordiumGRPCClient, TransactionHash } from "@concordium/web-sdk";
import { ConcordiumGRPCNodeClient, credentials } from "@concordium/web-sdk/nodejs";

// Reads a boreal.work anchor back from the chain, for anyone checking a record: the transaction
// must be a finalized RegisterData whose data is the CBOR text `boreal:<sha256 hex>`, exactly as
// the testnet adapter's `anchor()` writes it (`cborText` in testnet.ts).

export type AnchorNetwork = "testnet" | "mainnet";

/** The data an anchor registers for a hash: CBOR major type 3 (text), `boreal:<hash>`. */
export function anchorPayload(hash: string): string {
  const bytes = Buffer.from(`boreal:${hash}`, "utf8");
  const head = bytes.length < 24 ? [0x60 + bytes.length] : [0x78, bytes.length];
  return Buffer.concat([Buffer.from(head), bytes]).toString("hex");
}

export interface AnchorReading {
  txHash: string;
  /** finalized: on chain for good. pending: seen, not final yet. missing: the node doesn't know it. */
  status: "finalized" | "pending" | "missing";
  /** The registered data held exactly `boreal:<expected hash>`. */
  matches: boolean;
  /** The hash the anchor holds, when it is a boreal anchor. */
  anchoredHash: string | null;
  sender: string | null;
  blockHash: string | null;
  /** The block's time, when finalized. */
  at: string | null;
  explorer: string;
}

/** A transaction's page on CCDExplorer. */
export function ccdExplorerUrl(network: AnchorNetwork, txHash: string): string {
  return `https://ccdexplorer.io/${network}/transaction/${txHash}`;
}

function decodeAnchor(dataHex: string): string | null {
  const bytes = Buffer.from(dataHex, "hex");
  let offset = 0;
  let length = -1;
  if (bytes[0]! >= 0x60 && bytes[0]! < 0x78) [offset, length] = [1, bytes[0]! - 0x60];
  else if (bytes[0] === 0x78) [offset, length] = [2, bytes[1]!];
  if (length < 0 || bytes.length !== offset + length) return null;
  const text = bytes.subarray(offset).toString("utf8");
  const match = /^boreal:([0-9a-f]{64})$/.exec(text);
  return match ? match[1]! : null;
}

function grpcFor(network: AnchorNetwork): ConcordiumGRPCClient {
  const host = network === "mainnet" ? "grpc.mainnet.concordium.software" : "grpc.testnet.concordium.com";
  return new ConcordiumGRPCNodeClient(host, 20000, credentials.createSsl(), { timeout: 15_000 });
}

/** Looks an anchor transaction up on the chain and checks it registered `expectedHash`. */
export async function readAnchor(
  network: AnchorNetwork,
  txHash: string,
  expectedHash: string,
  client: ConcordiumGRPCClient = grpcFor(network),
): Promise<AnchorReading> {
  const explorer = ccdExplorerUrl(network, txHash);
  const empty = { txHash, matches: false, anchoredHash: null, sender: null, blockHash: null, at: null, explorer };
  if (!/^[0-9a-f]{64}$/.test(txHash)) return { ...empty, status: "missing" };
  let item: Awaited<ReturnType<ConcordiumGRPCClient["getBlockItemStatus"]>>;
  try {
    item = await client.getBlockItemStatus(TransactionHash.fromHexString(txHash));
  } catch (error) {
    if (/not ?found/i.test(error instanceof Error ? error.message : String(error))) return { ...empty, status: "missing" };
    throw error;
  }
  if (item.status !== "finalized") return { ...empty, status: item.status === "received" ? "pending" : "pending" };
  const outcome = item.outcome as unknown as {
    blockHash: { toString(): string } | string;
    summary: { transactionType?: string; sender?: AccountAddress.Type; dataRegistered?: { data: string } };
  };
  const blockHash = typeof outcome.blockHash === "string" ? outcome.blockHash : outcome.blockHash.toString();
  const anchoredHash = outcome.summary.transactionType === "registerData" && outcome.summary.dataRegistered ? decodeAnchor(outcome.summary.dataRegistered.data) : null;
  let at: string | null = null;
  try {
    const info = await client.getBlockInfo(outcome.blockHash as Parameters<ConcordiumGRPCClient["getBlockInfo"]>[0]);
    at = info.blockSlotTime.toISOString();
  } catch {
    // The time is a nicety; the anchor itself is what matters.
  }
  return {
    txHash,
    status: "finalized",
    matches: anchoredHash === expectedHash,
    anchoredHash,
    sender: outcome.summary.sender ? AccountAddress.toBase58(outcome.summary.sender) : null,
    blockHash,
    at,
    explorer,
  };
}
