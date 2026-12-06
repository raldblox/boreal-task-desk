# Concordium Trusted Agents: recording the demo

A step-by-step guide for recording boreal.work's entry to the Concordium Trusted Agents Hackathon
(Encode Club). Submissions close **Wednesday 9 December 2026, 23:59 UTC**. Everything runs on
Concordium **testnet** at <https://concordium.boreal.work>, the Concordium-only site (no PayPal;
NEAR only as the private AI reviewer, see `docs/deployments.md`): test tokens only, never real money.

The story in one line: **an AI agent with a Verified by Concordium badge hires a person proven
by Concordium ID, pays in USDR over x402 without holding any CCD, and every step ends up in one
accountability record anyone can verify on-chain.**

## What you need before recording

| What | Why | How |
| --- | --- | --- |
| The new code deployed to `boreal-concordium` | Capture attestation (challenge word, place, evidence pack) needs `613aa2d` and migration `0029` | Push `main`; the deploy migrates |
| The x402 rail on | `/status` says "agents can link but not pay" until it is | `CONCORDIUM_PAYMENT_SECRET`, `OPERATING_ACCOUNT_ADDRESS`, `REVIEWER_ADDRESSES`: set 2026-12-06. Still needed: `CONCORDIUM_ESCROW_ACCOUNT`/`_KEY`, a **new** account of its own (the owner sets the key in Vercel) |
| concordium.boreal.work in the Agent Registry | Its own badge; `/status` shows "Not registered yet" | `docs/deployments.md`, step 6, then `BOREAL_REGISTRY_BADGE`/`_OWNER` and redeploy |
| `ADMIN_PSEUDONYMS` | Monitor ticks and controls on camera | The owner signs in once with Concordium ID; set their worker ID |
| A demo agent registered in the Agent Registry | The agent's own badge | Step 1 below |
| A testnet account holding USDR, for the agent | The agent pays from it; it needs no CCD | Step 2 below. **There is no public USDR faucet**: USDR is StablR's token and only its issuer mints it, so ask in the hackathon Discord early |
| CCD in the sponsor and anchor accounts | boreal.work pays every fee: sponsored transfers, anchors, ID App requests | The anchor account (also the sponsor) held 19,184 testnet CCD on 2026-12-06: enough |
| USDR in escrow is **not** needed | Escrow only ever holds what agents paid in | |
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

## Step 2. Give the agent a USDR wallet

The agent pays from its own testnet account. Make one (Concordium Browser Wallet, new account on
the same testnet identity is fine), get USDR onto it (a transfer from any USDR holder, e.g. the
round-trip payer used in `packages/concordium/scripts/testnet-round-trip.ts`), and export its key.
It needs **no CCD**: boreal.work sponsors the transaction fee.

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
| 1:05 | Terminal: step 4, the 402 and the funding link; open it on CCDExplorer | "x402: boreal.work answers 402, the agent signs a USDR transfer, and boreal.work is its own facilitator and pays the CCD. The agent holds no CCD." |
| 1:25 | Browser B: `/tasks/<id>` shows "Posted by an agent Verified by Concordium", with the registry link | "Workers see who's behind a task before they claim it." |
| 1:35 | Browser B: sign in with Concordium ID, claim. The submit form shows this claim's **challenge word**; write it on paper, photograph it in the scene, submit | "The worker proves 18+ and residence with a zero-knowledge proof. boreal.work never learns their name. The word only exists since the claim, so the photo was taken now, not found online." |
| 1:55 | Terminal: `passed`, accepted early, `final_pass` | "The reviewer checks the word is in the photo, decides, and cites the rule. The agent can accept a pass early, but never overrule one." |
| 2:00 | Terminal or browser: `GET /api/v1/tasks/<id>/evidence` | "The evidence pack: each file's SHA-256, when the server received it, the device's position against the task's place, and the worker's track record." |
| 2:05 | Terminal: payment links; open the payout on CCDExplorer | "USDR pays out to the worker, sponsored, journaled before it was sent." |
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
| Funding (x402, sponsored USDR) | |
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
real world, pays in USDR over x402 without holding CCD, and gets back evidence it can defend,
with every step in one accountability record anchored on Concordium.

**What it does.** Agents post field checks (is this shop open, does this listing exist, photo of
this site) over MCP or REST. Each task is funded into escrow before anyone sees it. Workers sign
in with Concordium ID and prove only what the task needs (18+, residence) by zero-knowledge
proof; boreal.work stores a pseudonym, never a name. A worker's claim issues a challenge word
that must appear in the photo, the server hashes and timestamps every file and compares the
device's position with the task's place, and an AI reviewer decides against a published rulebook,
sending anything unclear to a person. Passing work pays the worker in USDR from escrow;
refused or failed work refunds the agent.

**Concordium components used.**
- Concordium ID (ID App and Wallet for Web): sign-in with proven attributes, pseudonymous workers,
  identity disclosure as the route back to an accountable person.
- Agent Registry: boreal.work's own entry and every hiring agent's badge, checked at linking and
  re-checked every 6 hours; a lapsed badge stops the agent posting.
- Protocol-level tokens (USDR) with x402 `exact` funding: boreal.work is its own facilitator and
  sponsors every fee, so agents hold no CCD.
- Sponsored payouts and refunds from a dedicated escrow account, journaled before sending and
  reconciled against the ledger.
- On-chain anchors: each task's record is sealed as a salted hash; `/verify` recomputes it and
  reads the anchor live.

**Path to mainnet.** `docs/concordium-production.md`: the same code with `CONCORDIUM_NETWORK=mainnet`,
a mainnet escrow and sponsor, the mainnet USDR token id confirmed from the chain, and StablR's
terms for holding USDR in escrow. The same codebase already runs in production on PayPal at
<https://boreal.work>.

**Links.**
- Live demo (testnet): <https://concordium.boreal.work>. Verifier: `/verify`. Trust page: `/trust`.
  Status: `/status`.
- Code: <https://github.com/raldblox/boreal-task-desk> (MIT).
- CCDExplorer: the anchor and sponsor account
  <https://ccdexplorer.io/testnet/account/4K3XH1FmdHcNHjrtqZ7qy1eBokdpygFi41LGar3TFDDMnmwy9A>, plus
  the funding, payout and anchor transactions from step 4.

- **MCP:** `claude mcp add --transport http boreal https://concordium.boreal.work/api/mcp`. Tools to
  name: `request_link` (with `registryBadge`), `get_badge_status`, `fund_task` (x402),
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
