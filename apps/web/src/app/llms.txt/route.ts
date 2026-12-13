import { LLMS_TXT, SITE } from "@/content/agent-guide";
import { INTEGRATIONS } from "@/content/integrations";

// The setup guide for each agent client, after the index, so an agent asked to "connect to
// boreal.work" from Cursor, Codex or anything else finds its own exact config.
const GUIDES = `
## Setup guides by client

- [All integrations](${SITE}/agents/integrations): every client, grouped
${INTEGRATIONS.map((i) => `- [${i.name}](${SITE}/agents/${i.slug}): ${i.description}`).join("\n")}
`;

// Served as plain text so agents can read it directly.
export function GET() {
  return new Response(LLMS_TXT + GUIDES, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
