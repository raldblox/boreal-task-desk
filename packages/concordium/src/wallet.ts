// Browser-safe: what the /pay page hands the Concordium Wallet for Web to pay a task in CCD.
// Imports only the SDK's main entry (no gRPC, no Node), so client components can use it.

import { AccountAddress, AccountTransactionType, CcdAmount, DataBlob } from "@concordium/web-sdk";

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
