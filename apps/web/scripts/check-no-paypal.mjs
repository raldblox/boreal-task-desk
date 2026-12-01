// Fetches every public page of a running site and lists each place "PayPal" (or another word
// given) appears in what's sent to the browser. For a Concordium-only site, where PayPal is off
// and nothing may mention it:
//
//   node apps/web/scripts/check-no-paypal.mjs http://localhost:3000 [word] [--cookie "name=value"] [/extra/path ...]
//
// Exits 1 when the word appears anywhere.

const args = process.argv.slice(2);
const base = (args.find((a) => /^https?:/.test(a)) ?? "http://localhost:3000").replace(/\/$/, "");
const cookieAt = args.indexOf("--cookie");
const cookie = cookieAt >= 0 ? args[cookieAt + 1] : undefined;
const word = args.find((a, i) => !/^https?:|^\//.test(a) && a !== "--cookie" && i !== cookieAt + 1) ?? "PayPal";
const extra = args.filter((a) => a.startsWith("/"));

const PAGES = [
  "/", "/opportunities", "/business", "/tasks", "/agents", "/post", "/faq", "/contact", "/rules", "/features", "/roadmap", "/terms", "/privacy", "/status",
  "/signin", "/trust", "/verify", "/link", "/me", "/agents.md", "/llms.txt", "/skill.md", "/.well-known/agent-card.json",
  "/sitemap.xml", ...extra,
];

let found = 0;
for (const path of PAGES) {
  const res = await fetch(base + path, { headers: cookie ? { cookie } : {}, redirect: "follow" });
  const body = await res.text();
  // Scripts that are only code (chunks) don't render text; RSC payloads (self.__next_f) do.
  const text = body.replace(/<script[^>]*src=[^>]*><\/script>/g, "");
  const hits = [...text.matchAll(new RegExp(`.{0,70}${word}.{0,70}`, "gi"))].map((m) => m[0].replace(/\s+/g, " "));
  console.log(`${res.status} ${path}: ${hits.length ? `${hits.length} mention(s)` : "clean"}`);
  for (const hit of [...new Set(hits)].slice(0, 8)) console.log(`    …${hit}…`);
  found += hits.length;
}
process.exit(found ? 1 : 0);
