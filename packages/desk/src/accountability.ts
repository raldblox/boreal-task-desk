import { createHash } from "node:crypto";

import { ruleById } from "@boreal/brain";
import { ccdExplorerUrl } from "@boreal/concordium";
import { adminActions, agents, and, asc, badgeChecks, type Database, desc, eq, gte, inArray, isNotNull, ledgerEntries, lte, owners, sql, submissions, taskEvents, tasks, workers } from "@boreal/db";

import { DeskError } from "./errors";
import type { ReadFile } from "./review-loop";
import { appendEvent, canonicalJson, hashEvent } from "./trail";

// The accountability record: one canonical account of a task, for record keeping in the sense
// of the EU AI Act's Article 12 (automatically recorded events, kept so what an AI system did
// can be traced afterwards). It covers who asked (the agent, its Agent Registry badge, the
// accountable owner and how they verified), what was asked, the money, the screening, the
// claim, the result's hash, the verdict with the rules cited, any dispute, every payment, and
// the hash-chained trail.
//
// It is evidence after the fact, not a guardrail: the guardrails are the state machine, the
// spending caps, screening and review. The record lets anyone check afterwards what happened.
//
// Nothing personal is in it. People appear as task-scoped references (a hash of the task and
// their boreal pseudonym), so records can't be joined into a profile; boreal.work can map a
// reference back for a lawful request. Free text a person wrote (a dispute's reason, a reviewer's
// reasoning about a photo) appears as its SHA-256; the parties read the text itself in the trail.
//
// Sealing: once a task is final and its money has settled, the monitor freezes the record
// (`record_sealed` event, whose payload holds the record and its hash). That event joins the
// task's hash chain and is anchored on Concordium like every other event, so the record's hash
// is provably on-chain from that time. Its salt is published with the record so anyone can
// recompute the anchored hash from the record alone.

/** Names the record format; a new version gets a new name, so old records keep recomputing. */
export const RECORD_SCHEMA = "boreal.work/accountability-record/v1";

export const RECORD_NOTICE =
  "This record is evidence after the fact, not a guardrail. It shows what was asked, who was accountable, how the work was checked and how money moved, so it can be audited later. The rules that prevent harm are enforced before anything happens: funding before screening, spending caps, the rulebook, and review.";

const TERMINAL = ["refused", "cancelled", "expired", "final_pass", "final_fail"] as const;

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/** A person's reference inside one task's record: stable within the task, unlinkable across tasks. */
export const taskScopedRef = (taskId: string, pseudonym: string) => `ref:${sha256(`${taskId}:${pseudonym}`).slice(0, 24)}`;

/** The SHA-256 of a record body: canonical JSON (sorted keys, no whitespace), UTF-8. */
export function recordHash(body: unknown): string {
  return sha256(canonicalJson(body));
}

type Network = "testnet" | "mainnet";
type Event = typeof taskEvents.$inferSelect;
type WorkerRow = typeof workers.$inferSelect;

/** How a person proved who they are, as the record names it. */
function verifiedWith(w: WorkerRow | undefined | null): string[] {
  if (!w) return [];
  return [
    w.concordiumRef && "concordium_id",
    w.concordiumWalletRef && !w.concordiumRef && "concordium_account",
    w.paypalRef && w.paypalVerified && "paypal_verified",
    w.paypalRef && !w.paypalVerified && "paypal",
    w.kind === "agent" && "near_account_signature",
  ].filter((m): m is string => Boolean(m));
}

const rules = (ids: unknown) =>
  Array.isArray(ids) ? ids.map((id) => ({ id: String(id), text: ruleById(String(id))?.text ?? null })) : [];

const textHash = (value: unknown) => (typeof value === "string" && value.trim() ? sha256(value) : null);

/** What kind of money movement a ledger key is. */
function movementKind(key: string): string {
  const tail = key.slice(key.indexOf(":") + 1);
  return { fund: "funding", "pay-worker": "payout_worker", "pay-reviewer": "payout_reviewer", "platform-fee": "platform_fee", "processing-fee": "processing_fee", refund: "refund" }[tail] ?? tail;
}

