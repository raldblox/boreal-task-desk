import { loadReport } from "@/server/check-report";
import { readSubmissionFile } from "@/server/files";

/**
 * A report's photo or video, for its owner or a holder of the share link:
 * /check/report/{id}/file?f={path}&k={token}. Only files of that task's own latest result are
 * served, so a token opens that report's files and nothing else. /api/files stays owner-only.
 */
export async function GET(request: Request, ctx: RouteContext<"/check/report/[id]/file">) {
  const { id } = await ctx.params;
  const url = new URL(request.url);
  const path = url.searchParams.get("f") ?? "";
  const missing = () => new Response("Not found", { status: 404 });
  const report = await loadReport(id, url.searchParams.get("k"));
  if (!report?.submission?.fileUrls.includes(path)) return missing();

  const file = await readSubmissionFile(path);
  if (!file) return missing();
  const headers: Record<string, string> = {
    "Content-Type": file.contentType,
    "Cache-Control": "private, max-age=300",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    "Accept-Ranges": "bytes",
    "Referrer-Policy": "no-referrer",
  };
  // Phones ask for a video in byte ranges; honour that when the file is in memory.
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (range && file.body instanceof Uint8Array) {
    const size = file.body.length;
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    return new Response(file.body.slice(start, end + 1), {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }
  return new Response(file.body, { headers });
}
