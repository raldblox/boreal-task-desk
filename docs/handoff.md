# Handoff: UI, copy and design notes

Notes from the model doing deep technical work, for a cheaper model to carry out (see "Who does what" in `CLAUDE.md`). Each note is small enough to do in one sitting and checkable in the browser.

**How to write a note:** where (file and component, or page and URL), what's wrong or missing, what done looks like, and anything that must not change (behaviour, rules from `CLAUDE.md`). Keep the brand rules: always write "boreal.work"; illustrations are hand-built SVG, never generated images.

**Who carries them out:** Opus 5.5, or a smaller capable model such as Sonnet 5.5. Start a session on that model and send "Read docs/handoff.md and do the open notes." Fable 5.2 writes notes here and doesn't carry them out.

**How to finish one:** do it, check it in the browser (desktop and phone), then move it to Done with the commit hash.

## Open

### 23. Launch (Dec 20) pages: check them on a phone and polish

- **Where:** `/welcome` (`apps/web/src/app/welcome/page.tsx`), `/tasks/examples` and `ExampleTaskCard` (`apps/web/src/components/example-task-card.tsx`), `/guide/paypal-verification`, `/check` (`apps/web/src/app/check/`), the report `/check/report/[id]`, the post form (`apps/web/src/app/post/post-form.tsx`), the capture form (`SubmitForm` in `apps/web/src/components/worker-forms.tsx`), `TaskTimeline`, `StickyActionBar`, and the skeletons in `apps/web/src/components/skeletons.tsx`.
- **What's wrong:** all were built on 2026-12-20 and checked only by typecheck and unit tests, not in a browser. The video recorder (MediaRecorder) and the EXIF read need a real phone (iPhone Safari and Android Chrome).
- **Done looks like:** each page checked at 360 px and on desktop; the capture flow done end to end on testnet with a real phone (location, distance chip, 4 photos, a 15 s video, a failed upload resent); copy read against the plan's copy drafts.
- **Must not change:** the price split comes only from `quoteFees`; nothing typed into the post or check form is sent to a map service (`lib/place.ts`); never "You keep 100%": the worker gets 80% of the price.

### 24. Times in the viewer's time zone: the rest

- **Where:** `<When date>` (`apps/web/src/components/when.tsx`) replaced `{when(…)}` on most pages. Left: `when()` inside template strings (now UTC), `apps/web/src/app/me/page.tsx` ("member since", still Manila; left alone because of uncommitted edits on main), `me/team-tab.tsx`, `teams/[id]/page.tsx`, `teams/[id]/tasks/[taskId]/page.tsx`, and the admin analytics and money console (operator views, still Manila days).
- **Done looks like:** no page a worker or buyer sees names Manila or PHT.

### 25. The post form: map pin and address search

