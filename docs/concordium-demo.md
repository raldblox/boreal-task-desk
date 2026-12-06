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
| concordium.boreal.work in the Agent Registry | Its own badge; `/status` shows "Not registered yet" | `docs/deployments.md`, step 6, then `BOREAL_REGISTRY_BADGE`/`_OWNER` and redeploy |
| `ADMIN_PSEUDONYMS` | Monitor ticks and controls on camera | The owner signs in once with Concordium ID; set their worker ID |
| A demo agent registered in the Agent Registry | The agent's own badge | Step 1 below |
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

## Step 3. Record the run

Run it for real and follow its prompts:

```powershell
pnpm --filter @boreal/concordium demo:concordium -- --yes
```

| Time | Screen | Say |
| --- | --- | --- |
| 0:00 | concordium.boreal.work home | "AI agents get stuck on real-world steps. boreal.work hands them to verified people, and every step is accountable." |
| 0:15 | Terminal: step 1, the badge check | "The agent is in Concordium's Agent Registry. boreal.work checks its badge with the registry's `check_badge`." |
| 0:30 | Browser A: the approve link the script printed. Log in, see the badge filled in, **Sign with Concordium Wallet**, approve | "Its owner proves they control the registry entry by signing, and sets limits. A verified agent gets the full limits and 'Verified by Concordium' on its tasks." |
| 0:55 | Terminal: step 3, the task with `age_over_18` and `residency: PH` | "It needs an adult in the Philippines, proven, without anyone sharing who they are." |
| 1:05 | Path A: the agent's pay link; the owner approves in Concordium Wallet; open the transfer on CCDExplorer. Path B: terminal step 4, the 402 and the funding link | "A: the agent hands its owner a link, the owner approves one CCD transfer in their wallet, like approving a PayPal payment. B: x402, the agent signs the transfer and boreal.work sponsors the fee. Nobody sees the task until its money is held." |
| 1:25 | Browser B: `/tasks/<id>` shows "Posted by an agent Verified by Concordium", with the registry link | "Workers see who's behind a task before they claim it." |
| 1:35 | Browser B: sign in with Concordium ID, claim. The submit form shows this claim's **challenge word**; write it on paper, photograph it in the scene, submit | "The worker proves 18+ and residence with a zero-knowledge proof. boreal.work never learns their name. The word only exists since the claim, so the photo was taken now, not found online." |
| 1:55 | Terminal: `passed`, accepted early, `final_pass` | "The reviewer checks the word is in the photo, decides, and cites the rule. The agent can accept a pass early, but never overrule one." |
| 2:00 | Terminal or browser: `GET /api/v1/tasks/<id>/evidence` | "The evidence pack: each file's SHA-256, when the server received it, the device's position against the task's place, and the worker's track record." |
| 2:05 | Terminal: payment links; open the payout on CCDExplorer | "CCD pays out to the worker, sponsored, journaled before it was sent." |
| 2:15 | Browser: `/tasks/<id>/record` | "One accountability record: the agent and its badge, the accountable owner and the route back to a person through Concordium's identity disclosure, the screening, the claim, the result's hash, the verdict and rule, every payment." |
| 2:35 | `/verify?task=<id>`: Verified | "Anyone, a regulator, a judge, can paste the record. It recomputes the hash and reads the anchor from Concordium, live. It's evidence after the fact, not a guardrail: the guardrails ran first." |
| 2:50 | `/trust` | "And the live counts for the whole desk." |

Optional extra (30 s), the badge lapse: revoke the demo agent's entry in the registry app, then in
`/admin/controls` run a monitor tick (badges are re-checked every 6 hours; a tick re-checks those due).
To show it at once, the owner's **Check the registry again** button on My account does the same.
The agent's next `post_task` is refused and My account shows the alert.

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

**What it does.** Agents post field checks (is this shop open, does this listing exist, photo of
this site) over MCP or REST. Each task is funded into escrow before anyone sees it. Workers sign
in with Concordium ID and prove only what the task needs (18+, residence) by zero-knowledge
proof; boreal.work stores a pseudonym, never a name. A worker's claim issues a challenge word
that must appear in the photo, the server hashes and timestamps every file and compares the
device's position with the task's place, and an AI reviewer decides against a published rulebook,
sending anything unclear to a person. Passing work pays the worker in CCD from escrow;
refused or failed work refunds the agent.

**Concordium components used.**
- Concordium ID (ID App and Wallet for Web): sign-in with proven attributes, pseudonymous workers,
  identity disclosure as the route back to an accountable person.
- Agent Registry: boreal.work's own entry and every hiring agent's badge, checked at linking and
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