export interface RecordOptions {
  network: Network;
}

/** Builds a task's record body from the database, as it stands now. */
async function buildBody(db: Pick<Database, "select">, taskId: string, { network }: RecordOptions, extra: { fileSha256?: { path: string; sha256: string | null }[] } = {}) {
  const [task] = await db.select().from(tasks).where(eq(tasks.id, taskId));
  if (!task) throw new DeskError("not_found", "task not found");
  const [found] = await db
    .select({ agent: agents, owner: owners, person: workers })
    .from(agents)
    .innerJoin(owners, eq(owners.id, agents.ownerId))
    .leftJoin(workers, eq(workers.pseudonym, owners.verifiedRef))
    .where(eq(agents.id, task.agentId));
  const { agent, owner, person } = found!;
  const events = (await db.select().from(taskEvents).where(eq(taskEvents.taskId, taskId)).orderBy(asc(taskEvents.id))).filter(
    (e) => e.type !== "record_sealed",
  );
  const [badge] = agent.badgeVerifiedAt
    ? await db.select().from(badgeChecks).where(eq(badgeChecks.agentId, agent.id)).orderBy(desc(badgeChecks.id)).limit(1)
    : [];
  const money = await db.select().from(ledgerEntries).where(eq(ledgerEntries.taskId, taskId)).orderBy(asc(ledgerEntries.id));
  const [worker] = task.claimedBy ? await db.select().from(workers).where(eq(workers.id, task.claimedBy)) : [];
  const [submission] = await db.select().from(submissions).where(eq(submissions.taskId, taskId)).orderBy(desc(submissions.createdAt)).limit(1);

  const last = (...types: string[]) => [...events].reverse().find((e) => types.includes(e.type)) ?? null;
  const payloadOf = (e: Event | null) => (e?.payload ?? {}) as Record<string, unknown>;
  const ref = (pseudonym: string) => taskScopedRef(task.id, pseudonym);

  const screen = last("screen_ok", "screen_refused");
  const claim = last("claim");
  const verdict = last("verdict_pass", "verdict_fail");
  const dispute = last("dispute");
  const panel = last("panel_pass", "panel_fail");
  const rail = task.paymentRail;
  const explorer = (hash: string | null) => (rail === "concordium" && hash && /^[0-9a-f]{64}$/.test(hash) ? ccdExplorerUrl(network, hash) : null);

  const ownerIdentity = verifiedWith(person);
  const registryOwner = agent.badgeVerifiedAt ? agent.ownerAccount : null;

  return {
    schema: RECORD_SCHEMA,
    network,
    task: {
      id: task.id,
      postedAt: task.createdAt.toISOString(),
      description: task.description,
      acceptanceCriteria: task.acceptanceCriteria,
      requiredAttributes: task.requiredAttributes,
      resultFormat: task.resultFormat,
      deadline: task.deadline.toISOString(),
      rulebookVersion: task.rulebookVersion,
      reviewMode: task.reviewMode,
      test: task.test,
      status: task.status,
      amounts: { currency: "USD", minorUnits: true, budget: task.budget, platformFee: task.platformFee, reviewFee: task.reviewFee },
    },
    requester: {
      kind: agent.kind,
      ref: ref(`agent:${agent.id}`),
      agentRegistry: agent.badgeVerifiedAt
        ? {
            badge: agent.registryId,
            network: agent.badgeNetwork,
            contract: agent.badgeNetwork === "mainnet" ? "<10082,0>" : "<12802,0>",
            standard: "CIS-8004",
            ownerAccount: agent.ownerAccount,
            provenAt: agent.badgeVerifiedAt.toISOString(),
            state: agent.badgeLapsedAt ? "lapsed" : "verified",
            lastCheck: badge ? { at: badge.createdAt.toISOString(), source: badge.source, outcome: badge.outcome, registryStatus: badge.registryStatus, cardSha256: badge.cardSha256 } : null,
          }
        : null,
    },
    owner: {
      ref: ref(`owner:${owner.verifiedRef}`),
      kind: owner.kind,
      verifiedWith: ownerIdentity,
      lei: owner.lei,
      // The lawful route back to a person, without boreal.work holding their identity.
      disclosureRoute: registryOwner
        ? `The agent's Agent Registry entry is owned by Concordium account ${registryOwner}, and the owner proved control of it by signing. Every Concordium account is opened on an identity a regulated identity provider checked; under a court order, Concordium's identity disclosure process (the identity provider with the privacy guardians) can reveal who holds it. boreal.work holds no name.`
        : ownerIdentity.includes("concordium_id")
          ? "The owner proved their identity with Concordium ID, a zero-knowledge proof from an identity a regulated identity provider checked. boreal.work holds a keyed hash of the identity, not the identity; on a lawful request it can confirm or rule out a named document."
          : "The owner has no Concordium identity on file; boreal.work holds only a pseudonym and the verification methods listed.",
    },
    funding: task.fundedAt
      ? (() => {
          const entry = money.find((m) => movementKind(m.idempotencyKey) === "funding");
          return { at: task.fundedAt.toISOString(), rail, amount: entry?.amount ?? null, txHash: task.fundingTxHash, explorer: explorer(task.fundingTxHash), x402: rail === "concordium" };
        })()
      : null,
    screening: screen
      ? {
          at: screen.createdAt.toISOString(),
          outcome: screen.type === "screen_ok" ? "ok" : "refused",
          by: String(payloadOf(screen).reviewerRef ?? screen.actor),
          rulesCited: rules(payloadOf(screen).ruleIds),
          reasoningSha256: textHash(payloadOf(screen).reasoning),
        }
      : null,
    claim: claim && worker
      ? {
          at: claim.createdAt.toISOString(),
          workerRef: ref(`worker:${worker.pseudonym}`),
          workerKind: worker.kind,
          verifiedWith: verifiedWith(worker),
          // Which required attributes the worker had proven (the values are the task's own).
          provenRequired: task.requiredAttributes.map((a) => ({ attribute: a.attribute, value: a.value ?? null, proven: a.value === undefined ? a.attribute in worker.provenAttributes : worker.provenAttributes[a.attribute] === a.value })),
        }
      : null,
    result: submission
      ? {
          at: submission.createdAt.toISOString(),
          sha256: sha256(canonicalJson({ text: submission.text, files: submission.fileUrls })),
          hashOf: "canonical JSON of the submitted text and stored file names",
          files: extra.fileSha256 ?? submission.fileUrls.map((path) => ({ path, sha256: null })),
        }
      : null,
    verdict: verdict
      ? {
          at: verdict.createdAt.toISOString(),
          outcome: verdict.type === "verdict_pass" ? "pass" : "fail",
          by: String(payloadOf(verdict).reviewerRef ?? verdict.actor),
          model: (payloadOf(verdict).model as string | undefined) ?? null,
          rulesCited: rules(payloadOf(verdict).ruleIds),
          reasoningSha256: textHash(payloadOf(verdict).reasoning),
          privateInference: payloadOf(verdict).proof ? true : false,
        }
      : null,
    dispute: dispute
      ? {
          at: dispute.createdAt.toISOString(),
          by: String(payloadOf(dispute).by ?? dispute.actor),
          reasonSha256: textHash(payloadOf(dispute).reason),
          outcome: panel ? (panel.type === "panel_pass" ? "pass" : "fail") : "pending",
          decidedAt: panel?.createdAt.toISOString() ?? null,
          rulesCited: rules(payloadOf(panel).ruleIds),
        }
      : null,
    outcome: task.status,
    payments: money.map((m) => ({
      kind: movementKind(m.idempotencyKey),
      from: m.fromAccount,
      to: m.toAccount,
      amount: m.amount,
      rail,
      status: m.status,
      txHash: m.txHash,
      explorer: explorer(m.txHash),
      at: m.createdAt.toISOString(),
    })),
    trail: events.map((e) => ({ type: e.type, actor: e.actor, at: e.createdAt.toISOString(), hash: e.hash, prevHash: e.prevHash })),
  };
}

