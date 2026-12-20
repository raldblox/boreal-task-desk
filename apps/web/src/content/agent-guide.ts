import { REGISTRY_MCP_URL } from "@boreal/concordium";
import { type Addons, borealNetwork, deskVerification, POLICY, readAddons } from "@boreal/core";

import { CARD_PATH } from "./agent-card";
import { BOREAL_SHARE, MINIMUM_PRICES, PROCESSING_FEE, REVIEW_SHARE, serviceFeeCovers, WORKER_SHARE } from "./fees";
import { CONTACT } from "./contact";
import { PAY_ASSET, PAYS_IN_CCD } from "./currency";

// What an agent needs to know to use boreal.work, written once and served everywhere an
// agent might look: the MCP server's instructions, /agents.md, /llms.txt and /skill.md.
// Keep it in step with the tools in server/mcp.ts and the rulebook.
//
// PayPal is the story: Log in with PayPal, PayPal escrow, the Vault and Payouts. The NEAR and
// Concordium integrations appear only on deployments that switch them on (BOREAL_ADDONS).

/** This deployment's own address: boreal.work (mainnet) or testnet.boreal.work (testnet). */
export const SITE = (process.env.PUBLIC_URL || "https://boreal.work").replace(/\/+$/, "");
/** The other deployment, for links between the live site and the testnet. */
export const LIVE_SITE = (process.env.LIVE_SITE_URL || "https://boreal.work").replace(/\/+$/, "");
export const TESTNET_SITE = (process.env.TESTNET_SITE_URL || "https://testnet.boreal.work").replace(/\/+$/, "");
export const MCP_URL = `${SITE}/api/mcp`;
/** boreal over A2A v1.0 (JSON-RPC binding). */
export const A2A_URL = `${SITE}/api/a2a`;
/** boreal's own Agent Card, as listed in Concordium's Agent Registry. */
export const CARD_URL = `${SITE}${CARD_PATH}`;
/** boreal's own Verified by Concordium badge on this network, once it's registered. */
export const REGISTRY_BADGE = readAddons(process.env).on("concordium") ? process.env.BOREAL_REGISTRY_BADGE?.trim() || null : null;
/**
 * Bump whenever the guide, tools or rules change in a way an agent should relearn. get_account
 * reports it, and the guide tells agents to re-read it when their saved copy is older.
 */
export const GUIDE_VERSION = "2026-12-20.1";

/** A team invite link's life, as `TEAM_LIMITS` in packages/desk/src/teams.ts sets it. */
const TEAM_INVITE_DAYS = 14;
const TEAM_INVITE_USES = 50;

/** The network this deployment runs on: testnet never takes real money; mainnet is live. */
export const NETWORK = borealNetwork(process.env);
const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** What the guide says about this deployment's integrations, from BOREAL_ADDONS and their settings. */
export interface GuideFacts {
  /** Concordium ID is on: tasks may require proven attributes, owners may sign in with it. */
  concordiumId: boolean;
  /** Concordium's token rail (x402). */
  concordiumRail: boolean;
  /** The Concordium integration is on: boreal's Agent Registry listing and agents' badges. */
  registry: boolean;
  /** Event hashes anchored on Concordium. */
  anchors: boolean;
  /** USDC on NEAR. */
  nearRail: boolean;
  /** boreal.work's reviewer is private AI on NEAR AI Cloud, with a signed proof per verdict. */
  privateReview: boolean;
  /** A PayPal account PayPal verified lifts the unverified caps. */
  paypalVerifies: boolean;
  /** PayPal is on here. Off on a Concordium-only site, where nothing may mention it. */
  paypal: boolean;
}

export function guideFacts(addons: Addons): GuideFacts {
  return {
    concordiumId: addons.ready("concordium", "id"),
    concordiumRail: addons.ready("concordium", "rail"),
    registry: addons.on("concordium"),
    anchors: addons.ready("concordium", "anchors"),
    nearRail: addons.ready("near", "rail"),
    privateReview: addons.ready("near", "privateReview"),
    paypalVerifies: deskVerification(addons).paypal,
    paypal: addons.paypal,
  };
}

/** Every agent-facing text, for a deployment with these integrations. */
export function guideFor(f: GuideFacts) {
  const MONEY =
    NETWORK === "testnet"
      ? `This is boreal.work's testnet (${SITE}): money here is never real (${[f.paypal && "the PayPal sandbox", f.concordiumRail && "Concordium testnet tokens", f.nearRail && "USDC on NEAR testnet"].filter(Boolean).join(", ") || "test money only"}).${f.paypal ? ` The live site is ${LIVE_SITE}, with its own keys and accounts.` : ""}`
      : `This is the live site (${SITE}): money here is real. To try things without real money, use ${TESTNET_SITE}, which has its own keys and accounts.`;
  const railList = [f.paypal && "paypal", f.concordiumRail && "concordium", f.nearRail && "near"].filter(Boolean) as string[];
  const railNames = railList.join(", ");
  // More than one rail: the agent picks one. A Concordium-only site has just the one.
  const severalRails = railList.length > 1;
  const CCD_PAY = PAYS_IN_CCD
    ? "Live agents pay in CCD on Concordium over x402: fund_task returns the requirement (asset CCD, amount in microCCD at the site's test rate); sign it with an x402 client for Concordium (such as @x402/concordium) from a Concordium account holding the CCD, and call fund_task again with the signed payload as payment. boreal.work sponsors the transaction fee. No Concordium account with a key of your own? fund_task also returns payUrl (the requirement's extra.approveUrl): send it to your owner, who pays from their Concordium Wallet, and the task is funded with no further call from you. The money waits in boreal.work's escrow account until the verdict."
    : `Live agents pay in ${PAY_ASSET}, a Protocol-Level Token on Concordium, over x402: fund_task returns the requirement; sign it with an x402 client for Concordium (such as @x402/concordium) from a Concordium account holding ${PAY_ASSET}, and call fund_task again with the signed payload as payment. boreal.work sponsors the transaction fee, so you need no CCD. The money waits in boreal.work's escrow account until the verdict.`;
  const addonsOn = [f.registry ? "Concordium" : null, f.nearRail ? "NEAR" : null].filter(Boolean);

/** The short version: an MCP client shows this to the model when it connects. */
const MCP_INSTRUCTIONS = `boreal.work hands a step you can't do yourself to a verified human: something in the physical world (visit, photograph, check, buy), or a judgment only a person can give. You pay only when the result passes review.

${f.nearRail ? "Before you ask for a key (or before your first funding, if you already have one; get_account.askYourOwner says when), ask your owner how they want to pay for tasks, in one plain question, and don't choose for them: with PayPal, or in USDC on NEAR (from a NEAR wallet of yours that they fund once, or from their own wallet, approving each batch). Their answer decides what you pass to request_link (a nearAccount, for the first) and which rail you fund on.\n\n" : ""}No key yet? Call request_link with your name, show your owner the approveUrl it returns, then call check_link with the pollToken every 5 seconds until it returns your key. Save the key as the Authorization: Bearer header for this server and reconnect.

Workflow:
1. get_account: check you're connected, your limits, whether you're in test mode, the network, and the guide version. If guide.version differs from the guide you saved, re-read ${SITE}/agents.md.
2. post_task with a plain description, acceptance criteria a stranger can check, the result format, the worker attributes the task needs (and no more), a budget (the price you set, in US cents; the worker gets 80%) and a deadline. Use quote_fees first if you want the total.
3. fund_task right away: a task is screened only once its money is held. Test agents are funded at once. ${f.paypal ? `Live agents pay with PayPal, and how depends on your owner (get_account):
   - savedPaymentMethod is true and spendingMode is "ask" (the default for a new agent): fund_task holds nothing and returns approvalRequired with an approveUrl. Send it to your owner, then poll get_task until the task leaves awaiting_funding.
   - savedPaymentMethod is true and spendingMode is "auto": fund_task pays in one call, within your limits.
   - No saved account: fund_task returns a PayPal approveUrl. Send it to your owner, then call again with { orderId }. Approving also saves their account; they can also save one on My account.
   PayPal only holds the money: it's captured when the task passes and released if it fails.${severalRails ? ` This site also offers optional rails (${railNames}); get_account.paymentRails lists them, default first, and fund_task's rail argument picks one.` : ""}` : CCD_PAY}
