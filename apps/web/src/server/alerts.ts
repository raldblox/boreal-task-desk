import "server-only";

import { pushSettings } from "@boreal/desk";

// Job alerts by browser push: on once VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT are
// set. Without them the opt-in hides itself and /admin says which setting is missing.

/** The VAPID public key the browser subscribes with, or null when alerts are off here. */
export function alertsPublicKey(): string | null {
  return pushSettings(process.env).publicKey;
}

/** For /admin: whether alerts can be sent here, and what's missing. */
export function alertsStatus() {
  return pushSettings(process.env);
}
