# NoDitto explainer films: scripts

Edit the **Voice** lines freely; they are read by ElevenLabs and also shown as captions.
**On screen** says what the recording does during that line, so change it too if you
change what a line promises. Every claim below is checked against the product as it
is today; if you add a number or a rule, tell me and I'll check it against the code.

Conventions
- About 15 characters per second of speech. A scene lasts as long as its line, plus
  time for its clicks.
- People: **Bob** (buyer), **Alice** (seller), **Carol** and **Dave** (traders). All
  sandbox accounts with fictional names.
- No camera zoom. The cursor, clicks and typing carry the eye.
- Member-facing words: "buyer protection fee", "trade collateral" (a temporary card
  hold), "Multiple items" (never "shopfront" or "binder").

---

## 0. Teaser (/brag-slim, about 20 s, music only, no voice)

| # | On screen | Text on screen |
|---|---|---|
| 1 | Catalog grid fills in, tile by tile | Cards. Bought, sold and swapped. |
| 2 | ID verified badge on a seller | Every seller ID-checked by Stripe. |
| 3 | "Payment held" message in a sale room | Your money is held until you accept the card. |
| 4 | Trade room, both holds placed | Swaps backed by both traders. |
| 5 | NoDitto logo | NoDitto. noditto.app |

---

## 1. Buying a card (Bob buys Alice's Charizard)

| # | Scene | On screen | Voice |
|---|---|---|---|
| 1 | intro | Title card "Buying a card" | Buying a card on NoDitto. You pay, we hold the money, and the seller is paid only once you accept the card. |
| 2 | browse | Marketplace grid, signed in as Bob | Start in the marketplace. Every listing comes from a seller whose ID has been checked by Stripe. |
| 3 | filter | Click the Pokémon tab; grid narrows | Pick a game to narrow things down. Here, Pokémon. |
| 4 | listing | Open the Charizard listing | Open a listing to see the photos, the condition, and who is selling it. The price already includes the buyer protection fee. |
| 5 | buy | Buy now dialog: A$260.00, Bob's Visa | Press Buy now. You see exactly what you will pay, and the card you will pay with. |
| 6 | reserve | Reserve; the sale room opens | Reserving takes the card off the marketplace and opens your sale room with the seller. |
| 7 | address | Set delivery details, type the address | In the sale room, Bob says where to post it. Only Bob and the seller ever see the address. |
| 8 | propose | Propose terms | He sends that to the seller as the handover terms. |
| 9 | seller | Switch to Alice's view of the room | Alice, the seller, sees the same room. The address stays hidden from her until Bob has paid. |
| 10 | pay | Bob opens Pay: card A$260.00, PayTo A$257.50 | Back to Bob. He chooses how to pay. Paying from his bank with PayTo costs a little less, and the dialog shows both totals. |
| 11 | paid | Pay; "Payment held" appears | Payment confirmed. NoDitto holds the money until Bob accepts the card. |
| 12 | ship | Alice adds Australia Post tracking | Alice is told to post it. She sends it with tracking and adds the tracking number. |
| 13 | shipped | Record shipment; Bob's room shows the parcel | Recorded. Bob can follow the parcel from his room. |
| 14 | receive | Bob: Confirm delivery | When the parcel arrives, Bob confirms delivery. |
| 15 | inspect | Inspection step on the progress bar | That starts a seven day inspection window. Bob checks the card is what he paid for. |
| 16 | accept | Complete purchase | Happy with it, he completes the purchase. |
| 17 | released | Alice: "Released to the seller", "You receive A$250.00" | Only now is Alice paid. She receives her full price. |
| 18 | end | End card | NoDitto. Buy cards from verified sellers, with your money held until you accept the card. |

---

## 2. Listing a card (Alice lists a card)

| # | Scene | On screen | Voice |
|---|---|---|---|
| 1 | intro | Title card "Selling a card" | Selling a card on NoDitto. List it in a minute, and get paid your full price. |
| 2 | start | Sell an item; the listing editor opens beside a live preview | Press Sell. The editor shows your listing exactly as buyers will see it. |
| 3 | photos | Add photos; they appear in the preview | Add up to ten photos. Drag them to change the order. |
| 4 | details | Pick the game, the condition, type a title | Choose the game and the condition, and give it a title. |
| 5 | price | Type a price; the buyer total updates | Set your price. Buyers pay a buyer protection fee on top, so you receive the full amount. |
| 6 | publish | Publish; the listing page opens | Publish, and it's live in the marketplace. |
| 7 | mine | My listings | Everything you're selling is in My listings, ready to edit. |
| 8 | end | End card | NoDitto. List a card, and get your full price. |

---

## 3. Meeting face to face (Bob buys from Alice in person)

| # | Scene | On screen | Voice |
|---|---|---|---|
| 1 | intro | Title card "Meeting in person" | Prefer to meet? You can hand a card over in person and still have NoDitto hold the money. |
| 2 | terms | Bob picks Meet face to face, a place and a time | In the sale room, Bob chooses to meet, and picks a public place and a time. |
| 3 | pay | Bob pays; "Payment held" | He pays before the meeting. The money waits with NoDitto. |
| 4 | early | The handover button is not offered yet | The handover can only be confirmed from an hour before the meeting. |
| 5 | handover | Both confirm "We met and swapped" | At the meeting, both of them confirm the handover. |
| 6 | inspect | 24 hour inspection window | Bob then has twenty four hours to check the card. Confirming the handover is not the same as accepting it. |
| 7 | accept | Complete purchase; Alice is paid | When he's happy, he completes the purchase, and Alice is paid. |
| 8 | end | End card | NoDitto. Meet in person, with your money held until you accept the card. |