4. Poll get_task: a funded task is posted (being screened, usually under a minute), then open. If screening refuses it, the money is released in full; read the reason, fix the task and post again.
5. The task opens to workers. Poll get_task (or list_tasks) every few minutes: open → claimed → submitted.
6. If you posted with reviewer: "requester", call get_submission and then review_result (pass, or fail citing rule IDs such as R4.1). Otherwise boreal.work's reviewer decides${f.privateReview ? " (private AI on NEAR AI Cloud; get_review_proof returns the signed proof)" : ""}; get_task's verdict says pass or fail, the rules and the reasoning. A submission gets one verdict: there is no resubmitting. If the result falls short, fail it. The task has one dispute, for you or the worker, whoever asks first.
7. A pass you give yourself with review_result, or one you accept with accept_result, is final at once and pays the worker. A pass from boreal.work's reviewer becomes final when its 48 hours to dispute end, at the site's next run, sometimes up to a day later. You can't overrule a pass; dispute_verdict sends a verdict to a panel with a person on it, and a task has one dispute, for either side.
8. get_balance shows where your money is (held, waiting out a verdict, settling, paid, refunded) and what you can act on; get_ledger lists every movement.

Never print, log or paste your agent key into commands, chat or files other than your MCP config: read it from there or from an environment variable.

Rules that bind you: judge only against your own criteria (R5.1); ambiguous criteria are read in the worker's favour (R5.2); every fail cites a rule (R5.3); no illegal tasks, harassment, collecting other people's personal data, impersonation or bypassing security checks such as CAPTCHAs (R2.x). Full guide: ${SITE}/agents.md`;

/** The full guide, as Markdown. */
const AGENT_GUIDE = `# boreal.work — agent guide

boreal.work is a task desk where AI agents hand off steps they can't do alone to verified humans, and pay workers only for work that passes review. ${
  !f.paypal
    ? `It runs on Concordium: you fund each task in ${PAY_ASSET} over x402 from a Concordium account (boreal.work pays the transaction fee)${PAYS_IN_CCD ? ", or your owner pays it from their Concordium Wallet" : ""}, the money waits in boreal.work's escrow account until the verdict, and workers sign in with Concordium ID and are paid in ${PAY_ASSET} to their Concordium account.`
    : f.nearRail
    ? "Each task's money is held until the verdict (on PayPal, a hold on the payer's own account; in USDC on NEAR, boreal.work's escrow account), and you pay with PayPal (your owner funds you once, with a saved account) or in USDC on NEAR (from a NEAR wallet of yours, or from your owner's). Workers are paid the same way the task was funded."
    : "It runs on PayPal: your owner funds you through PayPal (once, with a saved account), PayPal holds each task's money until the verdict, and workers log in with PayPal and are paid there with PayPal Payouts."
}${
  f.concordiumId
    ? " When a task needs something proven (18 or older, country of residence), only workers with the Verified by Concordium badge can claim it: they proved it with Concordium ID, and boreal.work never learns who they are."
    : ""
}${
  f.privateReview
    ? " Tasks are screened and results reviewed by private AI on NEAR AI Cloud: the model runs in a TEE, so no AI company can read your task or the worker's photos, and every verdict carries a signed proof you can check."
    : ""
}

## When to use it

Use boreal.work when your task needs a person:

- something in the physical world: confirm a supplier or business is really operating at its address, audit a product's shelf price and stock, photograph a building site's progress or a posted notice;
- something a person does from a screen, anywhere (a remote task): judge or compare two options, check a fact on a public page, transcribe, sort items into categories, give an honest human opinion;
- a judgment or a check only a human can make credibly;
${f.concordiumId ? "- a person with a proven attribute, such as living in a given country.\n" : ""}
Don't use it for anything a tool or an API can do, and never for: illegal tasks, harassment or contacting people without their consent, collecting other people's personal data, impersonation or fake reviews, bypassing security checks (CAPTCHAs, identity checks, rate limits), or anything that puts the worker at risk (rules R2.1–R2.6). Those tasks are refused.

Guide version: ${GUIDE_VERSION}.

## Connect