export type RecordBody = Awaited<ReturnType<typeof buildBody>>;

/** The full record as served: the body, its hash, the seal and the anchors. */
export interface AccountabilityRecord {
  record: RecordBody;
  integrity: {
    recordSha256: string;
    canonicalization: string;
    /** Present once sealed: the event that froze the record, with what's needed to recompute its anchored hash. */
    seal: {
      sealedAt: string;
      eventHash: string;
      salt: string;
      prevHash: string | null;
      anchorTxHash: string | null;
      explorer: string | null;
      recompute: string;
    } | null;
    /** Each trail event's anchor transaction, as they land (not part of the hashed body). */
    anchors: { eventHash: string; type: string; txHash: string | null; explorer: string | null }[];
  };
  notice: string;
}

/** The record events' payload: the frozen body and its hash. */
interface SealPayload {
  recordSha256: string;
  record: RecordBody;
}

export function accountabilityCommands(db: Database, now: () => Date, options: RecordOptions) {
  async function assemble(taskId: string): Promise<AccountabilityRecord> {
    const [sealEvent] = await db
      .select()
      .from(taskEvents)
      .where(and(eq(taskEvents.taskId, taskId), eq(taskEvents.type, "record_sealed")))
      .orderBy(asc(taskEvents.id))
      .limit(1);
    let body: RecordBody;
    let hash: string;
    if (sealEvent) {
      const sealed = sealEvent.payload as SealPayload;
      body = sealed.record;
      hash = sealed.recordSha256;
    } else {
      body = await buildBody(db, taskId, options);
      hash = recordHash(body);
    }
    const events = await db
      .select({ hash: taskEvents.hash, type: taskEvents.type, txHash: taskEvents.anchorTxHash })
      .from(taskEvents)
      .where(eq(taskEvents.taskId, taskId))
      .orderBy(asc(taskEvents.id));
    const link = (tx: string | null) => (tx && /^[0-9a-f]{64}$/.test(tx) ? ccdExplorerUrl(options.network, tx) : null);
    return {
      record: body,
      integrity: {
        recordSha256: hash,
        canonicalization: "SHA-256 of the record as JSON with object keys sorted and no whitespace (UTF-8)",
        seal: sealEvent
          ? {
              sealedAt: sealEvent.createdAt.toISOString(),
              eventHash: sealEvent.hash,
              salt: sealEvent.salt,
              prevHash: sealEvent.prevHash,
              anchorTxHash: sealEvent.anchorTxHash,
              explorer: link(sealEvent.anchorTxHash),
              recompute:
                'eventHash = SHA-256(salt + ":" + canonicalJSON({taskId, type: "record_sealed", actor: "system", payload: {recordSha256, record}, at: sealedAt, prevHash})); the anchor transaction registers the CBOR text "boreal:<eventHash>"',
            }
          : null,
        anchors: events.map((e) => ({ eventHash: e.hash, type: e.type, txHash: e.txHash, explorer: link(e.txHash) })),
      },
      notice: RECORD_NOTICE,
    };
  }

  return {
    /**
     * A task's accountability record. Public once the task was funded (it holds nothing personal);
     * before that only the requester sees it, as a quote is private.
     */
    async accountabilityRecord(taskId: string, viewer: { agentId?: string; admin?: boolean } = {}) {
      if (!/^[0-9a-f-]{36}$/i.test(taskId)) throw new DeskError("not_found", "task not found");
      const [task] = await db.select({ fundedAt: tasks.fundedAt, agentId: tasks.agentId }).from(tasks).where(eq(tasks.id, taskId));
      if (!task) throw new DeskError("not_found", "task not found");
      if (!task.fundedAt && !viewer.admin && viewer.agentId !== task.agentId) throw new DeskError("not_found", "task not found");
      return assemble(taskId);
    },

    /**
     * Seals the records of funded final tasks whose money has settled: no ledger entry is pending
     * or failed.
     * With `readFile`, the result's files are hashed byte for byte into the record first.
     */
    async sealAccountabilityRecords(opts: { readFile?: ReadFile | null; limit?: number } = {}) {
      const due = await db
        .select({ id: tasks.id })
        .from(tasks)
        .where(
          and(
            inArray(tasks.status, [...TERMINAL]),
            sql`not exists (select 1 from ${taskEvents} where ${taskEvents.taskId} = ${tasks.id} and ${taskEvents.type} = 'record_sealed')`,
            // Nothing still moving: a failed payout can be re-sent by an operator, so it waits too.
            sql`not exists (select 1 from ${ledgerEntries} where ${ledgerEntries.taskId} = ${tasks.id} and ${ledgerEntries.status} in ('pending', 'failed'))`,
            // A quote that was never funded has nothing to account for.
            isNotNull(tasks.fundedAt),
          ),
        )
        .orderBy(asc(tasks.updatedAt))
        .limit(opts.limit ?? 20);
      let sealed = 0;
      for (const { id } of due) {
        const fileSha256 = await hashFiles(id, opts.readFile ?? null);
        const done = await db.transaction(async (tx) => {
          // Locked, so the seal and any late change to the task can't interleave.
          const [task] = await tx.select().from(tasks).where(eq(tasks.id, id)).for("update");
          if (!task || !(TERMINAL as readonly string[]).includes(task.status)) return false;
          const [already] = await tx.select({ id: taskEvents.id }).from(taskEvents).where(and(eq(taskEvents.taskId, id), eq(taskEvents.type, "record_sealed")));
          if (already) return false;
          const body = await buildBody(tx, id, options, { fileSha256 });
          const payload: SealPayload = { recordSha256: recordHash(body), record: body };
          await appendEvent(tx, { taskId: id, type: "record_sealed", actor: "system", payload, at: now() });
          return true;
        });
        if (done) sealed++;
      }
      return sealed;
    },

    /**
     * Records of tasks posted in [from, to), oldest first, for an operator's compliance export.
     * Records sealed so far are frozen; the rest are as they stand now.
     */
    async accountabilityRecords(range: { from: Date; to: Date; limit?: number }) {
      const ids = await db
        .select({ id: tasks.id })
        .from(tasks)
        .where(and(gte(tasks.createdAt, range.from), lte(tasks.createdAt, range.to), isNotNull(tasks.fundedAt)))
        .orderBy(asc(tasks.createdAt))
        .limit(Math.min(range.limit ?? 5000, 5000));
      const out: AccountabilityRecord[] = [];
      for (const { id } of ids) out.push(await assemble(id));
      return out;
    },

    /**
     * An operator's compliance export: every record for tasks posted in [from, to), logged in the
     * admin audit log (who, why, the range, how many, and the export's own SHA-256) before it is handed over.
     */
    async exportAccountabilityRecords(admin: { ref: string }, input: { from: Date; to: Date; format: "json" | "csv"; reason: string }) {
      const reason = input.reason.trim();
      if (reason.length < 5) throw new DeskError("invalid", "give a reason of at least 5 characters");
      if (!(input.from < input.to)) throw new DeskError("invalid", "the start of the range must come before its end");
      if (input.to.getTime() - input.from.getTime() > 366 * 24 * 60 * 60 * 1000) throw new DeskError("invalid", "export at most a year at a time");
      const records = await this.accountabilityRecords({ from: input.from, to: input.to });
      const body =
        input.format === "json"
          ? JSON.stringify({ exportedAt: now().toISOString(), network: options.network, from: input.from.toISOString(), to: input.to.toISOString(), notice: RECORD_NOTICE, records }, null, 2)
          : [RECORD_CSV_HEADER, ...records.map(recordCsvRow)].map((row) => row.map(csvCell).join(",")).join("\r\n");
      await db.insert(adminActions).values({
        adminRef: admin.ref,
        action: "export_records",
        target: `records:${input.from.toISOString()}..${input.to.toISOString()}`,
        reason,
        outcome: "ok",
        detail: { format: input.format, count: records.length, sha256: sha256(body) },
        createdAt: now(),
      });
      return { body, count: records.length, sha256: sha256(body) };
    },

    /**
     * Public speed and accuracy for /trust, over the last `days` (30), test tasks left out: how
     * long a funded task waits for a person, how long they take, how long a verdict takes, and how
     * often a dispute overturned a verdict. Minutes; null where nothing happened yet.
     */
    async trustTimes(days = 30) {
      const since = new Date(now().getTime() - days * 86_400_000);
      type Row = {
        claims: number;
        claim_p50: number | null;
        claim_p90: number | null;
        work_p50: number | null;
        work_p90: number | null;
        verdict_p50: number | null;
        verdict_p90: number | null;
        verdicts: number;
        overturned: number;
      };
      const result = await db.execute(sql`
        with t as (
          select e.task_id,
            min(e.created_at) filter (where e.type = 'screen_ok') as opened,
            min(e.created_at) filter (where e.type = 'claim') as first_claim,
            max(e.created_at) filter (where e.type = 'claim') as last_claim,
            min(e.created_at) filter (where e.type = 'submit') as submitted,
            min(e.created_at) filter (where e.type in ('verdict_pass', 'verdict_fail')) as verdict_at,
            bool_or(e.type = 'verdict_pass') as verdict_pass,
            bool_or(e.type = 'verdict_fail') as verdict_fail,
            bool_or(e.type = 'panel_pass') as panel_pass,
            bool_or(e.type = 'panel_fail') as panel_fail
          from ${taskEvents} e
          join ${tasks} k on k.id = e.task_id and k.test = false
          group by e.task_id
          having min(e.created_at) >= ${since}
        )
        select
          count(first_claim)::int as claims,
          percentile_cont(0.5) within group (order by extract(epoch from first_claim - opened) / 60) filter (where first_claim is not null and opened is not null) as claim_p50,
          percentile_cont(0.9) within group (order by extract(epoch from first_claim - opened) / 60) filter (where first_claim is not null and opened is not null) as claim_p90,
          percentile_cont(0.5) within group (order by extract(epoch from submitted - last_claim) / 60) filter (where submitted is not null and last_claim <= submitted) as work_p50,
          percentile_cont(0.9) within group (order by extract(epoch from submitted - last_claim) / 60) filter (where submitted is not null and last_claim <= submitted) as work_p90,
          percentile_cont(0.5) within group (order by extract(epoch from verdict_at - submitted) / 60) filter (where verdict_at is not null and submitted is not null) as verdict_p50,
          percentile_cont(0.9) within group (order by extract(epoch from verdict_at - submitted) / 60) filter (where verdict_at is not null and submitted is not null) as verdict_p90,
          count(verdict_at)::int as verdicts,
          count(*) filter (where (verdict_pass and panel_fail) or (verdict_fail and panel_pass))::int as overturned
        from t
      `);
      // node-postgres and PGlite both answer raw SQL with { rows }.
      const r = (result as unknown as { rows: Row[] }).rows[0];
      const minutes = (v: number | string | null | undefined) => (v === null || v === undefined ? null : Math.round(Number(v)));
      return {
        days,
        tasksClaimed: r?.claims ?? 0,
        toClaim: { p50: minutes(r?.claim_p50), p90: minutes(r?.claim_p90) },
        toResult: { p50: minutes(r?.work_p50), p90: minutes(r?.work_p90) },
        toVerdict: { p50: minutes(r?.verdict_p50), p90: minutes(r?.verdict_p90) },
        verdicts: r?.verdicts ?? 0,
        overturnedOnDispute: r?.overturned ?? 0,
      };
    },

    /** Public counts for /trust. Test tasks are left out. */
    async trustCounts() {
      const [people] = await db
        .select({
          concordium: sql<number>`count(*) filter (where ${workers.concordiumRef} is not null)::int`,
          paypal: sql<number>`count(*) filter (where ${workers.paypalVerified})::int`,
          any: sql<number>`count(*) filter (where ${workers.concordiumRef} is not null or ${workers.paypalVerified} or ${workers.concordiumWalletRef} is not null)::int`,
        })
        .from(workers)
        .where(and(eq(workers.testMode, false), sql`${workers.closedAt} is null`, eq(workers.kind, "person")));
      const [bots] = await db
        .select({
          verified: sql<number>`count(*) filter (where ${agents.badgeVerifiedAt} is not null and ${agents.badgeLapsedAt} is null)::int`,
          lapsed: sql<number>`count(*) filter (where ${agents.badgeLapsedAt} is not null)::int`,
          total: sql<number>`count(*) filter (where ${agents.kind} = 'agent')::int`,
        })
        .from(agents);
      const [work] = await db
        .select({
          funded: sql<number>`count(*) filter (where ${tasks.fundedAt} is not null)::int`,
          passed: sql<number>`count(*) filter (where ${tasks.status} = 'final_pass')::int`,
          failed: sql<number>`count(*) filter (where ${tasks.status} = 'final_fail')::int`,
          refused: sql<number>`count(*) filter (where ${tasks.status} = 'refused')::int`,
          disputes: sql<number>`count(*) filter (where ${tasks.disputeUsed})::int`,
          disputesOpen: sql<number>`count(*) filter (where ${tasks.status} = 'disputed')::int`,
          // Open to anyone right now: not a team's private task, not offered to one person.
          open: sql<number>`count(*) filter (where ${tasks.status} = 'open' and ${tasks.deadline} > now() and ${tasks.teamId} is null and ${tasks.offeredTo} is null)::int`,
          openRemote: sql<number>`count(*) filter (where ${tasks.status} = 'open' and ${tasks.deadline} > now() and ${tasks.teamId} is null and ${tasks.offeredTo} is null and ${tasks.kind} = 'remote')::int`,
        })
        .from(tasks)
        .where(eq(tasks.test, false));
      const panels = await db
        .select({ type: taskEvents.type, n: sql<number>`count(*)::int` })
        .from(taskEvents)
        .innerJoin(tasks, eq(tasks.id, taskEvents.taskId))
        .where(and(inArray(taskEvents.type, ["panel_pass", "panel_fail"]), eq(tasks.test, false)))
        .groupBy(taskEvents.type);
      const [anchors] = await db
        .select({
          anchored: sql<number>`count(*) filter (where ${taskEvents.anchorTxHash} is not null)::int`,
          events: sql<number>`count(*)::int`,
          sealed: sql<number>`count(*) filter (where ${taskEvents.type} = 'record_sealed')::int`,
        })
        .from(taskEvents);
      return {
        workers: { verified: people?.any ?? 0, concordiumId: people?.concordium ?? 0, paypalVerified: people?.paypal ?? 0 },
        agents: { verified: bots?.verified ?? 0, lapsed: bots?.lapsed ?? 0, total: bots?.total ?? 0 },
        tasks: {
          funded: work?.funded ?? 0,
          passed: work?.passed ?? 0,
          failed: work?.failed ?? 0,
          refusedAtScreening: work?.refused ?? 0,
          open: work?.open ?? 0,
          openRemote: work?.openRemote ?? 0,
        },
        disputes: {
          total: work?.disputes ?? 0,
          open: work?.disputesOpen ?? 0,
          upheldForWorker: panels.find((p) => p.type === "panel_pass")?.n ?? 0,
          upheldForRequester: panels.find((p) => p.type === "panel_fail")?.n ?? 0,
        },
        anchors: { events: anchors?.events ?? 0, anchored: anchors?.anchored ?? 0, sealedRecords: anchors?.sealed ?? 0 },
      };
    },
  };

  async function hashFiles(taskId: string, readFile: ReadFile | null) {
    if (!readFile) return undefined;
    const [submission] = await db.select().from(submissions).where(eq(submissions.taskId, taskId)).orderBy(desc(submissions.createdAt)).limit(1);
    if (!submission || submission.fileUrls.length === 0) return undefined;
    const out: { path: string; sha256: string | null }[] = [];
    for (const path of submission.fileUrls) {
      const file = await readFile(path).catch(() => null);
      out.push({ path, sha256: file ? createHash("sha256").update(file.bytes).digest("hex") : null });
    }
    return out;
  }
}

