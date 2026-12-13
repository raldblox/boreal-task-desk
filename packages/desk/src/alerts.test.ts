import { agents, and, type Database, eq, inArray, isNotNull, outbox, owners, pushDeliveries, pushSubscriptions, workers } from "@boreal/db";
import { createTestDb } from "@boreal/db/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ALERT_LIMITS, fanOutJobAlert, type PushSender } from "./alerts";
import { type Caller, createDesk, type Desk } from "./desk";
import { DeskError } from "./errors";
import { drainOutbox } from "./outbox";

const HOUR = 3_600_000;
let db: Database;
let close: () => Promise<void>;
let clock: Date;
let desk: Desk;
let requester: Caller;
let posterPseudonym: string;
const reviewer: Caller = { role: "reviewer", reviewerRef: "boreal-ai-reviewer" };

/** Records what it sends; endpoints in `gone` answer as a push service does for a dropped subscription. */
function fakeSender() {
  const sent: { endpoint: string; payload: Record<string, string> }[] = [];
  const gone = new Set<string>();
  const sender: PushSender & { sent: typeof sent; gone: Set<string> } = {
    publicKey: "test",
    sent,
    gone,
    async send(sub, payload) {
      if (gone.has(sub.endpoint)) return "gone";
      sent.push({ endpoint: sub.endpoint, payload: JSON.parse(payload) });
      return "sent";
    },
  };
  return sender;
}

const MANILA = { lat: 14.5995, lng: 120.9842 };
const sub = (n: string) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, keys: { p256dh: "BPk3b-key_" + n, auth: "auth-" + n } });
const remoteOnly = { remote: true, near: null };
const nearManila = (radiusKm = 10) => ({ remote: false, near: { label: "Ermita", ...MANILA, radiusKm } });

const baseTask = {
  acceptanceCriteria: ["Photo shows the shop front"],
  requiredAttributes: [] as { attribute: string; value?: string }[],
  budget: 900,
};
const inPerson = (lat: number, lng: number, overrides: Record<string, unknown> = {}) => ({
  ...baseTask,
  description: "Photograph the front of the shop with its opening hours sign visible.",
  resultFormat: "photo",
  place: { label: "The shop", lat, lng, radiusM: 150 },
  deadline: new Date(clock.getTime() + 24 * HOUR).toISOString(),
  ...overrides,
});
const remote = (overrides: Record<string, unknown> = {}) => ({
  ...baseTask,
  kind: "remote",
  description: "Read the three product listings and say which one states its return policy most clearly.",
  resultFormat: "text",
  deadline: new Date(clock.getTime() + 24 * HOUR).toISOString(),
  ...overrides,
});

async function openTask(input: Record<string, unknown>) {
  const { task, quote } = await desk.postTask(requester, input);
  await desk.fundTask(requester, task.id, { txHash: `tx-${task.id}`, amount: quote.total });
  await desk.screenTask(reviewer, task.id, { outcome: "ok" });
  return task.id;
}

async function seedWorker(pseudonym: string, attributes: Record<string, string> = {}) {
  const [worker] = await db.insert(workers).values({ pseudonym, concordiumRef: pseudonym, provenAttributes: attributes }).returning();
  return worker!.id;
}

/** Drains the outbox until it's empty (fan-out first, then the pushes it queued). */
async function drain(sender: PushSender | null) {
  for (let i = 0; i < 5; i++) {
    const { sent } = await drainOutbox(db, { payments: null, anchor: null, push: sender }, { now: () => clock, addresses: {}, limit: 100 });
    if (sent === 0) break;
  }
  // Money rows fail here (no payment rail in these tests); alert rows never may.
  const failed = await db.select().from(outbox).where(and(inArray(outbox.kind, ["job_alert", "push"]), isNotNull(outbox.lastError)));
  expect(failed).toEqual([]);
}

async function expectDeskError(promise: Promise<unknown>, code: DeskError["code"]) {
  await expect(promise).rejects.toSatisfy((e: unknown) => e instanceof DeskError && e.code === code);
}

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  clock = new Date("2026-12-13T02:00:00Z");
  desk = createDesk({ db, now: () => clock });
  posterPseudonym = `owner-${crypto.randomUUID()}`;
  const [owner] = await db.insert(owners).values({ kind: "individual", verifiedRef: posterPseudonym }).returning();
  const [agent] = await db.insert(agents).values({ ownerId: owner!.id, registryId: "registry-a", name: "a", maxTaskBudget: 5_000, maxDailySpend: 50_000 }).returning();
  requester = { role: "requester", agentId: agent!.id };
});
afterEach(() => close());

