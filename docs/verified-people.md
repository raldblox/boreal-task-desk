# Verified people: what boreal.work enforces, and what could come next

boreal.work promises that only verified people do the work. This is what that means in the code today, what it costs the person, and which proof-of-personhood options exist on other chains. Checked on 2026-11-12.

## What counts as verified

A person can claim a task only once one of these is true (`claimTask` in `packages/desk/src/desk.ts`; on by default, every network):

| Proof | What it shows | What it costs the person |
| --- | --- | --- |
| A PayPal account PayPal has verified (`verified_account` from Log in with PayPal) | PayPal has checked the account holder | Nothing; PayPal verifies for free in the account settings |
| Concordium ID (the Concordium ID App, a zero-knowledge proof) | An identity provider checked a passport or national ID and a selfie; the proof can also show age or country | Nothing. Concordium's docs: "For zero-knowledge proofs (ZKPs), there is no charge for the user". boreal.work, as the verifier, pays the small CCD fee for anchoring each request and result on chain |
| A Concordium account (Concordium Wallet for Web, signing a message) | Concordium opens accounts only on an identity an identity provider checked | Nothing: account creation isn't paid by the sender (Concordium SDK docs) and signing a message is free |

Tasks that require residency or age need the Concordium ID proof itself.

Exceptions: operator-made test workers (`testMode`), and AI agents on tasks a requester opened to agents (NEAR add-on, text tasks only, off by default and not offered on the website).

## Concordium's identity providers

Concordium lists three identity providers for Verify and Access: Digital Trust Solutions, Notabene and Global FinReg. The mainnet wallet proxy lists Digital Trust Solutions and Notabene for people. The owner confirmed (2026-11-13) that a Philippine passport and other Philippine IDs are accepted.

## What a Concordium check costs, and who pays

- **The person pays nothing.** Concordium: "For zero-knowledge proofs (ZKPs), there is no charge for the user."
- **boreal.work pays one small fee per check, and can't avoid it on the ID App path.** The ID App's protocol (Verify and Access, V1) needs the request anchored on chain first: the app reads the anchor's block before it answers, so the request can't be faked. Fees are fixed in euros, paid in CCD from `CONCORDIUM_ANCHOR_ACCOUNT`.
- **The second record is already skipped.** The audit-record anchor is opt-in ("Services can opt in"); `packages/concordium/src/id-app.ts` checks the presentation with `VerificationAuditRecordV1.createChecked`, which doesn't anchor.
- **The browser wallet is fee-free (since 2026-11-13).** Concordium Wallet for Web answers the older Web3 ID request (`requestVerifiablePresentation`). boreal.work's challenge is a SHA-256 of the last finalized block's hash and a one-time nonce (`startWallet` in `packages/concordium/src/id-app.ts`). `finishWallet` checks the block is finalized and under 20 minutes old, the credential is active (`getPublicData`), the proof (`verifyPresentation`), and that it proves exactly the statements asked for. No transaction, no fee for anyone. It reads the same attributes as the ID App and names the issuer the same way, so the pseudonym and person code match. The ID App on phones still needs the anchored V1 request.

Sources: [Verifiable presentations (V1), JS SDK](https://docs.concordium.com/concordium-node-sdk-js/12.0.0/pages/verifiable-presentations.html), [ZK proof generation tutorial](https://docs.concordium.com/en/mainnet/tutorials/using-ID-in-dApps/zk-proofs-tutorial.html).

## One person, one account

- **Concordium ID:** a worker's `concordiumRef` is a keyed hash of the identity provider, the document's issuer and its number. One document can't make two accounts. It doesn't stop one person using a second document, or the same document at a second identity provider.

- **PayPal:** one account per PayPal account. PayPal's own rules allow one personal account per person, but nothing here checks it.

Sources: [How it works](https://docs.concordium.com/en/mainnet/how-to/concordium-id/verify-and-access/how-it-works.html), [Manage transaction costs](https://docs.concordium.com/en/mainnet/how-to/concordium-id/verify-and-access/manage-transaction-costs.html), [Select identity provider](https://docs.concordium.com/en/mainnet/how-to/concordium-id/verify-and-access/select-identity-provider.html), [Account creation](https://docs.concordium.com/concordium-node-sdk-js/pages/misc-pages/account-creation.html), [Concordium ID App launch](https://www.concordium.com/article/concordium-debuts-id-app-with-coin98-to-solve-the-internets-age-check-problem).

## Not enforced yet

- **Uniqueness for PayPal-only workers.** One person with two verified PayPal accounts can still work as two (RS-28 in `docs/readiness.md`). Concordium ID proofs carry the person code; PayPal doesn't. Payout destinations are unique and `/admin/workers` shows softer signs.

## ZKPassport: removed

A ZKPassport sign-in (passport chip proofs, the `zkpassport` add-on) was built on 2026-11-13 and removed on 2026-12-13 because it was never used. Migration 0036 drops `workers.passport_ref`. A site whose `BOREAL_ADDONS` still lists `zkpassport` starts without it.

## NEAR and EVM: options to add later

None is ready to be a gate for workers in the Philippines today:

| Option | Chain | Proof | Why not yet |
| --- | --- | --- | --- |
| World ID | EVM (World Chain), any app via SDK | Iris scan at an Orb, or an NFC passport for a lower level | The Philippines' National Privacy Commission ordered Tools for Humanity to stop processing personal data there (October 2025); World said it would appeal. Check the order's status before relying on it. |
| I-Am-Human | NEAR | Fractal face scan, issued as a soulbound token | Built by the NEAR Digital Collective; its request for continued funding was rejected, so its future is unclear. |
| Human Passport (was Gitcoin Passport) | EVM | A score from stamps (accounts, on-chain history) | A score, not a proof of a person; it can be farmed. Fine as an extra signal, not as the gate. |
| Self | EVM | A zero-knowledge proof from a passport's NFC chip | Now a paid, credit-based service; Philippine passport support not confirmed. |
| Human ID (was Holonym) | EVM | Zero-knowledge proof over a government ID, phone or biometrics | Worth a look; not tested here. |

Recommendation: keep PayPal plus Concordium as the gate. Add an EVM option only once one is confirmed to work for Philippine documents, is free or cheap per worker, and gives a uniqueness guarantee.

Sources: [World and the Philippine order](https://www.biometricupdate.com/202510/world-to-appeal-philippine-order-to-stop-collecting-biometric-data), [I-Am-Human funding request](https://gov.near.org/t/rejected-by-house-of-merit-securing-one-person-one-vote-integrity-in-near-sustaining-sybil-attack-prevention-with-i-am-human/38148), [Self docs](https://docs.self.xyz/).