/**
 * Checks a record against itself, offline: the body's hash, the trail's chain, and the seal
 * event's hash. What's left is the anchor on chain (`readAnchor` in @boreal/concordium).
 */
export function checkRecord(input: AccountabilityRecord) {
  const problems: string[] = [];
  const computed = recordHash(input.record);
  if (computed !== input.integrity?.recordSha256) problems.push(`the record hashes to ${computed}, not the ${input.integrity?.recordSha256} it states`);
  const trail = input.record?.trail ?? [];
  trail.forEach((e, i) => {
    const expected = i === 0 ? null : trail[i - 1]!.hash;
    if (e.prevHash !== expected) problems.push(`trail event ${i + 1} (${e.type}) doesn't follow the one before it`);
  });
  const seal = input.integrity?.seal ?? null;
  let sealHash: string | null = null;
  if (seal) {
    sealHash = hashEvent({
      salt: seal.salt,
      prevHash: seal.prevHash,
      taskId: input.record.task.id,
      type: "record_sealed",
      actor: "system",
      payload: { recordSha256: input.integrity.recordSha256, record: input.record },
      at: new Date(seal.sealedAt),
    });
    if (sealHash !== seal.eventHash) problems.push("the seal event's hash doesn't recompute from the record");
    const lastTrail = trail.at(-1)?.hash ?? null;
    if (seal.prevHash !== lastTrail) problems.push("the seal doesn't follow the record's last trail event");
  }
  return { ok: problems.length === 0, computedSha256: computed, sealEventHash: sealHash, problems };
}

