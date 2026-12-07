"use client";

import { sendWalletTransfer, type WalletSender, type WalletTransfer } from "@boreal/concordium/wallet";
import { Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { fundAgentTaskWithConcordium, fundOwnTaskWithConcordium } from "@/app/pay/actions";
import { detectWallet, oncePromptCloses, STORE_URL } from "@/components/concordium-wallet-sign-in";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

type Paid = { taskId: string; txHash: string };

/**
 * The owner pays their agent's tasks from the Concordium Wallet for Web: one CCD transfer per
 * task, each to escrow with that task's memo, each approved in the wallet. Each task is funded
 * as soon as its own transfer is final, so a later refusal never undoes an earlier one.
 */
export function PayTasksWithConcordium({
  agentName,
  own = false,
  total,
  transfers,
}: {
  /** Whose tasks these are: the agent's name, shown once they're paid. */
  agentName: string;
  /** The person's own task, posted on /post, rather than their agent's. */
  own?: boolean;
  /** "$11.70 (117 test CCD)". */
  total: string;
  transfers: (WalletTransfer & { label: string })[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [paid, setPaid] = useState<Paid[]>([]);
  const [failed, setFailed] = useState<{ taskId: string; reason: string }[]>([]);
  // A task whose transfer was sent is never offered again, funded or not: its CCD already left the wallet.
  const left = transfers.filter((t) => !paid.some((p) => p.taskId === t.taskId) && !failed.some((f) => f.taskId === t.taskId));

  async function pay() {
    setError(null);
    setMissing(false);
    const wallet = await detectWallet();
    if (!wallet) {
      setMissing(true);
      return;
    }
    try {
      setBusy("Connect in the wallet…");
      const account = await oncePromptCloses(() => wallet.connect());
      if (!account) throw new Error("No account was connected.");
      for (const [i, t] of left.entries()) {
        setBusy(left.length === 1 ? `Approve ${t.label} in the wallet…` : `Approve payment ${i + 1} of ${left.length} (${t.label}) in the wallet…`);
        const txHash = await oncePromptCloses(() => sendWalletTransfer(wallet as unknown as WalletSender, account, t));
        setBusy("Waiting for Concordium to finalize it (about 10 seconds)…");
        const done = await (own ? fundOwnTaskWithConcordium : fundAgentTaskWithConcordium)(t.taskId, txHash);
        if ("error" in done) throw new Error(done.error);
        if (done.failed.length) setFailed((f) => [...f, ...done.failed]);
        else setPaid((p) => [...p, { taskId: t.taskId, txHash }]);
      }
      setBusy(null);
      if (own) router.refresh(); // the task page moves on to the next step
    } catch (e) {
      const text = e instanceof Error ? e.message : "";
      setError(/reject|cancel|closed|denied/i.test(text) || !text ? "Nothing more was sent. Try again when you're ready." : text);
      setBusy(null);
    }
  }

  const done = left.length === 0;

  return (
    <div className="flex flex-col gap-3 text-sm">
      {paid.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="font-medium text-primary">
            Paid. {paid.length === 1 ? "1 task is" : `${paid.length} tasks are`} funded and being checked
            {own ? "." : `; ${agentName} sees it on its next check.`}
          </p>
          {paid.map((p) => (
            <a
              key={p.txHash}
              href={`https://ccdexplorer.io/testnet/transaction/${p.txHash}`}
              target="_blank"
              rel="noreferrer"
              className="w-fit text-primary underline-offset-4 hover:underline"
            >
              The payment on CCDExplorer
            </a>
          ))}
        </div>
      )}
      {failed.length > 0 && (
        <Alert variant="destructive">
          <AlertDescription>
            {failed.length === 1 ? "1 task wasn't" : `${failed.length} tasks weren't`} funded: {failed[0]!.reason}. Its CCD is in escrow; ask
            boreal.work to return it.
          </AlertDescription>
        </Alert>
      )}
      {!done && (
        <Button onClick={pay} disabled={busy !== null} className="h-auto min-h-10 w-fit gap-2 whitespace-normal">
          <Wallet className="size-4" aria-hidden />
          {busy ?? `Pay ${total} with Concordium Wallet`}
        </Button>
      )}
      {missing && (
        <Alert>
          <AlertDescription>
            Install the{" "}
            <a href={STORE_URL} target="_blank" rel="noreferrer" className="underline underline-offset-2">
              Concordium Wallet for Web
            </a>{" "}
            in this browser, switch it to Testnet, then come back to this page.
          </AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