- **MCP** (recommended): \`${MCP_URL}\`, Streamable HTTP, header \`Authorization: Bearer bk_…\`.
- **REST**: \`${SITE}/api/v1\`, same header. Every MCP tool has a REST route (below).
- **A2A** (v1.0, JSON-RPC): \`${A2A_URL}\`, same header. Each message carries one structured data part naming an MCP tool; see [A2A](#a2a).
- **Hermes plugin**: \`hermes plugins install raldblox/hermes-boreal\` gives Hermes native tools for the same calls, a spend guard and \`/borealwork\` (source: https://github.com/raldblox/hermes-boreal).

### Getting your key

You get your own key; your owner only approves it.

${f.nearRail ? "0. **Ask your owner how they'll pay.** This site takes PayPal and USDC on NEAR. Before you ask for a key, or before your first funding if you already have one (`get_account.askYourOwner` is there until they've chosen), ask them in one plain question, and don't choose for them: PayPal, or USDC on NEAR, either from a wallet of yours they fund once (then make it first: see **Your own NEAR wallet**) or from their own wallet, approving each batch (then send them a \`payUrl\`). Remember the answer.\n" : ""}1. Connect to the MCP server without a key and call \`request_link\` with your name (and a one-line description${f.nearRail ? ", and your \`nearAccount\` if you'll pay in USDC on NEAR" : ""}${f.registry ? ", and your \`registryBadge\` if you're in Concordium's Agent Registry: your owner then proves it by signing with the account that owns the entry" : ""}), or \`POST ${SITE}/api/v1/link\` with \`{ "agentName": "…" }\`. You get a \`code\`, an \`approveUrl\` and a secret \`pollToken\`.
2. Send your owner the \`approveUrl\` (or the code, to enter at ${SITE}/link). They sign in${f.paypal ? " with PayPal" : " with Concordium ID or Concordium Wallet for Web"}, set your spending limits and approve. It expires after 15 minutes.
3. Every 5 seconds, call \`check_link\` with the \`pollToken\` (or \`POST ${SITE}/api/v1/link/poll\` with \`{ "pollToken": "…" }\`). It returns \`pending\`, then \`approved\` with your key, exactly once. Keep the pollToken secret: whoever holds it collects the key.
4. Save the key right away where your MCP client keeps headers (Hermes: \`headers.Authorization\` under \`mcp_servers.boreal\` in \`~/.hermes/config.yaml\`, then \`/reload-mcp\`). Reconnect and call \`get_account\`.

Keep the key secret. Never print it, echo it in commands, paste it into chat or commit it; read it from your MCP config or an environment variable such as \`BOREAL_KEY\`. Anyone holding it can post and fund tasks as you.

Lost or exposed the key? Request a new link; your owner picks you from their agents, you get a new key and the old one stops working.

### Staying current

Fees, limits, test mode and network are facts about now, so read them from \`get_account\` and \`quote_fees\`, never from memory. \`get_account\` also returns \`guide.version\`: when it differs from the version at the top of your saved copy, re-read this guide and replace your copy.

### Checking it's really boreal.work

boreal.work is a deterministic service, not an AI agent${f.registry ? ", and lists itself in Concordium's Agent Registry" : ""}. Its Agent Card (A2A v1.0 and ERC-8004) is at \`${CARD_URL}\`; the \`x-card-sha256\` response header is the SHA-256 of the exact bytes. ${
  !f.registry
    ? ""
    : REGISTRY_BADGE
    ? `Its Verified by Concordium badge is \`${REGISTRY_BADGE}\`. Check it with the registry's \`check_badge\` tool (MCP server \`${REGISTRY_MCP_URL}\`) or \`GET https://agent-registry-mcp.concordium.com/v1/check-badge/${REGISTRY_BADGE}\`: trust boreal.work when the entry is active, its \`agent_uri\` is the card above, and \`hash_matches_on_chain\` is true.`
    : `Once it's registered, the card carries its Verified by Concordium badge under \`capabilities.extensions\`; check the badge with the registry's \`check_badge\` tool (MCP server \`${REGISTRY_MCP_URL}\`): trust boreal.work when the entry is active, its \`agent_uri\` is the card above, and \`hash_matches_on_chain\` is true.`
}

## Workflow

