import webpush from "web-push";

import type { PushSender } from "./alerts";

// Web Push with VAPID keys, from VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT. Without
// all three, job alerts are off: the opt-in hides itself and /admin says which setting is missing.
// Generate a pair with `pnpm --filter @boreal/desk vapid-keys`.

export interface PushSettings {
  /** True when alerts can be sent here. */
  ready: boolean;
  publicKey: string | null;
  /** What's missing or wrong, setting by setting, for /admin. */
  problems: string[];
}

const B64URL = /^[A-Za-z0-9_-]+$/;

/** Reads and checks the VAPID settings. */
export function pushSettings(env: Record<string, string | undefined> = process.env): PushSettings {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim() || "";
  const privateKey = env.VAPID_PRIVATE_KEY?.trim() || "";
  const subject = env.VAPID_SUBJECT?.trim() || "";
  const problems: string[] = [];
  // An uncompressed P-256 point is 65 bytes (87 characters of base64url); a private key is 32 (43).
  if (!publicKey) problems.push("VAPID_PUBLIC_KEY is not set");
  else if (!B64URL.test(publicKey) || publicKey.length !== 87) problems.push("VAPID_PUBLIC_KEY is not a base64url P-256 public key");
  if (!privateKey) problems.push("VAPID_PRIVATE_KEY is not set");
  else if (!B64URL.test(privateKey) || privateKey.length !== 43) problems.push("VAPID_PRIVATE_KEY is not a base64url P-256 private key");
  if (!subject) problems.push("VAPID_SUBJECT is not set (a mailto: address or an https: URL)");
  else if (!/^(mailto:\S+@\S+|https:\/\/\S+)$/.test(subject)) problems.push("VAPID_SUBJECT must be a mailto: address or an https: URL");
  return { ready: problems.length === 0, publicKey: problems.length === 0 ? publicKey : null, problems };
}

/** The sender for the outbox, or null when the VAPID settings aren't complete. */
export function loadPushSender(env: Record<string, string | undefined> = process.env): PushSender | null {
  const settings = pushSettings(env);
  if (!settings.ready) return null;
  const vapidDetails = { subject: env.VAPID_SUBJECT!.trim(), publicKey: settings.publicKey!, privateKey: env.VAPID_PRIVATE_KEY!.trim() };
  return {
    publicKey: settings.publicKey!,
    async send(subscription, payload, { ttlSeconds }) {
      try {
        await webpush.sendNotification(
          { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
          payload,
          { vapidDetails, TTL: ttlSeconds, urgency: "normal", timeout: 10_000 },
        );
        return "sent";
      } catch (error) {
        // 404 and 410: the subscription is gone for good. Anything else (429, 5xx) is retried.
        if (error instanceof webpush.WebPushError && (error.statusCode === 404 || error.statusCode === 410)) return "gone";
        throw error;
      }
    },
  };
}

/** A fresh VAPID key pair (for the key script). */
export function generateVapidKeys(): { publicKey: string; privateKey: string } {
  return webpush.generateVAPIDKeys();
}
