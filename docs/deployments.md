# Deployments: testnet, live, and the Concordium-only site

boreal.work runs as separate Vercel projects built from the same repo (`main`), each with its
own database, file storage, secrets, keys and accounts. Nothing is shared between them. The
third, concordium.boreal.work, is the same code with PayPal switched off by its environment
alone: no branch, no fork (see "concordium.boreal.work" below).

| | testnet.boreal.work | boreal.work (`www` redirects here) |
| --- | --- | --- |
| Vercel project | `boreal-testnet` | `boreal-mainnet` |
| `BOREAL_NETWORK` | `testnet` | `mainnet` |
| Database (Neon, Singapore) | `boreal-testnet-db`: all history since the start | `boreal-mainnet-db`: started empty on 2026-11-01 |
| Files (Vercel Blob) | `boreal-task-desk-submissions` | `boreal-mainnet-files` |
| Add-ons (`BOREAL_ADDONS`) | `concordium` (anchors, registry listing, Concordium ID) | `none`: PayPal only |
| Money | PayPal sandbox: never real | Live PayPal once approved |
| Sign-in | Log in with PayPal (sandbox), plus Concordium ID on testnet (add-on) | Log in with PayPal (live) |
| Banner | "Testnet … never real money", with a link to the live site | None |
| Worker IDs | Testnet pseudonym secret | Its own secret, so IDs differ from testnet |

The code enforces the split: PayPal follows `BOREAL_NETWORK` and refuses sandbox on mainnet or
live on testnet, the Concordium testnet adapters refuse mainnet, and every link an agent sees
(guide, MCP replies, PayPal return URLs) comes from `PUBLIC_URL`.

## Deploys and migrations

