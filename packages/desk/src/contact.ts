import { adminActions, and, contactMessages, type Database, desc, eq, gte, lt, sql } from "@boreal/db";

import type { Admin } from "./admin";
import { DeskError } from "./errors";

// The contact form (/contact): anyone can send a message; admins read and close them at
// /admin/inbox. A sender is known only by a salted hash of their IP, kept to limit how often one
// sender can write. Closed messages are deleted after a year.

export const CONTACT_TOPICS = ["business", "agents", "work", "press", "other"] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];

export const CONTACT_LIMITS = {
  perSenderPerHour: 5,
  /** A ceiling for everyone together, so a flood can't bury real messages. */
  allPerHour: 200,
  keepClosedMs: 365 * 24 * 3_600_000,
} as const;

export interface ContactMessage {
  id: string;
  topic: string;
  name: string;
  email: string;
  company: string | null;
  message: string;
  source: string | null;
  status: string;
  closedBy: string | null;
  closedAt: Date | null;
  createdAt: Date;
}

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const HOUR = 3_600_000;

const clean = (value: unknown, max: number) =>
  typeof value === "string"
    ? value
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
        .trim()
        .slice(0, max)
    : "";

export function contactCommands(db: Database, now: () => Date) {
  return {
    /** Stores a message from the contact form. Refuses malformed input and senders over the limit. */
    async sendContactMessage(input: { topic: unknown; name: unknown; email: unknown; company?: unknown; message: unknown; source?: unknown }, senderHash: string) {
      const topic = clean(input.topic, 20) as ContactTopic;
      const name = clean(input.name, 120);
      const email = clean(input.email, 254).toLowerCase();
      const company = clean(input.company, 160) || null;
      const message = clean(input.message, 5000);
      const source = clean(input.source, 200) || null;
      if (!CONTACT_TOPICS.includes(topic)) throw new DeskError("invalid", "choose what your message is about");
      if (name.length < 2) throw new DeskError("invalid", "add your name");
      if (!EMAIL.test(email)) throw new DeskError("invalid", "that email address doesn't look right");
      if (message.length < 10) throw new DeskError("invalid", "write a little more, so we can help");
      if (!/^[0-9a-f]{16,128}$/.test(senderHash)) throw new DeskError("invalid", "unknown sender");

      const at = now();
      const since = new Date(at.getTime() - HOUR);
      const [counts] = await db
        .select({
          mine: sql<number>`count(*) filter (where ${contactMessages.senderHash} = ${senderHash})::int`,
          all: sql<number>`count(*)::int`,
        })
        .from(contactMessages)
        .where(gte(contactMessages.createdAt, since));
      if ((counts?.mine ?? 0) >= CONTACT_LIMITS.perSenderPerHour || (counts?.all ?? 0) >= CONTACT_LIMITS.allPerHour) {
        throw new DeskError("limit", "too many messages just now; try again in an hour");
      }
      const [row] = await db
        .insert(contactMessages)
        .values({ topic, name, email, company, message, source, senderHash, createdAt: at })
        .returning({ id: contactMessages.id });
      return { id: row!.id };
    },

    /** The inbox, newest first: open messages, or closed ones. */
    async adminContactMessages(status: "open" | "closed" = "open", limit = 100): Promise<ContactMessage[]> {
      const rows = await db
        .select()
        .from(contactMessages)
        .where(eq(contactMessages.status, status))
        .orderBy(desc(contactMessages.createdAt))
        .limit(Math.min(Math.max(limit, 1), 500));
      return rows.map(({ senderHash: _hash, ...rest }) => rest);
    },

    /** How many messages wait, for the admin nav. */
    async openContactCount(): Promise<number> {
      const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(contactMessages).where(eq(contactMessages.status, "open"));
      return row?.n ?? 0;
    },

    /** Closes (or reopens) a message, logged with the admin and their reason. */
    async setContactMessageStatus(admin: Admin, id: string, status: "open" | "closed", reason: string) {
      if (!/^[0-9a-f-]{36}$/.test(id)) throw new DeskError("not_found", "no such message");
      const why = reason.trim();
      if (why.length < 2) throw new DeskError("invalid", "give a short reason");
      return db.transaction(async (tx) => {
        const at = now();
        const [row] = await tx
          .update(contactMessages)
          .set(status === "closed" ? { status, closedBy: admin.ref, closedAt: at } : { status, closedBy: null, closedAt: null })
          .where(eq(contactMessages.id, id))
          .returning({ id: contactMessages.id });
        if (!row) throw new DeskError("not_found", "no such message");
        await tx.insert(adminActions).values({ adminRef: admin.ref, action: status === "closed" ? "close_message" : "reopen_message", target: `message:${id}`, reason: why.slice(0, 1000), outcome: "ok", detail: null, createdAt: at });
        return row;
      });
    },

    /** Deletes closed messages older than a year. Returns how many went. */
    async purgeContactMessages() {
      const before = new Date(now().getTime() - CONTACT_LIMITS.keepClosedMs);
      const rows = await db
        .delete(contactMessages)
        .where(and(eq(contactMessages.status, "closed"), lt(contactMessages.closedAt, before)))
        .returning({ id: contactMessages.id });
      return rows.length;
    },
  };
}
