import { MARK_PATHS } from "@/components/brand";
import { TEAM, teamAgent } from "@/content/team";

// Each agent's picture for its Agent Card and registry listing: the boreal.work app icon (the
// mark, as in icon.svg, never redrawn) over the agent's role, so a listing shows at a glance
// which of the four it is. Brand teal ground, Manrope.

const TEAL = "#00696a";

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function image(title: string): string {
  const size = title.length > 10 ? 52 : 64;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="boreal.work ${escape(title)}">
  <rect width="512" height="512" rx="120" fill="${TEAL}"/>
  <g fill="#ffffff" transform="translate(256 190) scale(6.4) translate(-16 -16)">
    <path d="${MARK_PATHS.needles.join("")}"/>
  </g>
  <text x="256" y="370" text-anchor="middle" fill="#ffffff" font-family="Manrope, ui-sans-serif, system-ui, sans-serif" font-size="${size}" font-weight="600" letter-spacing="-1">${escape(title)}</text>
  <text x="256" y="428" text-anchor="middle" fill="#ffffff" fill-opacity="0.8" font-family="Manrope, ui-sans-serif, system-ui, sans-serif" font-size="34" font-weight="500">boreal.work</text>
</svg>
`;
}

export function generateStaticParams() {
  return TEAM.map(({ role }) => ({ role }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ role: string }> }) {
  const agent = teamAgent((await params).role);
  if (!agent) return new Response("Not found", { status: 404 });
  return new Response(image(agent.title), {
    headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=86400", "access-control-allow-origin": "*" },
  });
}
