// One-off: register or re-pin a site's own entry in the testnet Agent Registry, signed with the
// demo owner key from .env.local (testnet only). Usage:
//   tsx --env-file=../../.env.local scripts/register-site.ts register <card url> <sha256>
//   tsx --env-file=../../.env.local scripts/register-site.ts pin <token id> <card url> <sha256>
import {
  AccountAddress,
  AccountTransactionType,
  buildBasicAccountSigner,
  CcdAmount,
  ContractAddress,
  Energy,
  Parameter,
  ReceiveName,
  serializeTypeValue,
  signTransaction,
  TransactionExpiry,
  TransactionHash,
} from "@concordium/web-sdk";
import { ConcordiumGRPCNodeClient, credentials } from "@concordium/web-sdk/nodejs";

import { readRegistration } from "../src/registry";
import { REGISTER_PARAMETER_SCHEMA, registerParameter } from "../src/wallet";

const [mode, ...args] = process.argv.slice(2);
const key = process.env.CONCORDIUM_DEMO_OWNER_KEY;
const account = process.env.CONCORDIUM_DEMO_OWNER_ACCOUNT;
if (!key || !account) throw new Error("CONCORDIUM_DEMO_OWNER_KEY and _ACCOUNT must be set");

const client = new ConcordiumGRPCNodeClient("grpc.testnet.concordium.com", 20000, credentials.createSsl(), { timeout: 15_000 });
const sender = AccountAddress.fromBase58(account);

function setUriParameter(tokenId: bigint, uri: string, hash: string): Parameter.Type {
  // setAgentURI: { token_id (CIS-2 TokenIdVec: u8 length, then the u64 LE), agent_uri: Option<String>, metadata_hash: Option<[u8;32]> }
  const id = Buffer.alloc(8);
  id.writeBigUInt64LE(tokenId);
  const u = Buffer.from(uri, "utf8");
  const len = Buffer.alloc(4);
  len.writeUInt32LE(u.length);
  return Parameter.fromBuffer(Uint8Array.from(Buffer.concat([Buffer.from([8]), id, Buffer.from([1]), len, u, Buffer.from([1]), Buffer.from(hash, "hex")])).buffer);
}

async function send(receive: string, message: Parameter.Type) {
  const { nonce } = await client.getNextAccountNonce(sender);
  const tx = {
    header: { sender, nonce, expiry: TransactionExpiry.futureMinutes(10) },
    type: AccountTransactionType.Update,
    payload: {
      amount: CcdAmount.zero(),
      address: ContractAddress.create(12802, 0),
      receiveName: ReceiveName.fromString(receive),
      maxContractExecutionEnergy: Energy.create(30_000),
      message,
    },
  };
  const signature = await signTransaction(tx, buildBasicAccountSigner(key!));
  const hash = await client.sendAccountTransaction(tx, signature);
  const hex = TransactionHash.toHexString(hash);
  console.log("sent", hex);
  return hex;
}

if (mode === "register") {
  const [uri, sha] = args;
  const message = serializeTypeValue(registerParameter(uri!, sha!), REGISTER_PARAMETER_SCHEMA.buffer as ArrayBuffer);
  const tx = await send("CIS-8004.register", message);
  const result = await readRegistration("testnet", tx, { grpc: client, waitMs: 90_000 });
  console.log(JSON.stringify(result, (_k, v) => (typeof v === "bigint" ? v.toString() : v)));
} else if (mode === "pin") {
  const [tokenId, uri, sha] = args;
  const tx = await send("CIS-8004.setAgentURI", setUriParameter(BigInt(tokenId!), uri!, sha!));
  const outcome = await client.waitForTransactionFinalization(TransactionHash.fromHexString(tx), 90_000);
  console.log("finalized", (outcome.summary as { transactionType?: string }).transactionType);
} else {
  throw new Error("mode must be register or pin");
}
