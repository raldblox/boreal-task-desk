import { agents, and, type Database, eq, gte, outbox, owners, sql, type Task, type Transaction, workers } from "@boreal/db";

import type { WorkEvent } from "./work-alerts";

// Email to people (Resend) and alerts to the operator (Telegram), decided Dec 19, 2026. Both go
// through the outbox, queued in the same transaction as the change that caused them, and both
// are optional: with no key set, a row is marked done with a note and nothing is sent, so the app
// never fails or builds a backlog because a provider isn't set up yet.
//
// Settings (Vercel env vars), all read at send time:
//   RESEND_API_KEY      the Resend API key
//   EMAIL_FROM          the sender, e.g. "boreal.work <notify@boreal.work>" (a verified domain)
//   EMAIL_REPLY_TO      optional reply-to, e.g. support@boreal.work
//   EMAIL_DAILY_LIMIT   optional, default 95 (Resend's free plan allows 100 a day)
//   TELEGRAM_BOT_TOKEN  the bot's token from @BotFather
//   TELEGRAM_CHAT_ID    the chat (or channel) the bot posts operator alerts to
//   BOREAL_SITE_URL     optional, the site's own origin for links (default https://boreal.work)

type Env = Record<string, string | undefined>;

export type EmailTemplate = "work_pass" | "work_fail" | "work_paid" | "work_dispute_pass" | "work_dispute_fail" | "buyer_result_ready" | "buyer_expired";

export interface EmailRow {
  template: EmailTemplate;
  /** Who it goes to: a worker's id (their PayPal email is read at send time, never stored here). */
  workerId: string;
  taskId: string;
  /** The amount the message names, in cents (pay for a worker). */
  amount?: number;
}

export type OperatorAlertKind = "payout_failed" | "dispute_opened" | "buyer_paused" | "warning_flag";

export interface OperatorAlertRow {
  kind: OperatorAlertKind;
  /** One line of plain text, nothing personal: ids, amounts, counts. */
  text: string;
  /** Path under /admin the message links to. */
  path: string;
}

/** Which notification settings are missing, for /admin and the launch report. */
export function notifySettings(env: Env = process.env) {
  const email: string[] = [];
  if (!env.RESEND_API_KEY?.trim()) email.push("RESEND_API_KEY is not set");
  if (!env.EMAIL_FROM?.trim()) email.push("EMAIL_FROM is not set (a sender on a domain verified in Resend)");
  const telegram: string[] = [];
  if (!env.TELEGRAM_BOT_TOKEN?.trim()) telegram.push("TELEGRAM_BOT_TOKEN is not set");
  if (!env.TELEGRAM_CHAT_ID?.trim()) telegram.push("TELEGRAM_CHAT_ID is not set");
  return { email: { ready: email.length === 0, problems: email }, telegram: { ready: telegram.length === 0, problems: telegram } };
}

const siteUrl = (env: Env) => (env.BOREAL_SITE_URL?.trim() || "https://boreal.work").replace(/\/+$/, "");

const EMAIL_OF: Partial<Record<WorkEvent, EmailTemplate>> = {
  pass: "work_pass",
  fail: "work_fail",
  paid: "work_paid",
  dispute_pass: "work_dispute_pass",
  dispute_fail: "work_dispute_fail",
};

/** Queues the email for a worker's own work event (pass, fail, paid, a dispute decided). */
export async function queueWorkEmail(tx: Transaction, workerId: string | null, task: Pick<Task, "id" | "budget" | "test">, event: WorkEvent, at: Date): Promise<void> {
  const template = EMAIL_OF[event];
  if (!workerId || !template || task.test) return;
  // No provider set up yet: nothing is queued, so nothing piles up to send later.
  if (!notifySettings().email.ready) return;
  const row: EmailRow = { template, workerId, taskId: task.id, amount: task.budget };
  await tx.insert(outbox).values({ kind: "email", payload: row, nextAttemptAt: at, createdAt: at });
}

/** Queues one operator alert. */
export async function queueOperatorAlert(tx: Transaction | Database, alert: OperatorAlertRow, at: Date): Promise<void> {
  const settings = notifySettings();
  if (!settings.telegram.ready) {
    // Skipped and logged, never an error: the app runs the same without a bot.
    console.warn(`[notify] operator alert skipped (${settings.telegram.problems.join("; ")}): ${alert.kind}: ${alert.text}`);
    return;
  }
  await tx.insert(outbox).values({ kind: "operator_alert", payload: alert, nextAttemptAt: at, createdAt: at });
}

const dollars = (cents: number | undefined) => `$${((cents ?? 0) / 100).toFixed(2)}`;

