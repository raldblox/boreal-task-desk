"use client";

import { POLICY } from "@boreal/core";
import { BadgeCheck } from "lucide-react";
import { useActionState, useState } from "react";

import { sendRegisterAgent, type WalletUpdater } from "@boreal/concordium/wallet";

import type { LinkActionState, RegistrationResult, RegistrationStart } from "@/app/link/actions";
import {
  detectWallet,
  oncePromptCloses,
  STORE_URL,
} from "@/components/concordium-wallet-sign-in";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Action = (
  prev: LinkActionState,
  form: FormData,
) => Promise<LinkActionState>;

interface Props {
  action: Action;
  agentName: string;
  /** The message the badge owner signs, with {badge} where the badge goes. */
  proofTemplate: string;
  myAgents: { id: string; name: string }[];
  maxTaskBudget: number;
  maxDailySpend: number;
  /** The Concordium integration is on: owners can prove their agent's Verified by Concordium badge. */
  badges: boolean;
  /** What unlocks the full limits here, as a phrase ("once your PayPal account is verified by PayPal"). */
  verifiedBy: string;
  /** The Agent Registry badge the agent said is its own, filled in for the owner to prove. */
  agentBadge?: string | null;
  /** The Concordium network this site checks badges on. */
  network: "mainnet" | "testnet";
  /** PayPal is on here; off, there's no saved account and so no spending mode to choose. */
  paypal?: boolean;
  /** Registering the agent in the Agent Registry from here: host its card, then read the wallet's transaction. */
  register?: {
    start: () => Promise<RegistrationStart>;
    confirm: (txHash: string) => Promise<RegistrationResult>;
  };
}

const dollars = (cents: number) => (cents / 100).toFixed(2);

