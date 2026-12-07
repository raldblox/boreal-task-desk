"use server";

import { DeskError } from "@boreal/desk";
import { after } from "next/server";

import { getDesk, getRails } from "@/server/desk";
import { kickMonitor } from "@/server/monitor";
import { posterFromSession } from "@/server/poster";
import { workerFromSession } from "@/server/session";

export type PaidResult = { funded: number; failed: { taskId: string; reason: string }[] } | { error: string };

/**
 * The owner's wallet sent one NEAR transaction with a USDC transfer to escrow for each task. Each
 * task is funded as its agent, through fund_task's own checks, against that one transaction: the
 * desk finds that task's own transfer by its memo, so no transfer counts for two tasks.
 */
export async function fundAgentTasksWithNear(taskIds: string[], payment: { txHash: string; signerId: string }): Promise<PaidResult> {
  const worker = await workerFromSession();
  if (!worker || worker.role !== "worker") return { error: "Your session has ended. Sign in again." };
  const near = getRails().near;
  if (!near) return { error: "USDC on NEAR isn't switched on here." };
  const desk = getDesk();
  let agentId: string;
  try {
    ({ agentId } = await desk.ownerTasksToPay(worker.workerId, taskIds));
  } catch (error) {
    if (error instanceof DeskError) return { error: error.message };
    throw error;
  }
  const failed: { taskId: string; reason: string }[] = [];
  let funded = 0;
  for (const taskId of taskIds) {
    try {
      await desk.fundTask({ role: "requester", agentId }, taskId, { confirm: () => near.confirmPayment(taskId, payment) }, { rail: "near" });
      funded++;
    } catch (error) {
      console.error("[pay with near] task not funded", taskId, error);
      failed.push({ taskId, reason: error instanceof Error ? error.message : "it couldn't be confirmed" });
    }
  }
  after(kickMonitor);
  return { funded, failed };
}

/**
 * The owner's Concordium Wallet sent one CCD transfer per task, each to escrow with that task's
 * memo. Each task is funded as its agent, through fund_task's own checks, against its own
 * transaction, read back from the chain once final: the memo ties it to that one task.
 */
export async function fundAgentTaskWithConcordium(taskId: string, txHash: string): Promise<PaidResult> {
  const worker = await workerFromSession();
  if (!worker || worker.role !== "worker") return { error: "Your session has ended. Sign in again." };
  const concordium = getRails().concordium;
  if (!concordium) return { error: "Paying in CCD isn't switched on here." };
  const desk = getDesk();
  let agentId: string;
  try {
    ({ agentId } = await desk.ownerTasksToPay(worker.workerId, [taskId]));
  } catch (error) {
    if (error instanceof DeskError) return { error: error.message };
    throw error;
  }
  try {
    await desk.fundTask({ role: "requester", agentId }, taskId, { confirm: () => concordium.confirmPayment(taskId, { txHash }) }, { rail: "concordium" });
  } catch (error) {
    console.error("[pay with concordium] task not funded", taskId, txHash, error);
    return { funded: 0, failed: [{ taskId, reason: error instanceof Error ? error.message : "it couldn't be confirmed" }] };
  } finally {
    after(kickMonitor);
  }
  return { funded: 1, failed: [] };
}

/**
 * A person paid their own task (posted on /post) from their Concordium Wallet: one CCD transfer
 * to escrow with the task's memo. Funded as their own requester, through fund_task's own checks,
 * against that transaction read back from the chain once final.
 */
export async function fundOwnTaskWithConcordium(taskId: string, txHash: string): Promise<PaidResult> {
  const poster = await posterFromSession();
  if (!poster?.requester) return { error: "Your session has ended. Sign in again." };
  const concordium = getRails().concordium;
  if (!concordium) return { error: "Paying in CCD isn't switched on here." };
  try {
    await getDesk().fundTask(poster.requester, taskId, { confirm: () => concordium.confirmPayment(taskId, { txHash }) }, { rail: "concordium" });
  } catch (error) {
    console.error("[pay own task with concordium] not funded", taskId, txHash, error);
    return { funded: 0, failed: [{ taskId, reason: error instanceof Error ? error.message : "it couldn't be confirmed" }] };
  } finally {
    after(kickMonitor);
  }
  return { funded: 1, failed: [] };
}