describe("job alerts: subscribing", () => {
  it("saves a browser's choices, coarsens the point, and updates them in place", async () => {
    const saved = await desk.saveAlerts(null, sub("a"), { remote: false, near: { label: "Ermita", lat: 14.599512, lng: 120.984222, radiusKm: 10 } });
    expect(saved).toMatchObject({ remote: false, near: { label: "Ermita", lat: 14.6, lng: 120.98, radiusKm: 10 }, browser: "Chrome or Android" });
    await desk.saveAlerts(null, sub("a"), remoteOnly);
    const rows = await db.select().from(pushSubscriptions);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ remote: true, near: null, workerId: null });
    expect(await desk.alertsForEndpoint(sub("a").endpoint)).toMatchObject({ remote: true });
  });

  it("refuses push services it doesn't know, missing keys and an empty choice", async () => {
    await expectDeskError(desk.saveAlerts(null, { ...sub("a"), endpoint: "https://evil.example/push" }, remoteOnly), "invalid");
    await expectDeskError(desk.saveAlerts(null, { ...sub("a"), endpoint: "http://fcm.googleapis.com/fcm/send/a" }, remoteOnly), "invalid");
    await expectDeskError(desk.saveAlerts(null, { endpoint: sub("a").endpoint, keys: {} }, remoteOnly), "invalid");
    await expectDeskError(desk.saveAlerts(null, sub("a"), { remote: false, near: null }), "invalid");
    await expectDeskError(desk.saveAlerts(null, sub("a"), { remote: false, near: { label: "Ermita", ...MANILA, radiusKm: 7 } }), "invalid");
  });

  it("ties a signed-in worker's alerts to their account, caps browsers, and stops them", async () => {
    const workerId = await seedWorker("ph-1");
    for (let i = 0; i < ALERT_LIMITS.perWorker; i++) await desk.saveAlerts(workerId, sub(`w${i}`), remoteOnly);
    await expectDeskError(desk.saveAlerts(workerId, sub("one-too-many"), remoteOnly), "limit");
    expect(await desk.workerAlerts(workerId)).toHaveLength(ALERT_LIMITS.perWorker);
    const [first] = await desk.workerAlerts(workerId);
    expect(await desk.stopWorkerAlerts(workerId, first!.id)).toBe(1);
    expect(await desk.stopWorkerAlerts(await seedWorker("someone-else"))).toBe(0);
    expect(await desk.stopWorkerAlerts(workerId)).toBe(ALERT_LIMITS.perWorker - 1);
  });

  it("stops a visitor's alerts by the browser's own endpoint", async () => {
    await desk.saveAlerts(null, sub("a"), remoteOnly);
    expect(await desk.stopAlertsForEndpoint(sub("b").endpoint)).toBe(false);
    expect(await desk.stopAlertsForEndpoint(sub("a").endpoint)).toBe(true);
    expect(await db.select().from(pushSubscriptions)).toHaveLength(0);
  });

  it("deletes a worker's alerts when their account closes", async () => {
    const workerId = await seedWorker("ph-close");
    await desk.saveAlerts(workerId, sub("a"), remoteOnly);
    await desk.closeAccount(workerId);
    expect(await db.select().from(pushSubscriptions)).toHaveLength(0);
  });
});

