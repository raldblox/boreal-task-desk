// The Concordium Trusted Agents demo, as the agent sees it, against testnet.boreal.work over the
// public REST API (the same calls the MCP tools make). It moves test tokens only and refuses any
// site that isn't a testnet or local one. Each step prints its CCDExplorer link.
//
//   pnpm --filter @boreal/concordium demo:concordium -- --yes
//
// Needs, in the environment or packages/concordium/.env.demo:
//   DEMO_AGENT_ACCOUNT, DEMO_AGENT_KEY  a testnet account holding USDR, which the agent pays from
//                                       (no CCD needed: boreal.work sponsors the fee)
//   DEMO_REGISTRY_BADGE                 the agent's Agent Registry badge (testnet <12802,0>)
//   BOREAL_SITE                         default https://testnet.boreal.work
//   BOREAL_AGENT_KEY                    optional: an agent key from an earlier run; otherwise it asks
//                                       its owner with a link code and saves the key to .local/
//
// The people in the loop do their part in a browser: the owner approves the link (signing the
// badge proof with the Concordium wallet that owns the entry), and a worker with Concordium ID
// (18+, resident in the Philippines) claims and submits. Everything else runs from here.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

import { AccountAddress, buildBasicAccountSigner } from "@concordium/web-sdk";
import { ExactConcordiumScheme } from "@x402/concordium/exact/client";
import type { PaymentRequirements } from "@x402/core/types";

import { judgeBadge } from "../src/registry";

const SITE = (process.env.BOREAL_SITE ?? "https://testnet.boreal.work").replace(/\/$/, "");
const host = new URL(SITE).hostname;
if (!/(^|\.)testnet\.|^localhost$|^127\.0\.0\.1$/.test(host)) throw new Error(`${SITE} isn't a testnet or local site; this demo never runs against live money`);
const confirmed = process.argv.includes("--yes");
const account = process.env.DEMO_AGENT_ACCOUNT ?? "";
const key = process.env.DEMO_AGENT_KEY ?? "";
const badge = process.env.DEMO_REGISTRY_BADGE ?? "";
if (!account || !key || !badge) throw new Error("set DEMO_AGENT_ACCOUNT, DEMO_AGENT_KEY and DEMO_REGISTRY_BADGE (see the top of this file)");

const EXPLORER = "https://ccdexplorer.io/testnet";
const links: [string, string][] = [];
const link = (label: string, url: string | null | undefined) => {
  if (!url) return;
  links.push([label, url]);
  console.log(`   ${label}: ${url}`);
};
const step = (n: number, text: string) => console.log(`\n${n}. ${text}`);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function call(path: string, init: RequestInit & { agentKey?: string } = {}) {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json");
  if (init.agentKey) headers.set("authorization", `Bearer ${init.agentKey}`);
  const res = await fetch(`${SITE}${path}`, { ...init, headers });
  const body = await res.json().catch(() => null);
  return { status: res.status, body: body as Record<string, unknown> & { message?: string }, headers: res.headers };
}

async function must(path: string, init: RequestInit & { agentKey?: string } = {}) {
  const r = await call(path, init);
  if (r.status >= 400) throw new Error(`${init.method ?? "GET"} ${path}: ${r.status} ${r.body?.message ?? ""}`);
  return r.body;
}

// 1. The agent's own registry entry, as Concordium's Agent Registry sees it.
step(1, `Agent Registry: check badge ${badge} on testnet (CIS-8004 <12802,0>)`);
const verdict = await judgeBadge(badge, "testnet");
console.log(`   ${verdict.outcome}${verdict.detail ? `: ${verdict.detail}` : ""}; owner ${verdict.ownerAccount}`);
link("Registry check", `https://agent-registry-mcp.concordium.com/v1/check-badge/${badge}`);
link("Registry owner account", verdict.ownerAccount ? `${EXPLORER}/account/${verdict.ownerAccount}` : null);
if (verdict.outcome !== "valid") throw new Error("fix the registry entry first (docs/concordium-demo.md, step 1)");

// 2. A key from its owner, with the badge proven at linking.
step(2, "Get a boreal.work key from the owner, offering the badge");
const keyFile = ".local/demo-agent-key.txt";
let agentKey = process.env.BOREAL_AGENT_KEY ?? (existsSync(keyFile) ? readFileSync(keyFile, "utf8").trim() : "");
if (!agentKey) {
  const linked = await must("/api/v1/link", {
    method: "POST",
    body: JSON.stringify({ agentName: "Demo agent (Concordium)", agentDescription: "Hires verified people for real-world checks", registryBadge: badge }),
  });
  console.log(`   Owner: open ${linked.approveUrl} (code ${linked.code}), sign the badge proof with the wallet that owns it, and approve.`);
  for (;;) {
    await wait(5000);
    const poll = await must("/api/v1/link/poll", { method: "POST", body: JSON.stringify({ pollToken: linked.pollToken }) });
    if (poll.status === "approved") {
      agentKey = String(poll.key);
      mkdirSync(".local", { recursive: true });
      writeFileSync(keyFile, agentKey);
      console.log(`   approved; key saved to ${keyFile}`);
      break;
    }
    if (poll.status !== "pending") throw new Error(`link ${poll.status}`);
  }
}
const me = await must("/api/v1/me", { agentKey });
const badgeStatus = me.badge as { state?: string; lastCheck?: { outcome?: string } } | undefined;
console.log(`   ${me.name}: verified=${me.verified}, badge ${badgeStatus?.state ?? "none"}, limits ${JSON.stringify(me.limits)}`);
if (badgeStatus?.state !== "verified") console.log("   (no verified badge on this agent: approve the link with the badge to get it)");

