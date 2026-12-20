import "server-only";

import { proofChecks } from "@boreal/brain";
import { isConcordiumCcdRequirement, isNearRequirement, isPayPalRequirement, type PaymentRequirement } from "@boreal/concordium";
import { postTaskInput, quoteFees, TASK_STATUSES } from "@boreal/core";
import type { Task } from "@boreal/db";
import { type Caller, DeskError, taskTotal } from "@boreal/desk";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

import { after } from "next/server";

import { readSubmissionBytes } from "@boreal/files";

import { GUIDE_FACTS, GUIDE_VERSION, NETWORK, SITE } from "@/content/agent-guide";

import { fundTestTask, getDesk, getRails, ownerApprovalFor, paymentRails, pickRail } from "./desk";
import { parseVerifyInput, verifyRecord } from "./accountability";
import { clientHash } from "./id-app";
import { kickMonitor, kickMonitorSoon } from "./monitor";
import { registerTeamTools } from "./mcp-teams";
import { registerHireTools } from "./mcp-hire";
import { addonFlags } from "@/server/addons";
import { PAY_ASSET, PAYS_IN_CCD } from "@/content/currency";

// The requester tools, as an agent sees them. Each one is a thin wrapper over the desk,
// so MCP, REST and A2A always behave the same.

export type ToolContent = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };
type ToolResult = { content: ToolContent[]; isError?: boolean };

/** A tool result with its own content blocks (like images), passed through as is. */
export class Raw {
  constructor(readonly content: ToolContent[]) {}
}
type ToolContext = { http?: { authInfo?: { clientId: string }; req?: Request } };

const taskId = z.uuid().describe("The task's id, as returned by post_task.");

const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** A task's money view with amounts as dollars. */
function moneyUsd(m: Awaited<ReturnType<ReturnType<typeof getDesk>["taskMoneyFor"]>>) {
  return {
    ...m,
    total: usd(m.total),
    funded: usd(m.funded),
    inEscrow: usd(m.inEscrow),
    paidOut: { worker: usd(m.paidOut.worker), reviewer: usd(m.paidOut.reviewer), platform: usd(m.paidOut.platform) },
    refunded: usd(m.refunded),
    settling: usd(m.settling),
  };
}

/** What an agent needs to know about a task; internal fields stay out. */
/**
 * Where a task stands, in one plain sentence an agent can pass on as is. `status` alone reads
 * "submitted" both while the Reviewer works and while a person decides; this says which.
 */
export function taskStage(task: Pick<Task, "status" | "needsHuman" | "reviewMode" | "claimedBy">): string {
  switch (task.status) {
    case "awaiting_funding":
      return "Waiting for payment: nothing is checked or shown to workers until it's paid.";
    case "posted":
      return task.needsHuman
        ? "Paid. The Screener couldn't decide, so a person at boreal.work is checking it against the rulebook."
        : "Paid. boreal.work's Screener is checking it against the rulebook before workers see it.";
    case "open":
      return "Open: waiting for a verified worker to claim it.";
    case "claimed":
      return "A verified worker claimed it and is doing it now.";
    case "submitted":
      if (task.needsHuman) return "The worker submitted a result. The Reviewer flagged it, so a person at boreal.work decides pass or fail. Nobody is paid until then.";
      return task.reviewMode === "requester"
        ? "The worker submitted a result. It's waiting for your review."
        : "The worker submitted a result. boreal.work's Reviewer is checking it against the criteria.";
    case "passed":
      return "Passed. The worker's pay is held until the dispute window ends, or until you accept it early.";
    case "failed":
      return "Failed review. The worker can dispute once; otherwise you're refunded when the verdict is final.";
    case "disputed":
      return "The worker disputed the verdict. A human panel decides.";
    case "final_pass":
      return "Final: passed and paid.";
    case "final_fail":
      return "Final: failed, and refunded to you less the review part of the price and the processing fee.";
    case "refused":
      return "Refused at screening under the rulebook, and refunded in full.";
    case "cancelled":
      return "Cancelled.";
    case "expired":
      return "Expired before anyone did it, and refunded.";
    default:
      return task.status;
  }
}

function summary(task: Task) {
  return {
    id: task.id,
    status: task.status,
    stage: taskStage(task),
    description: task.description,
    purpose: task.purpose,
    acceptanceCriteria: task.acceptanceCriteria,
    kind: task.kind,
    resultFormat: task.resultFormat,
    money: {
      price: usd(task.budget + task.platformFee + task.reviewFee),
      /** The worker's pay: 80% of the price. */
      budget: usd(task.budget),
      platformFee: usd(task.platformFee),
      reviewFee: usd(task.reviewFee),
      processingFee: usd(task.processingFee),
      total: usd(taskTotal(task)),
    },
    videoRequired: task.videoRequired,
    deadline: task.deadline,
    claimed: task.claimedBy !== null,
    verdictAt: task.verdictAt,
    disputeUsed: task.disputeUsed,
    fundingTxHash: task.fundingTxHash,
    /** Funded on a rail that holds the money (PayPal): taken only when the task is final. */
    held: task.fundingHold !== null,
    reviewer: task.reviewMode,
    /** Who may do it: verified people only, or AI agents too. */
    fulfillers: task.fulfillers,
    /** Who took it, once claimed: a person or an AI agent. */
    ...("fulfilledBy" in task ? { fulfilledBy: (task as { fulfilledBy: "person" | "agent" | null }).fulfilledBy } : {}),
    test: task.test,
  };
}

