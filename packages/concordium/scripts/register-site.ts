// Register, re-pin or revoke boreal.work's own agents in the testnet Agent Registry (testnet
// only), signed with a key from .env.local: the anchor account (--as anchor, the default) or the
// demo owner (--as demo). Run from packages/concordium:
//   tsx --env-file=../../.env.local scripts/register-site.ts cards <site>
//   tsx --env-file=../../.env.local scripts/register-site.ts register <card url> [--as demo]
//   tsx --env-file=../../.env.local scripts/register-site.ts pin <token id> <card url> [--as demo]
//   tsx --env-file=../../.env.local scripts/register-site.ts revoke <token id> [reason] [--as demo]
// register and pin fetch the card from its URL and pin the SHA-256 of the bytes actually served.
import { createHash } from "node:crypto";

import {
  AccountAddress,
  AccountTransactionType,
  buildBasicAccountSigner,
  CcdAmount,
  ContractAddress,
  ContractName,
  EntrypointName,
  Energy,
  Parameter,
  ReceiveName,
  serializeTypeValue,
  serializeUpdateContractParameters,
  signTransaction,
  TransactionExpiry,
  TransactionHash,
} from "@concordium/web-sdk";
import { ConcordiumGRPCNodeClient, credentials } from "@concordium/web-sdk/nodejs";

import { readRegistration } from "../src/registry";
import { REGISTER_PARAMETER_SCHEMA, registerParameter } from "../src/wallet";

const argv = process.argv.slice(2);
const asIndex = argv.indexOf("--as");
const signer = asIndex >= 0 ? argv.splice(asIndex, 2)[1] : "anchor";
const [mode, ...args] = argv;

const ROLES = ["screener", "reviewer", "dispute-panelist"] as const;

const client = new ConcordiumGRPCNodeClient("grpc.testnet.concordium.com", 20000, credentials.createSsl(), { timeout: 15_000 });
const REGISTRY = ContractAddress.create(12802, 0);

function account() {
  const prefix = signer === "demo" ? "CONCORDIUM_DEMO_OWNER" : signer === "anchor" ? "CONCORDIUM_ANCHOR" : null;
  if (!prefix) throw new Error("--as must be anchor or demo");
  const key = process.env[`${prefix}_KEY`];
  const address = process.env[`${prefix}_ACCOUNT`];
  if (!key || !address) throw new Error(`${prefix}_KEY and ${prefix}_ACCOUNT must be set`);
  if (process.env.CONCORDIUM_NETWORK && process.env.CONCORDIUM_NETWORK !== "testnet") throw new Error("testnet only");
  return { key, sender: AccountAddress.fromBase58(address) };
}

/** The card's served bytes and their SHA-256: what the registry must pin. */
async function served(url: string) {
  const response = await fetch(url, { headers: { "cache-control": "no-cache" } });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  const body = await response.text();
  const sha256 = createHash("sha256").update(body, "utf8").digest("hex");
  const header = response.headers.get("x-card-sha256");
  if (header && header !== sha256) throw new Error(`${url}: x-card-sha256 ${header} differs from the bytes' ${sha256}`);
  return { body, sha256 };
}

/** A CIS-2 TokenIdVec for a u64 id: u8 length 8, then the id little-endian. */
function tokenId(id: bigint): Buffer {
  const bytes = Buffer.alloc(8);
  bytes.writeBigUInt64LE(id);
  return Buffer.concat([Buffer.from([8]), bytes]);
}

const parameter = (buffer: Buffer) => Parameter.fromBuffer(Uint8Array.from(buffer).buffer);

function setUriParameter(id: bigint, uri: string, hash: string): Parameter.Type {
  // setAgentURI: { token_id, agent_uri: Option<String>, metadata_hash: Option<[u8;32]> }
  const u = Buffer.from(uri, "utf8");
  const len = Buffer.alloc(4);
  len.writeUInt32LE(u.length);
  return parameter(Buffer.concat([tokenId(id), Buffer.from([1]), len, u, Buffer.from([1]), Buffer.from(hash, "hex")]));
}

async function send(receive: string, message: Parameter.Type) {
  const { key, sender } = account();
  // Dry run first: a refused call costs nothing and says why.
  const dry = await client.invokeContract({ contract: REGISTRY, invoker: sender, method: ReceiveName.fromString(receive), parameter: message });
  if (dry.tag === "failure") throw new Error(`${receive} would fail: ${JSON.stringify(dry.reason, (_k, v) => (typeof v === "bigint" ? v.toString() : v))}`);
  const { nonce } = await client.getNextAccountNonce(sender);
  const tx = {
    header: { sender, nonce, expiry: TransactionExpiry.futureMinutes(10) },
    type: AccountTransactionType.Update,
    payload: {
      amount: CcdAmount.zero(),
      address: REGISTRY,
      receiveName: ReceiveName.fromString(receive),
      maxContractExecutionEnergy: Energy.create(30_000),
      message,
    },
  };
  const signature = await signTransaction(tx, buildBasicAccountSigner(key));
  const hex = TransactionHash.toHexString(await client.sendAccountTransaction(tx, signature));
  console.log(`sent ${receive} from ${sender.address}: ${hex}`);
  return hex;
}

async function finalized(tx: string) {
  const outcome = await client.waitForTransactionFinalization(TransactionHash.fromHexString(tx), 90_000);
  const summary = outcome.summary as { transactionType?: string; rejectReason?: unknown };
  if (summary.transactionType === "failed") throw new Error(`rejected: ${JSON.stringify(summary.rejectReason)}`);
  console.log("finalized");
}

if (mode === "cards") {
  const site = (args[0] ?? "").replace(/\/+$/, "");
  if (!site) throw new Error("cards <site>, e.g. https://concordium.boreal.work");
  for (const [role, url] of [["desk", `${site}/.well-known/agent-card.json`], ...ROLES.map((r) => [r, `${site}/team/${r}/agent-card.json`])]) {
    const { body, sha256 } = await served(url!);
    console.log(`${role!.padEnd(17)} ${(JSON.parse(body) as { name: string }).name}\n  ${url}\n  ${sha256}`);
  }
} else if (mode === "register") {
  const [uri] = args;
  const { sha256 } = await served(uri!);
  const tx = await send("CIS-8004.register", serializeTypeValue(registerParameter(uri!, sha256), REGISTER_PARAMETER_SCHEMA.buffer as ArrayBuffer));
  const result = await readRegistration("testnet", tx, { grpc: client, waitMs: 90_000 });
  console.log(JSON.stringify(result, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2));
} else if (mode === "pin") {
  const [id, uri] = args;
  const { sha256 } = await served(uri!);
  await finalized(await send("CIS-8004.setAgentURI", setUriParameter(BigInt(id!), uri!, sha256)));
  console.log(`pinned ${uri} at ${sha256}`);
} else if (mode === "revoke") {
  // revoke: { token_id, reason: Option<String> }, serialized with the contract's own schema.
  const [id, reason] = args;
  const info = await client.getInstanceInfo(REGISTRY);
  const schema = await client.getEmbeddedSchema(info.sourceModule);
  const message = serializeUpdateContractParameters(
    ContractName.fromString("CIS-8004"),
    EntrypointName.fromString("revoke"),
    { token_id: tokenId(BigInt(id!)).subarray(1).toString("hex"), reason: reason ? { Some: [reason] } : { None: [] } },
    schema!.buffer as ArrayBuffer,
  );
  await finalized(await send("CIS-8004.revoke", message));
  console.log(`revoked agent ${id}`);
} else {
  throw new Error("mode must be cards, register, pin or revoke");
}
