# NoDitto: YC launch film (about 98 s)

> **Superseded (2026-11-29) by the Instagram films in `ig/`** (`ig/PLAN.md`, `ig/script.json`).
> The rendered `yc/out/noditto-yc.mp4` closes on "Free trades backed by both traders",
> which is no longer true (each trader pays a 2% Trade_Fee). Do not post that file.

Voice: ElevenLabs, founder tone: confident, conversational, no corporate words.
Music: ElevenLabs, modern instrumental, low under the voice, lifts at the close.
Sound: ElevenLabs soft clicks and typing, a low "lock" tone when money or a hold is
secured (cursor rests ~0.4 s on the badge as it plays), a quiet whoosh on hard cuts.
No camera zoom: cuts and the cursor carry it.

Text layers: subtitles carry the voice. Bold kinetic text appears ONLY on the hook,
the frozen DM and the end card, never on top of a subtitle. Each change of member gets
a small name strip ("Bob, the buyer" / "Alice, the seller") so nobody reads Alice's
"You receive A$250.00" as Bob's.

Timing: ~15 characters of voice per second.

| Time | On screen | Voice | Chars |
|---|---|---|---|
| **0:00–0:07** HOOK | Motion graphic, generic dark chat (not Instagram's design), invented handles (`@vault_grails`). Messages scroll: "PayPal friends and family only 🙏", "send first, I've got heaps of vouches", then "This user is unavailable." Bold text: **Sent A$1,200. Got nothing.** | Collectors move serious money through Instagram and Facebook DMs. You send the money first, and hope. | 100 |
| **0:07–0:10.5** PROBLEM | The DM freezes. Bold text: **No protection. No recourse.** Hard cut to black on "call". | When it goes wrong, there's no one to call. | 44 |
| **0:10.5–0:18** REVEAL | The real NoDitto marketplace loads. Cursor rests on a seller's **ID verified** badge. | This is NoDitto. Every seller has their photo ID checked by Stripe before they can list a single card. | 101 |
| **0:18–0:32** BUY | Strip: *Bob, the buyer*. **Buy now** shows A$260.00 → sale room → Pay → **Payment held** (lock tone). Strip: *Alice, the seller*: adds Australia Post tracking. Cut: **Inspection, 7 days**. *Bob*: **Complete purchase**. *Alice*: **Released to the seller · You receive A$250.00**. | Bob buys Alice's Charizard. His money is held by NoDitto, not sent to Alice. She posts it with tracking, he gets seven days to check it, and only when he accepts does she get paid. Her full price. | 196 |
| **0:32–0:53** TRADE (the aha) | Strip: *Carol and Dave*. **Terms agreed** → Collateral tab: two holds appear one after the other (lock tone twice) → **Collateral locked** → **We met and swapped** → **Inspection, 72 hours** → **Completed · Holds released**. | Now the part nobody else does: swaps. Carol and Dave agree a trade, and each puts down trade collateral, a temporary hold on their card for the value of the trade. No money moves. If someone hands over a fake, their hold can pay the other trader. When both are happy, the holds just disappear. And trades are free. | 310 |
| **0:53–1:04** PRIVATE DEALS (the wedge) | `/deals`: add a card, set A$180 → **Get link** with QR code → phone frame: the buyer opens the link → a sale room opens, **Payment held** (lock tone). | Deal started in the DMs? Create a private deal in seconds and send the link. Your buyer gets the same protection as anything on NoDitto, and the card never goes public. | 167 |
| **1:04–1:11** TRUST | `/references`: search a handle → Good, So-so and Bad counts, in people. | Check what verified collectors say about someone before you deal. Every reference is tied to a real, verified person. | 116 |
| **1:11–1:30** WHEN IT GOES WRONG | Dispute: **Return in transit** → staff case view → the banned account's page: **Account suspended** → back on `/references`, the warning still shows on that handle. Bold text: **Banned. Reported to police.** | And if a card isn't as promised, goods go back first, then the refund releases. Confirmed fraud means a permanent ban, and we give the scammer's verified identity and the evidence to the police. They can't come back on a new account, and the warnings about them stay public. | 278 |
| **1:30–1:38** CLOSE | Catalog grid, then the end card: **NoDitto**, "Buy, sell and swap cards without the scam risk.", **noditto.app**. Music lifts on the logo. | Verified sellers. Money held until you accept the card. Free trades backed by both traders. NoDitto. | 101 |

## Bold text on screen (only these)

| Beat | Text |
|---|---|
| Hook | Sent A$1,200. Got nothing. |
| Problem | No protection. No recourse. |
| When it goes wrong | Banned. Reported to police. |
| Close | NoDitto · Buy, sell and swap cards without the scam risk. · noditto.app |

## Claims, and where each one comes from

| Claim | Source |
|---|---|
| Every seller ID-checked by Stripe before listing | Identity_Gate: `satisfiesIdentityGate`, required by `/listings/new` |
| Money held until the buyer accepts | Cash_Sale: collected into the platform balance, released after INSPECTION |
| Seller receives full price | Buyer protection fee is on top (`processingFee.ts`): A$250 listing → buyer pays A$260 by card |
| 7-day inspection after delivery | `cashSaleOrchestrator`, 7-day window |
| Trade collateral is a card hold, no money moves | `placeHold`: uncaptured authorisation |
| Hold for the value of the trade | `resolveTradeBonds`: each trader's hold is the value of the side they receive; equal-value swap |
| A fake **can** be paid from the hold | FRAUD outcome, a staff decision: the offender's collateral pays the victim (`disputeResolution.ts`). Never automatic; a no-show captures nothing |
| ~~Trades are free~~ (no longer true) | Each trader now pays a 2% Trade_Fee on the value they receive (`TRADE_FEE_BPS = 200`, `domain/trade/tradeFee.ts`). The film must not say swaps are free |
| 72-hour trade inspection | `TRADE_INSPECTION_HOURS` |
| Private deal: card stays hidden, same protection | `deal_invites` opens a normal Cash_Sale; hidden item never in the catalog |
| References written by verified collectors, counted in people | References 0155–0169: authors are ID-verified, `tallyPeople`. The person looked up may not be verified, so never "verified track record" |
| Confirmed fraud is a permanent ban: no sign-in, listings removed | `fraud_banned_at`, 0091 |
| The same person can't come back on a new account | HMAC person keys from the verified ID on a blocklist (ESC-15); a new account verifying as them is refused. Their ID is never shown to anyone |
| Verified identity and evidence given to police | A manual staff process on confirmed fraud (not in the app). Privacy Policy section 5: disclosure "to law enforcement where we reasonably believe it is needed to prevent or investigate fraud or harm". The legal name is `identity_check_name`; the document images stay with Stripe Identity, reached from the Stripe Dashboard |
| Warnings stay on their handles | 0164: on a fraud ban, bad and so-so experiences move onto the handle they were written about |
| Goods back first, then the refund releases | Return-conditional refunds (0088–0092, 0143): refund released after carrier-confirmed delivery and the seller's 72-hour window |
| "A$1,200" in the hook | Illustration only, on a clearly mocked-up DM |

## Left out on purpose

- Market-size claims ("millions"): no source, so "serious money".
- eBay fee comparison: a competitor claim we haven't checked, and Australian fees vary by category.
- "Zero fees": buyers pay a 4% buyer protection fee by card. "Sellers keep their full price" is true. "Trades are free" is NOT: each trader pays a 2% Trade_Fee.
- "Escrow" for trades: collateral holds no money, so the film says "hold".
- "Their hold pays the other trader": only staff can capture it, so the film says "can pay".
- "Their ID is given to the victim": never. The identity goes to POLICE only, by hand, on a confirmed fraud. The Privacy Policy allows that and says identity documents are never given to other members.
- "Related accounts are flagged": a ban does not flag linked accounts. Linked accounts (shared card, payout account or ID) are only refused from dealing with each other, so the film does not claim more.
- Face-to-face sales: their own explainer, to keep one thread per beat.