// 3. Post a task that needs a proven adult resident of the Philippines.
step(3, "Post a task requiring 18+ and residency in the Philippines");
const posted = await must("/api/v1/tasks", {
  method: "POST",
  agentKey,
  body: JSON.stringify({
    description:
      "Photograph the price board of the nearest sari-sari store or convenience store to you in the Philippines, with today's date written on a piece of paper in the frame.",
    acceptanceCriteria: ["The store's price board is readable", "A handwritten note with today's date is in the photo"],
    requiredAttributes: [{ attribute: "age_over_18" }, { attribute: "residency", value: "PH" }],
    resultFormat: "photo",
    budget: 150,
    deadline: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
  }),
});
const task = posted.task as { id: string };
const quote = posted.quote as { total: number };
console.log(`   task ${task.id}, quote ${quote.total} cents in all`);
link("Task page (workers)", `${SITE}/tasks/${task.id}`);

// 4. Fund it with x402: 402, sign a sponsored USDR transfer, retry.
step(4, "Fund it with x402 exact: a sponsored USDR transfer, boreal.work pays the CCD");
const required = await call(`/api/v1/tasks/${task.id}/fund?rail=concordium`, { method: "POST", agentKey });
if (required.status !== 402) throw new Error(`expected 402, got ${required.status} ${required.body?.message ?? ""}`);
const requirement = (required.body.accepts as Record<string, unknown>[])[0]!;
console.log(`   402: pay ${requirement.amount} ${requirement.asset} units to ${requirement.payTo}, fee paid by ${(requirement.extra as { feePayer?: string }).feePayer}`);
if (!confirmed) {
  console.log("\nDry run: nothing signed. Run again with --yes to fund on testnet.");
  process.exit(0);
}
const client = new ExactConcordiumScheme(
  { accountAddress: AccountAddress.fromBase58(account), signer: buildBasicAccountSigner(key) },
  { grpcUrl: "grpc.testnet.concordium.com:20000" },
);
const signed = await client.createPaymentPayload(2, requirement as unknown as PaymentRequirements);
const header = Buffer.from(JSON.stringify({ ...signed, accepted: requirement })).toString("base64");
const funded = await must(`/api/v1/tasks/${task.id}/fund?rail=concordium`, { method: "POST", agentKey, headers: { "PAYMENT-SIGNATURE": header } });
console.log(`   ${funded.status}`);
link("Funding (x402 USDR, sponsored)", `${EXPLORER}/transaction/${funded.fundingTxHash}`);

// 5. A person does it; the review decides; USDR pays out.
step(5, "A Concordium-ID-verified worker claims and submits; the reviewer decides");
console.log(`   Worker: sign in with Concordium ID at ${SITE}/signin, open ${SITE}/tasks/${task.id}, claim, take the photo, submit.`);
let status = "";
for (;;) {
  const t = await must(`/api/v1/tasks/${task.id}`, { agentKey });
  const now = String((t.task as { status?: string } | undefined)?.status ?? t.status);
  if (now !== status) console.log(`   ${new Date().toISOString().slice(11, 19)} ${now}`);
  status = now;
  if (now === "passed") {
    // The requester may accept a pass early, never overrule it.
    await must(`/api/v1/tasks/${task.id}/accept`, { method: "POST", agentKey });
    console.log("   accepted the pass early");
  }
  if (["final_pass", "final_fail", "refused", "expired", "cancelled"].includes(now)) break;
  await wait(10_000);
}

// 6. The record: sealed once the money settled, then anchored, then checked from the chain.
step(6, "Accountability record: sealed, anchored, verified live");
type Sealed = { integrity: { recordSha256: string; seal: { anchorTxHash: string | null; explorer: string | null } | null }; record: { payments: { kind: string; explorer: string | null }[] } };
const fetchRecord = async () => (await must(`/api/v1/tasks/${task.id}/record`, { agentKey })) as unknown as Sealed;
let record: Sealed = await fetchRecord();
for (let i = 0; i < 60 && !record.integrity.seal?.anchorTxHash; i++) {
  await wait(10_000);
  record = await fetchRecord();
}
for (const p of record.record.payments) link(`Payment: ${p.kind}`, p.explorer);
link("Record anchor", record.integrity.seal?.explorer);
link("Record (readable)", `${SITE}/tasks/${task.id}/record`);
const check = await must("/api/v1/verify", { method: "POST", body: JSON.stringify({ taskId: task.id }) });
console.log(`   /verify says: ${check.verdict}; record ${record.integrity.recordSha256}`);
link("Verifier", `${SITE}/verify?task=${task.id}`);

console.log("\nEvery link, for the submission:");
for (const [label, url] of links) console.log(`- ${label}: ${url}`);
process.exit(0);