- **Where:** step 2 of `apps/web/src/app/post/post-form.tsx` and `apps/web/src/app/check/check-form.tsx`.
- **What's wrong:** the plan asks for address search and a map pin; today it's "Use where I am now" plus a pasted map link, because `lib/place.ts` promises nothing typed leaves the site. A map needs a decision: a tile provider (OpenStreetMap tiles show only the pin's area) and whether address search may send the typed address to a geocoder.
- **Done looks like:** the owner's decision written here, then a pin you can drag on a small map.

### 13. The copy pass: words, facts, terms and privacy

- **Status:** pages 1-8 done (see the brief's Progress). Open: the owner's seven legal answers, and the pages the brief didn't cover.

- **Where:** [`docs/copy-brief.md`](copy-brief.md). It is its own brief because it covers every page: start a session and send "Read docs/copy-brief.md and do it."
- **What's wrong:** the same thing has two or three names across pages; the terms, privacy policy and FAQ say a few things the code doesn't do (when pay arrives, one dispute per task, "accounts are never merged", "approve it once"); and nothing yet tells an owner what saving a PayPal account lets an agent do.
- **Done looks like:** its Progress list ticked, with the owner's seven legal answers written in once they exist.

### 14. ZKPassport on /signin and My account: the working minimum, to be designed

**Dropped (2026-12-13):** ZKPassport was removed from boreal.work, so there is nothing to design here.

- **Where:** `apps/web/src/components/zkpassport-sign-in.tsx` (`ZkPassportSignIn`), `PassportSignIn` in `apps/web/src/app/signin/page.tsx`, and the "Passport (ZKPassport)" row in `Identity` in `apps/web/src/app/me/page.tsx`.
- **What's wrong:** it works but is plain. The QR code is a bare image in a box; the steps are a text list; the progress is only the button's label (waiting for the app, approve and scan, phone building the proof, checking); there's no ZKPassport mark; and on a phone the "Open in the ZKPassport app" link should be the main action, with the QR code secondary. `/signin` now has PayPal plus two collapsed `<details>` blocks (ZKPassport, Concordium ID) and reads as a list of alternatives rather than a choice.
- **Done looks like:** `/signin` shows the three ways to verify as a clear choice, with what each needs and costs (ZKPassport: free; an NFC passport or ID card, not PhilSys; a phone with NFC that passes the app's device check; about 400 MB; a selfie for the face check). The ZKPassport flow shows a step indicator matching the states above, a phone-first layout, and a retry that starts a fresh request. A ZKPassport-verified worker sees a "Verified with passport" state on My account, with their nationality as an attribute badge (`attributeLabel` in `apps/web/src/lib/format.ts` has no label for `nationality` yet).
- **Must not change:** the request is built only by `passportQuery()`; the proofs go to `/api/worker/passport/finish` and nowhere else; no ZKPassport logo is redrawn (use their published mark or none). Always write "boreal.work".

### 15. The night scene's land: redraw it to match the new sky

- **Where:** `apps/web/src/components/boreal-backdrop.tsx` (the shapes) and `apps/web/src/components/night-land.tsx` (the stars and four depths of land, far to near, and their colours). It is the background at the top of every page; the home hero adds the aurora over it.
- **What's wrong:** the sky was rebuilt (branch `hero-aurora-physics`): darker overhead, emerald curtains with a glow, a lake that mirrors the sky about the far waterline, stars mirrored in the water, meteors. The stars are part of the illustration now (`starField` in `night-stars.ts`), and the scroll parallax has four depths (stars; everything across the lake; near shore; foreground), so nothing slides over the water. The land was left as it was and now reads flatter than the sky above it. The far mountains and ridge are one grey-teal tone each and sit lighter than the sky behind them at the top of their slopes; the ridge and far-shore spruce are tiny, even combs; the near shore is an empty pale band; nothing in the land catches the aurora except a uniform mint wash on the snow (`--aurora-light`). The lake is a thin band, and the mountains' mirror images fill most of it, so the aurora shows in the water only along its near edge on wide screens: a bigger lake (a lower near shore, or lower mountains) would let it reflect properly.
- **Done looks like:** a land that feels as deep and detailed as the sky, still hand-built SVG in flat fills, a few tones each (`brand.md`, Illustration). Ideas, not orders: more ranges of mountains stepping back into haze, each closer to the sky's colour; snow lit on the faces turned to the aurora and shadowed on the others; mist lying on the lake at the far shore; uneven forest edges with clearings and a few tall trees breaking the line; something human and small on the near shore (a cabin with one warm window, a jetty, a pulled-up boat) as the scene's only warm note; rocks or ice at the water's edge. Check the hero and one other page on desktop and phone, at a bright moment and a quiet one (in the console, on any page but home: `sessionStorage.setItem("boreal-sky-time-v2", "2236")` for a breakup, `"150"` for a quiet arc, then open `/`).
- **Must not change:** `W`, `H`, `Y_WATER` and `Y_LAKE_BOTTOM` in `boreal-backdrop.tsx` place the lake the shader draws, so whatever covers the water must leave that band open, and anything standing beyond the lake needs its own mirrored copy about `Y_WATER`, as the mountains, the ridge and the far shore have (the shader mirrors only the sky). Shapes stay seeded (server and client must draw the same). `forest()` is also used by `closing-band.tsx`. Keep the path data light: the land is sent in the HTML of every page. Keep everything across the lake in the one depth it shares with the aurora's canvas (`NightLand`'s second layer), or the waterline and its mirror images part as the page scrolls. Nothing in `aurora-sky.tsx`, `aurora-activity.ts` or `night-stars.ts` needs to change.

### 16. Accountability record, /verify and /trust: the working minimum, to be designed

- **Status:** `/trust` and `/verify` are in the footer now (the agents restructure). The rest is open.

- **Where:** `apps/web/src/app/tasks/[id]/record/page.tsx` (the record), `apps/web/src/app/verify/page.tsx` and `verify-form.tsx` (`VerifyForm`), `apps/web/src/app/trust/page.tsx`, and the badge lines on `apps/web/src/app/tasks/[id]/page.tsx` and `components/task-card.tsx`.
- **What's wrong:** they work but are plain. The record is a stack of label/value panels with long monospace hashes that wrap badly on a phone; the trail is a flat list; payments don't group by direction (into escrow, out to people). `/verify` shows its checks as a bare list, with no sense of the order they run in (record, chain, seal, anchor on Concordium). `/trust` is figures and two paragraphs; nothing explains the chain from a task to an on-chain anchor. Neither `/trust` nor `/verify` is linked from the header or footer yet.
- **Done looks like:** the record reads as a timeline (asked, funded, screened, claimed, submitted, judged, paid, sealed) with hashes shortened and copyable; the verifier shows its four checks as steps that tick in order, with the CCDExplorer link prominent; `/trust` has one hand-built SVG showing task → hash chain → seal → Concordium anchor; `/trust` and `/verify` are in the footer. The task card's "Verified by Concordium" chip and the task page's registry link match the brand's badge style.
- **Must not change:** the record's JSON and hash (`packages/desk/src/accountability.ts`): changing a field there changes every unsealed record's hash. The wording "evidence after the fact, not a guardrail" stays. No personal data on these pages. Always write "boreal.work".

### 17. An owner's lapsed badge, and the LEI field, on My account

- **Where:** `apps/web/src/app/me/page.tsx`, the agent card's lapse alert ("…badge stopped checking out") and the "Posting for a company? Add its LEI" `<details>` above the agents.
- **What's wrong:** the lapse alert is a red box with two small forms; it doesn't say what to fix in the Agent Registry (revoked, moved, card hash), or link there. The LEI block is a collapsed details element with an input.
- **Done looks like:** the alert names the cause in plain words and links to `https://agent-registry.concordium.com` and the badge check; the two actions are a clear primary (check again) and secondary (remove the badge). The LEI shows the company's legal name once saved (GLEIF returns it; today only the confirmation message shows it, and only the LEI is stored).
- **Must not change:** the actions (`recheckAgentBadge`, `removeAgentBadge`, `setOwnerLei` in `app/owner/actions.ts`) and their confirmations.

### 18. Teams: the board, the team task page, the Team tab and the join page

- **Where:** `apps/web/src/app/teams/[id]/page.tsx` (board, people, projects, the post form), `apps/web/src/app/teams/[id]/tasks/[taskId]/page.tsx` (task, comments, assign, history), `apps/web/src/app/me/team-tab.tsx` (My account → Team), `apps/web/src/app/join/[token]/page.tsx`, `apps/web/src/components/team-forms.tsx`, and the "Your own team" section on `apps/web/src/app/business/page.tsx`.
- **What's wrong:** it's the working minimum. The board is four plain column boxes with link cards; the people table is wide and scrolls sideways on phones; the post form is a long grid of selects with no preview of the total; the history list prints one line per trail event; the join page is a bare panel; the "Your own team" section on /business has no illustration and reuses the six-box grid.
- **Done looks like:** a board that reads at a glance on a phone (columns as a horizontal swipe or a filter, money the largest figure on each card, an "assigned to you" highlight), the people table as cards on phones, the post form showing the total with the fee as /post does (`quoteFees`), the history grouped by stage with the hash on hover, a join page that says who invited you and what the team does, and a hand-built SVG for the /business section (a small crew under the night sky, faces abstract). Copy stays concrete and never AI-only.
- **Must not change:** the actions in `apps/web/src/app/teams/actions.ts` and what they send to the desk, that only owners and managers see the post form, invites and reassign controls, and that a task's history comes from its trail.

### 20. Worker profiles and hire again: the design pass

- **Where:** `apps/web/src/app/workers/[handle]/page.tsx` (the public profile), `apps/web/src/components/hire-again.tsx` (`HireAgain`), `apps/web/src/app/hire/offer/page.tsx`, `apps/web/src/app/me/hire-section.tsx` (`HireWaiting`, `ProfileSettings`), the "Offered to you" box on `apps/web/src/app/tasks/[id]/page.tsx` and the "Offered to one person" box on `apps/web/src/app/me/posted/[id]/page.tsx`.
- **What's wrong:** note 19's visible gaps are fixed (the offer form has no independent-check option, the poster's page says the task was offered to one person and shows the 48-hour answer deadline, both sides see that deadline). What's left is design: the profile is four figures, three small facts and a list, with nothing that says every number is backed by a record; the handle reads cold; the offer page's title doesn't say who it's for; there's no list of invitations a poster sent (or a way to withdraw one); the profile and invitation switches are two buttons that flip; the invitation card's "After your task: …" line is cut at 90 characters mid-word. On the poster's page, the "Paid and open to workers until …" line above the new box doesn't fit an offered task.
- **Done looks like:** a profile that reads like a trustworthy record (figures, then the tasks as a timeline with each record's sealed state), a short "how to read this" line, the hire box as a clear pair of actions; an "Offered to: the worker from <task>" line on the offer page; the poster's waiting states merged into one clear block for offered tasks; the switches as proper toggles with their current state; a hand-built SVG for the empty profile. Check desktop and phone.
- **Must not change:** the profile shows only what `publicProfile()` returns (no name, email, PayPal profile, person code, team or offered task, no coordinates or street); it 404s unless the worker turned it on; offering goes through `offerTask` and the normal pay step; declining goes through `declineOffer`; the answer window comes from `tasks.offer_answer_by`. Always write "boreal.work", and never make hiring sound AI-only: a poster is a person, a business or their agent.

## Done

- 1. Tell the worker who is reviewing, and by when (RS-11): 8dd3302
- 2. Tell the poster their review time (RS-11): 8dd3302
- 3. Money → Pending and failed: the "Send again" action (RS-12): 8dd3302
- 4. Overview: escrow against the ledger now has three states (RS-9): 8dd3302
- 5. Say the two new limits where people read the rules (blocked on the owner): d551dab
- 6. A way to reach boreal.work (blocked on the owner): d551dab
- 9. The admin passkey page: 68adef7
- 10. A button for workers to connect an EVM wallet (only once the EVM add-on is switched on): 0651abb (the button, the guided setup on a task, a chain-neutral badge; the My account card is still open below)
- 11. Admin → Controls: the rail switches: b2e7f63
- 7. My account → Agents: the owner's controls (RS-1, RS-2): 238253f
- 8. The page where an owner approves a payment (RS-1): 238253f
- 12. Say when pay really arrives (RS-16): 311b080
- 10b. My account → Integrations: an EVM payout card (only once the EVM add-on is on): ffced22
- 19. Worker profiles and hire again: the offer form without the independent check, "Offered to one person" and the answer deadline on both sides: 40b5ae5
