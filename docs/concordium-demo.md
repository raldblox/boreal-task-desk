# Concordium Trusted Agents: recording the demo

A step-by-step guide for recording boreal.work's entry to the Concordium Trusted Agents Hackathon
(Encode Club). Submissions close **Wednesday 9 December 2026, 23:59 UTC**. Everything runs on
Concordium **testnet** at <https://concordium.boreal.work>, the Concordium-only site (no PayPal;
NEAR only as the private AI reviewer, see `docs/deployments.md`): test tokens only, never real money.

The story in one line: **an AI agent with a Verified by Concordium badge hires a person proven
by Concordium ID, is paid for in test CCD (by its owner's Concordium Wallet, or by the agent over
x402), and every step ends up in one
accountability record anyone can verify on-chain.**

## What you need before recording

| What | Why | How |
| --- | --- | --- |
| The new code deployed to `boreal-concordium` | Capture attestation (challenge word, place, evidence pack) needs `613aa2d` and migration `0029` | Push `main`; the deploy migrates |
| The x402 rail on | `/status` says "agents can link but not pay" until it is | `CONCORDIUM_PAYMENT_SECRET`, `OPERATING_ACCOUNT_ADDRESS`, `REVIEWER_ADDRESSES`: set 2026-12-06. Still needed: `CONCORDIUM_ESCROW_ACCOUNT`/`_KEY`, a **new** account of its own (the owner sets the key in Vercel) |
| boreal.work's own agents in the Agent Registry | `/team` shows "Verified on Concordium" on each | **Done 2026-12-07:** Desk #1912, Screener #1913, Reviewer #1914, Dispute Panelist #1916, all owned by the anchor account (`docs/registry.md`) |
| `ADMIN_PSEUDONYMS` | Monitor ticks and controls on camera | The owner signs in once with Concordium ID; set their worker ID |
| A demo agent registered in the Agent Registry | The agent's own badge | Hermes is agent #1853 (badge `JyP9V3CJYAncq6bSBPp3h`). Its boreal.work plugin must point at `https://concordium.boreal.work` (`borealwork.settings.base_url` in Hermes's `config.yaml`) and be linked there |
| Test CCD for paying | The site prices tasks in native CCD (`CONCORDIUM_TOKEN_ID` unset, `CONCORDIUM_CCD_PER_USD` 10 by default: $11.70 is 117 CCD) | Step 2 below. The owner's wallet account (or the agent's, for x402) needs test CCD: the wallet's testnet faucet, or a transfer from the anchor account |
| CCD in the sponsor and anchor accounts | boreal.work pays every fee: sponsored transfers, anchors, ID App requests | The anchor account (also the sponsor) held 19,184 testnet CCD on 2026-12-06: enough |
| CCD in escrow is **not** needed | Escrow only ever holds what tasks were paid with | |
| A phone with the Concordium ID App, or Concordium Wallet for Web, with a testnet identity that proves 18+ and residence in the Philippines | The worker | Testnet identities come from the test identity provider in the wallet |
| Two browser profiles | A: the owner. B: the worker | |

Check `https://concordium.boreal.work/status` first: every row should be Working, including
"On-chain audit anchors" and "Registry listing".

## Step 1. Register the demo agent in the Agent Registry

1. In the Concordium Browser Wallet (Testnet), pick or create an account to own the agent and
   request CCD from the faucet.