---

## 4. Trading cards (Carol and Dave swap)

| # | Scene | On screen | Voice |
|---|---|---|---|
| 1 | intro | Title card "Trading" | Trading on NoDitto. Swap cards with another collector, with both sides backed. |
| 2 | offer | Carol opens Propose trade on Dave's card and picks one of hers | Carol likes Dave's card. She offers one of hers in exchange. |
| 3 | meet | Meeting place and time | Trades are done in person. She picks where and when to meet. |
| 4 | negotiate | Dave's room: counter or accept | Dave sees the offer. Either of them can change the terms, and any change has to be accepted again. |
| 5 | agreed | Both accept; "Terms agreed" | Once both accept the same terms, the trade is agreed. |
| 6 | collateral | Collateral tab: both holds placed | Each trader then puts down trade collateral. It's a temporary hold on their card for the value of their side. No money is taken. |
| 7 | locked | "Collateral locked" | When both holds are in place, the trade is locked in. |
| 8 | handover | Both confirm they met and swapped | At the meeting, they swap and both confirm the handover. |
| 9 | inspect | 72 hour inspection | Each of them then has seventy two hours to check what they received. |
| 10 | complete | Both accept; holds released | When both accept, the trade completes and both holds are released. |
| 11 | end | End card | NoDitto. Swap cards, backed by both traders. |

---

## 5. Trading for cards from a listing with multiple items

| # | Scene | On screen | Voice |
|---|---|---|---|
| 1 | intro | Title card | Some sellers list a whole collection as one listing with multiple items. You can trade for cards out of it. |
| 2 | listing | Dave's Multiple items listing; "nothing is held" note | A listing with multiple items is never reserved. Nothing is held until a trade is agreed. |
| 3 | offer | Carol offers her card and writes which cards she wants | Carol offers her card and writes exactly which cards she wants from the collection. |
| 4 | terms | The written cards appear in the trade terms | Those cards become part of the terms. If either side changes them, both have to accept again. |
| 5 | value | Collateral sized at Carol's card | Dave's side is valued at what Carol is offering, so both holds match. |
| 6 | end | End card | NoDitto. Trade for exactly the cards you want. |

---

## 6. Private deals (a link you share)

| # | Scene | On screen | Voice |
|---|---|---|---|
| 1 | intro | Title card "Private deals" | Already found a buyer somewhere else? Send them a private deal and let NoDitto hold the money. |
| 2 | compose | /deals: add the card and the price; live preview of the invite | Add the card and your price. The preview shows exactly what they'll see. |
| 3 | link | Get link: copy, share, QR code | Get a link to send them. It works for fourteen days, and you can cancel it at any time. |
| 4 | join | Bob opens the link | Your buyer opens the link and joins with a couple of taps. |
| 5 | room | A sale room opens for both | That opens a normal sale room, with the same protection as any other sale. |
| 6 | private | The card is not in the marketplace | The card never appears in the marketplace. Only the person with the link can buy it. |
| 7 | end | End card | NoDitto. Your deal, with your money held until the card is accepted. |

---

## 7. When something goes wrong (disputes and returns)

| # | Scene | On screen | Voice |
|---|---|---|---|
| 1 | intro | Title card "When something goes wrong" | If a card isn't what was promised, the money is still held, and our case team decides. |
| 2 | problem | Inspection step; the red Problem button | During the inspection window, Bob presses Problem. |
| 3 | claim | Pick "Not as described", write what's wrong, add photos | He says what's wrong and adds photos. |
| 4 | frozen | The sale is disputed; nothing is released | The sale is frozen. Nobody is paid while it's reviewed. |
| 5 | decide | Staff case view (admin) | Our case team looks at the contract, the messages and the evidence, and decides. |
| 6 | return | Return step: Bob posts it back with tracking | If Bob is refunded, he posts the card back with tracking. |
| 7 | refund | Return delivered; refund released | Once the carrier confirms Alice has it, Alice has three days to check it, and then Bob's refund is released. |
| 8 | end | End card | NoDitto. Goods back first, then the money, so neither side carries the risk. |

---

## 8. References and Trusted Sellers

| # | Scene | On screen | Voice |
|---|---|---|---|
| 1 | intro | Title card "References" | Done deals on Instagram or Facebook? Check someone's track record before you send money. |
| 2 | search | /references: type a handle | Search for a handle from any platform. |
| 3 | page | A person's page: Good, So-so and Bad, counted in people | You see how many people had a good, so-so or bad experience with them. Each person counts once. |
| 4 | leave | Leave a reference: platform, sentiment, comment | Did a deal with someone? Leave a reference. It's tied to your verified ID. |
| 5 | trusted | /trusted-sellers directory | Trusted Sellers are sellers our team has checked by hand. It's our judgement, not a guarantee. |
| 6 | end | End card | NoDitto. Know who you're dealing with. |
