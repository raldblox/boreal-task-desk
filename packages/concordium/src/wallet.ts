// Browser-safe: what the /pay page hands the Concordium Wallet for Web to pay a task in CCD.
// Imports only the SDK's main entry (no gRPC, no Node), so client components can use it.

import { AccountAddress, AccountTransactionType, CcdAmount, ContractAddress, DataBlob, Energy, ReceiveName } from "@concordium/web-sdk";

/** The part of the wallet's injected API (`window.concordium`) that sends a transaction. */
export type WalletSender = {
  sendTransaction(accountAddress: string, type: AccountTransactionType, payload: unknown): Promise<string>;
};

/** One task's payment, as the page gets it from the server's requirement. */
export interface WalletTransfer {
  taskId: string;
  /** Escrow, the requirement's `payTo`. */
  payTo: string;
  /** microCCD, as a decimal string (the requirement's `amount`). */
  amount: string;
  /** The memo's bytes, hex: the task's funding memo as CBOR text. */
  memoHex: string;
}

/**
 * Asks the wallet to send one CCD transfer with the task's memo to escrow, from the owner's
 * connected account. The owner approves it in the wallet (and pays its small CCD fee); the
 * returned hash is what the server confirms against the chain.
 */
export async function sendWalletTransfer(wallet: WalletSender, account: string, transfer: WalletTransfer): Promise<string> {
  if (!/^[0-9a-f]*$/i.test(transfer.memoHex) || transfer.memoHex.length % 2) throw new Error("memo must be hex");
  const memo = Uint8Array.from(transfer.memoHex.match(/../g)!.map((b) => parseInt(b, 16)));
  const payload = {
    amount: CcdAmount.fromMicroCcd(BigInt(transfer.amount)),
    toAddress: AccountAddress.fromBase58(transfer.payTo),
    memo: new DataBlob(memo.buffer),
  };
  return wallet.sendTransaction(account, AccountTransactionType.TransferWithMemo, payload);
}

/** microCCD as CCD for people: "117" or "117.5". */
export function ccdText(microCcd: string): string {
  const units = BigInt(microCcd);
  const whole = units / BigInt(1_000_000);
  const frac = (units % BigInt(1_000_000)).toString().padStart(6, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole.toString();
}

// ---- Registering an agent in Concordium's Agent Registry, from the owner's wallet ----

/** The CIS-8004 registry contract on each network (same as REGISTRY_CONTRACTS, kept here browser-safe). */
export const REGISTRY_CIS8004: Record<"testnet" | "mainnet", { index: number; subindex: number }> = {
  testnet: { index: 12802, subindex: 0 },
  mainnet: { index: 10082, subindex: 0 },
};

/** The wallet's injected API, with the parameters and schema a contract update takes. */
export type WalletUpdater = {
  sendTransaction(
    accountAddress: string,
    type: AccountTransactionType,
    payload: unknown,
    parameters?: unknown,
    schema?: { type: "parameter" | "module"; value: string },
  ): Promise<string>;
};

const u32 = (n: number) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];
const schemaName = (name: string) => [...u32(name.length), ...Array.from(name, (c) => c.charCodeAt(0))];
// Concordium schema type tags (concordium-contracts-common): Unit 0, U8 2, Array 19, Struct 20,
// Enum 21, String 22, List 16; fields Named 0, Unnamed 1, None 2; size U32 = 2.
const NONE = [...schemaName("None"), 2];
const option = (inner: number[]) => [21, ...u32(2), ...NONE, ...schemaName("Some"), 1, ...u32(1), ...inner];

/**
 * The type schema of CIS-8004 `register`'s parameter: `{ agent_uri: Option<String>, metadata_hash:
 * Option<[u8; 32]>, external_reference: Option<…>, initial_metadata: Vec<…> }`. boreal.work only
 * ever sends the URI and hash (no external reference, no metadata), so those two are typed just
 * enough to serialize `None` and `[]`; the bytes match the registry's own `build_register`.
 */
export const REGISTER_PARAMETER_SCHEMA: Uint8Array = Uint8Array.from([
  20, 0, ...u32(4),
  ...schemaName("agent_uri"), ...option([22, 2]),
  ...schemaName("metadata_hash"), ...option([19, ...u32(32), 2]),
  ...schemaName("external_reference"), 21, ...u32(1), ...NONE,
  ...schemaName("initial_metadata"), 16, 2, 0,
]);

/** The parameter, as JSON for the schema above. */
export function registerParameter(agentUri: string, metadataHashHex: string) {
  if (!/^[0-9a-f]{64}$/i.test(metadataHashHex)) throw new Error("the card hash must be 32 bytes of hex");
  return {
    agent_uri: { Some: [agentUri] },
    metadata_hash: { Some: [metadataHashHex.match(/../g)!.map((b) => parseInt(b, 16))] },
    external_reference: { None: [] },
    initial_metadata: [],
  };
}

const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

/**
 * Asks the wallet to register a new agent in the Agent Registry from the owner's connected account:
 * CIS-8004 `register` with the card's URL and SHA-256. The owner approves it in the wallet and pays
 * its small CCD fee; the new agent's NFT is minted to them. The returned hash is what the server reads.
 */
export async function sendRegisterAgent(
  wallet: WalletUpdater,
  account: string,
  registration: { network: "testnet" | "mainnet"; agentUri: string; cardSha256: string },
): Promise<string> {
  const { index, subindex } = REGISTRY_CIS8004[registration.network];
  const payload = {
    amount: CcdAmount.zero(),
    address: ContractAddress.create(index, subindex),
    receiveName: ReceiveName.fromString("CIS-8004.register"),
    maxContractExecutionEnergy: Energy.create(30_000),
  };
  return wallet.sendTransaction(account, AccountTransactionType.Update, payload, registerParameter(registration.agentUri, registration.cardSha256), {
    type: "parameter",
    value: base64(REGISTER_PARAMETER_SCHEMA),
  });
}