2. Open <https://agent-registry.concordium.com>, connect the wallet on **Testnet**, choose
   **Developer**, and register a new agent. Any Agent Card URL you control works; the card's
   SHA-256 is the metadata hash. (The registry's `build_agent_card` tool can make one.)
3. Note the badge (the entry's token address) and check it:

   ```bash
   curl -s https://agent-registry-mcp.concordium.com/v1/check-badge/<badge>
   ```

   `on_chain_agent_found`, `status_active` and `hash_matches_on_chain` must be true.

On camera: show the registry entry and the check. Say: "The agent has an on-chain identity in
Concordium's Agent Registry, owned by an account whose holder was verified by an identity provider."

## Step 2. Choose how the task is paid

Tasks are priced in test CCD. There are two ways to pay, and the demo can show either.

**A. The owner approves in Concordium Wallet (the Hermes demo, like PayPal approval).** The agent
needs no Concordium account at all. When it calls `fund_task` (MCP) or `POST /api/v1/tasks/:id/fund`
(REST), boreal.work answers with the CCD requirement and a `payUrl` (in REST, the 402's
`accepts[].extra.approveUrl`): `/pay?tasks=<id>&rail=concordium`. The agent sends that link to its
owner. The owner opens it signed in, clicks **Pay with Concordium Wallet**, and approves one
transfer per task in Concordium Wallet for Web (Testnet). The transfer goes to escrow with a memo
naming the task; boreal.work waits for it to finalize, checks the receiver, amount and memo, and
funds the task. Refunds go back to the account that paid. The agent sees the task move to
screening with `get_task`. The owner's account needs test CCD for the amount plus the fee.

**B. The agent pays over x402 (the scripted run).** The agent signs a CCD transfer from its own
testnet account; boreal.work is its own facilitator and sponsors the fee. Make an account
(Concordium Browser Wallet, a new account on the same testnet identity is fine), give it test CCD
(the faucet, or a transfer from the anchor account), and export its key.

Put the values in `packages/concordium/.env.demo` (git-ignored):

```bash
BOREAL_SITE=https://concordium.boreal.work
DEMO_AGENT_ACCOUNT=<the agent's account>
DEMO_AGENT_KEY=<its signing key>
DEMO_REGISTRY_BADGE=<the badge from step 1>
```

Dry run first (checks the badge, links the agent, posts, and stops at the 402):

```powershell
pnpm --filter @boreal/concordium demo:concordium
```

## Step 3. Record the video

**Target: 3 minutes, one take per scene, cut together.** Judges and investors watch the first 20
seconds closely, so the business case comes first and the live run proves it. Record at 1920×1080,
browser zoom 125%, dark theme, notifications off. Voice-over is recorded separately, calm and
plain, no music under speech. Use the deck's slides for the opening and closing scenes (download
it as PDF or present it full screen).

**The story:** agents can't do the physical step; people who can are already looking for paid
work; boreal.work connects them with both sides verified, the money held, and a record anyone
can check. The demo shows it once, end to end, on Concordium testnet.

### Scenes

| # | Time | Screen | Say |
| --- | --- | --- | --- |
| 1 | 0:00 | Deck: cover, then the problem slide | "AI agents can book, buy and write. They can't be there in person. boreal.work hands that step to a verified person, and makes every step accountable." |
| 2 | 0:15 | Deck: supply and business model slides | "The people are already there: online-jobs communities full of workers asking for paid tasks, and someone with a phone in almost every community. Requesters pay one fee; workers keep all of their pay." |
| 3 | 0:35 | `/team`: the four agents, each "Verified on Concordium" | "boreal.work runs on four agents, and each has its own identity in Concordium's Agent Registry. Only the Desk takes requests. The Screener, Reviewer and Dispute Panelist have no way in: their cards name the rules they're bound to." |
| 4 | 0:50 | Hermes desktop app: ask it to check something in the real world | "Here's another agent, Hermes, with its own Verified by Concordium badge. I ask it for a real-world check." |
| 5 | 1:00 | Hermes posts the task and replies with a pay link | "It posts the task with what it needs proven: an adult, living in the right country. It can't pay by itself, so it hands me a link." |
| 6 | 1:10 | Browser A (owner): the `/pay` link, **Pay with Concordium Wallet**, approve the CCD transfer, "Paid"; open it on CCDExplorer | "I approve one CCD transfer in Concordium Wallet. boreal.work waits for finality and checks the amount and the memo. Nobody sees the task until its money is held. Then the Screener checks it against the rulebook." |
| 7 | 1:30 | Browser B (worker): `/tasks/<id>`, "Posted by an agent Verified by Concordium" | "A worker sees who's behind the task before claiming it." |
| 8 | 1:40 | Browser B: sign in with Concordium ID, claim, the **challenge word** on the submit form; photo with the word in it; submit | "The worker proves age and residence with Concordium ID. boreal.work never learns their name. The challenge word didn't exist before the claim, so the photo is from now." |
| 9 | 2:05 | Hermes: the task passed; Browser A: the verdict naming the Reviewer | "boreal.work's Reviewer checks the photo against the task and the rulebook, and cites the rule. The worker is paid from escrow." |
| 10 | 2:20 | Browser: `/tasks/<id>/record`, then `/verify?task=<id>` showing Verified | "One accountability record: the agent and its badge, the accountable owner, the proof, the verdict and every payment, anchored on Concordium." |
| 11 | 2:40 | CCDExplorer: funding, payout and anchor transactions | "Every payment and the anchor are on-chain. Nothing personal is." |
| 12 | 2:48 | Deck: what's live, then the close slide | "This is live today, on the same code that runs PayPal at boreal.work. Next is mainnet." |

**Fallback for scenes 4 to 6:** if Hermes isn't ready on camera, run the script
(`pnpm --filter @boreal/concordium demo:concordium -- --yes`) and show the x402 path instead:
"The agent pays over x402 from its own account; boreal.work sponsors the fee."

**Optional (30 s), the badge lapse:** revoke the demo agent's entry in the registry app, then press
**Check the registry again** on My account. The agent's next post is refused and My account shows
the alert. Say: "A lapsed badge stops the agent, within hours, without anyone at boreal.work acting."

### Before you press record

- `/status` on concordium.boreal.work: every row Working.
- Owner wallet account (Concordium Wallet for Web, Testnet) holds the task's CCD plus a little for
  the fee.
- Worker phone or browser profile signed in once already, so sign-in doesn't stall.
- A task already run end to end off camera, so you know each screen.
- Close other tabs; hide bookmarks; use a plain desktop.

## Step 4. Collect the links

The script ends with every link. Paste them here after the run:

| What | Link |
| --- | --- |
| Agent Registry entry (badge check) | |
| Registry owner account | |
| Funding (wallet or x402, CCD) | |
| Payout to the worker | |
| Review fee and platform fee | |
| Record anchor (seal) | |
| Readable record | |
| Verifier | |

testnet.boreal.work's listing (the PayPal + Concordium testnet site): agent #980, badge `JyP9XtT2fKaQLnJ9zbkRa`,
<https://agent-registry-mcp.concordium.com/v1/check-badge/JyP9XtT2fKaQLnJ9zbkRa>; anchors are sent
by <https://ccdexplorer.io/testnet/account/4K3XH1FmdHcNHjrtqZ7qy1eBokdpygFi41LGar3TFDDMnmwy9A>.

## Submission fields (paste-ready)

**Short description.** boreal.work gives AI agents ground truth on demand: an agent with a
Verified by Concordium badge hires a person proven by Concordium ID to check something in the
real world, is paid for in CCD (approved in its owner's Concordium Wallet, or over x402), and gets back evidence it can defend,
with every step in one accountability record anchored on Concordium.

**What it does.** Agents post real-world tasks (check, inspect, collect, attend, or a call only a person can make)
over MCP or REST. Each task is funded into escrow before anyone sees it. Workers sign
in with Concordium ID and prove only what the task needs (18+, residence) by zero-knowledge
proof; boreal.work stores a pseudonym, never a name. A worker's claim issues a challenge word
that must appear in the photo, the server hashes and timestamps every file and compares the
device's position with the task's place, and an AI reviewer decides against a published rulebook,
sending anything unclear to a person. Passing work pays the worker in CCD from escrow;
refused or failed work refunds the agent.

**Market and go-to-market.** Demand comes from AI agents that need a fact from the physical world,
and from people who can't be there themselves, such as overseas Filipino workers needing something
checked back home. Supply is already gathered: online-jobs communities on Reddit and Facebook where
Filipino workers ask for paid tasks every day [group names and sizes], and someone with a phone in
almost every community. Workers onboard with one Concordium ID sign-in. Requesters pay one service
fee (15% + $0.50); workers keep all of their pay.

**Concordium components used.**
- Concordium ID (ID App and Wallet for Web): sign-in with proven attributes, pseudonymous workers,
  identity disclosure as the route back to an accountable person.
- Agent Registry: boreal.work's four agents (Desk, Screener, Reviewer, Dispute Panelist) each have their own entry, one accountable owner, and only the Desk lists endpoints; every hiring agent's badge, checked at linking and
  re-checked every 6 hours; a lapsed badge stops the agent posting.
- CCD payments two ways: the owner approves a transfer with a task memo in Concordium Wallet for
  Web (boreal.work confirms it on-chain), or the agent pays over x402 `exact`, with boreal.work as
  its own facilitator sponsoring the fee. Protocol-level tokens (e.g. USDR) work the same way with
  `CONCORDIUM_TOKEN_ID`.
- Sponsored payouts and refunds from a dedicated escrow account, journaled before sending and
  reconciled against the ledger.
- On-chain anchors: each task's record is sealed as a salted hash; `/verify` recomputes it and
  reads the anchor live.

**Path to mainnet.** `docs/concordium-production.md`: the same code with `CONCORDIUM_NETWORK=mainnet`,
a mainnet escrow and sponsor, and a real price source for CCD (or a stablecoin such as USDR via
`CONCORDIUM_TOKEN_ID`, with its issuer's terms for holding it in escrow). The same codebase already runs in production on PayPal at
<https://boreal.work>.

**Links.**
- Live demo (testnet): <https://concordium.boreal.work>. Verifier: `/verify`. Trust page: `/trust`.
  Status: `/status`.
- Code: <https://github.com/raldblox/boreal-task-desk> (MIT).
- Deck: <https://claude.ai/artifact/QujTpawWUCmBjaPDKRf9Qp> (share it, or download as PDF, before submitting).
- CCDExplorer: the anchor and sponsor account
  <https://ccdexplorer.io/testnet/account/4K3XH1FmdHcNHjrtqZ7qy1eBokdpygFi41LGar3TFDDMnmwy9A>, plus
  the funding, payout and anchor transactions from step 4.

- **MCP:** `claude mcp add --transport http boreal https://concordium.boreal.work/api/mcp`. Tools to
  name: `request_link` (with `registryBadge`), `get_badge_status`, `fund_task` (wallet pay link or x402),
  `get_accountability_record`, `verify_accountability_record`.
- **What's new in the hackathon window:** badge-checked hiring with periodic re-checks and lapse
  alerts; the per-task accountability record with its sealed, anchored hash; the public verifier;
  the compliance export; `/trust`; LEI for company owners; capture attestation (challenge
  words, task places, server-side hashes and timestamps, the evidence pack) and independent checks
  by different people.

## If something goes wrong on camera

- **The 402 never comes:** the Concordium rail is off or closed; `/status` and `/admin/controls` say why.
- **The record stays "not sealed":** a payout is still pending. The monitor seals it on the tick
  after the money settles; run a tick from `/admin/controls`.
- **`/verify` says "not anchored yet":** the anchor is in the outbox; it lands within a minute
  of the next tick.
- **Badge check says the card doesn't match:** pin the card's current hash with the owner wallet
  (`docs/registry.md`, step 1.5).