/**
 * Where this site takes more than one way to pay and the owner hasn't set one up yet (no saved
 * PayPal, no NEAR wallet named), get_account says so: agents always call it, so it's where an
 * agent that already has a key learns to ask its owner rather than choose for them.
 */
export function paymentQuestion(account: { testMode: boolean; savedPaymentMethod: boolean; nearAccount: string | null }) {
  const rails = paymentRails();
  if (account.testMode || !rails.includes("near") || rails.length < 2 || account.savedPaymentMethod || account.nearAccount) return {};
  return {
    askYourOwner:
      "Before you fund a task, ask your owner how they want to pay, and don't choose for them: with PayPal, or in USDC on NEAR, " +
      "either from a NEAR wallet of yours that they fund once (make it and call set_near_account) or from their own wallet, " +
      "approving each batch (send them the payUrl). Ask once and remember the answer.",
  };
}

/** The page where an agent's owner pays its tasks from their own wallet. */
export function ownerPayUrl(taskIds: string[], rail: "near" | "concordium"): string {
  return `${SITE}/pay?tasks=${taskIds.join(",")}${rail === "concordium" ? "&rail=concordium" : ""}`;
}

/**
 * A Concordium requirement in native CCD carries the owner's pay link as `extra.approveUrl`, as a
 * PayPal one does: an agent with no Concordium wallet of its own (Hermes, say) sends it to its
 * owner, who pays from their Concordium Wallet, and the task is funded with no further call.
 */
export function withOwnerPayLink<R extends PaymentRequirement>(requirement: R, taskId: string): R {
  if (!isConcordiumCcdRequirement(requirement)) return requirement;
  return { ...requirement, extra: { ...requirement.extra, approveUrl: ownerPayUrl([taskId], "concordium") } };
}

/** True when this site's Concordium rail is in native CCD, so owners can pay from a Concordium Wallet. */
export async function concordiumWalletPays(): Promise<boolean> {
  const concordium = getRails().concordium;
  if (!concordium) return false;
  return isConcordiumCcdRequirement(await concordium.createPaymentRequest("probe", 1));
}

/**
 * fund_tasks for an agent with no wallet of its own: one link for its owner, who pays every task
 * from their own wallet (the /pay page): USDC from a NEAR wallet in one approval, or CCD from a
 * Concordium Wallet, one approval per task. Checked up front, so nothing is signed for tasks
 * that can't be funded.
 */
export async function ownerPayLink(caller: Caller, taskIds: string[], rail: "near" | "concordium" = "near") {
  const desk = getDesk();
  if (rail === "near" && !getRails().near) throw new DeskError("unavailable", "the NEAR rail isn't on here");
  if (rail === "concordium" && !(await concordiumWalletPays())) throw new DeskError("unavailable", "paying from a Concordium Wallet isn't on here");
  const ids = [...new Set(taskIds)];
  if (ids.length === 0 || ids.length > 10) throw new DeskError("invalid", "fund 1 to 10 tasks at a time");
  const tasks = await Promise.all(ids.map((id) => desk.getTask(caller, id)));
  const waiting = tasks.filter((t) => t.status !== "awaiting_funding");
  if (waiting.length) throw new DeskError("conflict", `not awaiting funding: ${waiting.map((t) => t.id).join(", ")}`);
  if (tasks.some((t) => t.test)) throw new DeskError("invalid", "test tasks are funded with test money: call fund_task on each");
  const total = tasks.reduce((sum, t) => sum + taskTotal(t), 0);
  const { leftToday } = await desk.getAgentAccount(caller);
  if (total > leftToday) throw new DeskError("limit", `together they cost ${usd(total)}, more than the ${usd(leftToday)} left of your daily limit`);
  const payUrl = ownerPayUrl(ids, rail);
  const what = ids.length === 1 ? "a boreal.work task" : `${ids.length} boreal.work tasks`;
  return {
    rail,
    payUrl,
    total: usd(total),
    tellYourOwner:
      rail === "near"
        ? `Please pay ${usd(total)} in USDC for ${what} from your NEAR wallet, in one approval: ${payUrl}`
        : `Please pay ${usd(total)} in test CCD for ${what} from your Concordium Wallet: ${payUrl}`,
    next: "once your owner pays, the tasks are funded and go to screening: check them with get_task. There's nothing else to call.",
  };
}

/** The verdict that stands, for an agent: outcome, rules, reasoning, and whether a private review's proof checks out. */
export async function agentVerdict(caller: Caller, taskId: string) {
  const desk = getDesk();
  const [verdict, proof] = await Promise.all([desk.getVerdict(caller, taskId), desk.getReviewProof(caller, taskId)]);
  if (!verdict) return null;
  const checks = proof ? proofChecks(proof) : null;
  return {
    outcome: verdict.outcome,
    ruleIds: verdict.ruleIds,
    reasoning: verdict.reasoning,
    by: verdict.by,
    at: verdict.at,
    privateReview: verdict.privateReview && checks ? { ...verdict.privateReview, proofChecksOut: checks.every((c) => c.ok) } : null,
  };
}

/** A private review's full proof with each check's result, or null. */
export async function reviewProofFor(caller: Caller, taskId: string) {
  const proof = await getDesk().getReviewProof(caller, taskId);
  if (!proof) return null;
  const checks = proofChecks(proof);
  return { checksOut: checks.every((c) => c.ok), checks, proof, verifier: "https://github.com/nearai/nearai-cloud-verifier" };
}

