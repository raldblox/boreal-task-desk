import { DeskError } from "@boreal/desk";

import { requireAdmin } from "@/server/admin";
import { getDesk } from "@/server/desk";

// The operator's compliance export: every accountability record for a date range, as JSON or
// CSV. A POST from the /admin/compliance form only (same origin), so the reason never sits in a
// URL; the desk writes the export to the admin audit log, with its SHA-256, before handing it over.
export async function POST(request: Request) {
  const admin = await requireAdmin();
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) return new Response("Export from /admin/compliance.", { status: 403 });
  const form = await request.formData();
  const day = (name: string) => new Date(`${String(form.get(name) ?? "")}T00:00:00Z`);
  const from = day("from");
  const to = new Date(day("to").getTime() + 24 * 60 * 60 * 1000);
  const format = form.get("format") === "csv" ? "csv" : "json";
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return new Response("Pick both dates.", { status: 400 });
  try {
    const out = await getDesk().exportAccountabilityRecords(admin, { from, to, format, reason: String(form.get("reason") ?? "") });
    const name = `boreal-records-${from.toISOString().slice(0, 10)}-to-${String(form.get("to"))}.${format}`;
    return new Response(out.body, {
      headers: {
        "content-type": format === "csv" ? "text/csv; charset=utf-8" : "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="${name}"`,
        "x-export-sha256": out.sha256,
        "x-export-count": String(out.count),
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof DeskError) return new Response(error.message, { status: 400 });
    throw error;
  }
}
