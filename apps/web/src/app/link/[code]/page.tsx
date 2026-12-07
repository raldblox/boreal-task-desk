import type { Metadata } from "next";
import { POLICY } from "@boreal/core";
import { badgeProofMessage } from "@boreal/concordium";
import { DeskError, normaliseLinkCode } from "@boreal/desk";
import { Bot, CheckCircle2, XCircle } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { approveLink, confirmRegistration, denyLink, startRegistration } from "@/app/link/actions";
import { ApproveLinkForm } from "@/app/link/approve-form";
import { NETWORK } from "@/content/agent-guide";
import { LoadingPanel } from "@/components/loader";
import { FundAgentWallet } from "@/components/connect-wallet";
import { Container, PageHero } from "@/components/page";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { getAddons, verification } from "@/server/addons";
import { agentWallet } from "@/server/agent-wallet";
import { getDesk, paymentRails } from "@/server/desk";
import { paypalAccounts } from "@/server/paypal-accounts";
import { workerFromSession } from "@/server/session";

export const metadata: Metadata = { title: "Link an agent", robots: { index: false, follow: false } };


/** Desk errors are lower-case clauses; show one as a sentence. */
const sentence = (message: string) => `${message.charAt(0).toUpperCase()}${message.slice(1).replace(/\.?$/, ".")}`;

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ done?: string; agent?: string }> };

/** After approval: fund the agent's own NEAR wallet, when it named one and the NEAR rail is on. */
async function FundOnNear({ agentId }: { agentId: string }) {
  const worker = await workerFromSession();
  if (!worker || worker.role !== "worker") return null;
  const agent = await getDesk().ownerAgentWallet(worker.workerId, agentId).catch(() => null);
  const wallet = agent ? await agentWallet(agent.nearAccount) : null;
  if (!agent || !wallet) return null;
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-muted/40 p-4">
      <p className="font-medium">Let it pay with USDC on NEAR</p>
      <p className="text-sm text-muted-foreground">
        {agent.name} pays for tasks from its own NEAR wallet,{" "}
        <span className="font-mono text-xs">{wallet.account.length > 24 ? `${wallet.account.slice(0, 10)}…${wallet.account.slice(-6)}` : wallet.account}</span>
        . Fund it once from your wallet: it can never spend more than you send, and never more than its limits here.
      </p>
      <FundAgentWallet agentName={agent.name} wallet={wallet} />
    </div>
  );
}

async function LinkRequest({ params, searchParams }: Props) {
  const code = normaliseLinkCode(decodeURIComponent((await params).code));
  const { done, agent } = await searchParams;

  if (done === "approved" || done === "denied") {
    // canSaveAccounts reads the clock (its cached PayPal token), so render at request time.
    await connection();
    const approved = done === "approved";
    return (
      <div className="flex flex-col items-start gap-4 rounded-2xl border bg-card p-6">
        {approved ? <CheckCircle2 className="size-8 text-primary" /> : <XCircle className="size-8 text-muted-foreground" />}
        <h2 className="text-3xl font-light tracking-[-0.03em]">{approved ? "Approved" : "Denied"}</h2>
        <p className="text-muted-foreground">
          {approved
            ? "Your agent picks up its key the next time it checks, usually within seconds, and can post tasks for verified workers right away, within the limits you set."
            : "The agent won't get a key from this request. If that was a mistake, ask it to connect again."}
        </p>
        {approved && agent && paymentRails().includes("paypal") && (await paypalAccounts()?.canSaveAccounts()) && (
          <div className="flex flex-col gap-2 rounded-xl border bg-muted/40 p-4">
            <p className="font-medium">Let it pay with your PayPal</p>
            <p className="text-sm text-muted-foreground">
              Approve once on PayPal and your agent funds its tasks from your account, within its limits, without asking
              you each time. Money is only held until a task passes, and returned if it doesn&apos;t.
            </p>
            <a href={`/paypal/save/${encodeURIComponent(agent)}`} className={buttonVariants({ className: "w-full sm:w-fit" })}>
              Connect PayPal
            </a>
          </div>
        )}
        {approved && agent && (
          <Suspense fallback={null}>
            <FundOnNear agentId={agent} />
          </Suspense>
        )}
        <Link href="/me" className={buttonVariants({ variant: "outline" })}>
          {approved && agent ? "Skip for now" : "Go to my account"}
        </Link>
      </div>
    );
  }

  const worker = await workerFromSession();
  if (!worker || worker.role !== "worker") redirect(`/signin?next=/link/${code}`);

  const desk = getDesk();
  let link;
  let myAgents;
  try {
    link = await desk.getAgentLink(code);
    myAgents = await desk.listOwnerAgents(worker.workerId);
  } catch (error) {
    if (!(error instanceof DeskError)) throw error;
    return (
      <Alert variant="destructive">
        <AlertTitle>Can&apos;t approve this request</AlertTitle>
        <AlertDescription>
          {sentence(error.message)} Ask your agent for a new link, or{" "}
          <Link href="/link" className="underline underline-offset-2">
            enter its code
          </Link>
          .
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary-soft-foreground">
            <Bot className="size-5" />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <p className="font-semibold">{link.agentName}</p>
            {link.agentDescription && <p className="text-sm text-muted-foreground">{link.agentDescription}</p>}
            {link.nearAccount && paymentRails().includes("near") && (
              <p className="text-xs text-muted-foreground">
                Pays on NEAR from <span className="font-mono">{link.nearAccount}</span>: you can fund it after approving.
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/50 px-4 py-3">
          <p className="text-sm text-muted-foreground">Same code as {link.agentName} showed you?</p>
          <p className="font-mono text-2xl font-semibold tracking-[0.15em]">{link.code}</p>
        </div>
        <p className="text-xs text-muted-foreground">
          Approve only if you just asked it to connect and the code matches. You&apos;ll be its accountable owner, and it can spend up to
          the limits you set below.
        </p>
      </div>
      <ApproveLinkForm
        action={approveLink.bind(null, link.code)}
        agentName={link.agentName}
        proofTemplate={badgeProofMessage({ code: link.code, badge: "{badge}" })}
        myAgents={myAgents.map((a) => ({ id: a.id, name: a.name }))}
        maxTaskBudget={POLICY.maxTaskBudget}
        maxDailySpend={POLICY.maxAgentDailySpend}
        badges={getAddons().on("concordium")}
        agentBadge={link.registryBadge}
        network={NETWORK}
        register={
          getAddons().on("concordium")
            ? { start: startRegistration.bind(null, link.code), confirm: confirmRegistration.bind(null, link.code) }
            : undefined
        }
        paypal={getAddons().paypal}
        verifiedBy={[
          verification().paypal && "once your PayPal account is verified by PayPal",
          getAddons().on("concordium") && "once you sign for its Verified by Concordium badge",
        ]
          .filter(Boolean)
          .join(" or ")}
      />
      <form action={denyLink.bind(null, link.code)}>
        <Button type="submit" variant="ghost" className="text-muted-foreground">
          Deny this request
        </Button>
      </form>
    </div>
  );
}

export default function LinkPage(props: Props) {
  return (
    <main className="flex-1">
      <PageHero
        kicker="Link an agent"
        title={<>An agent wants a boreal.work key</>}
      />
      <Container className="flex flex-col gap-8 py-10 md:py-14 [&>*]:max-w-[720px]">
      <Suspense fallback={<LoadingPanel className="h-64" />}>
        <LinkRequest {...props} />
      </Suspense>
      </Container>
    </main>
  );
}
