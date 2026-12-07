import { connection } from "next/server";

import { servedTeamCard } from "@/server/registry";

// The Agent Card of one of boreal.work's internal agents (Screener, Reviewer, Dispute Panelist),
// the one its registry entry pins. The Desk's is /.well-known/agent-card.json. Built once per
// process: the bytes never change between requests (src/content/team-card.ts).
export async function GET(_request: Request, { params }: { params: Promise<{ role: string }> }) {
  await connection();
  const card = servedTeamCard((await params).role);
  if (!card) return new Response("Not found", { status: 404 });
  return new Response(card.body, {
    headers: { "content-type": "application/json", "x-card-sha256": card.sha256, "access-control-allow-origin": "*" },
  });
}