/** Subject and plain-text body. Copy from the launch plan's email drafts; no task details beyond the pay. */
export function emailContent(row: EmailRow, base: string): { subject: string; text: string } {
  const link = `${base}/tasks/${row.taskId}`;
  const sign = "\n\nboreal.work · an independent pilot, in beta\nYou get this because you work on boreal.work. It's about your own task, so it can't be switched off.";
  switch (row.template) {
    case "work_pass":
      return { subject: `Your result passed. ${dollars(row.amount)} is on its way to your PayPal.`, text: `Your result passed review. ${dollars(row.amount)} is being sent to your PayPal now.\n\n${link}${sign}` };
    case "work_fail":
      return { subject: "Your result didn't pass. Here's the check it missed.", text: `Your result didn't pass review. The task page shows the check it missed and the rule it cites. If you think the verdict is wrong, you can dispute it once within 48 hours.\n\n${link}${sign}` };
    case "work_paid":
      return { subject: `${dollars(row.amount)} was sent to your PayPal.`, text: `We sent ${dollars(row.amount)} to your PayPal. It usually shows within minutes.\n\n${link}${sign}` };
    case "work_dispute_pass":
      return { subject: "Your dispute was decided: the result passes.", text: `The panel decided your task's dispute: the result passes, and ${dollars(row.amount)} goes to your PayPal.\n\n${link}${sign}` };
    case "work_dispute_fail":
      return { subject: "Your dispute was decided: the result doesn't pass.", text: `The panel decided your task's dispute: the result doesn't pass. The task page has the panel's reasons.\n\n${link}${sign}` };
    case "buyer_result_ready":
      return { subject: "Your task's result is ready.", text: `A result is in for your task. Read it and review it here:\n\n${base}/me/posted/${row.taskId}${sign}` };
    case "buyer_expired":
      return { subject: "Nobody took your task in time. Your money is on its way back.", text: `Nobody took your task before its deadline, so the money held for it is going back to you.\n\n${base}/me/posted/${row.taskId}${sign}` };
  }
}

export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

/**
 * Sends one email row. Returns a note when it was skipped on purpose (no key, no address, the
 * daily limit), so the row is marked done rather than retried; throws on a failure worth retrying.
 */
export async function sendEmailRow(db: Database, row: EmailRow, at: Date, env: Env = process.env, fetcher: FetchLike = fetch as unknown as FetchLike): Promise<string | null> {
  const settings = notifySettings(env);
  if (!settings.email.ready) {
    console.warn(`[notify] email skipped (${settings.email.problems.join("; ")}): ${row.template} for task ${row.taskId}`);
    return `skipped: ${settings.email.problems.join("; ")}`;
  }
  const [worker] = await db.select({ email: workers.paypalEmail, closedAt: workers.closedAt }).from(workers).where(eq(workers.id, row.workerId));
  if (!worker?.email || worker.closedAt) return "skipped: no email address on the account";
  const limit = Number(env.EMAIL_DAILY_LIMIT) > 0 ? Number(env.EMAIL_DAILY_LIMIT) : 95;
  const since = new Date(at.getTime() - 24 * 60 * 60 * 1000);
  const [sent] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(outbox)
    .where(and(eq(outbox.kind, "email"), gte(outbox.doneAt, since), sql`${outbox.lastError} is null`));
  if ((sent?.n ?? 0) >= limit) {
    console.warn(`[notify] email skipped: ${limit} sent in the last 24 hours (EMAIL_DAILY_LIMIT)`);
    return `skipped: daily limit of ${limit} reached`;
  }
  const { subject, text } = emailContent(row, siteUrl(env));
  const response = await fetcher("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY!.trim()}`, "Content-Type": "application/json", "Idempotency-Key": `${row.template}:${row.taskId}` },
    body: JSON.stringify({ from: env.EMAIL_FROM!.trim(), to: [worker.email], subject, text, ...(env.EMAIL_REPLY_TO?.trim() ? { reply_to: env.EMAIL_REPLY_TO.trim() } : {}) }),
  });
  // 4xx other than rate limits won't get better on retry: note it and move on.
  if (!response.ok && response.status !== 429 && response.status < 500) return `skipped: Resend answered ${response.status}: ${(await response.text()).slice(0, 200)}`;
  if (!response.ok) throw new Error(`Resend answered ${response.status}`);
  return null;
}

/** Sends one operator alert to Telegram, or notes that it was skipped (never throws for missing settings). */
export async function sendOperatorAlert(alert: OperatorAlertRow, env: Env = process.env, fetcher: FetchLike = fetch as unknown as FetchLike): Promise<string | null> {
  const settings = notifySettings(env);
  if (!settings.telegram.ready) {
    console.warn(`[notify] operator alert skipped (${settings.telegram.problems.join("; ")}): ${alert.kind}: ${alert.text}`);
    return `skipped: ${settings.telegram.problems.join("; ")}`;
  }
  const response = await fetcher(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN!.trim()}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID!.trim(), text: `${LABEL[alert.kind]}: ${alert.text}\n${siteUrl(env)}${alert.path}`, disable_web_page_preview: true }),
  });
  if (!response.ok && response.status !== 429 && response.status < 500) return `skipped: Telegram answered ${response.status}: ${(await response.text()).slice(0, 200)}`;
  if (!response.ok) throw new Error(`Telegram answered ${response.status}`);
  return null;
}

const LABEL: Record<OperatorAlertKind, string> = {
  payout_failed: "Payout failed",
  dispute_opened: "New dispute",
  buyer_paused: "Buyer paused",
  warning_flag: "Warning flag",
};

/** The buyer-side email when a result is in or a task expired: to the person who posted it themselves. */
export async function queueBuyerEmail(tx: Transaction, task: Pick<Task, "id" | "agentId" | "test">, template: "buyer_result_ready" | "buyer_expired", at: Date): Promise<void> {
  if (task.test || !notifySettings().email.ready) return;
  // Only a person's own requester has an email we know (their PayPal email); agents' owners are told by their agent.
  const [person] = await tx
    .select({ id: workers.id })
    .from(agents)
    .innerJoin(owners, eq(owners.id, agents.ownerId))
    .innerJoin(workers, eq(workers.pseudonym, owners.verifiedRef))
    .where(and(eq(agents.id, task.agentId), eq(agents.kind, "personal")))
    .limit(1);
  if (!person) return;
  const row: EmailRow = { template, workerId: person.id, taskId: task.id };
  await tx.insert(outbox).values({ kind: "email", payload: row, nextAttemptAt: at, createdAt: at });
}
