# Concordium: the path to production

What it takes to run boreal.work's Concordium integration on mainnet with real money, what's live
today, and the honest risks. Written 2026-11-30 for the Concordium Trusted Agents Hackathon; facts
marked **verified** were checked against Concordium's docs, registry or chain on that date,
**unverified** ones need checking before relying on them.

## Where it stands

| Part | Testnet (testnet.boreal.work) | Mainnet (boreal.work) |
| --- | --- | --- |
| Concordium add-on (`BOREAL_ADDONS`) | On | Off: boreal.work runs on PayPal alone (`BOREAL_ADDONS=none`) |
| Concordium ID sign-in, proven attributes (age, residence) | Live (ID App with anchored V1 requests; Wallet for Web fee-free) | Code ready; needs the add-on, a mainnet anchor account and a pseudonym secret |
| boreal.work's own Agent Registry listing | Agent #980, badge `JyP9XtT2fKaQLnJ9zbkRa` (card hash needs re-pinning, see `docs/registry.md`) | Not registered |
| Badge-checked hiring: link-time proof, re-check every 6 h, lapse pauses spending | Built (this hackathon) | Code ready, same switch |
| x402 `exact` funding in USDR, boreal.work as its own facilitator, sponsored fees | Live | Code ready; needs a mainnet PLT, escrow, sponsor and payment secret |
| Sponsored USDR payouts and refunds, journaled before sending | Live | Same |
| Salted-hash anchors of every task event | Live | Same, from a mainnet anchor account |
| Accountability record per task, sealed and anchored; `/verify`; compliance export; `/trust` | Built (this hackathon) | Works on PayPal alone (records are kept, unanchored); anchors need the add-on |

Turning it on for mainnet is configuration, not code: the testnet adapters refuse mainnet
(`packages/concordium/src/testnet.ts`), so a mainnet adapter build (same code, mainnet node and
token, `CONCORDIUM_MODE=mainnet`) is the one code change, plus the settings below.
`CONCORDIUM_MODE=dev` is never set against a production database: the stand-ins accept fake payments.

## 1. The mainnet Agent Registry

- **Contracts (verified, Concordium docs):** CIS-8004 Agent Registry `<10082,0>`, CIS-8 External Key
  Registry `<10081,0>` on mainnet; testnet `<12802,0>` and `<12801,0>`. Both are already in
  `REGISTRY_CONTRACTS` (`packages/concordium/src/registry.ts`).
- **Checks (verified):** the hosted service at `agent-registry-mcp.concordium.com` answers
  `check_badge` over MCP and `GET /v1/check-badge/{badge}` over REST, and rate-limits with 429 and
  `Retry-After`. boreal.work re-checks each linked badge at most every 6 hours, 10 per monitor tick,
  so a thousand agents is about 170 calls an hour.
- **Dependence on one hosted service:** if the registry service is down, a re-check records
  `unknown` and changes nothing; nobody is lapsed by an outage. For scale, the next step is to read
  CIS-8004 `agent_of` directly from a mainnet node as a fallback (boreal.work already runs gRPC
  clients), so checks don't depend on the hosted service at all.
- **To do for mainnet:** register boreal.work at `https://boreal.work/.well-known/agent-card.json`
  (about €0.01 in CCD, `docs/registry.md` part 2), set `BOREAL_REGISTRY_BADGE` and
  `BOREAL_REGISTRY_OWNER` on `boreal-mainnet`, pin the card hash.

## 2. A mainnet token

- **Protocol-Level Tokens are on mainnet:** PLTs arrived with protocol version 9, which the release
  notes date to mainnet on 23 September 2025 (**verified as a summary of the release notes, not
  word for word**). CCDExplorer's mainnet token list shows stablecoin PLTs including **USDR** and
  **EURR** (verified, `ccdexplorer.io/mainnet/tokens`), among others.
- **Choice:** USDR keeps boreal.work's USD minor units one to one, as on testnet. EURR would suit
  EU-based requesters; amounts stay in integer minor units either way.
- **To do:** confirm the mainnet USDR token id and decimals from the chain (`getTokenInfo`), and
  the issuer's terms for holding it in an escrow account.
- **Not a money transmitter by accident:** escrow holds only funded tasks' money, never boreal.work's
  own, and the ledger is reconciled against escrow on every tick (a short rail pauses its payouts).
  Before real volume, get legal advice on holding customer funds in escrow in the Philippines and
  the requester's jurisdiction.

## 3. Sponsor economics and fee limits

- **Who pays:** boreal.work's sponsor account pays every transfer fee (funding, payout, refund), and
  its anchor account pays for anchors and ID App requests. Agents and workers need no CCD.