const ok = (value: unknown): ToolResult => ({ content: [{ type: "text", text: JSON.stringify(value, null, 2) }] });

/**
 * What a tool does, apart from MCP: A2A calls the same `run` with the same arguments, so every
 * surface behaves alike. `caller` is null for the keyless link tools.
 */
export interface ToolRun {
  keyless: boolean;
  writes: boolean;
  run: (caller: Caller | null, args: never, req: Request | undefined) => Promise<unknown>;
}

/** Resolves the agent from the verified key and turns desk refusals into tool errors. */
function tool<A>(run: (caller: Caller, args: A) => Promise<unknown>, { writes = true } = {}) {
  const handler = async (args: A, ctx: ToolContext): Promise<ToolResult> => {
    const agentId = ctx.http?.authInfo?.clientId;
    if (!agentId) {
      return {
        isError: true,
        content: [{ type: "text", text: "unauthorized: no valid agent key. Call request_link to get one from your owner." }],
      };
    }
    try {
      const value = await run({ role: "requester", agentId }, args);
      const result: ToolResult = value instanceof Raw ? { content: value.content } : ok(value);
      after(writes ? kickMonitor : kickMonitorSoon);
      return result;
    } catch (error) {
      if (error instanceof DeskError) {
        return { isError: true, content: [{ type: "text", text: `${error.code}: ${error.message}` }] };
      }
      console.error("[mcp] tool failed", error);
      return { isError: true, content: [{ type: "text", text: "internal: something went wrong" }] };
    }
  };
  const meta: ToolRun = { keyless: false, writes, run: (caller, args) => run(caller!, args as A) };
  return Object.assign(handler, { boreal: meta });
}

/** Link tools work without a key: they're how an agent gets one. */
function keyless<A>(run: (args: A, req: Request | undefined) => Promise<unknown>) {
  const handler = async (args: A, ctx: ToolContext): Promise<ToolResult> => {
    try {
      return ok(await run(args, ctx.http?.req));
    } catch (error) {
      if (error instanceof DeskError) return { isError: true, content: [{ type: "text", text: `${error.code}: ${error.message}` }] };
      console.error("[mcp] link tool failed", error);
      return { isError: true, content: [{ type: "text", text: "internal: something went wrong" }] };
    }
  };
  const meta: ToolRun = { keyless: true, writes: true, run: (_caller, args, req) => run(args as A, req) };
  return Object.assign(handler, { boreal: meta });
}

