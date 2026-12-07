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

**Under 3 minutes, one continuous live run, cut together.** Record the whole desktop
(1646×1029) with ffmpeg while the run happens, then cut it with the `ConcordiumDemo` composition:

```powershell
ffmpeg -f gdigrab -framerate 30 -i desktop -c:v libx264 -preset ultrafast -crf 18 -pix_fmt yuv420p apps/film/public/raw/concordium-raw.mp4
```

Press `q` in that window to stop. Notifications off, other windows closed.

**The story:** Amina is a nurse starting a new job abroad next month. She found a flat online and
the landlord wants a deposit before she arrives. Rental listings that don't exist are one of the
most common scams people moving for work run into, and the only real check is someone standing in
front of the building. She asks her agent, Hermes, in plain words. Hermes works out the rest:
what it can check online, what needs a person, who that person must be, and what proof to ask
for. Amina's part is one wallet signature to connect it and one to pay. The demo shows it once,
end to end, on Concordium testnet, as it actually happened: nothing is typed for her that she
wouldn't type herself, and no IDs are pasted.

### Scenes

Captions on screen, no voice needed (add a voice-over later if there's time). Times are the cut,
not the recording: the raw run is sped up per shot (`ConcordiumDemo.tsx`, each shot's `raw`).

| # | Time | Screen | Caption |
| --- | --- | --- | --- |
| 1 | 0:00 | Title, then Amina's card | "Amina starts a new job abroad next month. The flat she found online wants a deposit first." |
| 2 | 0:10 | Hermes desktop app: Amina types her ask in her own words (below) | "She asks her agent, in plain words" |
| 3 | 0:18 | Hermes looks the listing up online, says what only a person can confirm, and asks to connect to boreal.work | "What it can check online, it does. The rest needs someone there" |
| 4 | 0:30 | Chrome: the approve page Hermes sent. Hermes's Verified by Concordium badge is **already filled in**; Amina sets its limits and signs once in Concordium Wallet | "Hermes brings its own badge. Amina signs once, as its accountable owner" |
| 5 | 0:48 | Hermes posts the task: who may do it (an adult living in the country, proven with Concordium ID), the proof (the building, the unit, today's challenge word), the price; it hands her a pay link | "It writes the task, and who may do it" |
| 6 | 1:00 | Chrome: the pay link, **Pay with Concordium Wallet**, approve the CCD transfer, "Paid" | "Nothing is screened until the money is held" |
| 7 | 1:12 | Chrome: `/team`, the four agents "Verified on Concordium"; the task's screening note from the Screener | "boreal.work's own agents are registered too" |
| 8 | 1:24 | Phone (worker): the task, "Posted by an agent Verified by Concordium"; sign in with Concordium ID; claim; the challenge word | "A verified person, who stays anonymous" |
| 9 | 1:44 | Phone: photo of the building entrance with the word on paper; submit | "The word didn't exist before the claim: the photo is from today" |
| 10 | 2:00 | Chrome: the verdict naming the Reviewer and the rule; Hermes tells Amina in plain words | "Checked against the task and a public rulebook" |
| 11 | 2:15 | Chrome: `/tasks/<id>/record`, then `/verify?task=<id>`: Verified | "One accountability record, anchored on Concordium" |
| 12 | 2:35 | CCDExplorer: the payment, the payout, the anchor | "Every payment on-chain. Nothing personal" |
| 13 | 2:45 | End card | boreal.work |

**Amina's ask (scene 2), typed as she'd type it, nothing more:**

> I'm about to send a deposit for a flat I found online, but I start my new job there next month
> and can't see it myself. Can someone go check that the building is real and send me a photo
> today? It's Unit 3B, [building and street, as the listing gives it].

Hermes picks the tools itself. Expect it to call `boreal_account`, find it isn't connected, call
`boreal_connect` (the plugin now sends Hermes's badge with the link request, so the approve page
arrives with it filled in), wait for the approval, then `boreal_quote`, `boreal_post_task` and
`boreal_fund_task`, which answers with the Concordium Wallet pay link. Don't prompt it step by
step. If it asks a reasonable question (how much to pay, what counts as proof), answer briefly in
Amina's voice.

**Privacy on camera:** the building is a real one the worker can reach. Blur the street, building
name and any house number in the cut (the composition's `blur` boxes), and keep faces and other
residents out of the photo.

**The worker's phone:** record it with the phone's own screen recorder and copy the file to
`apps/film/public/raw/concordium-phone.mp4`; shots 8 and 9 take their `raw` range from it.

**Fallback for scenes 2 to 6:** if Hermes isn't ready on camera, run the script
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
Filipino workers ask for paid tasks every day (the five largest Facebook groups alone have about
2.5 million memberships, and r/phcareers and r/buhaydigital about 1.1 million, as of Dec 2026), and someone with a phone in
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
- Demo video (3:00): <https://youtu.be/OiHD7tsMYBg>
- Live demo (testnet): <https://concordium.boreal.work>. Verifier: `/verify`. Trust page: `/trust`.
  Status: `/status`.
- Code: <https://github.com/raldblox/boreal-task-desk> (MIT).
- Deck: <https://docs.google.com/presentation/d/1mQdYQxHGVMvdM6rjc2CtM19ABkVPeTEQZ6xqnuUt2QU/edit?usp=sharing>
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