export function ApproveLinkForm({
  action,
  agentName,
  proofTemplate,
  myAgents,
  maxTaskBudget,
  maxDailySpend,
  badges,
  verifiedBy,
  agentBadge,
  network,
  paypal = true,
  register,
}: Props) {
  const [state, formAction, pending] = useActionState(action, null);
  const [badge, setBadge] = useState(badges ? (agentBadge ?? "") : "");
  const [proof, setProof] = useState<{
    badge: string;
    account: string;
    signature: string;
    /** Set when the owner registered the agent here: the transaction is the proof. */
    registerTx?: string;
  } | null>(null);
  const [proofError, setProofError] = useState<string | null>(null);
  const [signing, setSigning] = useState(false);
  const signedFor = proof && proof.badge === badge.trim() ? proof : null;
  const [registering, setRegistering] = useState<string | null>(null);

  async function registerAgent() {
    if (!register) return;
    setProofError(null);
    setRegistering("Waiting for the wallet…");
    try {
      const wallet = await detectWallet();
      if (!wallet) {
        setProofError("missing");
        return;
      }
      const account = await wallet.connect();
      if (!account) throw new Error("The wallet didn't share an account.");
      const start = await register.start();
      if ("error" in start) throw new Error(start.error);
      const txHash = await oncePromptCloses(() =>
        sendRegisterAgent(wallet as unknown as WalletUpdater, account, start),
      );
      setRegistering("Registering on Concordium…");
      const done = await register.confirm(txHash);
      if ("error" in done) throw new Error(done.error);
      setBadge(done.badge);
      setProof({ badge: done.badge, account: done.account, signature: "", registerTx: txHash });
    } catch (e) {
      setProofError(
        e instanceof Error && e.message ? e.message : "The wallet didn't send the registration.",
      );
    } finally {
      setRegistering(null);
    }
  }

  async function signBadge() {
    setProofError(null);
    setSigning(true);
    try {
      const wallet = await detectWallet();
      if (!wallet) {
        setProofError("missing");
        return;
      }
      const account = await wallet.connect();
      if (!account) throw new Error("The wallet didn't share an account.");
      const message = proofTemplate.replace("{badge}", badge.trim());
      const signature = await wallet.signMessage(account, message);
      setProof({
        badge: badge.trim(),
        account,
        signature: JSON.stringify(signature),
      });
    } catch (e) {
      setProofError(
        e instanceof Error && e.message ? e.message : "The wallet didn't sign.",
      );
    } finally {
      setSigning(false);
    }
  }

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Label htmlFor="name">Agent name</Label>
        <Input
          id="name"
          name="name"
          defaultValue={agentName}
          maxLength={80}
          required
        />
      </div>

      {myAgents.length > 0 && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="replaceAgentId">Is this one of your agents?</Label>
          <select
            id="replaceAgentId"
            name="replaceAgentId"
            defaultValue="new"
            className="h-9 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <option value="new">No, it&apos;s a new agent</option>
            {myAgents.map((a) => (
              <option key={a.id} value={a.id}>
                Yes: {a.name} (gets a new key; its old one stops working)
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="maxTaskBudget">Most it can pay per task (USD)</Label>
          <Input
            id="maxTaskBudget"
            name="maxTaskBudget"
            inputMode="decimal"
            defaultValue={dollars(Math.min(1_000, maxTaskBudget))}
            required
          />
          <p className="text-xs text-muted-foreground">
            Up to ${dollars(maxTaskBudget)} {verifiedBy}; $
            {dollars(POLICY.unverifiedTaskBudget)} until then.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="maxDailySpend">Most it can spend per day (USD)</Label>
          <Input
            id="maxDailySpend"
            name="maxDailySpend"
            inputMode="decimal"
            defaultValue={dollars(Math.min(5_000, maxDailySpend))}
            required
          />
          <p className="text-xs text-muted-foreground">
            Up to ${dollars(maxDailySpend)} {verifiedBy}; $
            {dollars(POLICY.unverifiedDailySpend)} until then.
          </p>
        </div>
      </div>

      {!paypal && <input type="hidden" name="spendingMode" value="auto" />}
      {paypal && (
      <fieldset className="flex flex-col gap-2 text-sm">
        <legend className="mb-1 font-medium">When it pays from your saved PayPal account</legend>
        <p className="mb-1 text-xs text-muted-foreground">
          Saving your PayPal account lets boreal.work place holds on it later without PayPal asking you again. This choice decides whether
          your agent needs your OK first. You can change it any time on My account.
        </p>
        <label className="flex items-start gap-2">
          <input type="radio" name="spendingMode" value="ask" defaultChecked className="mt-0.5" />
          <span>
            <span className="font-medium">Ask me each time.</span> Nothing is held on my PayPal account until I approve that payment, from
            a link my agent sends me.
          </span>
        </label>
        <label className="flex items-start gap-2">
          <input type="radio" name="spendingMode" value="auto" className="mt-0.5" />
          <span>
            <span className="font-medium">Pay on its own.</span> boreal.work may hold money on my saved PayPal account for this agent&apos;s
            tasks without asking me, up to the limits above.
          </span>
        </label>
      </fieldset>
      )}

      {badges && (
        <div className="flex flex-col gap-3 rounded-xl border bg-muted/40 p-4">
          <div className="flex items-center gap-2">
            <BadgeCheck className="size-4 text-primary" />
            <p className="text-sm font-medium">
              Verified by Concordium badge (optional, Concordium integration)
            </p>
          </div>
          <p className="text-sm text-muted-foreground">
            {agentBadge
              ? `${agentName} says this is its badge in Concordium’s Agent Registry (${network}). Sign with the Concordium Wallet for Web account that owns it. `
              : `If your agent is in Concordium’s Agent Registry (${network}), enter its badge and sign with the Concordium Wallet for Web account that owns it. `}
            Workers then see its tasks as posted by a verified agent, and it can
            use your full limits.
          </p>
          <Label htmlFor="badge" className="sr-only">
            Agent Registry badge
          </Label>
          <Input
            id="badge"
            name="badge"
            value={badge}
            onChange={(e) => setBadge(e.target.value)}
            placeholder="Badge, e.g. Mf22soLh1NuZYFgBK8iSs"
            autoComplete="off"
            spellCheck={false}
          />
          {!badge.trim() && register && (
            <div className="flex flex-col gap-2 border-t pt-3">
              <p className="text-sm text-muted-foreground">
                Not registered yet? Register it now from your Concordium
                Wallet: one approval and a small CCD fee. boreal.work hosts
                its agent card, and the badge is yours.
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={registerAgent}
                disabled={!!registering}
                className="w-full sm:w-fit"
              >
                {registering ?? "Register it in the Agent Registry"}
              </Button>
            </div>
          )}
          {badge.trim() &&
            (signedFor ? (
              <p className="text-sm text-primary">
                {signedFor.registerTx ? "Registered by" : "Signed by"}{" "}
                {signedFor.account.slice(0, 6)}…
                {signedFor.account.slice(-4)}
              </p>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={signBadge}
                disabled={signing}
                className="w-full sm:w-fit"
              >
                {signing
                  ? "Waiting for the wallet…"
                  : "Sign with Concordium Wallet"}
              </Button>
            ))}
          {proofError === "missing" ? (
            <p className="text-sm text-muted-foreground">
              The Concordium Wallet for Web isn&apos;t installed here.{" "}
              <a
                href={STORE_URL}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-primary underline"
              >
                Get it for Chrome
              </a>
              .
            </p>
          ) : (
            proofError && (
              <p className="text-sm text-destructive">{proofError}</p>
            )
          )}
          <input
            type="hidden"
            name="badgeAccount"
            value={signedFor?.account ?? ""}
          />
          <input
            type="hidden"
            name="badgeSignature"
            value={signedFor?.signature ?? ""}
          />
          <input
            type="hidden"
            name="registerTx"
            value={signedFor?.registerTx ?? ""}
          />
        </div>
      )}

      {state?.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      <Button
        type="submit"
        size="lg"
        disabled={pending || (!!badge.trim() && !signedFor)}
        className="h-11 text-base"
      >
        {pending ? "Approving…" : "Approve and give it a key"}
      </Button>
    </form>
  );
}
