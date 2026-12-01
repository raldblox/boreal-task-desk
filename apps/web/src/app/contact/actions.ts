"use server";

import { createHash } from "node:crypto";

import { DeskError } from "@boreal/desk";
import { headers } from "next/headers";

import { getDesk } from "@/server/desk";

export type ContactState = { error?: string; sent?: boolean } | null;

const text = (form: FormData, name: string) => String(form.get(name) ?? "");

/** The contact form. The sender is known only by a salted hash of their IP, to limit floods. */
export async function sendContact(_prev: ContactState, form: FormData): Promise<ContactState> {
  // A field people never see: anything in it came from a bot. Pretend it went.
  if (text(form, "website").trim()) return { sent: true };
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  const senderHash = createHash("sha256").update(`${process.env.SESSION_SECRET ?? ""}:contact:${ip}`).digest("hex");
  try {
    await getDesk().sendContactMessage(
      { topic: text(form, "topic"), name: text(form, "name"), email: text(form, "email"), company: text(form, "company"), message: text(form, "message"), source: text(form, "source") },
      senderHash,
    );
    return { sent: true };
  } catch (error) {
    if (error instanceof DeskError) return { error: error.message.charAt(0).toUpperCase() + error.message.slice(1) + "." };
    console.error("[contact] failed", error);
    return { error: "That didn't go through. Try again in a moment." };
  }
}
