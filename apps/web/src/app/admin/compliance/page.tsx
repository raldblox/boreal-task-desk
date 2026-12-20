import { connection } from "next/server";
import { Suspense } from "react";

import { Section, Table } from "@/components/admin/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireAdmin } from "@/server/admin";
import { getDesk } from "@/server/desk";
import { When } from "@/components/when";

// Compliance: export every accountability record for a date range, and see who exported what.

async function PastExports() {
  await requireAdmin();
  await connection();
  const rows = (await getDesk().adminAudit(500)).filter((r) => r.action === "export_records").slice(0, 20);
  return (
    <Table head={["When", "Who", "Range", "Format, count", "SHA-256", "Why"]} empty="No exports yet.">
      {rows.map((r) => {
        const d = (r.detail ?? {}) as { format?: string; count?: number; sha256?: string };
        return (
          <tr key={r.id}>
            <td className="text-xs whitespace-nowrap"><When date={r.createdAt} /></td>
            <td className="font-mono text-xs">{r.adminRef.slice(0, 14)}…</td>
            <td className="text-xs">{r.target?.replace("records:", "")}</td>
            <td className="text-xs">
              {d.format} · {d.count}
            </td>
            <td className="font-mono text-xs">{d.sha256?.slice(0, 16)}…</td>
            <td className="text-xs">{r.reason}</td>
          </tr>
        );
      })}
    </Table>
  );
}

export default async function CompliancePage() {
  await requireAdmin();
  const today = new Date().toISOString().slice(0, 10);
  const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return (
    <div className="flex flex-col gap-8">
      <Section
        title="Export accountability records"
        description="Every funded task posted in the range, one record each: sealed records as frozen and anchored, the rest as they stand now. The export is written to the audit log, with its SHA-256, before you get it."
      >
        <form method="post" action="/admin/compliance/export" className="grid max-w-2xl gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="from">From (UTC, inclusive)</Label>
            <Input id="from" name="from" type="date" defaultValue={monthAgo} required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="to">To (UTC, inclusive)</Label>
            <Input id="to" name="to" type="date" defaultValue={today} required />
          </div>
          <fieldset className="flex gap-4 text-sm sm:col-span-2">
            <legend className="mb-1.5 text-sm font-medium">Format</legend>
            <label className="flex items-center gap-2">
              <input type="radio" name="format" value="json" defaultChecked /> JSON (full records)
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="format" value="csv" /> CSV (one row a task)
            </label>
          </fieldset>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="reason">Why (kept in the audit log)</Label>
            <Input id="reason" name="reason" minLength={5} maxLength={1000} required placeholder="e.g. Quarterly record-keeping review" />
          </div>
          <Button type="submit" className="w-fit">
            Export
          </Button>
        </form>
      </Section>
      <Section title="Past exports" description="From the admin audit log.">
        <Suspense fallback={null}>
          <PastExports />
        </Suspense>
      </Section>
    </div>
  );
}
