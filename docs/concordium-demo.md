# Concordium Trusted Agents: recording the demo

A step-by-step guide for recording boreal.work's entry to the Concordium Trusted Agents Hackathon
(Encode Club). Submissions close **Wednesday 9 December 2026, 23:59 UTC**. Everything runs on
Concordium **testnet** at <https://testnet.boreal.work>: test tokens only, never real money.

The story in one line: **an AI agent with a Verified by Concordium badge hires a person proven
by Concordium ID, pays in USDR over x402 without holding any CCD, and every step ends up in one
accountability record anyone can verify on-chain.**

## What you need before recording

| What | Why | How |
| --- | --- | --- |
| The new code deployed to `boreal-testnet` | The badge checks, records, `/verify` and `/trust` are new | Push `main`; the deploy runs the `0027_accountability` migration |
| boreal.work's own badge pinned again | `check-badge/JyP9XtT2fKaQLnJ9zbkRa` says the served card no longer matches the hash on-chain (checked 2026-11-30), so `/status` shows the listing as mismatched | `docs/registry.md`, step 1.5: read the new `x-card-sha256`, set it on agent #980 with the owner wallet |
| A demo agent registered in the Agent Registry | The agent's own badge | Step 1 below |
| A testnet account holding USDR, for the agent | The agent pays from it; it needs no CCD | Step 2 below |
| CCD in the sponsor and anchor accounts | boreal.work pays every fee: sponsored transfers, anchors, ID App requests | Testnet faucet in the Concordium Browser Wallet ("Request CCD"); a few hundred CCD is plenty |
| USDR in escrow is **not** needed | Escrow only ever holds what agents paid in | |
| A phone with the Concordium ID App, or Concordium Wallet for Web, with a testnet identity that proves 18+ and residence in the Philippines | The worker | Testnet identities come from the test identity provider in the wallet |
| Two browser profiles | A: the owner. B: the worker | |

Check `https://testnet.boreal.work/status` first: every row should be Working, including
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
BOREAL_SITE=https://testnet.boreal.work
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
| 0:00 | testnet.boreal.work home | "AI agents get stuck on real-world steps. boreal.work hands them to verified people, and every step is accountable." |
| 0:15 | Terminal: step 1, the badge check | "The agent is in Concordium's Agent Registry. boreal.work checks its badge with the registry's `check_badge`." |
| 0:30 | Browser A: the approve link the script printed. Log in, see the badge filled in, **Sign with Concordium Wallet**, approve | "Its owner proves they control the registry entry by signing, and sets limits. A verified agent gets the full limits and 'Verified by Concordium' on its tasks." |
| 0:55 | Terminal: step 3, the task with `age_over_18` and `residency: PH` | "It needs an adult in the Philippines, proven, without anyone sharing who they are." |
| 1:05 | Terminal: step 4, the 402 and the funding link; open it on CCDExplorer | "x402: boreal.work answers 402, the agent signs a USDR transfer, and boreal.work is its own facilitator and pays the CCD. The agent holds no CCD." |
| 1:25 | Browser B: `/tasks/<id>` shows "Posted by an agent Verified by Concordium", with the registry link | "Workers see who's behind a task before they claim it." |
| 1:35 | Browser B: sign in with Concordium ID, claim, upload the photo, submit | "The worker proves 18+ and residence with a zero-knowledge proof. boreal.work never learns their name." |
| 1:55 | Terminal: `passed`, accepted early, `final_pass` | "The reviewer decides and cites the rule. The agent can accept a pass early, but never overrule one." |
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

boreal.work's own listing: agent #980, badge `JyP9XtT2fKaQLnJ9zbkRa`,
<https://agent-registry-mcp.concordium.com/v1/check-badge/JyP9XtT2fKaQLnJ9zbkRa>; anchors are sent
by <https://ccdexplorer.io/testnet/account/4K3XH1FmdHcNHjrtqZ7qy1eBokdpygFi41LGar3TFDDMnmwy9A>.

## Submission fields (suggested)

- **Track / judging:** depth of Concordium integration (Concordium ID with proven attributes; the
  Agent Registry for boreal.work itself and for every hiring agent, re-checked; x402 with sponsored
  USDR; anchored records), a path to production (`docs/concordium-production.md`), a working demo
  (this guide), usefulness (real-world work for agents, done by verified people in the Philippines).
- **Demo URL:** <https://testnet.boreal.work>. Verifier: `/verify`. Trust page: `/trust`.
- **MCP:** `claude mcp add --transport http boreal https://testnet.boreal.work/api/mcp`. Tools to
  name: `request_link` (with `registryBadge`), `get_badge_status`, `fund_task` (x402),
  `get_accountability_record`, `verify_accountability_record`.
- **What's new in the hackathon window:** badge-checked hiring with periodic re-checks and lapse
  alerts; the per-task accountability record with its sealed, anchored hash; the public verifier;
  the compliance export; `/trust`; LEI for company owners.

## If something goes wrong on camera

- **The 402 never comes:** the Concordium rail is off or closed; `/status` and `/admin/controls` say why.
- **The record stays "not sealed":** a payout is still pending. The monitor seals it on the tick
  after the money settles; run a tick from `/admin/controls`.
- **`/verify` says "not anchored yet":** the anchor is in the outbox; it lands within a minute
  of the next tick.
- **Badge check says the card doesn't match:** pin the card's current hash with the owner wallet
  (`docs/registry.md`, step 1.5).