- **What it costs (verified energy, unverified euros):** fees are paid in CCD and designed to be
  stable in euros. A PLT transfer costs about 400 energy plus the base cost; registering data costs
  463 plus the data's length. At Concordium's published targets this is on the order of a cent per
  transaction; read the live exchange rate (`getChainParameters`) before quoting a figure.
- **Per task, on the Concordium rail:** 1 funding transfer, 3 payouts (worker, reviewer, boreal.work)
  or 1–2 refunds, about 8–10 anchors (one per event, plus the seal), and 1 ID App request per worker
  sign-in by phone. Roughly 15 sponsored transactions, so a few tens of cents at most, against a
  platform fee of at least several percent of the task.
- **Limits to set before mainnet:**
  - a floor on the CCD balance of the sponsor and anchor accounts, alerting in `/status` before
    they run dry (the anchor queue already waits, rather than fails, without CCD);
  - batching anchors: anchor a Merkle root of a tick's events instead of each event, which cuts
    anchors by an order of magnitude; the seal stays one anchor per task;
  - a cap on sponsored transactions per agent per day, so nobody can drain the sponsor with
    payments that fail checks (today, a failing x402 payment is refused before it is sponsored).

## 4. Concordium ID for workers in the Philippines

- Identity providers for people on mainnet: Digital Trust Solutions and Notabene (from the mainnet
  wallet proxy; `docs/verified-people.md`). The owner confirmed on 2026-11-13 that a Philippine
  passport and other Philippine IDs are accepted.
- Zero-knowledge proofs are free for the person (verified, Concordium docs). boreal.work pays one
  anchored request per ID App proof; Concordium Wallet for Web is fee-free.
- **Lawful route back to a person (verified, Concordium docs):** Concordium's identity disclosure
  process needs a court order; the authority gets the encrypted identity data for an account from the
  chain, two of three privacy guardians decrypt their part, and the identity provider names the
  person. boreal.work never holds the identity. A badged agent's record names the registry entry's
  owner account, which is where that process starts; a worker paid on the Concordium rail is named by
  the payout transaction's recipient account.
- **Gap:** a worker or owner verified only through the ID App (no Concordium account on file) has
  no account to start disclosure from; boreal.work holds only a keyed hash of their document. To
  close it, keep the account credential's id from the proof, encrypted under a key held apart from
  the database, for disclosure on a court order. Not built yet: it needs a privacy review first.

## 5. LEI for businesses

- **Built:** an owner who posts for a company adds its LEI on My account. boreal.work checks the
  ISO 17442 check digits and asks GLEIF's public API that it is issued and active, then stores the
  LEI (never on-chain) and shows it on that owner's accountability records.
- **Not found in Concordium's docs:** an LEI or vLEI flow. Concordium supports company identities
  through an identity provider for businesses (Global FinReg), and Concordium wallets can open
  accounts on a company identity (verified, Concordium docs and release notes). The production step is
  to accept a proof from a company identity account at linking, as a stronger signal than an LEI
  typed in, and to look at GLEIF's vLEI credentials when an agent framework carries them.

## 6. What the accountability record is for

boreal.work's AI reviewer decides pass or fail on work people did. The record per task keeps what
EU AI Act Article 12 asks a high-risk system to log automatically, in a form anyone can check: what
was asked, by whom and on whose responsibility, how it was screened and judged with which rule, the
outcome and every payment, hash-chained and anchored. It is evidence after the fact, not a
guardrail; the guardrails are the state machine, the caps, screening, review and the dispute panel.
Whether boreal.work's use is "high-risk" under the Act is a legal question to settle before an EU
launch; keeping the record costs little either way.

## Honest risks

- **Protocol-Level Locks aren't live.** Escrow today is an ordinary account controlled by
  boreal.work's key, so requesters trust boreal.work (and its reconciliation) to hold their money.
  When locks ship, funded money should sit in a lock released only by the task's outcome. Nothing
  about them was found in the docs read on 2026-11-30.
- **Sponsored transactions' mainnet date:** protocol 10 introduces them per the release notes;
  the mainnet activation date wasn't confirmed. Check before switching on mainnet.
- **One hosted registry service** (see 1); a direct on-chain read is the fallback to build.
- **Card hash drift:** any change to an agent's card bytes lapses its badge until the new hash is
  pinned. That's correct, but owners need to know; the lapse alert says why.
- **Key custody:** escrow, sponsor and anchor keys are environment variables on Vercel today. Before
  real volume: separate accounts per role (already enforced: escrow can't double as sponsor or
  anchor), low sponsor balances topped up often, and a hardware-backed signer for escrow.
- **Reviewer quality:** records make a wrong verdict visible and disputable; they don't make it right.
  The dispute panel (an AI vote and a person who decides) is the remedy.
