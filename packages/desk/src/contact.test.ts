import { adminActions, type Database } from "@boreal/db";
import { createTestDb } from "@boreal/db/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { CONTACT_LIMITS } from "./contact";
import { createDesk, type Desk } from "./desk";
import { DeskError } from "./errors";

let db: Database;
let close: () => Promise<void>;
let desk: Desk;
let clock = new Date("2026-12-01T10:00:00Z");
const admin = { ref: "pp:admin" };
const sender = "a".repeat(64);
const message = { topic: "business", name: "Ada Lovelace", email: "Ada@Example.com", company: "Analytical", message: "We want 200 supplier checks a month.", source: "/business" };

async function expectDeskError(promise: Promise<unknown>, code: DeskError["code"]) {
  await expect(promise).rejects.toSatisfy((e: unknown) => e instanceof DeskError && e.code === code);
}

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  clock = new Date("2026-12-01T10:00:00Z");
  desk = createDesk({ db, now: () => clock });
});
afterEach(() => close());

describe("contact messages", () => {
  it("stores a message, lists it for admins without the sender hash, and closes it with a log entry", async () => {
    const { id } = await desk.sendContactMessage(message, sender);
    expect(await desk.openContactCount()).toBe(1);
    const [row] = await desk.adminContactMessages("open");
    expect(row).toMatchObject({ id, topic: "business", email: "ada@example.com", status: "open" });
    expect(row).not.toHaveProperty("senderHash");

    await desk.setContactMessageStatus(admin, id, "closed", "replied by email");
    expect(await desk.openContactCount()).toBe(0);
    expect((await desk.adminContactMessages("closed"))[0]).toMatchObject({ closedBy: "pp:admin" });
    const log = await db.select().from(adminActions);
    expect(log).toMatchObject([{ action: "close_message", target: `message:${id}`, reason: "replied by email" }]);
  });

  it("refuses malformed input", async () => {
    await expectDeskError(desk.sendContactMessage({ ...message, topic: "spam" }, sender), "invalid");
    await expectDeskError(desk.sendContactMessage({ ...message, email: "not-an-email" }, sender), "invalid");
    await expectDeskError(desk.sendContactMessage({ ...message, message: "hi" }, sender), "invalid");
    await expectDeskError(desk.sendContactMessage(message, "not a hash"), "invalid");
  });

  it("limits one sender per hour", async () => {
    for (let i = 0; i < CONTACT_LIMITS.perSenderPerHour; i++) await desk.sendContactMessage(message, sender);
    await expectDeskError(desk.sendContactMessage(message, sender), "limit");
    await desk.sendContactMessage(message, "b".repeat(64));
    clock = new Date(clock.getTime() + 3_600_001);
    await desk.sendContactMessage(message, sender);
  });

  it("deletes closed messages after a year, never open ones", async () => {
    const { id } = await desk.sendContactMessage(message, sender);
    await desk.sendContactMessage(message, sender);
    await desk.setContactMessageStatus(admin, id, "closed", "done");
    clock = new Date(clock.getTime() + CONTACT_LIMITS.keepClosedMs + 1);
    expect(await desk.purgeContactMessages()).toBe(1);
    expect(await desk.openContactCount()).toBe(1);
  });
});