/** A CSV cell: quoted when it needs to be, and never read as a formula by a spreadsheet. */
function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** One record as a flat CSV row, for spreadsheets. The JSON export is the full record. */
export function recordCsvRow(r: AccountabilityRecord): string[] {
  const b = r.record;
  const pay = (kind: string) => b.payments.find((p) => p.kind === kind);
  return [
    b.task.id,
    b.task.postedAt,
    b.outcome,
    b.requester.kind,
    b.requester.agentRegistry?.badge ?? "",
    b.requester.agentRegistry?.state ?? "unbadged",
    b.owner.ref,
    b.owner.verifiedWith.join(" "),
    b.owner.lei ?? "",
    String(b.funding?.amount ?? ""),
    b.funding?.rail ?? "",
    b.funding?.txHash ?? "",
    b.screening?.outcome ?? "",
    b.claim?.workerRef ?? "",
    b.claim?.verifiedWith.join(" ") ?? "",
    b.result?.sha256 ?? "",
    b.verdict?.outcome ?? "",
    b.verdict?.rulesCited.map((x) => x.id).join(" ") ?? "",
    b.dispute?.outcome ?? "",
    pay("payout_worker")?.txHash ?? "",
    pay("refund")?.txHash ?? "",
    r.integrity.recordSha256,
    r.integrity.seal?.sealedAt ?? "",
    r.integrity.seal?.anchorTxHash ?? "",
  ];
}

export const RECORD_CSV_HEADER = [
  "task_id", "posted_at", "outcome", "requester_kind", "registry_badge", "badge_state", "owner_ref", "owner_verified_with", "owner_lei",
  "funded_minor_units", "rail", "funding_tx", "screening", "worker_ref", "worker_verified_with", "result_sha256", "verdict", "rules_cited",
  "dispute", "payout_tx", "refund_tx", "record_sha256", "sealed_at", "seal_anchor_tx",
];
