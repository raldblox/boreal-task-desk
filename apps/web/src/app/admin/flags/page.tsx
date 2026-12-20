import { notifySettings } from "@boreal/desk";
import { Suspense } from "react";

import { dismissWarningFlag, liftOwnerDisputePause } from "@/app/admin/actions";
import { AdminForm } from "@/components/admin/admin-form";
import { Mono, Section, shortId, Table } from "@/components/admin/parts";
import { LoadingPanel } from "@/components/loader";
import { Badge } from "@/components/ui/badge";
import { when } from "@/lib/format";
import { requireAdmin } from "@/server/admin";
import { getDesk } from "@/server/desk";
import { When } from "@/components/when";

const yesNo = (on: boolean) => (on ? <Badge>yes</Badge> : <Badge variant="destructive">no</Badge>);

/** Details as short "key: value" pairs. Task lists show only how many, never a wall of ids. */
function detailText(details: unknown): string {
  if (!details || typeof details !== "object") return "";
  return Object.entries(details as Record<string, unknown>)
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? `${v.length} task${v.length === 1 ? "" : "s"}` : typeof v === "object" && v ? JSON.stringify(v) : String(v)}`)
    .join(" · ");
}

async function Flags() {
  await requireAdmin();
  const flags = await getDesk().warningFlags({ limit: 100 });
  return (
    <Table head={["What", "Buyer", "Worker", "Details", "Flagged", ""]} empty="No open flags.">
      {flags.map((f) => (
        <tr key={f.id}>
          <td className="max-w-72 text-sm">{f.label}</td>
          <td>{f.ownerId ? <Mono title={f.ownerId}>{shortId(f.ownerId)}</Mono> : "—"}</td>
          <td>{f.workerId ? <Mono title={f.workerId}>{shortId(f.workerId)}</Mono> : "—"}</td>
          <td className="max-w-64 text-xs text-muted-foreground">{detailText(f.details)}</td>
          <td className="text-xs whitespace-nowrap"><When date={f.createdAt} /></td>
          <td>
            <AdminForm
              action={dismissWarningFlag.bind(null, f.id)}
              label="Dismiss"
              variant="outline"
              confirm="I've looked at this and it needs nothing more. It leaves the open list."
            />
          </td>
        </tr>
      ))}
    </Table>
  );
}

async function Paused() {
  await requireAdmin();
  const owners = await getDesk().disputePausedOwners();
  return (
    <Table head={["Buyer", "Kind", "Paused since", ""]} empty="No buyers are paused.">
      {owners.map((o) => (
        <tr key={o.id}>
          <td>
            <Mono title={o.id}>{shortId(o.id)}</Mono>
          </td>
          <td>{o.kind}</td>
          <td className="text-xs whitespace-nowrap">{o.pausedAt ? when(o.pausedAt) : "—"}</td>
          <td>
            <AdminForm
              action={liftOwnerDisputePause.bind(null, o.id)}
              label="Lift pause"
              confirm="This buyer can post and review again. Their open tasks were never touched."
            />
          </td>
        </tr>
      ))}
    </Table>
  );
}

/** Which alert channels are set up here. Only yes or no: no value is ever printed. */
async function Status() {
  await requireAdmin();
  const settings = notifySettings(process.env);
  const push = Boolean(process.env.VAPID_PUBLIC_KEY?.trim() && process.env.VAPID_PRIVATE_KEY?.trim());
  const rows: [string, boolean, string[]][] = [
    ["Email alerts configured", settings.email.ready, settings.email.problems],
    ["Telegram alerts configured", settings.telegram.ready, settings.telegram.problems],
    ["Push keys configured", push, push ? [] : ["VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are not both set"]],
  ];
  return (
    <dl className="grid max-w-xl gap-2 rounded-xl border bg-card p-4 text-sm">
      {rows.map(([label, on, problems]) => (
        <div key={label} className="flex flex-col gap-0.5">
          <div className="flex items-center justify-between gap-4">
            <dt>{label}</dt>
            <dd>{yesNo(on)}</dd>
          </div>
          {problems.length > 0 && <p className="text-xs text-muted-foreground">{problems.join("; ")}</p>}
        </div>
      ))}
    </dl>
  );
}

export default function AdminFlagsPage() {
  return (
    <main className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Flags and pauses</h1>
        <p className="text-sm text-muted-foreground">Flags block no one; they&apos;re for a person to look at.</p>
      </div>
      <Section title="Open warning flags" description="Patterns the desk noticed between a buyer and a worker. Pay and posting carry on as usual.">
        <Suspense fallback={<LoadingPanel />}>
          <Flags />
        </Suspense>
      </Section>
      <Section title="Buyers paused after lost disputes" description="Three disputes decided against a buyer pauses their posting and reviewing. Their open tasks and held money are untouched.">
        <Suspense fallback={<LoadingPanel className="h-24" />}>
          <Paused />
        </Suspense>
      </Section>
      <Section title="Alert channels">
        <Suspense fallback={<LoadingPanel className="h-24" />}>
          <Status />
        </Suspense>
      </Section>
    </main>
  );
}