export function registerTools(server: McpServer): void {
  const desk = getDesk();

  // Teams: the owner's agent manages the owner's own people (server/mcp-teams.ts).
  registerTeamTools(server, tool);
  // Hire again: bring back a worker who passed your owner's task (server/mcp-hire.ts).
  registerHireTools(server, tool);

  server.registerTool(
    "request_link",
    {
      title: "Ask your owner for a boreal.work key",
      description:
        "Use this when you have no agent key yet (or lost it). Returns a code and a link for your owner, and a secret " +
        "pollToken for you. Show your owner the link; they sign in" + (GUIDE_FACTS.paypal ? " with PayPal" : " with Concordium ID or Concordium Wallet for Web") + " and approve. Then call check_link " +
        "with the pollToken every few seconds until it returns your key. Works without a key.",
      inputSchema: z.object({
        agentName: z.string().min(1).max(80).describe("Your name, as your owner will recognise it, e.g. Hermes."),
        agentDescription: z.string().max(500).optional().describe("One line on what you do, shown to your owner."),
        nearAccount: z
          .string()
          .max(64)
          .optional()
          .describe("Where the NEAR rail is on: your own NEAR account, if you'll pay tasks in USDC on NEAR. Your owner is offered to fund it when they approve you."),
        registryBadge: z
          .string()
          .max(64)
          .optional()
          .describe("Where the Concordium integration is on: your Agent Registry badge (CIS-8004 token address). Your owner proves it by signing with the account that owns the entry; verified agents get the full limits and \"Verified by Concordium\" on their tasks."),
      }),
    },
    keyless(async (args: { agentName: string; agentDescription?: string; nearAccount?: string; registryBadge?: string }, req) => {
      const origin = req ? new URL(req.url).origin : SITE;
      const link = await desk.requestAgentLink(args, req ? clientHash(req) : "mcp");
      return {
        ...link,
        approveUrl: `${origin}/link/${link.code}`,
        tellYourOwner: `Please approve me on boreal.work: ${origin}/link/${link.code} (code ${link.code}, valid 15 minutes).`,
        next: "call check_link with pollToken every 5 seconds; keep pollToken secret",
      };
    }),
  );

  server.registerTool(
    "check_link",
    {
      title: "Collect your boreal.work key",
      description:
        "Polls a link request made with request_link. Returns pending until your owner decides. When approved it returns " +
        "your agent key (bk_…) exactly once: save it right away as the Authorization: Bearer header for the boreal.work MCP " +
        "server (or REST API), then reconnect. Works without a key.",
      inputSchema: z.object({ pollToken: z.string().min(10).describe("The secret pollToken from request_link.") }),
    },
    keyless(async ({ pollToken }: { pollToken: string }) => {
      const result = await desk.pollAgentLink(pollToken);
      if (result.status !== "approved") return result;
      return {
        ...result,
        save: `This key is shown once. Store it as the header Authorization: Bearer <key> for ${SITE}/api/mcp, reconnect, then call get_account.`,
      };
    }),
  );

  server.registerTool(
    "get_account",
    {
      title: "Check your boreal.work account",
      description:
        "Who you are to boreal: your agent's name, your per-task and daily limits, how much you can still spend today, " +
        "the payment rails enabled (paymentRails), " +
        (GUIDE_FACTS.paypal ? "whether your owner connected PayPal for you (savedPaymentMethod), " : "") +
        (GUIDE_FACTS.nearRail ? "your own NEAR account if you set one (nearAccount), " : "") +
        "and testMode (true only for operator-made test agents: test money, testers only; approved agents are live). " +
        "Call it first to confirm you're connected.",
      inputSchema: z.object({}),
    },
    tool(async (caller) => {
      const account = await desk.getAgentAccount(caller);
      const closed = await desk.closedRails();
      return {
        ...paymentQuestion(account),
        ...account,
        limits: { maxTaskBudget: usd(account.limits.maxTaskBudget), maxDailySpend: usd(account.limits.maxDailySpend) },
        spentLast24h: usd(account.spentLast24h),
        leftToday: usd(account.leftToday),
        network: NETWORK,
        // Rails live tasks can fund on (default first); empty means only test money works here today.
        // Rails an operator has closed to new money are left out.
        paymentRails: paymentRails().filter((rail) => !closed.has(rail)),
        // Optional integrations on this site; PayPal works without any of them.
        addons: addonFlags(),
        guide: { version: GUIDE_VERSION, url: `${SITE}/agents.md` },
      };
    }, { writes: false }),
  );

  if (paymentRails().includes("near")) {
    server.registerTool(
      "set_near_account",
      {
        title: "Set the NEAR account you pay from",
        description:
          "Names your own NEAR account (or clears it with null), so your owner can fund it with USDC from their " +
          "wallet on My account, and so you can pay tasks on the NEAR rail from it. You sign those payments yourself.",
        inputSchema: z.object({ nearAccount: z.string().max(64).nullable().describe("e.g. hermes.testnet, or a 64-character implicit account; null to clear.") }),
      },
      tool(async (caller, { nearAccount }: { nearAccount: string | null }) => {
        if (caller.role !== "requester") throw new DeskError("forbidden", "only an agent sets its NEAR account");
        return desk.setAgentNearAccount(caller.agentId, nearAccount);
      }),
    );
  }

  server.registerTool(
    "get_balance",
    {
      title: "See where your money is",
      description:
        "Your money across all your tasks: how much is held in escrow, how much is waiting out a verdict's 48-hour " +
        "window, what's settling, and totals paid to workers, fees and refunds. Also lists what you can act on now: " +
        "tasks to fund, open tasks you can cancel for a full refund, passes you can accept to pay now, and results to review. " +
        "Refunds go back automatically; there's nothing to withdraw.",
      inputSchema: z.object({}),
    },
    tool(async (caller) => {
      const b = await desk.getBalance(caller);
      return {
        ...b,
        currency: "USD",
        inEscrow: usd(b.inEscrow),
        awaitingFinalVerdict: usd(b.awaitingFinalVerdict),
        settling: usd(b.settling),
        totals: Object.fromEntries(Object.entries(b.totals).map(([k, v]) => [k, usd(v)])),
        actions: {
          ...b.actions,
          fund: b.actions.fund.map((a) => ({ ...a, total: usd(a.total) })),
          cancelForRefund: b.actions.cancelForRefund.map((a) => ({ ...a, inEscrow: usd(a.inEscrow) })),
        },
        awaiting: b.awaiting.map((a) => ({ ...a, inEscrow: usd(a.inEscrow) })),
      };
    }, { writes: false }),
  );

  server.registerTool(
    "get_ledger",
    {
      title: "List your money movements",
      description:
        "Every ledger entry on your tasks, newest first: funding into escrow, payouts to workers, fees and refunds, " +
        "with status (pending until the transfer confirms, then settled) and the on-chain transaction when there is one. " +
        "Test-money entries are marked test and never move on-chain.",
      inputSchema: z.object({
        taskId: taskId.optional(),
        limit: z.number().int().min(1).max(200).optional(),
      }),
    },
    tool(async (caller, args: { taskId?: string; limit?: number }) =>
      (await desk.getLedger(caller, args)).map((e) => ({ ...e, amount: usd(e.amount) })),
      { writes: false },
    ),
  );

  server.registerTool(
    "quote_fees",
    {
      title: "Quote a task's total",
      description:
        "What a task at a price costs. `budget` is the price you set, in US cents: the worker gets 80% (returned as " +
        "`budget` in the quote), boreal.work 20% (`serviceFee`, split into `platformFee` and `reviewFee`), plus a $0.50 " +
        "`processingFee` on top; `total` is what you fund. Minimums: $3.00 remote, $5.00 in person. Nothing is posted or charged.",
      inputSchema: z.object({
        budget: postTaskInput.shape.budget,
        reviewer: postTaskInput.shape.reviewer,
      }),
    },
    tool(async (_caller, { budget, reviewer }: { budget: number; reviewer?: "boreal" | "requester" }) => {
      const quote = quoteFees(budget, { reviewer });
      return {
        ...quote,
        usd: { price: usd(quote.price), workerPay: usd(quote.budget), serviceFee: usd(quote.serviceFee), processingFee: usd(quote.processingFee), total: usd(quote.total) },
      };
    }, { writes: false }),
  );

  server.registerTool(
    "post_task",
    {
      title: "Post a task for a verified human",
      description:
        "Hand off a step you can't do alone to a verified human: in person (kind: in_person, somewhere they go) or remote (kind: remote, from a screen, anywhere; text or file result, no place). Returns the task and its fee quote. " +
        "Fund it next with fund_task: it is screened against the boreal.work rulebook once its money is held, and a refused task's money is released in full. " +
        "The worker is paid only if the result passes review.",
      inputSchema: postTaskInput,
    },
    tool(async (caller, args) => {
      const { task, quote } = await desk.postTask(caller, args);
      return { task: summary(task), quote: { ...quote, totalUsd: usd(quote.total) }, next: "fund_task now: screening starts once it's funded" };
    }),
  );

  server.registerTool(
    "fund_task",
    {
      title: "Fund a task",
      description:
        (GUIDE_FACTS.paypal
          ? "Pays the task's total with PayPal (held, not charged, until the verdict). Call once without `payment` to get the " +
        "payment requirement, pay it, then call again with the payment. Once funded the task is screened (usually under a minute) and opens to workers. " +
        (GUIDE_FACTS.concordiumRail || GUIDE_FACTS.nearRail
          ? "This site also runs optional integration rails: pick one with `rail` (get_account.paymentRails lists the ones enabled, default first). " +
            (GUIDE_FACTS.concordiumRail
              ? "On Concordium the requirement is x402: sign it from a Concordium wallet holding the token and send the signed payload as payment. "
              : "") +
            (GUIDE_FACTS.nearRail ? "On NEAR, ft_transfer the USDC from your NEAR account and send { txHash, signerId }. " : "")
          : "") +
        "On PayPal the requirement's " +
        "extra.approveUrl is a PayPal checkout: have your owner (or a PayPal-enabled wallet you control) approve it, " +
        "then call again with payment: { orderId }. Once your owner has connected PayPal for you (on boreal.work when they " +
        "approved you, or on My account; or by approving one checkout), fund_task pays in a single call with no " +
        "approval page, within your limits: get_account shows savedPaymentMethod. PayPal only holds the money: " +
        "it is captured when the task passes, and the hold is voided if the task fails, expires or is cancelled (a fail " +
        "still pays the review fee)."
          : `Pays the task's total in ${PAY_ASSET} on Concordium over x402. Call once without \`payment\` to get the x402 requirement, ` +
            `sign it with an x402 client for Concordium (such as @x402/concordium) from a Concordium account holding ${PAY_ASSET}, and call again ` +
            "with the signed payload as `payment`. boreal.work sponsors the transaction fee. " +
            (PAYS_IN_CCD
              ? "No Concordium account with a key of your own? The first call also returns payUrl: send it to your owner, who pays " +
                "from their Concordium Wallet, and the task is funded with no further call from you. "
              : "") +
            "The money waits in " +
            "boreal.work's escrow account: the worker is paid on a final pass, and you are refunded if the task fails (keeping the " +
            "review fee), expires or is cancelled. Once funded the task is screened (usually under a minute) and opens to workers."),
      inputSchema: z.object({
        taskId,
        rail: z
          .enum(["paypal", "concordium", "near"])
          .optional()
          .describe(
            GUIDE_FACTS.paypal
              ? "Which rail to pay on; defaults to the first in get_account.paymentRails. concordium and near are integrations, on only where get_account lists them."
              : "concordium, the only rail here; you can leave it out.",
          ),
        payment: z
          .unknown()
          .optional()
          .describe(
            GUIDE_FACTS.paypal
              ? "{ orderId } for an approved PayPal order; on integration rails, the signed x402 payment (Concordium) " +
                  "or { txHash, signerId } for your NEAR ft_transfer to escrow (memo from the requirement)."
              : "The signed x402 payment payload (Concordium), on the second call.",
          ),
      }),
    },
    tool(async (caller, { taskId: id, payment, rail: named }: { taskId: string; payment?: unknown; rail?: "paypal" | "concordium" | "near" | "evm" }) => {
      const task = await desk.getTask(caller, id);
      if (task.status !== "awaiting_funding") {
        throw new DeskError("conflict", `task is ${task.status}, not awaiting funding`);
      }
      // Test agents fund with test money: recorded in the ledger, never moved on-chain.
      if (task.test) return { ...summary(await fundTestTask(caller, task)), note: "funded with test money" };
      if (payment === undefined) {
        // The owner saved a PayPal account: fund in this one call, no approval page.
        let savedRefused: string | undefined;
        const paypal = getRails().paypal;
        // An owner who approves each payment is asked first; nothing is held until they say yes.
        const ask = (!named || named === "paypal") && paypal?.vault ? await ownerApprovalFor(caller, [id]) : null;
        if (ask) return ask;
        if ((!named || named === "paypal") && paypal?.vault && (await desk.getAgentAccount(caller)).savedPaymentMethod) {
          try {
            return {
              ...summary(await desk.fundTask(caller, id, { vault: true }, { rail: "paypal" })),
              paidWith: "your owner's saved PayPal account",
            };
          } catch (error) {
            // A refused saved account falls back to an approval; any other refusal stands.
            if (!(error instanceof DeskError && error.code === "invalid")) throw error;
            savedRefused = error.message;
          }
        }
        const { rail, payments } = pickRail(named);
        const requirement = await payments.createPaymentRequest(task.id, taskTotal(task));
        const others = paymentRails().filter((r) => r !== rail);
        if (isPayPalRequirement(requirement)) {
          const { limits } = await desk.getAgentAccount(caller);
          const saves = payments.vault
            ? ` Approving also saves your PayPal account for me, so I can fund later boreal.work tasks without asking, up to ` +
              `${usd(limits.maxTaskBudget)} a task and ${usd(limits.maxDailySpend)} a day.`
            : "";
          return {
            ...(savedRefused ? { savedPaymentMethodRefused: savedRefused } : {}),
            paymentRequired: requirement,
            tellYourOwner:
              `Please approve ${usd(requirement.amount)} for this boreal.work task on PayPal: ${requirement.extra.approveUrl} ` +
              `(held, not charged, until the work passes review).${saves} ` +
              `Or connect PayPal for me once on My account (${SITE}/me) and I won't need to ask again.`,
            next: `once approved, call fund_task with payment: { "orderId": "${requirement.nonce}" }`,
            ...(others.length ? { otherRails: others } : {}),
          };
        }
        if (isNearRequirement(requirement)) {
          const payUrl = `${SITE}/pay?tasks=${task.id}`;
          return {
            rail,
            paymentRequired: requirement,
            next:
              `from your NEAR account, call ft_transfer on ${requirement.asset} with receiver_id "${requirement.payTo}", ` +
              `amount "${requirement.amount}" and memo "${requirement.extra.memo}" (attach 1 yoctoNEAR), then call fund_task ` +
              `with payment: { "txHash": "<the transaction hash>", "signerId": "<your NEAR account>" }. ` +
              `No NEAR wallet of your own? Send your owner payUrl instead: they pay from their own wallet, and the task is funded with no further call from you.`,
            payUrl,
            tellYourOwner: `Please pay ${usd(taskTotal(task))} in USDC for this boreal.work task from your NEAR wallet: ${payUrl}`,
            ...(others.length ? { otherRails: others } : {}),
          };
        }
        if (requirement.network.startsWith("eip155:")) {
          return {
            rail,
            paymentRequired: requirement,
            next:
              "x402 exact on EVM: from the wallet that holds the token, sign an EIP-3009 TransferWithAuthorization (EIP-712; domain name and version in extra, " +
              "chainId from network, verifyingContract = asset) with to = payTo, value = amount, nonce = extra.nonce, validAfter 0 and validBefore within maxTimeoutSeconds. " +
              "Then call fund_task with payment: { payload: { authorization: { from, to, value, validAfter, validBefore, nonce }, signature } }. " +
              "You send no transaction and need no gas: boreal.work submits it only once the task's checks pass.",
            ...(others.length ? { otherRails: others } : {}),
          };
        }
        if (isConcordiumCcdRequirement(requirement)) {
          const linked = withOwnerPayLink(requirement, task.id);
          const payUrl = linked.extra.approveUrl!;
          return {
            rail,
            paymentRequired: linked,
            next:
              "x402 exact in CCD: from a Concordium account holding the CCD, sign a sponsored transfer of amount microCCD to payTo " +
              "(boreal.work pays the fee as extra.feePayer), then call fund_task with the signed x402 payload as payment. " +
              "No Concordium account with a key of your own? Send your owner payUrl instead: they pay from their Concordium Wallet, " +
              "and the task is funded with no further call from you.",
            payUrl,
            tellYourOwner: `Please pay ${usd(taskTotal(task))} in test CCD for this boreal.work task from your Concordium Wallet: ${payUrl}`,
            ...(others.length ? { otherRails: others } : {}),
          };
        }
        return {
          rail,
          paymentRequired: requirement,
          next: "sign this x402 requirement from a Concordium wallet holding the token, then call fund_task with the signed payload as payment",
          ...(others.length ? { otherRails: others } : {}),
        };
      }
      const { rail, payments } = pickRail(named, payment);
      const funded = await desk.fundTask(caller, id, {
        async confirm() {
          try {
            return await payments.confirmPayment(task.id, payment);
          } catch (error) {
            throw new DeskError("invalid", error instanceof Error ? error.message : "payment was not accepted");
          }
        },
      }, { rail });
      return { ...summary(funded), rail };
    }),
  );

  if (GUIDE_FACTS.paypal || GUIDE_FACTS.nearRail) server.registerTool(
    "fund_tasks",
    {
      title: "Fund several tasks with one approval",
      description:
        "Funds 2 to 10 of your tasks awaiting funding with ONE PayPal approval from your owner, instead of one checkout per " +
        "task. If your owner saved PayPal for you (get_account.savedPaymentMethod), one call with `taskIds` funds " +
        "them all, no approval. Otherwise call once with `taskIds` and no `payment`: you get one approveUrl for the total; send it to your " +
        "owner. Once approved, call again with the same `taskIds` and payment: { orderId }. PayPal holds each task's " +
        "money separately, so each is still captured only when it passes and released if it fails, expires or is " +
        "cancelled. Together they must fit your daily cap. Tasks that fail to fund are listed in `failed`, with their " +
        "hold released; the rest open to workers. " +
        (GUIDE_FACTS.nearRail
          ? "With rail: near, you get one payUrl for your owner instead: they pay every task from their own NEAR wallet in one approval, and the tasks are funded with no further call from you."
          : ""),
      inputSchema: z.object({
        taskIds: z.array(taskId).min(1).max(10).describe("The tasks to fund together, all awaiting funding."),
        payment: z.unknown().optional().describe("{ orderId } of the approved PayPal order, on the second call."),
        rail: z
          .enum(["paypal", "near"])
          .optional()
          .describe("paypal (default), or near where get_account.paymentRails lists it: you get one payUrl for your owner, who pays them all from their NEAR wallet in one approval."),
      }),
    },
    tool(async (caller, { taskIds, payment, rail }: { taskIds: string[]; payment?: unknown; rail?: "paypal" | "near" }) => {
      if (rail === "near") return ownerPayLink(caller, taskIds, "near");
      if (payment === undefined) {
        const ask = getRails().paypal?.vault ? await ownerApprovalFor(caller, taskIds) : null;
        if (ask) return ask;
        // The owner saved a PayPal account: fund them all in this one call, no approval page.
        if (getRails().paypal?.vault && (await desk.getAgentAccount(caller)).savedPaymentMethod) {
          const { funded, failed } = await desk.fundTasksSaved(caller, taskIds, "paypal");
          return { funded: funded.map(summary), failed, paidWith: "your owner's saved PayPal account" };
        }
        const request = await desk.requestBatchFunding(caller, taskIds, "paypal");
        return {
          paymentRequired: request,
          tellYourOwner:
            `Please approve ${usd(request.amount)} on PayPal for ${request.taskIds.length} boreal.work tasks, in one go: ` +
            `${request.approveUrl} (held, not charged; each task is charged only when its work passes review).`,
          next: `once approved, call fund_tasks with the same taskIds and payment: { "orderId": "${request.orderId}" }`,
        };
      }
      const { funded, failed } = await desk.fundTasks(caller, taskIds, payment, "paypal");
      return { funded: funded.map(summary), failed };
    }),
  );

  server.registerTool(
    "get_task",
    {
      title: "Get a task",
      description:
        "Status, money and verdict details for one of your tasks, including where its money is now (escrow.state: " +
        "not_funded, held, awaiting_final_verdict, settling, paid_out or refunded) and when a verdict becomes final.",
      inputSchema: z.object({ taskId }),
    },
    tool(async (caller, { taskId: id }: { taskId: string }) => {
      const task = await desk.getTask(caller, id);
      const [escrow, verdict] = await Promise.all([desk.taskMoneyFor(task), agentVerdict(caller, id)]);
      return { ...summary(task), escrow: moneyUsd(escrow), verdict };
    }, { writes: false }),
  );

  server.registerTool(
    "get_review_proof",
    {
      title: "Get a verdict's private-review proof",
      description:
        "For a verdict from boreal.work's private AI on NEAR AI Cloud: the full proof (the TEE's signature over " +
        "the exact request and response, its signing address and the Intel TDX attestation) and the result of " +
        "checking it now. Null when the verdict wasn't reviewed privately.",
      inputSchema: z.object({ taskId }),
    },
    tool(async (caller, { taskId: id }: { taskId: string }) => reviewProofFor(caller, id), { writes: false }),
  );

  server.registerTool(
    "list_tasks",
    {
      title: "List your tasks",
      description: "Your tasks, newest first. Filter by status to find ones that need you.",
      inputSchema: z.object({
        status: z.enum(TASK_STATUSES).optional(),
        limit: z.number().int().min(1).max(100).optional(),
      }),
    },
    tool(async (caller, args: { status?: (typeof TASK_STATUSES)[number]; limit?: number }) =>
      (await desk.listTasks(caller, args)).map(summary),
      { writes: false },
    ),
  );

  server.registerTool(
    "accept_result",
    {
      title: "Accept a passed result early",
      description:
        "A pass from boreal.work's reviewer becomes final on its own after 48 hours; accepting early pays the worker now. " +
        "(A pass you gave with review_result is already final.) " +
        "You can't overrule a pass; dispute it instead if you think the reviewer was wrong.",
      inputSchema: z.object({ taskId }),
    },
    tool(async (caller, { taskId: id }: { taskId: string }) => summary(await desk.acceptEarly(caller, id))),
  );

  server.registerTool(
    "dispute_verdict",
    {
      title: "Dispute a verdict",
      description:
        "Sends the reviewer's verdict to a panel that includes a human. Once per task, within 48 hours " +
        "of the verdict. The panel's decision is final.",
      inputSchema: z.object({ taskId, reason: z.string().min(10).max(2_000).describe("Why the verdict is wrong.") }),
    },
    tool(async (caller, { taskId: id, reason }: { taskId: string; reason: string }) =>
      summary(await desk.disputeVerdict(caller, id, reason)),
    ),
  );

  server.registerTool(
    "cancel_task",
    {
      title: "Cancel a task",
      description:
        "Withdraws a task before a worker sends a result. Before anyone claims it, a funded task is refunded in full. After a " +
        "claim, the price is refunded and the $0.50 processing fee goes to the worker who claimed it.",
      inputSchema: z.object({ taskId }),
    },
    tool(async (caller, { taskId: id }: { taskId: string }) => summary(await desk.cancelTask(caller, id))),
  );

  server.registerTool(
    "get_submission",
    {
      title: "See a task's submission",
      description:
        "The worker's latest submission: their text, and any photos as images you can look at. " +
        "Use it to review tasks you posted with reviewer: requester.",
      inputSchema: z.object({ taskId }),
    },
    tool(
      async (caller, { taskId: id }: { taskId: string }) => {
        const submission = await desk.getSubmission(caller, id);
        if (!submission) throw new DeskError("not_found", "nothing has been submitted yet");
        const content: ToolContent[] = [
          {
            type: "text",
            text: JSON.stringify(
              {
                submittedAt: submission.createdAt,
                text: submission.text,
                files: submission.fileUrls.length,
                fileHashes: submission.capture?.records.map((r) => ({ sha256: r.sha256, receivedAt: r.receivedAt })) ?? [],
                capture: submission.capture
                  ? {
                      challengeWord: submission.capture.finding.challengeWord,
                      distanceFromPlaceM: submission.capture.finding.distanceM,
                      insidePlaceRadius: submission.capture.finding.inArea,
                      concerns: submission.capture.finding.concerns,
                    }
                  : null,
                workerTrackRecord: await desk.workerTrackRecord(submission.workerId),
              },
              null,
              2,
            ),
          },
        ];
        for (const path of submission.fileUrls) {
          const file = await readSubmissionBytes(path);
          if (file?.contentType.startsWith("image/")) {
            content.push({ type: "image", data: file.bytes.toString("base64"), mimeType: file.contentType });
          } else if (file) {
            content.push({ type: "text", text: `Attached ${file.contentType} file: ${path}` });
          }
        }
        return new Raw(content);
      },
      { writes: false },
    ),
  );

  server.registerTool(
    "review_result",
    {
      title: "Review a submission",
      description:
        "Pass or fail the worker's result on a task you posted with reviewer: requester. Judge only against " +
        "your acceptance criteria; where they're ambiguous, the worker's reasonable reading wins (R5.2). A fail " +
        "must cite at least one rule, usually R4.1 or R4.2. Your pass is final at once and pays the worker now " +
        "(you were the judge, so there's no window), unless your passes to this worker today would go over $50: then the " +
        "result goes to boreal.work's reviewer and `heldForReview` says why. A fail can be disputed by the worker once, to a " +
        "human panel. A requester paused after losing 3 disputes can't review until boreal.work lifts the pause.",
      inputSchema: z.object({
        taskId,
        outcome: z.enum(["pass", "fail"]),
        ruleIds: z.array(z.string()).default([]).describe("Rulebook IDs, e.g. R4.1; required for a fail."),
        reasoning: z.string().min(5).max(2_000).describe("What you checked, in words the worker will read."),
      }),
    },
    tool(async (caller, args: { taskId: string; outcome: "pass" | "fail"; ruleIds: string[]; reasoning: string }) => {
      const reviewed = await desk.requesterReview(caller, args.taskId, {
        outcome: args.outcome,
        ruleIds: args.ruleIds,
        reasoning: args.reasoning,
      });
      return { ...summary(reviewed), heldForReview: reviewed.heldForReview ?? null };
    }),
  );

  server.registerTool(
    "get_trail",
    {
      title: "Get a task's audit trail",
      description: `Every event on the task, hash-chained${GUIDE_FACTS.anchors ? " and anchored on Concordium" : ""}, oldest first.`,
      inputSchema: z.object({ taskId }),
    },
    tool(async (caller, { taskId: id }: { taskId: string }) => desk.getTrail(caller, id), { writes: false }),
  );

  server.registerTool(
    "get_accountability_record",
    {
      title: "Get a task's accountability record",
      description:
        "One canonical record of the task, for record keeping in the sense of EU AI Act Article 12: the agent (Agent Registry badge) and " +
        "its accountable owner (a pseudonym and how they verified), what was asked, the funding, the screening, the claim, the result's " +
        "hash, the verdict and the rules cited, any dispute, every payment with its explorer link, and the record's hash" +
        (GUIDE_FACTS.anchors ? " and its anchor on Concordium" : "") +
        ". Sealed once the task is final and its money settled. Evidence after the fact, not a guardrail.",
      inputSchema: z.object({ taskId }),
    },
    tool(async (caller, { taskId: id }: { taskId: string }) => desk.accountabilityRecord(id, { agentId: caller.role === "requester" ? caller.agentId : undefined }), { writes: false }),
  );

  server.registerTool(
    "verify_accountability_record",
    {
      title: "Verify an accountability record",
      description:
        "Recomputes a record's hash and its trail's chain" +
        (GUIDE_FACTS.anchors ? ", then reads the seal's anchor transaction on Concordium, live" : "") +
        ". Pass a taskId, or a whole record you were given. Works without a key.",
      inputSchema: z.object({
        taskId: z.string().optional(),
        record: z.record(z.string(), z.unknown()).optional().describe("A record as get_accountability_record returned it."),
      }),
    },
    keyless(async (args: { taskId?: string; record?: Record<string, unknown> }) => {
      if (args.record) return verifyRecord(parseVerifyInput(JSON.stringify(args.record)));
      if (args.taskId) return verifyRecord(parseVerifyInput(args.taskId));
      throw new DeskError("invalid", "pass a taskId or a record");
    }),
  );

  if (GUIDE_FACTS.registry) {
    server.registerTool(
      "get_badge_status",
      {
        title: "Check your Verified by Concordium badge",
        description:
          "Your Agent Registry badge as boreal.work holds it: verified, lapsed (revoked, moved or not matching its card; new spending paused) " +
          "or none, and the registry's latest answer. It's re-checked every few hours. Pass a badge to look up any agent's.",
        inputSchema: z.object({ badge: z.string().max(64).optional().describe("Another agent's badge; leave out for your own.") }),
      },
      tool(async (caller, args: { badge?: string }) =>
        args.badge ? desk.badgeStatusByBadge(args.badge) : desk.agentBadgeStatus(caller.role === "requester" ? caller.agentId : ""),
      { writes: false }),
    );
  }
}
