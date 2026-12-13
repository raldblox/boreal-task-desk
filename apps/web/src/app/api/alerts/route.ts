import { DeskError } from "@boreal/desk";

import { alertsPublicKey } from "@/server/alerts";
import { getDesk, readJson, STATUS } from "@/server/desk";
import { workerFromSession } from "@/server/session";

// Job alerts for this browser. Anyone may save alerts, signed in (they're tied to the account) or
// not (they belong to the browser). A browser proves which alerts are its own by its push
// endpoint, which only it and its push service know.
//   { action: "save", subscription, choice }   turn on or change
//   { action: "get", endpoint }                 this browser's current choices
//   { action: "stop", endpoint }                turn off

export async function POST(request: Request) {
  // Only boreal.work's own pages (and its service worker) call this.
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return Response.json({ error: "forbidden", message: "not from this site" }, { status: 403 });
  }
  try {
    const body = (await readJson(request)) as { action?: string; endpoint?: unknown; subscription?: unknown; choice?: unknown };
    const desk = getDesk();
    const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
    switch (body.action) {
      case "save": {
        if (!alertsPublicKey()) throw new DeskError("unavailable", "job alerts aren't switched on here yet");
        const worker = await workerFromSession();
        const alerts = await desk.saveAlerts(worker?.role === "worker" ? worker.workerId : null, body.subscription, body.choice);
        return Response.json({ alerts, signedIn: !!worker });
      }
      case "get":
        return Response.json({ alerts: await desk.alertsForEndpoint(endpoint) });
      case "stop":
        return Response.json({ stopped: await desk.stopAlertsForEndpoint(endpoint) });
      default:
        throw new DeskError("invalid", "action must be save, get or stop");
    }
  } catch (error) {
    if (error instanceof DeskError) return Response.json({ error: error.code, message: error.message }, { status: STATUS[error.code] });
    console.error("[alerts] unexpected error", error);
    return Response.json({ error: "internal", message: "something went wrong" }, { status: 500 });
  }
}
