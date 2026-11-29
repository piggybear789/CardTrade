# Product

**NoDitto** (`NoDitto.app`) is the member-facing product. **CardTrade** is the repo, Flutter package, Postgres schema (`cardtrade`), and older domain comments — not the name members see.

NoDitto is a safety-first, peer-to-peer clearinghouse and marketplace for trading cards (TCGs and sports cards). Its differentiator is a trustless escrow engine built to run on Stripe. The product is deliberately cards-only for now — user-facing copy and category pickers expose only card games to concentrate liquidity — but the domain model, contracts, and DB taxonomy remain category-agnostic so adjacent collectibles (comics, coins, memorabilia) can open later without rework. Comics, stamps, coins and memorabilia rows are excluded from the public catalog (0104).

## Surfaces

| Surface | Path | Role |
|---|---|---|
| Web | Next.js App Router (`app/`) | Primary, complete MVP |
| Flutter | `flutter_app/` | Second client. Writes go through `app/api/mobile/**`. Partial parity — see Mobile. |
| Backend | Supabase (`cardtrade`) + Next server actions + Stripe + Ship24 + AWS SES | Working |

`GET /api/health` is uptime only. It does not check Stripe, Supabase or Ship24.

## Features and functionality

This section is the inventory of what is **built**. Transaction-model invariants live under [Transaction models](#transaction-models); do not re-derive a money or gate rule from this list.

### Auth

| Route | What |
|---|---|
| `/sign-up` | Email + password. Rate-limited. Stricter email validation than sign-in (the address becomes Connect `contact_email`). Provisions `profiles`. Duplicate → `DUPLICATE_ACCOUNT`. Email confirmation may be required. |
| `/sign-in` | Email/password. Distinct `EMAIL_NOT_CONFIRMED` vs `INVALID_CREDENTIALS`. `ACCOUNT_BANNED` for fraud-banned. |
| `/forgot-password` | Enumeration-safe reset email |
| `/reset-password`, `/auth/update-password` | Set new password |
| `/auth/callback` | OAuth PKCE complete + profile provision |
| `/auth/confirm` | Email confirmation |

Google OAuth is live (`signInWithGoogle`). Guests may browse the catalog. Signed-in members without `onboarding_completed_at` are sent to `/onboarding` from catalog and every protected route (`proxy.ts`). `/` stays open. Fraud-banned members land on `/account-suspended`.

Protected prefixes: `/profile`, `/listings/new`, `/listings/mine`, `/listings/[id]/edit`, `/trades`, `/messages`, `/notifications`, `/purchases`, `/sales`, `/offers`, `/saved`, `/account`, `/onboarding`, `/trusted-sellers/apply`, `/admin`.

`/deals` (the composer) and `/t/[token]` (an invite) are open to guests and finish a new account's onboarding themselves with two questions — display name and trading region — through `completeQuickOnboarding` (`finishesOwnOnboarding` in `lib/deals/paths.ts`). Sign-in returns a brand-new account straight to them instead of the wizard. The proxy still applies the fraud-ban redirect on `/deals`.

### Onboarding

Route: `/onboarding`. Required to transact, not to look. The footer links to the catalog on every step.

Wizard (`OnboardingWizard`):

1. **Welcome** — how cash sales and trades work
2. **Alias** — public display name and optional avatar
3. **Region** — trading region (only `tradingEnabled` regions; AU today)
4. **Intent** — buyer or seller
5. **Seller path** — Identity + Connect on `UnifiedOnboardingSurface`
6. **Buyer path** — optional saved-card setup, skippable

Return markers `?identity=complete` and `?payouts=complete`/`refresh` pick the seller step only. Status is re-read from Stripe, never trusted from the query string.

The unified surface hosts Stripe Identity and Connect embedded on one NoDitto page. Mock and non-Stripe providers fall back to a hosted or demo step. The two **gates** stay independent — unifying the UI does not merge Identity_Gate with payouts. See [Identity and payouts](#identity-and-payouts).

### Identity and payouts

Two sequential steps, gating different things:

| Gate | Predicate | Unlocks |
|---|---|---|
| **Identity_Gate** | `identity_check_status = 'VERIFIED'` (Stripe Identity document + selfie) | List, sell, enter trade escrow, be a disclosed seller |
| **Payout / Connect** | `merchant_status = APPROVED` **and** `merchant_settlements_enabled` (`canReceiveFunds`) | Receive money |

A verified member with no payout account is a normal, valid state. Cash buyers do **not** need Identity, except for one purchase priced over the unverified-buyer limit (5,000 in AUD/USD/CAD/EUR/GBP/CHF, about US$5,000 elsewhere; `domain/identity/buyerIdentityLimit.ts`), checked at Pay (`BUYER_IDENTITY_REQUIRED`, sale untouched). The room opens the ID check in place of Pay. Legal name is `identity_check_name`, falling back to `merchant_legal_entity_name` for members grandfathered before 0069. Full legal name is disclosed only to counterparties on a live contract.

Profile tabs (`/profile?tab=`): `profile` | `verification` | `payouts`. Connect onboarding lives under Verification. `/profile/payouts` is reporting.

### Catalog and listings

| Route | What |
|---|---|
| `/` | Catalog (region-scoped). There is no marketing landing page. |
| `/listings` | Permanent redirect to `/` (`next.config.ts`) |
| `/listings/[id]` | Public detail: buy, offer, trade, watch, message, report |
| `/listings/[id]/edit` | Owner edit |
| `/listings/new` | Create (Identity_Gate required) |
| `/listings/mine` | Owner inventory |
| `/saved` | Watchlist |
| `/sellers/[id]` | Public seller: listings, rating, reviews, socials, report |

**Listing kinds** (`items.listing_kind`, immutable after create):

- **SINGLE** — one object. Opening a cash sale reserves it. One live cash sale (`cash_sales_one_active_per_item`). May be offered.
- **SHOPFRONT** — member copy: **Multiple items** ("a listing with multiple items" in a sentence). Inventory. Never reserved, never `SOLD`. Closed via `closed_at`. `fmv_cents` is an indicative "from" price. Several concurrent cash sales and trades are allowed. **Cannot be offered. Cannot be the offering side of a trade.** Copy must always say **nothing is held**.

Create requires Identity_Gate and a seller identity disclosure. The seller types a **title** and a description; a blank title falls back to the description's leading sentence (`deriveItemTitle`), the same value contracts snapshot. Images: 1–10. Location is suburb-level.

**Category is the card game**, not a collectible type (0104): Pokémon, One Piece, Yu-Gi-Oh!, Magic: The Gathering, Riftbound, Disney Lorcana, Gundam, Flesh and Blood, Star Wars: Unlimited, Digimon, Dragon Ball Super, Weiss Schwarz, Cardfight!! Vanguard, Union Arena, Sports Cards, Other TCG (`lib/catalog/cardGames.ts`).

Conditions follow TCGplayer's scale, topped by Near Mint (there is no Mint grade): Graded, Unopened, Near Mint, Lightly Played, Moderately Played, Heavily Played, Damaged (`lib/catalog/conditions.ts`; enforced by `validateItemSubmission`, mirrored in `flutter_app/lib/core/constants.dart`).

Catalog filters: `q`, `category` (multi), `condition` (multi), `min`/`max` dollars, `sold=1`, `sort`, `page`, `region`. Sort: `newest` | `price-asc` | `price-desc` | `rating`. Browse region is a display scope. Contracts still run `checkRegionCompatibility`.

Watchlist: toggle, `items.watch_count`, `/saved`.

Hidden items exist for private-deal invites only (`createPrivateTradeItem`) and must never appear in the catalog.

### Offers

Route: `/offers`. Price negotiation on a **SINGLE** listing only. A shopfront offer is refused (`item-not-available`) — one amount against a whole binder says nothing about which cards, and the cash-sale request flow already asks for a written request and a price.

- Buyer must be authenticated; seller must have identity disclosure; buyer confirms the seller identity version.
- One live `PENDING` offer per buyer per item.
- Chain via `parent_offer_id`. Counter → `COUNTERED`.
- Statuses: `PENDING` | `ACCEPTED` | `DECLINED` | `COUNTERED` | `WITHDRAWN`.
- **Accept** (recipient only) opens a Cash_Sale at the offer price, then marks the offer `ACCEPTED`. If the sale fails, the offer stays `PENDING`. Other `PENDING` offers on that item are declined.
- Withdraw = offerer only. Decline = recipient only.

### Cash sales

Routes: `/sales`, `/sales/[id]`, `/purchases`.

**Cash_Sale statuses** (13, `domain/orchestrator/cashSaleOrchestrator.ts`):

`AGREEMENT` → `PAYMENT_PENDING` → `ESCROW_HELD` → (`IN_TRANSIT` \| `HANDOVER`) → `INSPECTION` → `COMPLETED`

Terminal: `CANCELLED` | `FAILED` | `REFUNDED`. Mid-flight returns: `RETURN_PENDING` | `RETURN_IN_TRANSIT` (not terminal). Also: `DISPUTED`.

Lifecycle:

1. Buyer opens agreement. SINGLE is reserved. Shopfront needs line items (`cash_sale_items`). Region + seller Identity_Gate + seller-identity confirmation snapshot. Buyer does not need Identity, but **does need a saved card**: Buy Now and accepting an offer both go through `initiateCashSale`, which refuses `BUYER_NO_PAYMENT_METHOD` without one, because reserving takes a SINGLE listing off the catalog and with nothing on file that cost the buyer nothing (reversing 0158's card-free Buy Now, product decision 2026-11-23). The card is a commitment, not the rail: the way to pay (card or a bank rail) is still chosen at Pay, which re-checks the card for a card payment. The Buy dialog says "Add a card to reserve" and its button is "Add a card to continue" until one is saved. When a SELLER accepts an offer from a buyer with no card, the offer stays PENDING, the seller is told, and the buyer is notified to add one (`buyer-needs-card`). Private deals are unchanged (below).
2. Negotiate price, line items, fulfilment (`DELIVERY` / `IN_PERSON`), shipping cost, meeting place/time.
3. **Payment is the commitment.** There is no mutual confirm-to-pay (0099). The seller sets handover details; the buyer pays. Card is collected into the platform balance. The buyer pays a **Service_Fee** on top: Stripe's card and payout costs passed through at cost on price plus postage, plus NoDitto's 2%, rounded to a whole percent (`domain/fees/processingFee.ts`). The seller receives price plus postage in full.
4. Fulfil:
   - `DELIVERY`: seller records shipment → `IN_TRANSIT` → carrier or buyer receipt → `INSPECTION`. The inspection clock starts when we LEARN of carrier-confirmed delivery (`now()`), never from the carrier's own timestamp (ESC-02, 0134). A number whose first physical scan predates payment is refused (`TRACKING_PREDATES_PAYMENT`); one already delivered when entered, or delivered before it shipped, is recorded but FLAGGED (`tracking_flagged_at`) and no clock starts until staff decide (`admin.resolveTrackingFlag`: START_CLOCK or REFUND_BUYER).
   - `IN_PERSON`: both confirm handover → `INSPECTION` with a **72-hour** window, the same as a trade (`IN_PERSON_INSPECTION_HOURS`, ESC-20, 0138; 24 hours until 0180). Confirming a handover is not acceptance; a buyer handed a fake at a meeting point needs a remedy afterwards.
5. Inspect — **7 days**. Auto-complete via pg_cron `auto_complete_due_cash_sales` (`:07` hourly). Warning emails from the Vercel job.
6. Payout — queued, drained by `/api/jobs/cash-sale-payouts` (`:47` hourly). Needs `canReceiveFunds`, else `SELLER_NOT_PAYABLE`. Release is also gated by the release policy (0138): `seller_payout_release_at` (holdback window) and `seller_payout_hold_reason` (`CHARGE_DISPUTE` on an opened card dispute, cleared when won). A deferred payout returns `PAYOUT_HELD` and is not a failure.
7. Cancel — only from `AGREEMENT` (pre-payment). Item returns to the catalog.

Fraud controls on the buy path (ESC-03, ESC-14): payment is buyer-present with 3-D Secure for new buyers and large amounts (an unfinished check is cancelled after 30 minutes, back to `AGREEMENT`, nothing charged); a new seller can hold at most a capped amount in open sales (`SELLER_EXPOSURE_LIMIT`, staff override on `/admin` → Payouts); two accounts sharing a card, payout account or verified person cannot deal with each other (`RELATED_ACCOUNTS`, never says why); a card lost to a fraud chargeback is blocked (`CARD_BLOCKED`); money-path actions are rate limited across instances. An early fraud warning before shipment refunds the sale (`REFUNDED`, neutral copy); after shipment it holds the payout. In person, a handover can be confirmed only from an hour before the meeting (`HANDOVER_TOO_EARLY`).
8. Dispute — from `ESCROW_HELD` | `IN_TRANSIT` | `HANDOVER` | `INSPECTION`. Withdrawal exists (0084).
9. Returns — see [Return-conditional refunds](#return-conditional-refunds).

`proposeCashSalePrice` refuses on a shopfront; the price **is** the sum of the lines.

Changing **what is bought or the cash** voids both acceptances. Changing **fulfilment only does not** (0101): meeting place, postage and handover method are coordination, not a new deal.

### Trades

Routes: `/trades`, `/trades/new`, `/trades/[id]`.

A Trade row is created on the first offer and lives in `NEGOTIATING` until `TERMS_AGREED`. Either party can counter. The same `terms_version` must be accepted by both. Saved card is a hard prerequisite for escrow.

Fulfilment: trades are `IN_PERSON` only (`TRADE_HANDOVER_METHODS`). Cash, declared value, or `counterpart_goods_description` void both acceptances. **Meeting edits are locked by state (ESC-04, `domain/fulfilment/handoverEdits.ts`, backed by the 0133 `trades_lock_handover` trigger):** while NEGOTIATING an edit clears the OTHER trader's acceptance (a refinement of 0101 for trades: the meeting place is where a robbery happens); in COLLATERAL_PENDING before the placement cutoff, with no live hold, it is a PROPOSAL the other trader must accept (`trade_handover_changes`); after that it is refused. A COLLATERAL_PENDING trade whose meeting passed without locking is ended by the one abandon operation (`abandonCollateralPendingTrade`: void holds, `COLLATERAL_ABANDONED`, filtered restore, refund fees, notify).

**A cash leg is paid before the holds and held by the platform** (ESC-05/06, `trade_cash_settlements`, 0139). After TERMS_AGREED the paying trader pays the cash buyer-present in the room by `pay_by` (`BOND_PLACEMENT_LEAD_HOURS` before the meeting); collateral is placed only once it is collected, and an unpaid leg at `pay_by` abandons the trade. Completion releases it to the receiver through the release policy; a cancelled or unwound trade refunds it; on fraud it goes to the wronged trader. A payment landing after the trade ended is refunded by trigger.

**Side values are frozen at TERMS_AGREED** (ESC-18, 0141: `trades.initiator_side_minor` / `counterpart_side_minor`), and collateral and the Trade_Fee are sized from them, never live FMV. A price edit on a card in a live trade is refused (`item-in-live-trade`); in NEGOTIATING it voids both acceptances. A binder side includes the cash leg, and both sides must be at least `MIN_TRADE_SIDE_VALUE_MINOR` (ESC-09). An offered card must be AVAILABLE, and starting collateral refuses when another contract already holds one of the cards (`short-reservation`, ESC-19). The Trade_Fee must settle before a trade locks (ESC-29). Arbitration ranks a disputed trade whose collateral lapses within two days at the top (ESC-21).

See [2-Way Trade Escrow](#2-way-trade-escrow) for collateral, inspection, shopfront trades, and the in-person vs delivery split.

### Private deals

A shareable invite (`deal_invites`, 0103) that opens a normal Cash_Sale or Trade. This is **not** the retired `deals` / `deal_holds` / `deal_payments` ledger (0055). Do not resurrect that ledger.

| Route | What |
|---|---|
| `/deals` | Deal composer: a focused editor outside the workspace shell, two screens (card, terms) beside a live preview of the invite card (from `lg`). `?link=<token>` is the host's own page for an open deal: the same editor, filled in, saved with Save changes, with the link (Copy, Share, QR) above the preview. Get link lands there and `/t/[token]` redirects the host there. `/deals/new` redirects here (`next.config.ts`) |
| `/t/[token]` | Public join. Signed-out preview + sign-in. Claim opens a Cash_Sale or a Trade |

Invite kinds:

- `CASH_SALE` + host `SELLER` — host puts up a **hidden** card and a price
- `CASH_SALE` + host `BUYER` — host states a wanted description and a price; the joiner puts up the card
- `TRADE` — host hidden card + wanted description + optional cash-to-even

TTL **14 days**. Host can revoke. Self-join refused. Region enforced on create and claim. **Identity is not asked for to create or join an invite, and a buyer needs no saved card to join.** Those checks sit where money or a hold moves: a private-deal Cash_Sale opens with no seller identity frozen (`openPrivateDealCashSale`), and its Pay step (`acceptCashSaleTerms`) requires the seller's disclosure (Stripe Identity plus the seller's one-tap agreement to their verified name being shown, `allowSellerNameDisclosure`; NOT payout setup, except for a sale charged on behalf of the seller, where Stripe needs the account live), takes the buyer's confirmation of the verified name and freezes it, and requires a card, collected in the room if missing. A swap's terms acceptance (`acceptTradeTerms`) requires Stripe Identity for **both** traders, and every swap surface says so plainly. A catalog listing cannot be attached (`privateItemProblem`). Pending invites are listed on `/sales`, `/purchases` and `/trades`.

The composer keeps a signed-out visitor's draft, photos included, in IndexedDB (`components/deals/dealDraftStore.ts`) and restores it on `/deals?resume=1` after sign-in.

### Messaging

Routes: `/messages`, `/messages/[id]`.

1:1 conversations, deduped by ordered `(participant_a, participant_b)` plus optional `item_id`. Body 1–4000 characters. Attachment-only messages are allowed (0102). Attachments (0100) use a signed upload; the path is verified against the caller prefix.

Contract rooms embed chat. Listing pages open or reuse a conversation via `getOrCreateConversation`. Mark-read is supported. Sending does **not** create a notification (0176): the inbox badge counts unread messages and the bell counts events, so one message is never counted twice.

### Notifications and email

Route: `/notifications`. Types: `OFFER` | `MESSAGE` | `TRADE` | `SALE` | `SYSTEM`. `MESSAGE` is legacy: nothing writes it since 0176, and messages are counted by the inbox alone. Header bell: `NotificationBell` / `NotificationCenter`.

Email via AWS SES (`lib/email/notify.ts`), fire-and-forget, threaded per contract: inspection deadline warning, return deadline warning, dispute raised, payout settled, new purchase request, trade offer received, item shipped.

### Reviews

After a `COMPLETED` cash sale or trade, either party may rate the counterparty 1–5 with an optional comment ≤ 1000 characters. Unique per `(reviewer, source_type, source_id)`. A trigger updates `profiles.rating` / `rating_count`. Shown on `/sellers/[id]`. Flutter can read reviews; it cannot leave them.

### Reports

Any authenticated member can report a listing or a user (`lib/actions/reports.ts`). Reports enter the admin queue. They never move money and never notify the target.

### Off-platform scam reports (0154)

Routes: `/report-scam` (form and the reporter's status list, linked from `/safety` and Help), `/report-scam/response/[id]` (matched member's response), `/admin?tab=scams` (staff). Spec: `.kiro/specs/scam-reports/`. Always on; there is no feature flag. The privacy policy and Terms describe it but have not been reviewed by counsel.

- An ID-verified member reports a scam that happened OUTSIDE NoDitto: story, month, payment method, optional amount, the scammer's payment details and handles, screenshots (private bucket `scam-report-evidence`), a declaration. 3 per 30 days.
- **Details are stored only as HMAC fingerprints** (`identifierHash`, `v1:scam:` namespace, keyed by `IDENTITY_FINGERPRINT_SECRET`) plus a masked hint. Never the value. The scammer's name is free text, staff-only, never matched.
- Reports sharing a fingerprint form a cluster. **Corroborated = at least 2 independent reporters**: related reporters (`areRelated`) count once, a handle-only link counts half.
- Members are matched on what NoDitto already holds: `contact_email` (as PayID and PayPal email), profile handles, and payout BSB + last 4 (`payoutBankHint`, **inert until the Stripe binding populates it**). Keys are refreshed after profile, social-link, payout-status and Trusted Seller saves, and backfilled hourly for `match_keys_refreshed_at is null`.
- **Nothing is automatic and nothing is public.** A match is a staff lead. The reporter is never told whether anything matched. Staff tell the member (generic notice, no reporter, detail or story) and give them 14 days. A fraud ban needs a corroborated cluster, a non-handle match, the member told and their window answered or closed, then a second admin (`canApprove`). Staff can also put a STAFF payout hold on the member.
- Retention: live reports never expire. Dismissed or withdrawn reports are deleted 90 days later by the `:17` job; a dismissed match is deleted at once; staff can delete any report.

### Trusted Sellers

Routes: `/trusted-sellers` (public, linked from NoDitto's Instagram), `/trusted-sellers/apply` (protected form and status), `/admin?tab=trusted` (queue).

A staff-reviewed mark on a seller (0152). A member applies with their Instagram username; staff investigate off-platform and approve, decline or revoke. Signing up from the public page carries `redirectTo=/trusted-sellers/apply`, and the wizard skips the buy/sell question (`presetIntent`).

- **Not the Identity_Gate and never a substitute for it.** Approval requires `identity_check_status = 'VERIFIED'` (checked in `decideTrustedSeller` and by the `trusted_seller_reviews_guard` trigger). Two facts, two badges: `IdentityBadge` and `TrustedSellerBadge`.
- `profiles.trusted_seller_at` is derived from `trusted_seller_reviews.status` by trigger and is never written directly. A fraud ban or account closure ends the review in the same transaction. Exposed as `public_profiles.is_trusted_seller`.
- **The application (0153)** is one free-text answer (`details`, 20–4,000 chars) plus up to 10 photos in the private `trusted-seller-photos` bucket under `<profile_id>/` (`lib/storage/trustedSellerPhotos.ts`; paths are checked against that prefix and the bucket before saving). No platform is assumed. Both are staff-only: no member grant, and the applicant's own edit form reads them via the service role. `instagram_handle` is legacy (0152 rows only).
- **What it unlocks:** the badge, and `TRUSTED_SELLER_EXPOSURE_MULTIPLIER` (5×) the new-seller open-sales limit (`exceedsNewSellerExposure`). A staff override still wins. Holdback, chargeback holds, collateral and buyer protection are unchanged; copy must not suggest otherwise or call it a guarantee.
- Staff notes, reviewer and reason have no member grant. A lost dispute does not revoke automatically: a refund award is not a fault finding, so that stays a staff decision.
- **Public directory** on `/trusted-sellers`, linked from the header (`PrimaryNav`, `lg`+) and the site menu. A row list (`lib/trustedSellers/directory.ts`, cached 5 min, tag dropped on every decision and fraud ban). The headline is the seller's primary public link (Instagram when present, else the first profile link) with its platform mark, opening in a new tab; under it the NoDitto display name, "ID verified" with the GIVEN name only, country and member-since month, then rating and live listings and a fanned strip of their newest listing photos. "View profile" is stretched over the row and opens their NoDitto profile (the vetting record). The page is framed as an independent vetting list: it does not steer buyers onto NoDitto, and the only standing caveat is that the badge is our judgement, not a guarantee. Location (trading country) is its own column. No rank numbers and no region filter: one general list, with client-side search (handle, name or country) and sort. The lede always says payments over Instagram DMs aren't protected. No surname, no review data.

### References (0155, 0161–0169)

Routes: `/references` (search), `/references/[handle]?on=<platform>` (one person, or a "which one?" chooser for a bare handle), `GET /api/references/graph` (the same graph as JSON, for walking the Trust Network), `/admin?tab=references` (claims, proofs, releasing a handle).

- An ID-verified member records a deal done anywhere (Instagram, Facebook, Discord, eBay, Whatnot, other) as **Good, So-so or Bad** (`member_references.sentiment`: POSITIVE / NEUTRAL / NEGATIVE). There are **no stars** (0169 dropped `rating`): most references are comments like "did a deal with him, legit", and neither a person nor the importer can tell a 4 from a 5 in that. The composer preselects nothing; the validator refuses a missing sentiment rather than defaulting to Good. NoDitto reviews keep their 1–5 stars and are read into references through `sentimentForRating` (4–5 good, 3 so-so, 1–2 bad). Do not reintroduce a reference score or a star average. Every sentiment goes LIVE at once, tied to the author's verified ID. **Nothing is pre-checked**, so copy must never say negatives are reviewed; admins take one down from its card (`admin.removeReference`, reason recorded).
- **Counts are PEOPLE, one rule** (`tallyPeople` in `domain/references/reference.ts`, gathered by `lib/references/people.ts`): a person counts once per sentiment however many deals or posts, banned and closed members are not counted, and a NoDitto review counts at its rating's sentiment (a 1-star review is a bad experience, never a vouch). The page headline, planet sizes, search results and the landing list all read it. Do not count anywhere else.
- Deals: a repeat post counts another deal only for a month after `deals_through`, which an edit never lowers.
- A receipt (`proof_status = CHECKED`) goes back to PENDING when its platform, role or month is edited. Refused and withdrawn proofs are deleted from storage.
- Handles are claimed by DM to the bot (code keyed by `INSTAGRAM_DM_CODE_SECRET`), OAuth, or a staff-checked screenshot (ID-verified claimants only). A typed profile link is never ownership (0164 demoted the 0155 backfill). Staff release a wrongly claimed handle with `release_social_claim`: references left FOR it (`origin_claim_id`) go back to the handle.
- **A fraud ban or account closure releases the member's handles**, and the experiences left for them (all on closure; negative and so-so on a ban, which also removes the positives and everything they gave) move onto the handle they were written about, so a scammer's warning stays findable.
- The public given name shown on a verified member's references page follows the Trusted Seller directory's precedent; surname never.
- Pages for handles nobody has referenced are `noindex`.
- **Track record elsewhere (0170).** A handle with no reference post can show its eBay feedback beside its references (`TrackRecordCard`, `lib/references/trackRecord.ts`). It is labelled as eBay's tally and is **never a reference and never counted in the people tally**. A link exists only when a member signed in to the eBay account (the 0155 claim flow, read directly, no row) or an admin confirmed it in `/admin?tab=references` and wrote what they checked (`external_seller_links`, 0170). **A name match is a lead, never a link:** the finder (`findEbayLinkCandidates`) only suggests, and a scammer can copy a known seller's handle. eBay's numbers are read live through its Browse API (`lib/references/ebaySeller.ts`, `EBAY_APP_ID` / `EBAY_CERT_ID`), cached an hour and shown with the day read; **they are never stored**, and eBay is never scraped (its robots.txt forbids it). `filter=sellers:{…}` IGNORES unknown names and returns the whole marketplace, so only sellers whose username was asked for are trusted. A seller with no live listings cannot be read: that is "no live listings", never "no feedback". Another platform follows the same shape: add it to `EXTERNAL_PLATFORMS`, a reader beside `ebaySeller.ts`, and the table's CHECK.
- **Profile line (0171).** A handle's page can carry one short line under the header, "Based in Australia according to a flag in their public bio, this account is into Pokémon and TCG cards...", labelled "AI-written from public information". **A model phrases facts; code owns them.** Haiku (`claude-haiku-5-5`, `lib/references/bioModel.ts`) sees only structured facts (`domain/references/bio.ts`): the platform, whether the handle has bought, sold or traded, a country (a member's own region, or ONE flag that code read out of a public bio staff pasted) and the `#tags` in that bio. **Pasted text itself never reaches the model.** The reply must come in `<bio>` tags, finish on its own, and pass `bioProblem` (no digits, handles, tags, links, claims of trust or quality, no country the facts did not give), or it is thrown away. **It describes and never vouches:** reliability is for the references and counts to say. Nothing is generated without a country or an interest (`bioFactsAreEnough`). **A draft is not public:** staff write a DRAFT, read what the model was told, then publish (`reference_bios`, one DRAFT and one PUBLISHED per claim); only PUBLISHED is read by the page. **Thinking must stay off** (`thinking: { type: 'disabled' }`): this model thinks by default and bills it as output, which spent a whole 120-token cap and returned no text.

### Profile and account

`/profile`: avatar, display name, bio, social links, saved card. Verification tab: Identity + Connect + trading region. Payouts tab: owed / landed (`domain/payouts/*`). Custody reconciliation **excludes** trade collateral (uncaptured authorisations).

`/account-suspended` — permanent, fraud only. Confirmed objective fraud sets `fraud_banned_at`, removes listings from the catalog (0091), blocks sign-in, and copies Stripe Identity person keys (HMAC of the government ID, never the raw number) onto a blocklist. A later account that verifies as the same person is refused `VERIFIED` and banned. Cash buyers never verify, so a banned scammer can still browse and buy under a new email until they hit Identity.

### Admin

| Route | Who | What |
|---|---|---|
| `/admin/arbitration` | `is_staff` | Cases. Frozen money. Evidence, notes, assign, resolve. |
| `/admin/arbitration/[kind]/[ref]` | staff | Case view |
| `/admin` | `is_admin` | Operations: payouts stuck, reports, feedback, errors (0123: grouped failures and member error reports, mark resolved), reconciliation flags, custody |

`requireStaff()` (`is_support` OR `is_admin`) may arbitrate. `requireAdmin()` may moderate. Two capabilities, not a hierarchy.

Staff actions: hide/unhide item, clear avatar, report status, clear trade recon flag, retry cash-sale payout, resolve cash-sale return, resolve cash-sale dispute, resolve trade condition dispute, resolve trade fraud, custody position, drain payouts.

There is deliberately **no identity dossier** in the app, and nothing hands a member's identity to another member. **Police referral is manual (2026-11-28):** on a staff-confirmed fraud, staff send the offender's verified legal name (`identity_check_name`), the document and selfie from the Stripe Dashboard, and the contract evidence to police, in reply to a police report or request. Privacy Policy section 5 covers it ("to law enforcement where we reasonably believe it is needed to prevent or investigate fraud or harm"). Member copy may say "we give the scammer's verified identity and the evidence to the police"; never that a member receives it. There is no in-app pack: do not build one without asking.

### Marketing and policy

`/help`, `/terms`, `/privacy`. Both were redrafted on 2026-10-21 as full documents (Terms: 19 sections incl. the limited payment-collection agency, trade collateral capture authority, Stripe Connected Account Agreement, ACL carve-outs, liability cap; Privacy: APP + UK/EU GDPR structure, every provider the code calls, fraud fingerprints, automated refusals, retention, rights). They are still NOT counsel-reviewed: the operator entity, ABN, address, governing law, mailboxes, effective date and the `reviewedByCounsel` flag live in `lib/legal/operator.ts`. The public "Draft" notice is controlled separately by `showDraftNotice`, turned off for launch on 2026-10-21; `reviewedByCounsel` stays false until a lawyer actually reviews them. When a product rule changes (inspection windows, return flow, collateral, data collected, a new provider), update the matching section in the same change and bump `effectiveDate`. The Terms require members to be 18 or over, but sign-up does not ask (removed by product decision, 2026-10-21); accepting the Terms is the only confirmation. `/deals` is disallowed in `robots.ts`.

### Background jobs

**Vercel** (`vercel.json`):

| Path | Schedule | Does |
|---|---|---|
| `/api/jobs/cash-sale-payouts` | `:47` hourly | Drain queued seller payouts and refunds. Bearer `CRON_SECRET` / `JOBS_SECRET`. Fail-closed. |
| `/api/jobs/trade-inspections` | `:17` hourly | Auto-complete expired trade inspections (void holds); cash-sale inspection emails; retry failed trade fees; flag stale `COLLATERAL_PENDING` |

**pg_cron** (Supabase):

| Job | Minute | Does |
|---|---|---|
| `cardtrade_auto_complete_cash_sales` | `:07` | Complete lapsed 7-day cash-sale inspections |
| `cardtrade_warn_expiring_holds` | `:17` | Warn on trade hold expiry |
| `cardtrade_expire_lapsed_holds` | `:27` | Expire lapsed holds |
| `cardtrade_enforce_trade_shipping_deadlines` | `:37` | Nudge / mark `SHIPPING_OVERDUE` — never cancels, never moves money |

### Payments and tracking

Provider: `PAYMENTS_PROVIDER` = `mock` | `stripe` | unset (Stripe if configured, else mock). Currency is integer minor units. Presentment is the SELLER's region currency (AU → AUD, DE → EUR), frozen on the contract. Since 0136 the US platform serves the US, UK, EEA (not Hungary), Canada and Switzerland, members across those may trade with each other. A cash sale in a currency other than USD is charged on behalf of the seller's Connect account (`domain/payments/onBehalfOf.ts`), so it is priced at the seller's country's Stripe rates and settled in that currency with no conversion fee; the seller must have finished payout setup before the buyer can pay. A trade's cash leg in such a currency still pays a 2% Currency_Conversion fee (`domain/fees/fxFee.ts`). Every displayed amount carries its ISO code (`formatMoney`).

**Card** is the default rail and the only one for trade collateral and trade cash legs. Since 0158 a cash-sale buyer may instead pay from their bank where their region runs a rail: iDEAL (NL), Bancontact (BE), EPS (AT), Przelewy24 (PL) or PayTo (AU) (`domain/payments/paymentMethods.ts`). A US bank account (Instant Bank Payments) is defined but not offered yet; see stripe-payments.md. Each rail carries its own service fee, and the Pay dialog lists every option with its fee and total. Direct debits (BECS, SEPA, Bacs, ACH) are rejected: the payer can reverse them for weeks to years with no evidence process.

Saved cards: Stripe SetupIntent. Required for trade collateral. Cash sale: PaymentIntent collected into the platform balance, then Connect transfer. Trade collateral: uncaptured authorisation. Voided on success. Not counted in custody.

Webhooks: `POST /api/webhooks/stripe` (mock HMAC or Stripe signature, idempotent). Ship24: `POST /api/webhooks/ship24`. `carrier_delivered_at` is set only on `DELIVERED`. Manual tracking is the no-carrier fallback.

Demo panels (`lib/actions/demo.ts`) confirm/fail holds, settle cash payment, and fire identity webhooks. **Off when Stripe is live.** In production, `ENABLE_PAYMENT_DEMO` must be explicit.

### Mobile

Flutter screens exist for auth, catalog, listing CRUD, saved, seller profile, trades, sales, purchase UI, messages, offers, notifications, profile, and identity/payout explainers.

The mobile write API (`app/api/mobile/**`) delegates to the same server actions as the web. Reads mostly go direct to Supabase under RLS.

**Web-only or WebHandoff today:** starting a cash sale still opens the website (`WebHandoff.buyListing`) even though `cash-sale/initiate` exists; Identity and Connect hand off to `/profile`; no unified onboarding wizard; no private-deal invites; no return shipping; reviews are read-only; no admin; no help/terms/privacy; no report flow. Catalog filters are thinner.

Treat Flutter as **partial parity**, not a second complete product. `.kiro/specs/mobile-parity/` is the remaining gap list. `flutter_app/SPEC.md` is a Flutter design spec, not this product spec.

---

## Transaction models

1. **Cash Sale** — Buyer pays, the platform holds the funds, and the Seller is paid price plus postage once the Buyer accepts the goods.

   **The fee is a clean rate per currency and way of paying** (`domain/fees/processingFee.ts`, `CARD_FEES` / `BANK_FEES` via `serviceFeeRateFor`, `platformFeeCentsFor`). The buyer pays a Service_Fee on top of the price: a round percentage of price plus postage with **no fixed part** (2026-11-24), e.g. **4%** by card in Australia, **5%** by card in the US, **4%** by card for EEA sellers, and lower on cheaper bank rails (US bank transfer 3%, PayTo 3%, iDEAL 3%). What members are shown is exactly what is charged: no gross-up and no "about". **The rule (2026-11-27):** each rate is Stripe's own percentage cost for that rail (`STRIPE_CARD_COSTS` / `STRIPE_BANK_COSTS` in the same file: payment processing on the whole charge plus the Connect payout) plus NoDitto's 2% (`NODITTO_FEE_BPS`), grossed up, rounded to the NEAREST WHOLE percent; `platformFee.test.ts` derives every row from that rule. **NoDitto absorbs Stripe's fixed per-sale fee** (about A$/US$0.55, EUR 0.50), a deliberate loss below about A$27 / US$32 / EUR 26; above that NoDitto keeps about 2% (1.5–2.5% by rail, from the rounding). `tests/unit/platformFee.test.ts` pins that every rate covers Stripe's PERCENTAGE costs and that larger sales stay profitable. The seller receives price plus postage in full. Tune the tables, never the call sites; the Dart port `Money.serviceFeeRates` is pinned to the card rows by `mobileDomainAgreement.test.ts`.
   - **A card is priced by where it was issued (0159).** Stripe charges the settlement merchant more for a card from outside its card zone, so card has three rates per currency: domestic (`CARD_FEES`), across the UK–EEA line (`CARD_UK_EEA_FEES`, e.g. 4% for a UK card paying an EEA seller) and international (`CARD_INTERNATIONAL_FEES`, e.g. 6% for a US card on the AU platform). `cardTierFor` / `cardMethodFor` pick the tier from the saved card's issuing country (`describeInstrument().country`, Stripe's `card.country`); an unknown country is domestic. The tiers are stored as `payment_method_kind` `CARD_UK_EEA` / `CARD_INTERNATIONAL` but are prices, not choices: the buyer picks "Card", the card decides. The Pay dialog and Buy dialog price the buyer's own card; `acceptCashSaleTerms` re-reads the card from Stripe, refuses a total shown for another tier as `CARD_REPRICED` with the sale untouched, and charges exactly that card (`requestTransfer({ sourceId })`). A caller that sends no total (the mobile app) is held to the stored total, so an overseas card there is refused with a pointer to the web sale room. Listings and the room's Payment section quote the domestic rate and name the dearer ones (`otherCardRatesNote`). Before payment the sale room quotes the buyer's own card, the figure Buy now reserved at, and names a cheaper bank rail beside it ("A$257.50 if you pay from your bank with PayTo"); it never leads with an unnamed cheaper rail (2026-11-28).
   - **Not covered, paid out of NoDitto's share:** Stripe's A$2 per monthly active Connect account; a premium card (Stripe charges 1.9% for a premium EEA or UK card, and nothing on the card says it is one); dispute fees; and refunds (Stripe keeps its fee on a refund, and a full refund returns the whole service fee to the buyer).
   - Member copy calls it the **buyer protection fee** (renamed from "service fee" 2026-11-24, `PROCESSING_FEE_NAME`). The name describes what it pays for (held funds, inspection, disputes); copy must never call it insurance or a guarantee. Copy states the exact rate ("4%", `processingFeeRateLabel`) and **never discloses NoDitto's margin or Stripe's share** (no "most of it goes to Stripe", no "NoDitto keeps about 2%"; product decision 2026-11-28, pinned in `platformFee.test.ts`). Never claim it covers Stripe's costs: on small sales it does not. Never "about" a rate, never "at cost". The listing headline includes the card fee before postage. Never "open beta" or "waived": the beta waiver (`BETA_FEE_WAIVER`) is retired. Never say NoDitto takes nothing.
   - Contracts that stored a card fee earlier keep it until their terms change, then re-derive at the clean rate.

   **Do not describe the fee as flat.** It is percentage-based in code, and no Australian rail Stripe offers makes a flat fee viable: cards cost 1.7% + $0.30 and PayTo costs 1% + $0.30, both percentages. Card is the current rail; PayTo is the intended addition, worth 0.7 points and a materially better chargeback profile, with card retained as a fallback because PayTo needs the payer's bank to have enabled it. BECS is rejected outright — its dispute window is 7 years, "no questions asked", and unappealable, which is untenable for a platform that is merchant of record and owns loss liability.

   **A listing is either a SINGLE object or a SHOPFRONT** (`items.listing_kind`, migration 0064). Sellers list a whole binder and sell individual cards out of it, which a one-object listing cannot express: opening a contract flipped `items.status` to RESERVED, and because `items_catalog_select` treats availability as VISIBILITY, the binder vanished from the catalog for every other buyer.

   A shopfront is a browsable inventory, not a thing for sale. It is **never reserved and never sold**, several Buyers hold their own Cash_Sale against it concurrently, and its `fmv_cents` is an indicative "from" price only. `cash_sales_one_active_per_item` still forbids two live contracts on a SINGLE listing — dropping it would let two Buyers race onto one card — and shopfronts opt out via the `cash_sales.from_shopfront` snapshot. A shopfront ends by being **closed** (`items.closed_at`), which leaves its open contracts running; it never reaches SOLD, so it would otherwise live forever.

   **Contract line items are what make a shopfront safe** (`cash_sale_items`). The listing cannot say what any one contract covers, so the contract says it: description, condition, quantity and unit price per line, authored during negotiation and frozen at the Commitment_Point. `agreed_price_cents` for a shopfront contract IS the sum of its lines and is set no other way — `proposeCashSalePrice` refuses on a shopfront so there is one source of truth for the number being charged. Replacing the lines writes the price, which fires the existing `cash_sales_reset_acceptances` trigger, so **swapping one card for another of identical value still voids both acceptances**. That is the point: what is being bought changed.

   These lines are not presentational. Arbitration reads the contract and never the listing, so before them a disputed binder sale gave staff one shared title and a dollar figure with no way to adjudicate "he sent the wrong card".

   **ACCEPTED RISK, RECORDED DELIBERATELY.** `RESERVED` is what makes double-selling one physical object structurally impossible, and a shopfront has none, so a Seller CAN agree to sell the same card to three Buyers. Escrow contains it — every Buyer's money sits in the platform balance until they accept, so the ones who get nothing dispute and are refunded — and because contents are rows rather than chat messages, "three live contracts naming the same card" is queryable, surfaceable to the Seller and admissible to an arbitrator. This is a reputation and friction problem, not a stolen-money problem. Do not "fix" it by reserving a shopfront: that reinstates exactly the behaviour 0064 exists to remove.

   **A shopfront can be BOUGHT from and TRADED FOR, but never OFFERED, and never made the subject of an Offer** (0081, superseding 0064's blanket cash-only refusal).

2. **2-Way Trade Escrow** — Two users swap goods of equal Fair Market Value with $0 cash. A pre-authorization hold for 100% of FMV is placed on both parties and voided once both receive and accept. Each trader pays a **Trade_Fee of 2% of the value they RECEIVE** (the other side plus any cash coming to them; `TRADE_FEE_BPS = 200`, `domain/trade/tradeFee.ts`, product decision 2026-11-27, previously 0). No minimum; a fee under Stripe's minimum charge (`STRIPE_MINIMUM_CHARGE_MINOR`, e.g. US$0.50) is waived to 0, because an uncollectable fee would block the lock (ESC-29). It is a separate off-session charge after the holds, never taken out of the collateral (a partial capture would release the rest of the hold), and refunded when the exchange does not go ahead. It pays for identity checks, arbitration and the card processing on a cash leg, which the platform still absorbs.

   **Trade negotiation** follows `PROPOSED → NEGOTIATING → ACCEPTED`. Either party can counter-offer until terms are agreed: items, fulfilment method (delivery or in-person), meeting place/time, and shipping cost. The negotiation panel (`components/trade/TradeNegotiationPanel.tsx`) and server actions (`lib/actions/tradeNegotiation.ts`) handle this flow.

   **Trade fulfilment reaches INSPECTION by two routes, one per method, and they converge deliberately.** A `DELIVERY` trade goes `COLLATERAL_LOCKED --BOTH_SHIPPED--> IN_TRANSIT --BOTH_RECEIVED--> INSPECTION`; an `IN_PERSON` trade goes `COLLATERAL_LOCKED --BOTH_HANDOVER_CONFIRMED--> INSPECTION` in one step. The capitalised names on the arrows are events, not intermediate states. Confirming a face-to-face handover says "we met and swapped", NOT "I am satisfied", so it must never complete the trade: a trader who has just been robbed, coerced, or handed a convincing fake at a meeting point needs a remedy afterwards. This is the one place trade fulfilment deliberately differs from the Cash_Sale, whose in-person path now also enters a (24-hour) inspection rather than completing on the second confirmation.

   `HANDOVER_FAILED` freezes a trade from `COLLATERAL_LOCKED` or `IN_TRANSIT` and captures **nothing**. It is not `CONDITION_DISPUTE`, which settles a $20 Friction_Tax against the other trader — a no-show has not been proven to be anyone's fault and a lost parcel is nobody's. Before it existed, an `IN_TRANSIT` trade had no exit at all: both traders' collateral sat until the authorisation lapsed, which removes the guarantee rather than resolving anything.

   **The trade inspection window is 72 hours, not the Cash_Sale's 7 days**, measured from the agreed meeting instant (`IN_PERSON`) or from the LATER carrier-confirmed delivery (`DELIVERY`), with a 24-hour floor so a late confirmation still leaves room to dispute. This is a consequence, not a tuning knob: collateral is an uncaptured authorisation that lapses about 7 days after it was PLACED, and a trade's clock starts at collateral rather than at delivery, so postage both ways plus 7 days of inspection would routinely outlive the thing backing it. A carrier-confirmed delivery is the only thing that starts the clock; a trader's own word records receipt but never starts a clock that can end in a payout against them.

   A posted trade has a **postal address of record for each trader** in `trade_delivery_details` — two rows, because a swap posts in both directions — readable by the other trader only from `COLLATERAL_LOCKED`. It is deliberately not on `trades`, which is Realtime-published.

   **Verified traders are NOT bond-exempt.** Entering trade escrow gates BOTH parties on the Identity_Gate (because a fraud finding can pay either side). `resolveTradeBonds` bonds both traders regardless of verification. A Stripe authorisation moves no funds and costs nothing to void, so there is no justification for exempting verified traders from collateral — doing so would disable the safety machinery. `requiredBondCents` KEEPS the exemption only for Cash_Sale seller bonds, where the Buyer's money is already collected and a verified Seller has nothing left to guarantee.

   A saved card is a hard prerequisite for trade escrow — `acceptTradeTerms` surfaces that as an actionable message rather than a generic failure. The default policy is 100% of FMV with `ceilingCents: null`, so a high-value swap asks for an authorisation most cards will decline; `BondPolicy.ceilingCents` is the knob for that and is covered by a test.

   **The platform never absorbs currency conversion.** A trade cash leg in a currency its platform converts (EUR, GBP, CAD, ... on the US platform) charges the PAYER the Currency_Conversion fee (`currencyConversionFeeFor`, `domain/fees/fxFee.ts`; cash sales no longer pay it, being charged on behalf of the seller), recorded at collection in `trade_cash_settlements.fx_fee_minor` (0151) and disclosed in the trade room before Pay. The receiver gets exactly the agreed cash; a refund returns the cash, not the fee.

   **Trade collateral is NOT the same thing as Cash_Sale proceeds.** Trade collateral is an *uncaptured card authorisation*: no money moves, and none of it enters the platform balance — the platform holds a claim, not funds. Cash_Sale proceeds are genuinely *collected* into the platform balance. Custody reconciliation counts the second and excludes the first (`domain/payouts/custodyReconciliation.ts`); counting collateral would invent a shortfall on every open trade. Member-facing copy calls it **trade collateral** and always explains that it is a temporary card hold — never "escrow", which would imply the platform holds money it does not.

   0064 refused trade escrow on a shopfront for two stated reasons, and both are now answered rather than waived. Value: a binder side is worth **whatever is offered against it**, because a 2-Way Trade is an equal-value swap by construction and "some cards out of a binder" has no determinate price — its `fmv_cents` is the whole inventory's indicative "from" figure. That rule is `resolveTradeSideValues` in `domain/trade/tradeSideValues.ts` and it is the ONE definition: the collateral sizing, the charged Trade_Fee and the fee the contract room DISCLOSES all read it, so a binder trade cannot authorise one figure while showing another. Availability: a binder is permanently AVAILABLE and is open for business until it is **closed**, so every guard tests `closed_at` for a shopfront and `status` for a single listing — testing status alone is what made a binder untradeable.

   **The trade states what comes out of the binder**, in `trades.counterpart_goods_description`. This is the trade-side equivalent of `cash_sale_items` and exists for the same reason: arbitration reads the contract and never the listing, so without it a disputed binder trade hands staff an inventory title and no way to adjudicate "she sent the wrong card". It is part of the TERMS — revising it voids both acceptances, exactly as changing the cash does — and it is on the arbitration case view.

   Two things stay refused. A shopfront may not be the **offering** side: the offering side is what the binder side derives its value FROM, so a binder there would leave both sides inheriting from each other and nothing valued. `requiredBondCents` returning 0 for a zero side would then confirm escrow with no collateral behind it, which is why `tradeSidesAreValued` refuses a zero side rather than reading it as "no bond needed". And **Offers** stay refused: one `amount_cents` against a whole binder says nothing about which cards, and the buy flow already asks for a written request *and* a price, so an Offer control would be a second, worse version of it.

   The 0064 accepted risk above now spans trades as well: with no per-card reservation, a binder's owner can promise the same card to a cash Buyer and a Trader at once. The containment is unchanged — the goods are recorded on each contract rather than in chat, so the overlap is queryable and admissible, and collateral means the wronged party has a remedy. Do not "fix" it by reserving the binder.

   **The marketplace is regional: one deployment, listings scoped to a jurisdiction, deals completed inside one** (migration 0065). Browsing crosses regions; contracts do not.

   **There are TWO region values and merging them is the mistake to avoid.** `items.location_country_code` is where the GOODS are and scopes the catalog. `profiles.region_code` is where the MEMBER trades: it is read by the contract guards and must agree with the country on their Stripe Connect account, because a transfer to an account registered elsewhere fails. They are not redundant — a member can post a listing while travelling, and the parcel's origin is not the payee's jurisdiction.

   **`profiles.region_code` must NEVER come from an IP address.** A VPN, a corporate proxy or a holiday would assign a member a jurisdiction they cannot settle in, discovered only when a payout fails after goods shipped. IP (`x-vercel-ip-country`, read only in `lib/location/resolveRegion.ts`) decides what a first-time visitor SEES and nothing more. The trading region is stated at onboarding and, once a `merchant_ref` exists, `setTradingRegion` refuses to move it — Stripe fixes an account's country at creation.

   **The region check is a contract guard, not a browse filter, and a filter alone would be cosmetic.** A shared link, a watchlist entry, a saved search or `/listings/[id]` direct all bypass the catalog. Evaluate compatibility only through `checkRegionCompatibility` in `domain/region/regions.ts` — the same rule the Identity_Gate follows. `initiateCashSale` returns `REGION_MISMATCH` and `openTradeNegotiation` returns `region-mismatch`; the listing page warns earlier via `public_profiles.region_code`, but that copy is advisory and the orchestrator refuses regardless.

   An ABSENT region is refused, not waved through. "We do not know where either party is" is not a basis for taking their money, and a permissive default would let every pre-0065 Profile bypass the guard.

   **Cross-platform cash sales (0179), behind `CROSS_PLATFORM_CASH_SALES` (off in production until the GST position is settled: an electronic distribution platform selling low-value imported goods to Australian consumers may have to collect GST).** With it on, Buy Now and an accepted Offer may cross Stripe platforms: an Australian buys a US listing, a US/UK/EEA member an Australian one. The rule is `checkCashSaleRegionCompatibility` (`{ crossPlatform }`), which only waives `CROSS_REGION`; unknown and closed regions are still refused. **The sale runs entirely on the SELLER's platform**: its currency is the seller's (0068), it is charged there by card (the buyer's own region's bank rails do not apply; an Australian card on the US platform is the `CARD_INTERNATIONAL` tier), held in that platform's balance, and paid out to a seller that platform reaches. Nothing crosses platforms. **A Stripe Customer and its cards belong to one platform**, so the buyer saves a card on the seller's platform: `profiles.payer_id` / `payment_source_id` stay the HOME pair, the other platforms' pairs live in `platform_payers` (service role only), and the orchestrator picks the pair through `buyerOnPlatform` (from the listing's owner region at Buy Now, from `platformForCurrency(sale.currency)` afterwards). Card setup and status take a `platform` (`cardPlatformFor` in `lib/payments/cardPlatform.ts` falls back to home unless the switch is on and the platform is operational). Buy Now and accepting an Offer bind to the listing's platform (`regionForItem`). **Trades and private deals keep the same-platform rule** (collateral would need holds on two platforms; a private deal opens with no card); the listing page says a seller abroad can be bought from but not traded with. `/offers` asks a buyer with a pending offer for a card on the platform that offer's sale would run on. Not yet handled: the related-accounts and card-blocklist checks may not link one card used on two platforms (Stripe fingerprints are per account; unverified), and postage limits and the return window assume domestic shipping.

   **Browse prices are shown in the viewer's currency, approximately** (0179). Tiles, the listing headline and search suggestions convert the listed figure to the viewer's TRADING region currency (IP guess for guests, never the browse region) at the ECB daily reference rate (`lib/fx/displayRates.ts`, Frankfurter, cached 12 hours; `domain/fx/displayConversion.ts`) and show it as "≈ $155 AUD", with the listed figure in the tooltip and to screen readers (`ListedPrice`, `DisplayCurrencyProvider` in the root layout). Display only: never charged, stored or compared. The Buy and Pay dialogs show the real amount in the contract's currency and `CurrencyNotice` says the buyer's bank converts it. No rates, no conversion.

   A region in `REGIONS` is **browsable**; only `tradingEnabled` makes it **tradeable**. Today that is AU (its own platform) and the US/UK/EEA/CA/CH group on the US platform (0136); two members may contract when their regions share a platform (`platformRegion`), except for a cross-platform cash sale (above). Do not let a member select a browse-only region as their own: badging them ready and then refusing every contract they open is the shape of the 0060 mistake. What still blocks enabling a second region is not the region model — it is that `STRIPE_CURRENCY` is one global value and no money column records its own denomination, so a platform balance holding AUD and GBP at once has no way to say which is which.

3. **Dispute & Fraud Resolution** — Members RAISE problems (`CONDITION_DISPUTE`, `FRAUD_CLAIMED`, `HANDOVER_FAILED`); staff DECIDE them. A staff-confirmed Objective_Fraud finding permanently bans the responsible account. There is deliberately **no identity dossier**: the "Police Evidence Pack" was withdrawn because the platform has no basis to hand a person's identity documents to a private individual on the strength of an in-app fraud determination.

   **Nothing is captured when a dispute is raised (ESC-01).** The old flow partial-captured $20 at raise; Stripe then released the rest of the authorisation and a later fraud finding could capture nothing. Money moves only at `resolveTradeDispute` (`domain/orchestrator/disputeResolution.ts`, staff-gated `admin.resolveTradeDispute`), with one of four outcomes:
   - `UNFOUNDED` — both holds released, trade completes; the raiser's `unfounded_dispute_count` increments (a triage signal, never a priority weight).
   - `CONDITION` — staff choose compensation for the wronged trader, up to what the accused's collateral can still pay; the platform keeps `frictionTaxPlatformFeeFor(currency)` out of the remainder.
   - `FRAUD` — the offender's collateral pays the victim via `collateral_disbursements` (7-day holdback, `domain/payouts/releasePolicy.ts`); the offender is banned. Victim is an explicit staff choice, validated before any money moves.
   - `NO_EXCHANGE` — only on a trade that never reached INSPECTION (`hasReachedInspection`: `inspection_deadline_at` set OR an INSPECTION audit row). Everything released, fees refunded, items restored through the FILTERED restore (`restore_trade_items_if_unclaimed`, 0133), trade CANCELLED via `DISPUTE_UNWOUND`. On a never-inspected trade, UNFOUNDED and CONDITION need staff to attest the goods changed hands.

   **Custody backstop.** A DISPUTED trade's live holds are full-captured into the platform balance `CUSTODY_CAPTURE_MARGIN_HOURS` (6) before `expires_at` by the `:17` job (`lib/trades/custodyEscalationSweep.ts`), for EVERY trader by default; only staff may narrow it to the accused (`custody_scope`). Captured collateral is member money and is counted by custody reconciliation. Both traders are warned a day ahead.

   `FRICTION_TAX_CENTS` ($20) remains only as the legacy figure for disputes partial-captured before 0133; those holds are read as `LEGACY_PARTIAL` and still resolve correctly.

   Members upload dispute evidence (0082). Cash-sale disputes may be withdrawn by the raiser (0084).

### Return-conditional refunds

**Since 0143 (ESC-11) carrier delivery of the return opens a 72-hour seller window to check the parcel; it does not refund.** The refund releases automatically when the window closes uncontested. A seller may contest only inside the window. **One tracking number is one contract (0144, ESC-12):** a number on another live (or <90-day-closed) contract is refused, a return number may never equal an outbound one, and a return number already delivered or first scanned before the dispute was decided is refused.

**Staff decisions that move money are two-person (0145, ESC-23):** at or above `TWO_PERSON_THRESHOLD_MINOR`, and every fraud finding, become a proposal until a second, non-party staff member approves. A one-person team may self-approve after 24h. **Postage is bounded (ESC-28):** at most the item price, within $25–$150; an outlier is flagged for staff. **Off-platform lures in chat are flagged, never blocked (0148, ESC-27).**

Implemented (0088–0092). When a full `REFUND_BUYER` is awarded and the goods are with the Buyer:

1. Sale → `RETURN_PENDING`. Item stays `RESERVED`. Seller return address lives in `cash_sale_return_details`.
2. Buyer ships by `return_deadline_at` (7 days to hand the parcel to a carrier).
3. `RETURN_IN_TRANSIT`. Carrier-confirmed delivery to the Seller **automatically refunds**.
4. Buyer can `disputeCashSaleReturn`. Staff `resolveCashSaleReturnCase`.
5. Lapse marker (0089), bounce on a returned sale (0092), queue fix (0090).

**Goods first, then money.** The platform already holds the funds, so this ordering costs the Buyer nothing they have not already accepted. Refunding first and trusting the return would put the entire loss on the Seller. The Buyer's protection is that the refund is automatic on carrier confirmation — the Seller cannot sit on it.

`RETURN_PENDING` and `RETURN_IN_TRANSIT` are **not terminal**. Relisting before the return lands would advertise goods that are in transit.

This flow is web-only today.

---

## Current phase

The platform is a **functional MVP**. Web has both transaction models, private-deal invites, return-conditional refunds, onboarding, identity, listings, offers, messaging, reviews, reports, admin, and real-time contract rooms end-to-end.

- The payment seam supports both `MockService` (deterministic simulation for local dev) and real Stripe (`sk_test_` keys for integration testing, `sk_live_` for production). Provider is selected by `PAYMENTS_PROVIDER`.
- Webhook pipeline handles both mock and real Stripe deliveries with signature verification.
- Vercel cron jobs run the cash-sale payout sweep and trade-inspection timeout hourly. pg_cron completes lapsed cash-sale inspections and nudges trade shipping.
- Flutter is a second client with a mobile write API; purchase initiate, identity, Connect, private deals, returns, leaving reviews, reports and admin are not at parity.

In-progress specs that are **not** greenfield: `.kiro/specs/unified-seller-onboarding/` (UI is in the tree), `.kiro/specs/mobile-parity/` (remaining Flutter gaps), `.kiro/specs/return-refunds/` (implemented on web).

---

## Domain vocabulary

Use these terms consistently in code and docs: Profile, Identity_Gate, Payout_Gate, Item, Listing_Kind, Shopfront, Contract_Line_Item, Trade_Side_Value, Fair_Market_Value, Cash_Sale, Trade, Trade_State, Trade_Event, Cash_Sale_Status, Pre_Auth_Hold, Hold_Void, Partial_Capture, Full_Capture, Friction_Tax, Verified_Identity, Identity_Disclosure, Commitment_Point, Webhook_Event, Trade_Collateral, Trading_Region, Browse_Region, Deal_Invite, Return_Pending, Return_In_Transit.

**Trade_Side_Value is not Fair_Market_Value.** FMV is a property of an Item (`items.fmv_cents`). A Trade_Side_Value is what one SIDE of a Trade is worth for collateral and fees, and on a binder it is deliberately not the sum of its items' FMV — see the shopfront note under Transaction models and `domain/trade/tradeSideValues.ts`. Never size collateral or a fee from FMV directly.

**Trading_Region and Browse_Region are different things** — see the regional note under Transaction models. Trading_Region is `profiles.region_code`, gates contracts, and never comes from an IP. Browse_Region is a display preference and may be guessed. Member-facing copy says **region**; say what it governs rather than which of the two it is.

Member-facing copy calls a SHOPFRONT listing **Multiple items** (as a label) or **a listing with multiple items** (in a sentence), never "shopfront" — that is the internal name (`listing_kind = 'SHOPFRONT'`) — and no longer "binder or bulk listing" (renamed 2026-11-23; 0175 rewrote the chat copy). And it must always state that **nothing is held**: on every other listing opening a contract reserves the goods, so leaving that implicit is the difference between a disappointed buyer and a misled one.

**Trade_State and Trade_Event are different sets — do not merge them.** This document previously listed one flat union containing both, which reads as a state list and is not one.

- **Trade_State** (9 values, `domain/state-machine/types.ts`, and byte-for-byte the `cardtrade.trade_state` enum): `NEGOTIATING | COLLATERAL_PENDING | COLLATERAL_LOCKED | IN_TRANSIT | INSPECTION | COMPLETED | DISPUTED | FRAUD_RESOLVED | CANCELLED`. `COMPLETED`, `FRAUD_RESOLVED` and `CANCELLED` are terminal.
- **Trade_Event** — what drives a transition. `BOTH_SHIPPED`, `BOTH_RECEIVED`, `BOTH_HANDOVER_CONFIRMED` and `HANDOVER_FAILED` are events, not states: `BOTH_SHIPPED` takes `COLLATERAL_LOCKED → IN_TRANSIT`, `BOTH_RECEIVED` takes `IN_TRANSIT → INSPECTION`, `BOTH_HANDOVER_CONFIRMED` takes `COLLATERAL_LOCKED → INSPECTION` directly, and `HANDOVER_FAILED` takes either of those to `DISPUTED`. `FRAUD_CLAIMED` (LOCKED/INSPECTION → DISPUTED, captures nothing), `COLLATERAL_ABANDONED` (COLLATERAL_PENDING → CANCELLED) and `DISPUTE_UNWOUND` (DISPUTED → CANCELLED, the NO_EXCHANGE outcome) are events too, and `COLLATERAL_TAKEN_INTO_CUSTODY` is an audit-only self-loop code (`TradeAuditEvent`), never a transition. `PROPOSED` and `ACCEPTED` are not states either — a Trade row is created at the first offer and lives in `NEGOTIATING` until `TERMS_AGREED`.

`TRANSITIONS` in `domain/state-machine/machine.ts` is the source of truth; read it rather than this summary when the distinction matters.

**Cash_Sale_Status is its own set.** Do not reuse Trade_State names as if they were the same machine. The return pair (`RETURN_PENDING`, `RETURN_IN_TRANSIT`) exists only on cash sales.

`Police_Evidence_Pack` is **retired vocabulary** — do not reintroduce it. `KYC_Status` is retired too: there was never an enforced gate behind it, and the flow that wrote it has been removed. Deal *tables* (`deals`, `deal_holds`, `deal_payments`) stay retired from migration 0055 — do not resurrect that ledger. A **private deal** is an invite (`deal_invites`) that opens a Cash_Sale or a Trade: cash-for-a-card uses `CashSaleView`, a swap uses `TradeContract`. Member copy may say Deal for that link. `DittoBond` is retired member-facing terminology: say **trade collateral** and explain it as a **temporary card hold**. Internal `bondPolicy` / `requiredBondCents` names remain implementation vocabulary.

**Verification is TWO SEQUENTIAL STEPS, and they gate different things.** Step one is the **Identity_Gate**: a Stripe Identity document-plus-selfie check, `profiles.identity_check_status = 'VERIFIED'`. That alone unlocks listing, selling, entering trade escrow, and being a disclosed counterparty — it needs no bank details. Step two is **Connect payout setup**, `merchant_status = APPROVED` **and** `merchant_settlements_enabled`, which unlocks actually RECEIVING money via `canReceiveFunds`.

Evaluate step one only through `satisfiesIdentityGate` / `verificationState` in `domain/identity/identityGate.ts`; the SQL equivalent is `public_profiles.is_verified`, and its denormalised form is `items.seller_identity_verified`. All three expressions are pinned against each other by the denormalisation-agreement property in `tests/property/identityGate.test.ts` (Req 21.6), which additionally **throws if a Connect column ever reappears in a gate expression**.

**Why sequential rather than one combined step.** Asking for a bank account before a member has listed anything is friction with no purpose — eBay-style deferral verifies who you are quickly and collects payout details only when money has to move. It also closes an assurance gap that both steering docs previously recorded as accepted: Connect can defer document collection, so "transfers active" never proved a government document or selfie was checked. It now is checked, so member-facing copy may finally say photo ID.

**`merchant_settlements_enabled` is no longer any part of the Identity_Gate.** It is written only from `stripe_transfers.status === 'active'` and gates payouts alone. `canReceiveFunds` additionally needs a `merchant_ref` — a mechanical precondition, not a second opinion about identity.

**A verified member with no payout account is a normal, valid state.** They may list, sell and trade; a payout attempt refuses with `SELLER_NOT_PAYABLE` until Connect is set up. The two-step property in the gate test asserts both directions of this independence, so do not "fix" a payable-but-unverified or verified-but-unpayable member by re-coupling the two.

**Do not reintroduce the 0060 shortcut.** Migration 0060 briefly made the mere CREATION of a Connect recipient account the verification milestone, and 0061 reversed it. Creating that account is one server call that fires before the member has typed anything into Stripe's pages, so under 0060 a member was badged verified, could publish listings, could enter trade escrow, and could front a cash sale as a disclosed payee having completed no onboarding at all — and the payouts card read "Verified Account" beside "Payouts incomplete" because both were true of the same row. 0060 named its own exit condition as Stripe granting Connect Additional Document Verification; it was withdrawn early because the policy was wrong on its own terms, not because that condition arrived. If account creation ever needs to unlock something by itself, give that thing its own predicate rather than widening this one.

**The assurance gap this doc recorded as accepted is now CLOSED, and the record is kept deliberately.** For as long as the gate was Connect, satisfying it meant only that Stripe enabled transfers — it did not prove a government document or selfie was checked, because Connect can defer document collection. The exit condition written down at the time was "when Stripe grants Connect Additional Document Verification, add its accepted document status on top of transfers active". That is not how it was met: Stripe **Identity** supplies the document and selfie check directly, so the gate moved to it rather than waiting on a Connect capability. Member-facing copy may now say photo ID — but only about the identity check, never about Connect.

**The name fallback is still load-bearing.** `sellerIdentityDisclosure` prefers `identity_check_name` and falls back to `merchant_legal_entity_name`, because members verified before 0069 were grandfathered from Connect state and have no document-backed name on file. A null disclosure blocks the entire buy path (migration 0041 records that shipping), so removing the fallback would break every pre-0069 seller. Both names are provider-reported and both are written monotonically, absent to present.

**There is exactly ONE of each of those columns, and exactly one TypeScript field.** Migration 0049 removed `public_profiles.identity_verified` and `items.seller_verified`, which were byte-identical duplicates maintained by their own triggers, along with the `identityVerified` / `creatorIdentityVerified` fields that read them. Do not reintroduce a second column, field, or badge for this fact: two answers to one question is what broke buying once already.

The gate is scoped by whether a role can RECEIVE money. Publishing a listing, selling for cash, and entering trade escrow all require it. A cash Buyer does **not**: a Buyer is only ever refunded to their original card, so demanding payout onboarding of them would be friction with no purpose. A buy-only Member therefore holds no verified identity, and sellers see their display name and trading history instead of a legal name — a deliberate, recorded trade-off.

The only identity the platform holds is a provider-verified legal name: `identity_check_name` from Stripe Identity's `verified_outputs`, falling back to the `merchant_legal_entity_name` Connect reports for members grandfathered in by 0069. Both are written monotonically so a later provider report cannot blank a name already disclosed. Never source it from anything a Member typed.

Currency is AUD and is always represented as **integer cents** end-to-end (e.g. `fmvCents`, `fmv_cents`, `cash_amount_cents`). Never use floats for money.

Code comments reference requirement numbers (e.g. `Req 3.2`); keep that practice when adding behavior tied to a requirement.
