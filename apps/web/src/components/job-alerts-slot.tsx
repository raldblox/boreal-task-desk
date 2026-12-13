import { alertsPublicKey } from "@/server/alerts";
import { workerFromSession } from "@/server/session";

import { JobAlerts } from "./job-alerts";

/** The job alerts opt-in, or nothing while alerts aren't switched on here. Render inside <Suspense>. */
export async function JobAlertsSlot({ title, saySoWhenOff = false }: { title?: string; saySoWhenOff?: boolean }) {
  const publicKey = alertsPublicKey();
  if (!publicKey) {
    return saySoWhenOff ? <p className="rounded-2xl border bg-card p-6 text-sm">Job alerts aren&apos;t switched on here yet.</p> : null;
  }
  const worker = await workerFromSession();
  return <JobAlerts publicKey={publicKey} signedIn={!!worker} title={title} />;
}
