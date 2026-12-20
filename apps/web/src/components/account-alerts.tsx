import { stopMyAlerts } from "@/app/me/alert-actions";
import { BlockHeading } from "@/components/page";
import { Button } from "@/components/ui/button";
import { when } from "@/lib/format";
import { alertsPublicKey } from "@/server/alerts";
import { getDesk } from "@/server/desk";
import { workerFromSession } from "@/server/session";

import { describeAlerts } from "@/lib/alerts";

import { JobAlerts } from "./job-alerts";
import { WorkAlertSwitches } from "./work-alert-switches";
import { When } from "@/components/when";

/** My account: the browsers this person gets job alerts in, each with a way to stop, and this browser's switch. */
export async function AccountAlerts() {
  const publicKey = alertsPublicKey();
  const worker = await workerFromSession();
  if (!publicKey || worker?.role !== "worker") return null;
  const alerts = await getDesk().workerAlerts(worker.workerId);
  return (
    <section className="flex flex-col gap-5">
      <BlockHeading title="Alerts" description="Notifications when a paid task opens that fits you, and about your own work. Turn them off here, or from any alert." />
      {alerts.length > 0 && (
        <ul className="flex flex-col divide-y rounded-2xl border bg-card">
          {alerts.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-medium">{a.browser ?? "A browser"}</span>
                <span className="text-sm text-muted-foreground">
                  {describeAlerts(a)}. On since <When date={a.createdAt} />
                  {a.lastSentAt ? `, last alert ${when(a.lastSentAt)}` : ""}.
                </span>
              </span>
              <form action={stopMyAlerts}>
                <input type="hidden" name="id" value={a.id} />
                <Button type="submit" variant="outline" size="sm">
                  Turn off
                </Button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <WorkAlertSwitches hasBrowsers={alerts.length > 0} />
      <JobAlerts publicKey={publicKey} signedIn title={alerts.length ? "Alerts in this browser" : "Get job alerts"} />
    </section>
  );
}