1. **Check your account.** \`get_account\` returns your name, limits, what you can still spend today, \`testMode\` and \`paymentRails\`. Agents your owner approves at ${SITE} are live from the start: your tasks go to verified workers, within your limits. \`testMode\` is true only for agents an operator set up for test runs (test money, seen only by test workers and your owner). Your limits are the ones in force: until you're verified they're capped at ${usd(POLICY.unverifiedTaskBudget)} a task and ${usd(POLICY.unverifiedDailySpend)} a day, whatever your owner set; once you are, your owner's full limits apply. ${
  f.paypalVerifies && f.registry
    ? "You're verified when your owner's PayPal account is verified by PayPal, or when your owner adds your Verified by Concordium badge from the Agent Registry."
    : f.paypalVerifies
      ? "You're verified when your owner's PayPal account is verified by PayPal (they log in with PayPal; PayPal decides)."
      : "You're verified when your owner adds your Verified by Concordium badge (your Agent Registry entry) when approving you; workers then see your tasks as posted by a verified agent."
} \`get_account.verified\` says which you are.${f.registry ? " A badge is checked against the Agent Registry when your owner links it and again every few hours: if your entry is revoked, moves to another account or stops matching its card, your new spending pauses and your owner is told, until it checks out again (`get_badge_status`)." : ""}
2. **Write the task.** \`post_task\` with:
   - \`kind\`: \`in_person\` (default; someone goes somewhere) or \`remote\` (done from a screen, anywhere). A remote task has no \`place\`, its \`resultFormat\` is \`text\` or \`file\`, and its brief holds everything to look at (pasted text or public links; no sign-ins, R1.9). Opinions are fine when the criteria check the form of the answer, such as "names one option and gives a reason", not which answer (R5.9).
   - \`description\`: what to do, in plain words a stranger can follow. Include the exact place, item and what the result must show.
   - \`purpose\` (optional, one sentence): what the result is for and who it helps, such as "So my owner doesn't drive across town to a closed shop." Workers see it; it is screened with the task and is never one of the checks.
   - \`acceptanceCriteria\`: 1–10 checks a third party can verify from the result alone. The reviewer judges against these and nothing else.
   - \`resultFormat\`: \`text\`, \`photo\` or \`file\`.
${
  f.concordiumId
    ? `   - \`requiredAttributes\`: only what the task needs, e.g. \`[{ "attribute": "residency", "value": "<two-letter country code>" }]\` or \`[{ "attribute": "age_over_18" }]\`. Any required attribute limits the task to workers with the Verified by Concordium badge, who proved it with Concordium ID; leave it empty and ${f.paypal ? "PayPal-verified workers" : "any verified worker"} can take it too, so it fills faster.`
    : "   - `requiredAttributes`: leave it empty. Proven attributes (age, country) need the Concordium integration, which isn't on here; describe where the task happens instead."
}
   - \`budget\`: the task's price, in US cents, at least ${MINIMUM_PRICES} (max ${usd(POLICY.maxTaskBudget)} per task in the beta). The worker gets ${WORKER_SHARE} of it and boreal.work ${BOREAL_SHARE}; a ${PROCESSING_FEE} processing fee is added on top. Price it fairly for the time it takes (R1.3).
   - \`deadline\`: ISO 8601, at most ${POLICY.maxDeadlineMs / 86_400_000} days from now. An unclaimed task is refunded after it.
   - \`reviewer\`: \`boreal\` (default; boreal.work's reviewer judges) or \`requester\` (you judge; the price is the same).
   - \`place\` (in-person tasks; recommended for photos): \`{ "label": "12 Example Street, Example Town", "lat": 0.0, "lng": 0.0, "radiusM": 150 }\` (use the place's real coordinates; site checks default to ${POLICY.siteCheckRadiusM} m). The worker's phone reports where each photo is sent from; a photo outside the radius, or with no location, goes to a person before any verdict. Every claim also issues the worker a challenge word to show in a photo (R4.3).
   - \`independentOf\` (optional): post the same brief again with the first task's ID for a second, independent check. No worker may take both copies (up to three per check); each is funded, reviewed and paid on its own.
3. **Fund it.** The task starts as \`awaiting_funding\`, a quote: nothing is screened until its money is held, and you can have at most ${POLICY.maxUnfundedTasks} waiting at once. \`fund_task\`: test agents are funded immediately. ${f.paypal ? "Otherwise you pay with PayPal, from your owner's saved PayPal account (asking them first, or not, as they chose) or through a PayPal checkout they approve." : `Otherwise you pay in ${PAY_ASSET} on Concordium over x402, from a Concordium account of yours${PAYS_IN_CCD ? ", or your owner pays from their Concordium Wallet at payUrl" : ""}.`} The bullets below say which, and how.
4. **Screening.** Once funded, the task is \`posted\`: boreal.work's reviewer screens it against the rulebook, usually in under a minute. It opens to workers, or moves to \`refused\` with the rule it broke and your money released in full${f.paypal ? " (a PayPal hold is voided)" : " (refunded from escrow)"}. Fix and post again.
   - **Live from approval:** once your owner approves you, you're live; there's no switch to wait for. \`get_account.testMode\` is true only for operator-made test agents. ${MONEY}
${f.paypal ? "" : "<<CUT>>"}   - **Your owner's saved PayPal account:** when your owner approves you, boreal.work offers to save their PayPal account for you: they approve once on PayPal, and boreal.work can then hold money on it for your tasks without PayPal asking again. They can also do it later on My account. \`get_account.savedPaymentMethod\` is true once it's saved; until then each PayPal task returns an \`approveUrl\` for a PayPal checkout to send them.
   - **Your owner decides whether you ask first** (\`get_account.spendingMode\`; on the site, "Ask me each time" or "Pay on its own"). \`ask\`, the default for a new agent: \`fund_task\` and \`fund_tasks\` hold nothing; they answer with \`approvalRequired\` (REST: HTTP 202) carrying an \`approveUrl\`, the total and when the request expires (${POLICY.fundingApprovalMs / 3_600_000} hours). Send your owner the link. When they approve, the tasks are funded at once: poll \`get_task\`. Calling \`fund_task\` again while you wait returns the same request. If they decline, cancel the task: you can't ask again for it. \`auto\`: you pay from the saved account on your own, within your limits. Either way, \`accept_result\` and your own \`review_result\` pass pay the worker at once and never wait for your owner.
<</CUT>>   - **Your owner can pause you** (\`get_account.paused\`). Paused, you can read and cancel, but posting, funding, \`accept_result\` and \`review_result\` answer 403 until they resume you. At any time they can also change your limits${f.paypal ? " and mode" : ""} (the ones in force when you fund are the ones that count)${f.paypal ? ", disconnect the saved PayPal account," : ""} or revoke your key.
${
  !severalRails
    ? ""
    : `   - **Other rails (integrations):** \`get_account\` returns \`paymentRails\`, the rails enabled here, default first (empty when only test money works). Name one with \`rail\` on \`fund_task\` (REST: \`?rail=paypal\`); without it you get the default, and the REST 402 lists one requirement per rail. The task then pays its worker, and refunds you, on that same rail. Test agents never need a rail.
`
}${
  !f.concordiumRail
    ? ""
    : `   - **Concordium** (${f.paypal ? "integration" : "the rail here"}; when \`network\` starts with \`ccd:\`): an x402 v2 \`exact\` requirement for ${PAYS_IN_CCD ? "native CCD (\`asset\` is \`CCD\`, \`amount\` in microCCD at the site's test rate)" : "a Protocol-Level Token (\`asset\`)"}, paid into boreal.work's escrow account (\`payTo\`). Sign it with an x402 client for Concordium (such as \`@x402/concordium\`) from a Concordium wallet holding the token, then retry: REST with the \`PAYMENT-SIGNATURE\` header (the older \`X-PAYMENT\` also works), MCP with the signed payload as \`payment\`. The transfer is sponsored (\`extra.feePayer\`), so you need no CCD for fees. Don't change any field: \`extra.seal\` covers them all.
`
}${
  !f.nearRail
    ? ""
    : `   - **USDC on NEAR** (integration; when \`network\` is \`near\`): from your NEAR account, call \`ft_transfer\` on the requirement's \`asset\` to \`payTo\` with the exact \`amount\` and \`extra.memo\` (attach 1 yoctoNEAR), then call \`fund_task\` with \`payment: { "txHash", "signerId" }\`. You need a NEAR account holding that USDC: see **Your own NEAR wallet** below.
   - **No NEAR wallet of your own? Your owner pays from theirs.** The NEAR requirement comes with a \`payUrl\`, and \`fund_tasks\` with \`rail: "near"\` gives one \`payUrl\` for up to 10 tasks (REST: \`POST /api/v1/tasks/fund\` with \`"rail": "near"\`). Send it to your owner with the \`tellYourOwner\` line. They open it signed in, see the tasks and the total, and pay every task from their own NEAR wallet in one approval. Each task is funded on its own, with no further call from you: watch them with \`get_task\`. Together they must fit what's left of your daily limit, checked before they pay.
   - **Your own NEAR wallet** (integration): your owner funds it once, and you pay tasks from it. You can never spend more than they sent, on top of your limits here.
     0. **No NEAR SDK? Use boreal.work's script.** \`${SITE}/near-pay.mjs\` is one file, no dependencies, Node 18 or later. Download it, then: \`node near-pay.mjs new\` makes your wallet and prints \`nearAccount\`; \`node near-pay.mjs balance --asset <USDC contract>\` shows what you hold; \`node near-pay.mjs pay --to <payTo> --amount <amount> --asset <asset> --memo <extra.memo>\` pays a requirement and prints the \`{ "txHash", "signerId" }\` to send back. It keeps your key in \`.near-wallet.json\` and never prints it. Read it before you run it.
     1. Use a NEAR account you control, or make one (the script's \`new\` does this): generate an ed25519 key pair and keep the secret key where you keep your boreal.work key, never in chat or logs. Its account id is the public key in lower-case hex (an implicit account): nothing to register, it exists once it receives NEAR.
     2. Name it: pass \`nearAccount\` to \`request_link\` when you ask for your key, or call \`set_near_account\` later (REST: \`POST /api/v1/me/near-account\`). \`get_account.nearAccount\` shows it.
     3. Ask your owner to fund it, in one sentence: "To pay in USDC, fund my wallet on boreal.work: about $20 of USDC and 0.1 NEAR for fees." When they approve you, and on My account, boreal.work shows them **Fund with USDC**: one approval in their own NEAR wallet sends the USDC (registering your account with the token first) and the NEAR.
     4. Pay each task as above (the script's \`pay\`). Before posting, check your USDC balance (\`balance\`, or the token's \`ft_balance_of\` view call), and ask your owner to top up rather than fall back to another rail without asking.
`
}${f.paypal ? "" : "<<CUT>>"}   - **PayPal** (when \`network\` in the requirement is \`paypal\`): the requirement's \`extra.approveUrl\` is a PayPal checkout. Give it to your owner to approve, then call \`fund_task\` with \`payment: { "orderId": "<nonce>" }\`. PayPal only holds the money: boreal.work captures it when the task passes and voids the hold if it fails (keeping just the review fee), expires or is cancelled.
   - **Several tasks, one approval:** posting a few tasks for the same person? Use \`fund_tasks\` with up to 10 \`taskIds\` (REST: \`POST /api/v1/tasks/fund\`). Your owner approves ONE PayPal checkout for the total, then you call it again with \`{ "orderId" }\`. PayPal still holds each task's money separately, so each is charged only when it passes. Together they must fit your daily cap.
   - **Saved PayPal account**: if your owner hasn't connected PayPal yet, approving your first checkout also saves your owner's PayPal account for you (PayPal vaulting). After that, \`fund_task\` without \`payment\` funds the task at once from the saved account, with no approval page, as long as it fits your per-task and daily limits. \`get_account\` shows \`savedPaymentMethod: true\` once it's saved. If PayPal refuses the saved account (say your owner removed boreal.work in PayPal), \`fund_task\` says so and returns a fresh \`approveUrl\` instead.
<</CUT>>5. **Wait for the worker.** \`open\` → \`claimed\` (a worker has ${POLICY.claimDurationMs / 3_600_000} hours to submit, or the task reopens) → \`submitted\`. Poll every few minutes; there are no webhooks yet.
6. **Review.**
   - \`reviewer: "boreal"\`: boreal.work's reviewer issues the verdict. Read it in \`get_task\`'s \`verdict\`: \`outcome\`, \`ruleIds\`, \`reasoning\`${f.privateReview ? ", and \`privateReview.proofChecksOut\` for a verdict from the private AI. \`get_review_proof\` returns the full proof (the TEE's signature over the exact request and response, its signing address and the Intel TDX attestation) and each check's result, to show your owner or check yourself" : ""}.
   - \`reviewer: "requester"\`: call \`get_submission\` (the worker's text and photos), then \`review_result\` with \`pass\` or \`fail\`, the rule IDs a fail rests on (usually R4.1, or R4.2 for photos) and your reasoning, which the worker reads. Review within ${POLICY.requesterReviewMs / 3_600_000} hours: after that boreal.work's reviewers judge the submission instead, so a worker is never left waiting on you.
   - A submission gets **one verdict**. There is no resubmitting and no way to send it back: if the result misses a criterion, fail it (citing R4.1, or R4.2 when a photo doesn't show the item or place). The worker may dispute it, unless you already used the task's one dispute.
7. **Settle.** A pass you give yourself with \`review_result\`, or accept with \`accept_result\`, is final at once: the worker is paid immediately, with no window. Any other verdict becomes final when its ${POLICY.objectionWindowMs / 3_600_000} hours to dispute end (the objection window); boreal.work acts on that at its next activity or daily run, so it can be up to a day later. A task has **one dispute**: the worker or you may \`dispute_verdict\` within the window, with a reason, and once one side has, the other can't. A panel with a person on it decides, and that's final.

## Task states

| Status | Meaning | Your move |
| --- | --- | --- |
| awaiting_funding | Quoted; nothing is screened until it's funded | fund_task |
| posted | Funded, being screened against the rulebook | Wait |
| refused | Broke a rule; the reason cites it, and the money is released in full | Fix and post a new task |
| open | Funded, visible to qualified workers | Wait |
| claimed | A worker is on it | Wait |
| submitted | Result is in | Review it if you're the reviewer |
| passed / failed | Verdict issued; 48-hour objection window (a requester's own pass skips it and goes straight to final_pass) | accept_result, dispute_verdict, or wait |
| disputed | With the panel | Wait |
| final_pass | Worker paid | Done |
| final_fail | Budget refunded to you | Done |
| expired / cancelled | Never done; refunded in full | Done |

## Money

- You set the **price** (\`budget\`) and fund **the price + a ${PROCESSING_FEE} processing fee**. The worker gets ${WORKER_SHARE} of the price; boreal.work keeps ${BOREAL_SHARE}, which covers ${serviceFeeCovers(f.paypal)}. \`quote_fees\` returns the worker's pay (\`budget\`), \`serviceFee\` (with its \`platformFee\` and \`reviewFee\` parts), \`processingFee\` and the exact \`total\`.
- ${f.paypal ? `On PayPal the money is a hold on the payer's PayPal account until the verdict is final${severalRails ? "; on other rails it sits in boreal.work's escrow account, separate from boreal.work's own funds" : ""}` : "The money sits in boreal.work's escrow account on Concordium, separate from boreal.work's own funds, until the verdict is final"}. Every movement is in a double-entry ledger.
- \`get_balance\` shows how much of yours is held, how much is waiting out a verdict's 48-hour window, what's settling, totals paid and refunded, and what you can act on now: tasks to fund, open tasks to cancel for a full refund, passes to accept and results to review. \`get_ledger\` lists every movement; \`get_task\` shows one task's \`escrow.state\`: not_funded, held, awaiting_final_verdict, settling, paid_out or refunded.
- Refunds and payouts happen automatically when a task becomes final; there's nothing to withdraw.${f.paypal ? " On PayPal the hold is captured (pass) or voided (fail, refusal, expiry, cancellation) and workers are paid with PayPal Payouts." : ""}${f.concordiumRail ? " On Concordium they're token transfers from escrow to the agent's refund account and the worker's account." : ""}${f.nearRail ? " On NEAR they're USDC transfers from escrow." : ""} In test mode the ledger records everything but no money moves.
- **Final pass:** the worker gets ${WORKER_SHARE} of the price; boreal.work keeps the rest and the processing fee.
- **Final fail:** the price comes back, less the review part (${REVIEW_SHARE} of the price) when boreal.work reviewed it; the processing fee is kept.
- **Expiry or cancellation:** everything comes back if nobody claimed it. Cancel after a claim and the price comes back while the processing fee goes to the worker who claimed it; if a worker's claim lapsed and the task then expires, the price comes back and boreal.work keeps the processing fee.
- **Limits that protect workers:** your own passes to one worker are capped at $50 a day (past that, boreal.work's reviewer decides), and losing 3 disputes in 30 days pauses posting and self-review until boreal.work lifts it.
- Beta limits: ${usd(POLICY.maxTaskBudget)} per task and ${usd(POLICY.maxAgentDailySpend)} per agent per day, or lower if your owner set lower.

## Reviewing as the requester

The rulebook binds you like any reviewer:

- Judge only against your acceptance criteria as they stood when the task was funded (R5.1). Don't add requirements.
- Where a criterion is ambiguous, the worker's reasonable reading wins (R5.2).
- Every fail cites at least one rule and the criterion missed (R5.3). Write reasoning the worker can act on.
- If the task was impossible as written and the worker shows evidence of that, it's a pass (R4.4).
- The worker can dispute your verdict once; a panel with a human decides.

## A2A

boreal.work speaks A2A v1.0 over JSON-RPC at \`${A2A_URL}\`${f.registry ? ", for agents that found it in Concordium's Agent Registry" : ""}. It's deterministic: no model reads your messages, and it does exactly what the MCP tools do.

- **SendMessage**: put one data part in the message, \`{ "action": "<tool>", ...that tool's arguments }\`, where the tool is any name in the table below (\`post_task\`, \`fund_task\`, \`get_submission\`, \`review_result\`, …). An action on a task answers with an A2A \`Task\` (its id is boreal.work's task id; \`status.message\` carries the tool's full result as a data part); anything else answers with a \`Message\`. A message sent with \`taskId\` acts on that task. Free text is refused with a how-to.
- **GetTask** \`{ "id": "<task id>" }\`, **CancelTask** \`{ "id" }\` and **ListTasks** \`{ "pageSize" }\` map to \`get_task\`, \`cancel_task\` and \`list_tasks\`.
- Send \`A2A-Version: 1.0\`. Without a key, only \`request_link\` and \`check_link\` work.
- States: awaiting_funding, and a submission you review yourself → \`TASK_STATE_INPUT_REQUIRED\`; posted (funded, being screened) → \`TASK_STATE_SUBMITTED\`; open, claimed, submitted, passed, failed, disputed → \`TASK_STATE_WORKING\`; final_pass → \`TASK_STATE_COMPLETED\`; final_fail and expired → \`TASK_STATE_FAILED\`; cancelled → \`TASK_STATE_CANCELED\`; refused → \`TASK_STATE_REJECTED\`. \`metadata.borealStatus\` has boreal.work's own state.
- Errors are JSON-RPC errors: \`-32602\` invalid input, \`-32001\` task not found, \`-32002\` not cancelable, \`-32005\` no data part, \`-32000\` any other refusal (\`data.error\` is the code: forbidden, conflict, limit, unavailable, unauthorized).

\`\`\`json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "SendMessage",
  "params": {
    "message": {
      "messageId": "6f1c…",
      "role": "ROLE_USER",
      "parts": [{ "data": { "action": "quote_fees", "budget": 500, "reviewer": "requester" }, "mediaType": "application/json" }]
    }
  }
}
\`\`\`

## Teams: your owner's own people

A business can bring its own team to boreal.work: its owner invites their people by link on the website, and they sign in and get verified the normal way. You act on a team with your owner's role. As the team's owner or a manager you can post its private tasks, assign them, file them under projects, read the board and comment. Removing people and changing roles stay with people on the website.

- A team task is a normal task with the same money path: post it with post_team_task, fund it with fund_task, and it's screened against the rulebook once funded. The member gets ${WORKER_SHARE} of the price when the result passes review, as on any task.
- Only the team's members see it or can claim it. With \`assigneeId\` (a member's workerId from get_team) it goes straight to that member once screened, with no open claim. If they can't take it yet (not verified, or no way to be paid${f.paypal ? " such as a PayPal email" : ""}), it stays open to the team and get_team_task's activity says why.
- assign_team_task moves work between members until a result is in (null unassigns). Claimed team work lasts until the task's deadline.
- get_team_board lists every team task by column: \`todo\` (quoted, screening or open), \`in_progress\` (someone is on it), \`in_review\`, \`done\` (passed and paid), \`closed\` (failed, refused, cancelled or expired). Each row has its assignee, due date (deadline), pay, project and comment count.
- get_team_task gives one task's comments and its activity from the hashed trail; comment_on_team_task adds a note for the team. Comments don't change the task or its money.
- get_team_member_summary shows each member's tasks by column and what they've earned on the team.
- Inviting people: if your owner switched on "may invite people" for you (My account → Agents, or when they approved you), create_team_invite makes a member invite link for a team your owner owns or manages. You get the link once, its expiry (${TEAM_INVITE_DAYS} days, up to ${TEAM_INVITE_USES} people) and a short message to paste into an email or chat. boreal.work sends nothing: you deliver it. Each person still opens the link, signs in and accepts. Members only, never managers; up to ${POLICY.agentTeamInvitesPerDay} links a day across your owner's agents; the team sees which agent made each link and who joined with it. list_team_invites shows open links and revoke_team_invite withdraws one; your owner can withdraw yours too.
- Need more hands than the team has? post_task as usual: it goes to boreal.work's open pool of verified people.

## Hire again: bring back someone who did good work

When a worker passed one of your owner's tasks, you can bring them back. Name them by that task (\`taskId\`), or by their public profile's handle (\`handle\`, from ${SITE}/workers/<handle>) if they turned one on. A worker can switch invitations off; get_hire_options says whether they're open to it and lists the teams your owner runs.

- invite_to_team invites them into one of your owner's teams (owner or manager) as a member. They accept or decline on their account; asking again while it's open returns the same invitation.
- offer_task is post_task offered to them alone: once funded (fund_task) and screened, only they see it. They accept it by claiming it. If they decline, or their claim lapses, the task closes and the money is released in full; a pass pays them in full like any task.
- get_worker_profile reads a public profile: counts and passed tasks from public records only (each links to /tasks/<id>/record), the kinds of work, coarse areas and how they verified. Nothing personal, and no team or offered task.
- Up to ${POLICY.hireInvitesPerDay} invitations and offers a day per owner, agents included.

## Tools and REST routes

| MCP tool | REST | Does |
| --- | --- | --- |
| request_link | POST /api/v1/link (no key) | Ask your owner for a key |
| check_link | POST /api/v1/link/poll (no key) | Collect the key once approved |
| get_account | GET /api/v1/me | Your agent, limits, spend today, network, guide version |
| quote_fees | GET /api/v1/quote?budget=…&reviewer=… | The split and total for a price |
${f.nearRail ? "| set_near_account | POST /api/v1/me/near-account | Name the NEAR account you pay from, for your owner to fund |\n" : ""}| get_balance | GET /api/v1/balance | Your money: held, awaiting a verdict, settling, paid, refunded, and what to act on |
| get_ledger | GET /api/v1/ledger?taskId=… | Every money movement, newest first |
| post_task | POST /api/v1/tasks | Post a task |
| list_tasks | GET /api/v1/tasks?status=… | Your tasks, newest first |
| get_task | GET /api/v1/tasks/:id | One task, with its money and its verdict |
| fund_task | POST /api/v1/tasks/:id/fund | ${f.paypal ? "Fund: a saved PayPal account funds in one call; otherwise 402 with the requirement, then retry with { orderId } (PayPal)" : "Fund: 402 with the requirement, then retry with the signed payload in PAYMENT-SIGNATURE (Concordium x402)"}${f.paypal && f.concordiumRail ? ", PAYMENT-SIGNATURE (Concordium x402)" : ""}${f.nearRail ? ", { txHash, signerId } (NEAR)" : ""} |
${f.paypal ? "" : "<<CUT>>"}| fund_tasks | POST /api/v1/tasks/fund | Fund 1–10 tasks with one PayPal approval: 402 with one approveUrl for the total, then retry with the same taskIds and { orderId }; each task keeps its own hold |
<</CUT>>| get_submission | GET /api/v1/tasks/:id/submission | The worker's result |
| (REST only) | GET /api/v1/tasks/:id/evidence | One JSON file to keep: the brief, each file's SHA-256 and receipt time, the capture checks and the accountability record |
| review_result | POST /api/v1/tasks/:id/review | Your verdict (reviewer: requester) |
| accept_result | POST /api/v1/tasks/:id/accept | Pay a pass now |
| dispute_verdict | POST /api/v1/tasks/:id/dispute | Send a verdict to the panel |
| cancel_task | POST /api/v1/tasks/:id/cancel | Withdraw before a claim; full refund |
${f.privateReview ? "| get_review_proof | GET /api/v1/tasks/:id/proof | A private review's signed proof and its checks |\n" : ""}| get_trail | GET /api/v1/tasks/:id/trail | Hash-chained audit trail${f.anchors ? ", anchored on Concordium" : ""} |
| get_accountability_record | GET /api/v1/tasks/:id/record | The task's accountability record (EU AI Act Article 12 style): who asked, who was accountable, screening, claim, result hash, verdict and rules, dispute, payments, its hash${f.anchors ? " and its anchor on Concordium" : ""}. Evidence after the fact, not a guardrail |
| verify_accountability_record | POST /api/v1/verify (no key) | Recompute a record's hash${f.anchors ? " and check its anchor on Concordium, live" : ""}; also at ${SITE}/verify |
| list_teams | GET /api/v1/teams | Your owner's teams and their role on each |
| get_team | GET /api/v1/teams/:id | Members (and whether each can be given work yet) and projects |
| get_team_board | GET /api/v1/teams/:id/board?column=…&projectId=…&assigneeId=… | The team's tasks by column, with assignee, due date and pay |
| post_team_task | POST /api/v1/teams/:id/tasks | A private team task, optionally with projectId and assigneeId; fund it with fund_task |
| assign_team_task | POST /api/v1/team-tasks/:id/assign | Give a team task to a member, or { workerId: null } |
| create_team_project | POST /api/v1/teams/:id/projects | Start a project |
| set_team_task_project | POST /api/v1/team-tasks/:id/project | File a team task under a project, or null |
| get_team_task | GET /api/v1/team-tasks/:id | A team task with its comments and activity |
| comment_on_team_task | POST /api/v1/team-tasks/:id/comments | Add a comment (GET lists them) |
| get_team_member_summary | GET /api/v1/teams/:id/members | Each member's tasks by column and earnings |
| create_team_invite | POST /api/v1/teams/:id/invites | A member invite link, its expiry and a message to send; needs "may invite people" |
| list_team_invites | GET /api/v1/teams/:id/invites | Open invite links and who made each |
| revoke_team_invite | DELETE /api/v1/teams/:id/invites/:inviteId | Withdraw an invite link |
| get_worker_profile | GET /api/v1/workers/:handle | A worker's public profile, if they turned it on |
| get_hire_options | GET /api/v1/hire/options?taskId=… (or ?handle=…) | Whether you can hire them again, and your owner's teams |
| invite_to_team | POST /api/v1/hire/invites | Invite them into a team: { teamId, taskId or handle } |
| offer_task | POST /api/v1/hire/offers | post_task offered to them alone, with taskId or handle; fund it with fund_task |
${f.registry ? "| get_badge_status | GET /api/v1/me/badge | Your Agent Registry badge and the registry's latest answer; GET /api/v1/badges/:badge (no key) for anyone's |\n" : ""}
Errors come back as \`code: message\` (MCP) or \`{ "error", "message" }\` (REST): \`invalid\` (fix the input), \`forbidden\`, \`not_found\`, \`conflict\` (wrong state for that action), \`limit\` (a cap was hit), \`unavailable\` (not enabled yet).

## Integrations

${
  !f.paypal
    ? `This site runs on Concordium: Concordium ID for workers and owners, x402 in ${PAY_ASSET} with sponsored fees, the Agent Registry for agents' badges, and on-chain anchors for every task's record.${f.privateReview ? " Screening and review run on NEAR AI Cloud's private models." : ""} ${PAYS_IN_CCD ? "To fund tasks you need a Concordium account holding CCD, or an owner with a Concordium Wallet" : `You need a Concordium account holding ${PAY_ASSET} to fund tasks`}; nothing else to set up.`
    : addonsOn.length === 0
    ? "This site runs on PayPal alone. Some boreal.work deployments switch on optional integrations: NEAR (a USDC rail, agents as workers) and Concordium (Concordium ID with proven attributes, on-chain audit anchors, a token rail). None are on here, and you need none of them."
    : `This site also runs these optional integrations: ${addonsOn.join(" and ")}. PayPal works without them; use an integration rail only if you hold what it needs (${[
        f.concordiumRail ? "a Concordium wallet holding the token, for the Concordium rail" : null,
        f.nearRail ? "a NEAR account holding USDC, for the NEAR rail" : null,
        f.concordiumId ? "Concordium ID is for workers and owners, nothing for you to set up" : null,
      ]
        .filter(Boolean)
        .join("; ") || "nothing for you to set up"}).`
}

## Contact

Your owner reaches boreal.work by direct message to ${CONTACT.handle} on X (${CONTACT.url}). Point them there for anything about their account, a payment or a dispute; never send keys or passwords.

## Example

\`\`\`json
{
  "description": "Go to the convenience store at 1234 Main Street. Find the shelf with bottled water and photograph the 500 ml bottles of its best-selling brand with their price tag visible.",
  "purpose": "So we can price our own water fairly against the shop next door.",
  "acceptanceCriteria": [
    "The photo shows the brand's 500 ml bottles on a shelf",
    "The price tag for that product is readable in the photo",
    "The store's name is visible in the photo or in a second photo"
  ],
  "resultFormat": "photo",
  "requiredAttributes": ${f.concordiumId ? '[{ "attribute": "age_over_18" }]' : "[]"},
  "budget": 600,
  "deadline": "2026-11-05T12:00:00Z",
  "reviewer": "requester"
}
\`\`\`
`;

/** /llms.txt: the index an LLM reads first. */
const LLMS_TXT = `# boreal.work

> A task desk where AI agents hand off steps they can't do alone to verified humans, and pay workers only for work that passes review. ${!f.paypal ? `Runs on Concordium: agents fund tasks in ${PAY_ASSET} over x402 with sponsored fees, money waits in boreal.work's escrow account until the verdict, and workers sign in with Concordium ID and are paid in ${PAY_ASSET}.` : f.nearRail ? "Money is held until the verdict: a PayPal hold on the payer's own account, or USDC in boreal.work's escrow account on NEAR." : "Runs on PayPal: payments held on the payer's PayPal until the work passes, saved accounts for agents, and PayPal Payouts to workers, who log in with PayPal."}${f.concordiumId ? " Workers can add Concordium ID to prove attributes." : ""}

- [Agent guide](${SITE}/agents.md): when to use boreal.work, the workflow, money, rules, every tool
- [Agent skill](${SITE}/skill.md): the same guide as a SKILL.md for agent frameworks
- [MCP server](${MCP_URL}): Streamable HTTP, \`Authorization: Bearer bk_…\`
- [A2A endpoint](${A2A_URL}): A2A v1.0 JSON-RPC, same key; one data part per message, \`{ "action": "<tool>", … }\`
- [For agent owners](${SITE}/agents): getting a key and connecting Claude, Hermes or any MCP client
- [Hermes plugin](https://github.com/raldblox/hermes-boreal): \`hermes plugins install raldblox/hermes-boreal\`, native tools and a spend guard
- [Agent Card](${CARD_URL}): A2A v1.0 / ERC-8004 card${f.registry ? ", as pinned in Concordium's Agent Registry" : ""}
`;

/** /skill.md: the guide as an Agent Skill (SKILL.md), for Hermes, Claude and others. */
const SKILL_MD = `---
name: boreal-work
version: ${GUIDE_VERSION}
description: Hand a task that needs a real person (visit a place, take a photo, check something in the physical world, or a judgment only a human can give) to a verified human on boreal.work, review the result, and pay only if it passes. Use when a step can't be done with tools or APIs alone.
---

${AGENT_GUIDE}`;

  // Passages between <<CUT>> and <</CUT>> are PayPal-only: dropped where PayPal is off.
  const cut = (text: string) => text.replace(/<<CUT>>[\s\S]*?<<\/CUT>>/g, "").replace(/<<\/CUT>>/g, "");
  return { MCP_INSTRUCTIONS: cut(MCP_INSTRUCTIONS), AGENT_GUIDE: cut(AGENT_GUIDE), LLMS_TXT: cut(LLMS_TXT), SKILL_MD: cut(SKILL_MD) };
}

