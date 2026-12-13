import { WORK_ALERT_KINDS, WORK_ALERT_LABELS } from "@boreal/desk";

import { setWorkAlert } from "@/app/me/alert-actions";
import { Button } from "@/components/ui/button";
import { getDesk } from "@/server/desk";
import { workerFromSession } from "@/server/session";

/**
 * One switch per kind of notification about the signed-in worker's own work. They apply to every
 * browser the worker has alerts in, and all start on. Render inside <Suspense>.
 */
export async function WorkAlertSwitches({ hasBrowsers }: { hasBrowsers: boolean }) {
  const worker = await workerFromSession();
  if (worker?.role !== "worker") return null;
  const kinds = await getDesk().workAlertKinds(worker.workerId);
  return (
    <section aria-labelledby="work-alerts-title" className="flex flex-col gap-3 rounded-2xl border bg-card p-6">
      <div className="flex flex-col gap-1">
        <h2 id="work-alerts-title" className="text-lg font-normal tracking-tight">
          About my own work
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {hasBrowsers
            ? "Sent to every browser you have alerts in. They say what happened and the pay, never what the task is."
            : "Turn alerts on in a browser first; these then come to it. They say what happened and the pay, never what the task is."}
        </p>
      </div>
      <ul className="flex flex-col divide-y">
        {WORK_ALERT_KINDS.map((kind) => (
          <li key={kind} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">{WORK_ALERT_LABELS[kind].title}</span>
              <span className="text-sm text-muted-foreground">{WORK_ALERT_LABELS[kind].description}</span>
            </span>
            <form action={setWorkAlert} className="flex items-center gap-3">
              <input type="hidden" name="kind" value={kind} />
              <input type="hidden" name="on" value={kinds[kind] ? "0" : "1"} />
              <span className="text-sm text-muted-foreground">{kinds[kind] ? "On" : "Off"}</span>
              <Button type="submit" variant="outline" size="sm" aria-label={`${kinds[kind] ? "Turn off" : "Turn on"}: ${WORK_ALERT_LABELS[kind].title}`}>
                {kinds[kind] ? "Turn off" : "Turn on"}
              </Button>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}
