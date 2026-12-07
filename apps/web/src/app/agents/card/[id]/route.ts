import { getDesk } from "@/server/desk";

// The Agent Card boreal.work hosts for an agent its owner registered in Concordium's Agent
// Registry while approving it. The bytes never change: their SHA-256 is pinned on-chain, and the
// registry fetches this URL to check it.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const card = await getDesk().hostedAgentCard((await params).id);
  if (!card) return new Response("No agent card here.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  return new Response(card, {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=300", "access-control-allow-origin": "*" },
  });
}
