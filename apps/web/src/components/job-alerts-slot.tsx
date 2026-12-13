import { alertsPublicKey } from "@/server/alerts";
import { getDesk } from "@/server/desk";
import { workerFromSession } from "@/server/session";

import { JobAlerts } from "./job-alerts";
import { WorkAlertSwitches } from "./work-alert-switches";

/** The job alerts opt-in, or nothing while alerts aren't switched on here. Render inside <Suspense>. */
export async function JobAlertsSlot({
  title,
  saySoWhenOff = false,
  withWorkSwitches = false,
}: {
  title?: string;
  saySoWhenOff?: boolean;
  /** Signed in: also the switches for notifications about the person's own work (/alerts). */
  withWorkSwitches?: boolean;
}) {
  const publicKey = alertsPublicKey();
  if (!publicKey) {
    return saySoWhenOff ? <p className="rounded-2xl border bg-card p-6 text-sm">Job alerts aren&apos;t switched on here yet.</p> : null;
  }
  const worker = await workerFromSession();
  if (!withWorkSwitches || worker?.role !== "worker") return <JobAlerts publicKey={publicKey} signedIn={!!worker} title={title} />;
  const browsers = await getDesk().workerAlerts(worker.workerId);
  return (
    <div className="flex flex-col gap-6">
      <JobAlerts publicKey={publicKey} signedIn title={title} />
      <WorkAlertSwitches hasBrowsers={browsers.length > 0} />
    </div>
  );
}
