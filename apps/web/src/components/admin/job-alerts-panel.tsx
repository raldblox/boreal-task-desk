import { Section, Stat } from "@/components/admin/parts";
import { requireAdmin } from "@/server/admin";
import { alertsStatus } from "@/server/alerts";
import { getDesk } from "@/server/desk";

/** /admin: whether job alerts (Web Push) can be sent here, what's missing, and what went out. */
export async function JobAlertsPanel() {
  await requireAdmin();
  const status = alertsStatus();
  const counts = await getDesk().alertCounts();
  return (
    <Section
      title="Job alerts"
      description="Browser notifications when a task opens to workers, sent through the outbox (kinds job_alert and push). Needs VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT; make a pair with pnpm --filter @boreal/desk vapid-keys."
    >
      {status.ready ? (
        <p className="text-sm">On: the opt-in shows on /tasks, /opportunities, /alerts and My account.</p>
      ) : (
        <div role="status" className="rounded-lg border border-amber-500/50 bg-amber-500/5 p-3 text-sm">
          <p className="font-medium">Off: the opt-in is hidden everywhere, and any alerts queued wait in the outbox.</p>
          <ul className="mt-1 list-disc pl-5">
            {status.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Browsers with alerts" value={counts.subscriptions} note={`${counts.signedIn} tied to an account`} />
        <Stat label="Alerts sent, 24 hours" value={counts.sentDay} />
        <Stat label="Held back by the hourly cap" value={counts.cappedDay} note="Per browser, 24 hours" />
      </div>
    </Section>
  );
}
