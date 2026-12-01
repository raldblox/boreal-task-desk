import { adminPasskeys, createDb, type Database, eq, sql } from "@boreal/db";
import { adminForWorker } from "@boreal/desk/admin";
import { type NextRequest, NextResponse } from "next/server";

import { adminGate } from "@/lib/admin-gate";
import { PASSKEY_COOKIE } from "@/lib/admin-passkey";
import { WORKER_COOKIE } from "@/lib/worker-cookie";

// /admin exists only for allowlisted admins. Everyone else is rewritten to a path with no
// route before anything renders, so they get the site's ordinary 404, status and all, with
// nothing of the admin pages in it. An admin who hasn't presented their passkey yet (always
// needed on mainnet) is sent to do that first. Pages and actions check again on their own.

let db: Database | undefined;

// The home page routes returning visitors: someone who came through a door before (a cookie set
// by components/door-memo.tsx) and now opens `/` directly, by typing it or from another site,
// goes straight to their door. A click on the logo from inside the site, `/?home`, and search
// engines always get the home page itself.
const DOOR_PATHS: Record<string, string> = { workers: "/opportunities", agents: "/agents", business: "/business" };
const BOTS = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|telegram|discord/i;

function doorRedirect(request: NextRequest): NextResponse | null {
  if (request.nextUrl.searchParams.has("home")) return null;
  // Only a real page load: never the router's own fetches of `/` (RSC payloads, prefetches,
  // refreshes), which carry neither `?home` nor always a referer and would bounce a visitor who
  // is already reading the home page.
  const h = request.headers;
  if (h.has("rsc") || h.has("next-router-prefetch") || h.has("next-router-state-tree")) return null;
  const dest = h.get("sec-fetch-dest");
  if (dest && dest !== "document") return null;
  const door = DOOR_PATHS[request.cookies.get("boreal_door")?.value ?? ""];
  if (!door) return null;
  if (BOTS.test(request.headers.get("user-agent") ?? "")) return null;
  const referer = request.headers.get("referer");
  if (referer) {
    try {
      if (new URL(referer).host === request.nextUrl.host) return null;
    } catch {
      // A malformed referer counts as an outside visit.
    }
  }
  return NextResponse.redirect(new URL(door, request.url), 307);
}

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/") return doorRedirect(request) ?? NextResponse.next();
  const gate = await adminGate(
    { session: request.cookies.get(WORKER_COOKIE)?.value, passkey: request.cookies.get(PASSKEY_COOKIE)?.value },
    process.env,
    (workerId, allowlist) => adminForWorker((db ??= createDb()), workerId, allowlist),
    async (adminRef) => {
      const [row] = await (db ??= createDb()).select({ n: sql<number>`count(*)::int` }).from(adminPasskeys).where(eq(adminPasskeys.adminRef, adminRef));
      return row?.n ?? 0;
    },
  );
  if (gate === "ok") return NextResponse.next();
  if (gate === "passkey") {
    const to = new URL("/admin-passkey", request.url);
    to.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(to);
  }
  return NextResponse.rewrite(new URL("/_no-such-page", request.url));
}

export const config = {
  matcher: ["/", "/admin", "/admin/:path*"],
};