describe("job alerts: sending", () => {
  it("queues nothing while nobody has asked for alerts", async () => {
    await openTask(remote());
    expect(await db.select().from(outbox).where(eq(outbox.kind, "job_alert"))).toHaveLength(0);
  });

  it("matches remote tasks and places within the chosen distance, and only once the task is open", async () => {
    const sender = fakeSender();
    await desk.saveAlerts(null, sub("remote"), remoteOnly);
    await desk.saveAlerts(null, sub("near"), nearManila(10));
    await desk.saveAlerts(null, sub("far"), { remote: false, near: { label: "Cebu", lat: 10.3157, lng: 123.8854, radiusKm: 25 } });

    // Posted and funded, not yet screened: nobody hears of it.
    const { task, quote } = await desk.postTask(requester, inPerson(14.62, 121.0));
    await desk.fundTask(requester, task.id, { txHash: "tx", amount: quote.total });
    await drain(sender);
    expect(sender.sent).toHaveLength(0);

    await desk.screenTask(reviewer, task.id, { outcome: "ok" });
    const remoteId = await openTask(remote());
    await drain(sender);

    const got = (n: string) => sender.sent.filter((s) => s.endpoint === sub(n).endpoint).map((s) => s.payload.url);
    expect(got("near")).toEqual([`/tasks/${task.id}`]);
    expect(got("remote")).toEqual([`/tasks/${remoteId}`]);
    expect(got("far")).toEqual([]);
    // Only the pay and how it matched; never the task's words or place.
    const near = sender.sent.find((s) => s.endpoint === sub("near").endpoint)!.payload;
    expect(near).toMatchObject({ title: "New paid task: $9.00", manageUrl: "/alerts" });
    expect(near.body).toContain("km from Ermita");
    expect(JSON.stringify(sender.sent)).not.toMatch(/shop|opening hours|return policy/i);
  });

  it("alerts only people who could see and take the task", async () => {
    const sender = fakeSender();
    const ph = await seedWorker("ph-2", { residency: "PH" });
    const us = await seedWorker("us-2", { residency: "US" });
    const poster = await seedWorker(posterPseudonym, { residency: "PH" });
    const [tester] = await db.insert(workers).values({ pseudonym: "test:t", provenAttributes: { residency: "PH" }, testMode: true }).returning();
    await desk.saveAlerts(ph, sub("ph"), remoteOnly);
    await desk.saveAlerts(us, sub("us"), remoteOnly);
    await desk.saveAlerts(poster, sub("poster"), remoteOnly);
    await desk.saveAlerts(tester!.id, sub("tester"), remoteOnly);
    await desk.saveAlerts(null, sub("visitor"), remoteOnly);

    await openTask(remote({ requiredAttributes: [{ attribute: "residency", value: "PH" }] }));
    await drain(sender);
    expect(sender.sent.map((s) => s.endpoint)).toEqual([sub("ph").endpoint]);

    sender.sent.length = 0;
    await openTask(remote());
    await drain(sender);
    expect(sender.sent.map((s) => s.endpoint).sort()).toEqual([sub("ph").endpoint, sub("us").endpoint, sub("visitor").endpoint].sort());
  });

  it("sends the pushes in the same drain that fans them out", async () => {
    const sender = fakeSender();
    await desk.saveAlerts(null, sub("a"), remoteOnly);
    await openTask(remote());
    await drainOutbox(db, { payments: null, anchor: null, push: sender }, { now: () => clock, addresses: {}, limit: 100 });
    expect(sender.sent).toHaveLength(1);
  });

  it("sends one alert per task per subscription, however often the fan-out runs", async () => {
    const sender = fakeSender();
    await desk.saveAlerts(null, sub("a"), remoteOnly);
    const id = await openTask(remote());
    // The same task queued again (a retry, a second tick) changes nothing.
    await db.insert(outbox).values({ kind: "job_alert", payload: { taskId: id }, nextAttemptAt: clock, createdAt: clock });
    await drain(sender);
    await drain(sender);
    expect(sender.sent).toHaveLength(1);
    expect(await db.select().from(pushDeliveries)).toMatchObject([{ status: "sent" }]);
  });

  it("waits without VAPID keys, then sends once they're set", async () => {
    await desk.saveAlerts(null, sub("a"), remoteOnly);
    await openTask(remote());
    await drain(null);
    expect(await db.select().from(pushDeliveries)).toHaveLength(0);
    const sender = fakeSender();
    await drain(sender);
    expect(sender.sent).toHaveLength(1);
  });

  it("deletes a subscription the push service reports gone", async () => {
    const sender = fakeSender();
    await desk.saveAlerts(null, sub("gone"), remoteOnly);
    await desk.saveAlerts(null, sub("here"), remoteOnly);
    sender.gone.add(sub("gone").endpoint);
    await openTask(remote());
    await drain(sender);
    expect(sender.sent.map((s) => s.endpoint)).toEqual([sub("here").endpoint]);
    expect((await db.select().from(pushSubscriptions)).map((s) => s.endpoint)).toEqual([sub("here").endpoint]);
  });

  it("caps each subscription per hour, and skips tasks that closed before their alert went", async () => {
    const sender = fakeSender();
    await desk.saveAlerts(null, sub("a"), remoteOnly);
    for (let i = 0; i <= ALERT_LIMITS.perHour; i++) await openTask(remote({ budget: 100 }));
    await drain(sender);
    expect(sender.sent).toHaveLength(ALERT_LIMITS.perHour);
    expect((await db.select().from(pushDeliveries)).filter((d) => d.status === "capped")).toHaveLength(1);

    clock = new Date(clock.getTime() + HOUR + 1);
    const id = await openTask(remote({ budget: 100 }));
    // Fanned out, then cancelled before its push went: the push is skipped, not sent.
    await fanOutJobAlert(db, id, clock);
    await desk.cancelTask(requester, id);
    await drain(sender);
    expect(sender.sent).toHaveLength(ALERT_LIMITS.perHour);
    const [last] = await db.select().from(pushDeliveries).where(eq(pushDeliveries.taskId, id));
    expect(last?.status).toBe("skipped");
  });
});