A push to `main` deploys both projects. Each production build first migrates its own project's
database (`packages/db/scripts/migrate-on-deploy.mjs`, run by `apps/web`'s build), so new
tables reach both sites without anyone running migrations by hand. Preview and local builds
skip it.

## Variables

PayPal is the core; NEAR and Concordium are add-ons that only run where `BOREAL_ADDONS` names
them (README, "Add-ons"). Until `BOREAL_ADDONS` is set on a project, its add-ons are inferred
from the older settings below: testnet comes out as `concordium` (it has `CONCORDIUM_MODE` and
the registry badge), mainnet as PayPal only. `/admin` lists each add-on's requirements and says
when they were inferred. Set it explicitly on both projects: `BOREAL_ADDONS=concordium` on
`boreal-testnet`, `BOREAL_ADDONS=none` on `boreal-mainnet`.

Set each project's variables on that project only. Vercel "sensitive" values can't be read
back, so keep their source (a local env file) or generate new ones.

- **Both:** `BOREAL_NETWORK`, `CONCORDIUM_NETWORK` (same value), `PUBLIC_URL`, `SESSION_SECRET`,
  `CRON_SECRET`, `BOREAL_ADDONS`, `CONCORDIUM_PSEUDONYM_SECRET` (it keys PayPal identities
  too; `BOREAL_PSEUDONYM_SECRET` is its new name, with the same value. Never change it, or every
  worker gets a new ID), `NEXT_PUBLIC_REOWN_PROJECT_ID` (Concordium add-on), `ADMIN_PSEUDONYMS` (that site's worker IDs), the Neon
  connection (`DATABASE_URL`, …) and `BLOB_READ_WRITE_TOKEN` from their Vercel integrations.
- **Both, optional:** `AG_STUDIO_LICENSE_KEY` (AG Studio licence or trial key for the money
  console and `/me/insights`; unset, they show AG's watermark) and `ANTHROPIC_API_KEY` on the web
  project (the money console's agents; unset, they say they're off). The AI reviewer reads the
  same key where the monitor runs.
- **Testnet only (Concordium add-on):** `CONCORDIUM_MODE=testnet`, `CONCORDIUM_ANCHOR_ACCOUNT`/`_KEY` (a testnet
  account), `PAYMENT_RAILS=paypal`, `PAYPAL_ENV=sandbox` and the sandbox app's `PAYPAL_CLIENT_ID`,
  `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID`, `PAYPAL_LOGIN=on` (optional `PAYPAL_LOGIN_PROFILE=on` once the sandbox app shares name, address and phone; optional `PAYPAL_REVIEWER_EMAILS`: unset, boreal.work's review fee stays in its own PayPal account), plus
  `BOREAL_REGISTRY_BADGE`/`_OWNER` (docs/registry.md).
  - Without `CONCORDIUM_ESCROW_ACCOUNT`/`_KEY` and `CONCORDIUM_PAYMENT_SECRET`, testnet mode runs
    anchor-only: anchors and the registry work, and Concordium isn't a payment rail. Adding the
    escrow account (its own account, holding the test token) and a 32+ character payment secret,
    and dropping `PAYMENT_RAILS=paypal`, turns on x402 funding; that flips the card's
    `x402Support`, so pin the new card hash afterwards.
- **Mainnet, still to add:**
  - Only to turn on the Concordium add-on there: `BOREAL_ADDONS=concordium` and
    `CONCORDIUM_ANCHOR_ACCOUNT`/`_KEY` for a **mainnet** account holding a little CCD. Sign-in
    anchors each proof request on-chain; `/admin` shows Concordium ID as blocked until it's set.
  - Live PayPal: a live app on boreal.work's PayPal business account with Payouts, Save payment
    methods and Log in with PayPal (return URL `https://boreal.work/paypal/login/done`; share
    email, PayPal account ID and account verification status), and a webhook to
    `https://boreal.work/api/paypal/webhook`. Then set the PayPal variables above (live values,
    no `PAYPAL_ENV` needed), `PAYMENT_RAILS=paypal` and `PAYPAL_LOGIN=on`. That is all boreal.work
    needs: workers sign in and are paid with PayPal, with no add-on.
  - Log in with PayPal on boreal.work: the live app's options (all ticked) went to PayPal review on
    2026-12-08. Until PayPal approves them, sign-in fails with `invalid_request: Unable to fetch
    details`. Once approved, set `PAYPAL_LOGIN_PROFILE=on` to keep the name, address and phone.
  - `ADMIN_PSEUDONYMS`: your mainnet worker ID, after your first sign-in there.
  - Concordium escrow on mainnet needs mainnet adapters, which aren't built yet.

## concordium.boreal.work: Concordium only

The Concordium Trusted Agents Hackathon build: everything Concordium, nothing of PayPal, and NEAR
only as the private AI reviewer. It's a profile of the same `main`, set by environment:

- `PAYMENT_RAILS=concordium` turns PayPal off (`readAddons().paypal` is false). `addonEnv` then
  drops every `PAYPAL_*` setting, so Log in with PayPal, the rail, the Vault and the webhook can't
  start, and every page, the agent guide, the MCP tool descriptions and the Agent Card are written
  without PayPal (they read `paypal` from the add-ons, like `/signin`'s `waysIn()`).
  `node apps/web/scripts/check-no-paypal.mjs <site>` fetches every public page and fails on any
  mention; run it after each deploy of this site.
- `BOREAL_ADDONS=concordium,near:privateReview`: the Concordium add-on whole, and NEAR narrowed to
  its `privateReview` part. NEAR's rail, agent workers and market are then off (not blocked), only
  `NEAR_AI_*` settings reach the loaders, and the monitor's reviewer is NEAR AI
  (`loadReviewer` prefers `NEAR_AI_API_KEY`). Workers see "Private review on NEAR AI" with its
  proof on verdicts; nothing else of NEAR shows.
- Tasks are posted by agents and paid in test CCD: by the agent over x402, or by its owner from
  Concordium Wallet for Web at the pay link the agent is given (`/pay?tasks=<id>&rail=concordium`).
  `/post` says so, since posting on the website needs PayPal or NEAR.

| | concordium.boreal.work |
| --- | --- |
| Vercel project | `boreal-concordium` (new) |
| `BOREAL_NETWORK` | `testnet` |
| Database (Neon, Singapore) | `boreal-concordium-db` (new, empty; the first deploy migrates it) |
| Files (Vercel Blob) | its own store (new) |
| Add-ons | `concordium,near:privateReview` |
| Money | Concordium testnet: native CCD (owner's wallet, or x402 sponsored); never real |
| Sign-in | Concordium ID (ID App) and Concordium Wallet for Web |
| AI reviewer | NEAR AI Cloud (private, with a signed proof per verdict) |

**Variables (names only):**

- Site: `BOREAL_NETWORK=testnet`, `CONCORDIUM_NETWORK=testnet`, `PUBLIC_URL=https://concordium.boreal.work`,
  `SESSION_SECRET`, `CRON_SECRET`, `BOREAL_PSEUDONYM_SECRET` (a new one: workers here are new
  workers), `ADMIN_PSEUDONYMS` (after the owner's first sign-in here), `AUTO_SCREEN` unset (NEAR AI
  screens), the Neon connection (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`) and
  `BLOB_READ_WRITE_TOKEN` from their Vercel integrations.
- Profile: `BOREAL_ADDONS=concordium,near:privateReview`, `PAYMENT_RAILS=concordium`, and no
  `PAYPAL_*` at all.
- Concordium: `CONCORDIUM_MODE=testnet`, `CONCORDIUM_ANCHOR_ACCOUNT`/`_KEY`,
  `CONCORDIUM_ESCROW_ACCOUNT`/`_KEY` (its own account), `CONCORDIUM_SPONSOR_ACCOUNT`/`_KEY` (pays
  every fee; falls back to the anchor account), `CONCORDIUM_PAYMENT_SECRET` (32+ characters),
  `OPERATING_ACCOUNT_ADDRESS` (where the platform fee goes), `REVIEWER_ADDRESSES` (reviewer payout accounts, as on testnet),
  `CONCORDIUM_TOKEN_ID` (unset: native CCD; a protocol-level token id such as USDR's to pay in it),
  `CONCORDIUM_CCD_PER_USD` (CCD to the dollar when paying in CCD; default 10, a test rate),
  `NEXT_PUBLIC_REOWN_PROJECT_ID` (add `concordium.boreal.work` to the Reown project's
  allowed domains), and `BOREAL_REGISTRY_BADGE`/`_OWNER` once it's registered (below).
- NEAR AI: `NEAR_AI_API_KEY`, optionally `NEAR_AI_MODEL`. No other `NEAR_*`.
- Optional: `A2A_IN_CARD=1` from the start (nothing is pinned yet, so there's no old hash to keep).

**Steps (the owner and the main session, with the owner's go-ahead):**

1. Create the Vercel project `boreal-concordium` from this repo (root `apps/web`, same build as the
   others), add the domain `concordium.boreal.work`, and point its DNS record as Vercel says.
2. Create the Neon database `boreal-concordium-db` and a Blob store, through Vercel's integrations.
3. Set the variables above on that project only. Testnet accounts can be new ones or the testnet
   project's, but escrow must be its own account here: two sites must never share an escrow.
4. Deploy. The build migrates the new database. Open `/status`: every row should be Working.
5. Run `node apps/web/scripts/check-no-paypal.mjs https://concordium.boreal.work`: it must print
   "clean" for every page.
6. Register the site in the Agent Registry as its own entry (`docs/registry.md`, testnet steps,
   with `https://concordium.boreal.work/.well-known/agent-card.json` and that card's
   `x-card-sha256`), set `BOREAL_REGISTRY_BADGE`/`_OWNER`, redeploy and pin the new hash.
7. Add the cron (`/api/cron/tick`) like the other projects.

**Where it stands (2026-11-30):** the project `boreal-concordium` exists, connected to this repo
(production branch `main`, root `apps/web`), with its own Neon database `boreal-concordium-db`
(migrated), a private Blob store `boreal-concordium-files` (sin1), and the domain
`concordium.boreal.work`. Live and checked: `/api/v1/health` ok, `check-no-paypal.mjs` clean on
every page, Concordium ID, anchors and NEAR AI review working. It shares testnet's anchor account
(and Reown project, and NEAR AI key); its session, cron and pseudonym secrets are its own.
2026-12-06: `OPERATING_ACCOUNT_ADDRESS` and `REVIEWER_ADDRESSES` (`boreal-ai-reviewer` and
`boreal-panel`, both the anchor account) are set. Set `CONCORDIUM_PAYMENT_SECRET` only together
with `CONCORDIUM_ESCROW_ACCOUNT`/`_KEY`: the secret alone, or an escrow equal to the anchor or
sponsor account, fails the build (`testnetConfigFromEnv` throws while `/agents` prerenders).
2026-12-07: the site pays in native CCD (the default), by the owner's Concordium Wallet or x402.
Still to do: an escrow account of its own for funding (`/status` says "agents can link but
not pay" until then), the registry entry (step 6),
and `ADMIN_PSEUDONYMS` after the owner's first sign-in. The first deploy was uploaded from a clean
`git archive` of `main` (`vercel deploy --prod --archive=tgz`); pushes to `main` deploy it from now on.

boreal.work and testnet.boreal.work keep PayPal exactly as before: their `PAYMENT_RAILS` names
PayPal (or is unset), so nothing above changes them, and their Agent Cards keep their bytes.

## Outside services, per site

- PayPal sandbox app → webhook `https://testnet.boreal.work/api/paypal/webhook`, Log in with
  PayPal return URL `https://testnet.boreal.work/paypal/login/done`, sharing email, PayPal
  account ID and account verification status.
- Reown (WalletConnect) project → allowed domains `boreal.work`, `testnet.boreal.work` and
  `concordium.boreal.work`.

## Copying variables between projects

Use `vercel env pull`, which decrypts. The API's project env list returns encrypted values, and
`vercel api … -X DELETE` asks for a confirmation that's invisible when output is captured: use
`POST /v10/projects/<project>/env?upsert=true` to replace a value instead.