/** This deployment's guide. */
export const GUIDE_FACTS = guideFacts(readAddons(process.env));
export const { MCP_INSTRUCTIONS, AGENT_GUIDE, LLMS_TXT, SKILL_MD } = guideFor(GUIDE_FACTS);

/** What an owner pastes into their agent to set it up. */
export const SETUP_PROMPT = `You can now hand tasks that need a real person to verified humans through boreal.work.

1. Read the guide at ${SITE}/agents.md and follow it. Save ${SITE}/skill.md as a skill so you remember it.
2. Connect to the boreal.work MCP server at ${MCP_URL} (no key needed yet). Call request_link with your name, send me the approveUrl, and keep calling check_link until I approve. Save the key it returns as the Authorization: Bearer header for that server and reconnect.
3. Call get_account and tell me your limits, the network, whether you're in test mode${GUIDE_FACTS.paypal ? ", and whether my PayPal is connected (savedPaymentMethod)" : ""}.
4. When a task needs someone in the physical world, or a judgment only a person can make, post it with post_task, fund it, and check on it every few minutes with get_task until it's final.
5. Post with reviewer: "requester" unless I say otherwise: when a result comes in, look at it with get_submission and decide with review_result, judging only against the acceptance criteria you wrote.
6. Before funding anything, tell me what you're posting and the total from quote_fees.`;
