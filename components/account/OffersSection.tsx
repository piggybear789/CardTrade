'use client';

// components/account/OffersSection.tsx
//
// The "Offers" list: price negotiations the caller is party to, as buyer or seller.
//
// GROUPED BY LISTING. Every negotiation used to be a free-standing card carrying its own
// copy of the item photo and title, so a seller with three offers on one card read the
// same title three times down the page with nothing saying the three were about the same
// thing — which is the single most important fact when deciding which to accept. The item
// is now stated once and its negotiations sit under it.
//
// THE CHAIN IS DRAWN. A row showed the latest amount alone, and that number cannot be
// read: whether $95 is a concession or a hardening depends on the $80 and the $110 before
// it. `MyOfferEntry.chain` walks `parent_offer_id`, and the sequence is rendered whenever
// there is more than one link.
//
// ACCEPTING STATES BOTH CONSEQUENCES. The confirm dialog said a contract opens at the
// agreed price. It did not say that accepting DECLINES every other pending offer on the
// listing, which for a seller choosing between three is the consequence that matters, nor
// that a single listing is reserved and leaves the catalog. Both are now named, with the
// rival count coming down with the data rather than being guessed at in the dialog.

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { navigateWithType } from '@/lib/motion/navigate';
import { toast } from 'sonner';
import { IntentLink as Link } from '@/components/ui/intent-link';
import { Icon } from '@/components/ui/icon';
import { HandCoinsIcon, ImageBrokenIcon } from '@/components/ui/icons';

import { Card } from '@/components/ui/card';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PendingLabel } from '@/components/ui/pending-label';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { cashSaleRefusalMessage } from '@/lib/cashSaleErrors';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { MoneyInput } from '@/components/ui/money-input';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/account/EmptyState';
import { EmptyState as SharedEmptyState } from '@/components/ui/empty-state';
import { StorageImage } from '@/components/ui/storage-image';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { formatMoney, itemImageUrl } from '@/lib/format';
import { buyerPaysCents } from '@/lib/listings/buyerPrice';
import {
  counterOffer,
  respondToOffer,
  type MyOfferEntry,
  type OfferChainEntry,
  type OfferStatus,
} from '@/lib/actions/offers';
import { OFFER_AMOUNT_MAX } from '@/lib/marketplace-constants';
import { cn } from '@/lib/utils';

/** Visual treatment for each offer status. */
const OFFER_STATUS_BADGE: Record<
  OfferStatus,
  { label: string; variant: NonNullable<BadgeProps['variant']> }
> = {
  PENDING: { label: 'Pending', variant: 'secondary' },
  ACCEPTED: { label: 'Accepted', variant: 'default' },
  DECLINED: { label: 'Declined', variant: 'destructive' },
  COUNTERED: { label: 'Countered', variant: 'outline' },
  WITHDRAWN: { label: 'Withdrawn', variant: 'outline' },
};

/** Negotiations on one listing, in the order the list should show them. */
interface OfferGroup {
  itemId: string;
  itemTitle: string | null;
  itemImagePath: string | null;
  offers: MyOfferEntry[];
}

/**
 * Collapse the flat list into one group per listing, preserving the incoming order.
 *
 * The first negotiation seen for an item fixes the group's position, so a seller's most
 * recently active listing stays at the top rather than being reordered by how many
 * offers it happens to have.
 */
function groupByItem(offers: MyOfferEntry[]): OfferGroup[] {
  const groups = new Map<string, OfferGroup>();
  for (const offer of offers) {
    const existing = groups.get(offer.itemId);
    if (existing) {
      existing.offers.push(offer);
      continue;
    }
    groups.set(offer.itemId, {
      itemId: offer.itemId,
      itemTitle: offer.itemTitle,
      itemImagePath: offer.itemImagePath,
      offers: [offer],
    });
  }

  // HIGHEST FIRST WITHIN A LISTING. The incoming order is recency, which is right for
  // ordering the GROUPS — the listing someone just bid on belongs at the top — and
  // wrong inside one. Three live offers on one card is a comparison, and the question
  // is which is the best, not which arrived last: sorted by time, $760, $695 and $720
  // appeared in that order and a seller had to read all three to find the top bid.
  //
  // Live offers stay above decided ones whatever the amount, because a withdrawn $900
  // is not a better option than a pending $700 — it is not an option.
  for (const group of groups.values()) {
    group.offers.sort((a, b) => {
      const aLive = a.status === 'PENDING';
      const bLive = b.status === 'PENDING';
      if (aLive !== bLive) return aLive ? -1 : 1;
      return b.amountCents - a.amountCents;
    });
  }

  return Array.from(groups.values());
}

export function OffersSection({
  offers,
  scope = 'active',
}: {
  offers: MyOfferEntry[];
  /** Which slice is being shown, so the empty state names the right thing. */
  scope?: 'active' | 'past';
}) {
  if (offers.length === 0) {
    return scope === 'past' ? (
      <SharedEmptyState
        icon={<Icon icon={HandCoinsIcon} className="size-6" aria-hidden />}
        title="No past offers"
        description="Decided or withdrawn offers will be kept here."
        compact
        fill
      />
    ) : (
      <EmptyState
        icon={<Icon icon={HandCoinsIcon} className="size-6" aria-hidden />}
        title="No offers yet"
        description="Make an offer on a listing, or wait for buyers to send you one."
        ctaLabel="Browse the marketplace"
        ctaHref="/"
      />
    );
  }

  return <OffersByRole offers={offers} />;
}

type RoleFilter = 'all' | 'received' | 'sent';

/**
 * RECEIVED AND SENT, SPLIT. Offers on your own listings and offers you made on other
 * people's are different jobs — one is choosing a buyer, the other is waiting on a
 * seller — and the list used to interleave them with only a "You are selling" line on
 * each row to tell them apart. The switch appears only when both kinds exist.
 */
function OffersByRole({ offers }: { offers: MyOfferEntry[] }) {
  const [filter, setFilter] = useState<RoleFilter>('all');
  const received = offers.filter((offer) => offer.role === 'seller');
  const sent = offers.filter((offer) => offer.role === 'buyer');
  const showSwitch = received.length > 0 && sent.length > 0;
  const shown = !showSwitch || filter === 'all' ? offers : filter === 'received' ? received : sent;

  return (
    <div className="space-y-cozy">
      {showSwitch ? (
        <SegmentedControl
          name="offer-role"
          label="Show offers"
          className="max-w-md"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: `All ${offers.length}` },
            { value: 'received', label: `Received ${received.length}` },
            { value: 'sent', label: `Sent ${sent.length}` },
          ]}
        />
      ) : null}
      <ul role="list" className="space-y-cozy">
        {groupByItem(shown).map((group) => (
          <li key={group.itemId}>
            <ListingOfferGroup group={group} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One listing, its photo and title stated once, then every negotiation on it. */
function ListingOfferGroup({ group }: { group: OfferGroup }) {
  const imageUrl = itemImageUrl(group.itemImagePath);
  const title = group.itemTitle ?? 'Item';
  const count = group.offers.length;

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-cozy border-b border-border bg-muted/50 px-cozy py-snug">
        <span className="relative size-10 shrink-0 overflow-hidden rounded-md bg-muted">
          {imageUrl ? (
            <StorageImage
              src={imageUrl}
              alt=""
              sizes="40px"
              className="object-cover"
              loading="lazy"
            />
          ) : (
            <span className="flex size-full items-center justify-center text-muted-foreground">
              <Icon icon={ImageBrokenIcon} className="size-4" aria-hidden />
              <span className="sr-only">No image available</span>
            </span>
          )}
        </span>
        <div className="min-w-0 flex-1">
          {/* A link, because the whole point of grouping is that this is one thing and
              a member may want to look at it. `itemTitle` is null when RLS will not
              show the item — a sold or hidden listing — and a link to a page that
              404s is worse than plain text, so the link is conditional on the title. */}
          {group.itemTitle ? (
            <Link
              href={`/listings/${group.itemId}`}
              transitionTypes={['nav-forward']}
              className="block truncate text-body font-semibold underline-offset-2 hover:underline focus:outline-none focus-visible:underline"
            >
              {title}
            </Link>
          ) : (
            <p className="truncate text-body font-semibold text-muted-foreground">
              Item no longer listed
            </p>
          )}
        </div>
        {/* Only when there is more than one, because "1 offer" over a single row is a
            label for something already obvious.

            THE TRADE-OFF IS STATED ONCE, HERE. It used to sit on every row that could
            be accepted, so a listing with three live offers carried "accepting this
            declines the other 2 offers" three times inside one card — the same sentence,
            three times, about the same three offers. It is a property of the GROUP. */}
        {count > 1 ? (
          <span className="shrink-0 text-meta tabular-nums text-muted-foreground">
            {count} offers · accepting one declines the rest
          </span>
        ) : null}
      </div>

      <ul role="list" className="divide-y divide-border">
        {group.offers.map((offer) => (
          <li key={offer.offerId} className="px-cozy py-group">
            <OfferNegotiation offer={offer} itemTitle={title} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

/**
 * The counter chain, oldest to newest.
 *
 * Rendered only when there is something to compare — a single opening offer is already
 * the headline amount above it, and drawing a one-link chain would be a diagram of
 * nothing. Superseded amounts are struck through: they are what the negotiation moved
 * PAST, and reading them at equal weight makes a three-round haggle look like three
 * live offers.
 */
function OfferChain({ chain, currency }: { chain: OfferChainEntry[]; currency: string }) {
  if (chain.length < 2) return null;

  return (
    <ol className="mt-snug flex flex-wrap items-center gap-x-tight gap-y-tight">
      {chain.map((link, index) => {
        const live = index === chain.length - 1;
        return (
          <li key={link.id} className="flex items-center gap-x-tight">
            {index > 0 ? (
              <span className="text-meta text-muted-foreground" aria-hidden="true">
                →
              </span>
            ) : null}
            {/* ACTOR FIRST. Trailing it read "$700.00 them → $800.00 you", where each
                label sits between two amounts and belongs to neither by position.
                Leading it makes each link a sentence — "them $700.00" — and the arrows
                separate turns instead of floating between a number and a pronoun. */}
            <span className="text-meta text-muted-foreground">
              {link.byMe ? 'you' : 'them'}
            </span>
            <span
              className={cn(
                'text-meta tabular-nums',
                live ? 'font-semibold text-foreground' : 'text-muted-foreground line-through',
              )}
            >
              {formatMoney(link.amountCents, currency)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** A single negotiation: the live amount, who it is with, and the caller's options. */
function OfferNegotiation({
  offer,
  itemTitle,
}: {
  offer: MyOfferEntry;
  /** Resolved once by the group so every row names the listing the same way. */
  itemTitle: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [counterOpen, setCounterOpen] = useState(false);
  const [confirming, setConfirming] = useState<'accept' | 'decline' | 'withdraw' | null>(
    null,
  );
  // OPTIMISTIC DECLINE AND WITHDRAW. Both end the offer and move no money, so the row
  // shows the outcome the moment it is confirmed and the save runs behind it; a refusal
  // puts the offer back to PENDING with the reason. Accept stays a wait on purpose: it
  // opens a sale and reserves the card, and the server can refuse it for reasons the
  // member has to act on (no saved card, the card already sold).
  const [settledAs, setSettledAs] = useState<OfferStatus | null>(null);
  const shownStatus = settledAs ?? offer.status;

  const status = OFFER_STATUS_BADGE[shownStatus];
  const counterparty = offer.counterpartyName ?? 'Unknown user';
  const roleLabel = offer.role === 'buyer' ? 'You are buying' : 'You are selling';
  const latestNote = offer.chain[offer.chain.length - 1]?.message ?? null;
  const money = (cents: number) => formatMoney(cents, offer.currency);
  // WHAT THIS NUMBER MEANS TO YOU. An offer is a seller-side price: the seller
  // receives it, and the buyer pays it plus the fee. A bare amount told neither side
  // what they would actually get or pay.
  const outcome =
    offer.role === 'seller'
      ? `You'd get ${money(offer.amountCents)}`
      : `You'd pay ${money(buyerPaysCents(offer.amountCents, offer.currency))} incl. buyer protection fee`;
  const showAsking =
    offer.itemAskingCents != null && offer.itemAskingCents !== offer.amountCents;

  // BOTH CONSEQUENCES, IN ONE SENTENCE EACH. The rival count is only ever non-zero for
  // a seller (RLS), which is also the only side for whom it means anything.
  const acceptConsequences = [
    // Short on purpose: the title is already on the row behind this dialog.
    offer.role === 'seller'
      ? `Sell to ${counterparty} for ${money(offer.amountCents)}.`
      : `Buy from ${counterparty} for ${money(offer.amountCents)}.`,
    offer.role === 'seller'
      ? 'The card is reserved until the sale settles.'
      : 'You pay once handover is set. We hold the money until you accept the card.',
    offer.otherPendingOnItem > 0
      ? offer.otherPendingOnItem === 1
        ? 'The other offer will be declined.'
        : `The other ${offer.otherPendingOnItem} offers will be declined.`
      : null,
  ]
    .filter(Boolean)
    .join(' ');

  function respond(action: 'accept' | 'decline' | 'withdraw'): Promise<boolean> {
    return new Promise((resolve) => {
      startTransition(async () => {
        const result = await respondToOffer(offer.offerId, action);
        if (result.ok) {
          if (action === 'accept' && result.saleId) {
            navigateWithType(router, `/sales/${result.saleId}`, 'nav-forward');
            resolve(true);
            return;
          }
          router.refresh();
          resolve(true);
          return;
        }
        // SURFACE THE REASON THE SERVER SENT. This branch used to replace every
        // `sale-failed` with "the item may no longer be available", which threw away
        // the one thing that made the refusal actionable — `detail` carries the
        // underlying `initiateCashSale` code. A buyer with no saved card comes back as
        // `buyer-needs-card`, whose `detail` is already worded for whichever party
        // pressed Accept, so it takes the plain branch below.
        const message =
          result.error === 'sale-failed'
            ? cashSaleRefusalMessage(result.detail, result.detail)
            : (result.detail ?? 'Could not update the offer. Please try again.');
        toast.error(message);
        resolve(false);
      });
    });
  }

  /** Decline or withdraw: shown at once, saved behind, undone if the server refuses. */
  function settle(action: 'decline' | 'withdraw') {
    setConfirming(null);
    setSettledAs(action === 'decline' ? 'DECLINED' : 'WITHDRAWN');
    startTransition(async () => {
      const result = await respondToOffer(offer.offerId, action);
      if (result.ok) {
        router.refresh();
        return;
      }
      setSettledAs(null);
      toast.error(result.detail ?? 'Could not update the offer. Please try again.');
    });
  }

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-snug">
        <p className="flex flex-wrap items-baseline gap-x-snug">
          <span className="text-lead font-bold tabular-nums tracking-tight">
            {money(offer.amountCents)}
          </span>
          {showAsking ? (
            <span className="text-body tabular-nums text-muted-foreground line-through">
              <span className="sr-only">Asking price </span>
              {money(offer.itemAskingCents!)}
            </span>
          ) : null}
        </p>
        <Badge variant={status.variant} className="shrink-0">
          {status.label}
        </Badge>
      </div>

      {shownStatus === 'PENDING' ? (
        <p className="mt-0.5 text-body font-medium">{outcome}</p>
      ) : null}

      <p className="mt-0.5 truncate text-body text-muted-foreground">
        {roleLabel} · with {counterparty}
        {offer.offeredByMe ? ' · your offer' : ''}
      </p>

      <OfferChain chain={offer.chain} currency={offer.currency} />

      {latestNote ? (
        // The note belongs to the LIVE offer, so it is attributed rather than floating:
        // a message from the other side reads very differently from your own.
        <p className="mt-snug whitespace-pre-line break-words rounded-md border bg-muted p-snug text-body">
          <span className="text-muted-foreground">
            {offer.offeredByMe ? 'Your note: ' : `${counterparty}: `}
          </span>
          {latestNote}
        </p>
      ) : null}

      {/* NO per-row rival warning. The group header states it once — see the note
          there. The confirm dialog still names the exact count, because that is the
          moment it becomes a consequence rather than context. */}

      {/* Inline actions when it's the caller's turn. */}
      {(offer.isMyTurn || offer.canWithdraw) && settledAs === null && (
        <div className="mt-cozy flex flex-wrap gap-snug">
          {offer.isMyTurn && (
            <>
              <Button
                size="sm"
                onClick={() => setConfirming('accept')}
                disabled={isPending}
                aria-busy={isPending}
                aria-haspopup="dialog"
              >
                <PendingLabel pending={isPending}>Accept</PendingLabel>
              </Button>
              <ConfirmDialog
                open={confirming === 'accept'}
                onOpenChange={(open) => {
                  if (isPending) return;
                  setConfirming(open ? 'accept' : null);
                }}
                title="Accept this offer?"
                description={acceptConsequences}
                confirmLabel="Accept offer"
                cancelLabel="Not now"
                pending={isPending}
                helpHref="/help#holds"
                onConfirm={async () => {
                  const ok = await respond('accept');
                  if (ok) setConfirming(null);
                }}
              />
              {/* ACCEPT, COUNTER, DECLINE: strongest to weakest, so the order reads as
                  the ladder of answers. Counter was the lavender `secondary` fill — the
                  selected-state colour — and sat after Decline. */}
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setCounterOpen(true)}
                disabled={isPending}
              >
                Counter
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setConfirming('decline')}
                disabled={isPending}
                aria-haspopup="dialog"
              >
                Decline
              </Button>
              <ConfirmDialog
                open={confirming === 'decline'}
                onOpenChange={(open) => {
                  if (isPending) return;
                  setConfirming(open ? 'decline' : null);
                }}
                title="Decline this offer?"
                description={`This offer of ${money(offer.amountCents)} for "${itemTitle}" will be declined. They can send a new one.`}
                confirmLabel="Decline offer"
                confirmVariant="destructive"
                onConfirm={() => settle('decline')}
              />
            </>
          )}
          {offer.canWithdraw && (
            <>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setConfirming('withdraw')}
                disabled={isPending}
                aria-busy={isPending}
                aria-haspopup="dialog"
              >
                <PendingLabel pending={isPending}>Withdraw</PendingLabel>
              </Button>
              <ConfirmDialog
                open={confirming === 'withdraw'}
                onOpenChange={(open) => {
                  if (isPending) return;
                  setConfirming(open ? 'withdraw' : null);
                }}
                title="Withdraw this offer?"
                description={`Your offer of ${money(offer.amountCents)} for "${itemTitle}" will be withdrawn. You can make a new one later.`}
                confirmLabel="Withdraw offer"
                onConfirm={() => settle('withdraw')}
              />
            </>
          )}
        </div>
      )}

      {offer.isMyTurn && (
        <CounterOfferDialog
          open={counterOpen}
          onOpenChange={setCounterOpen}
          offerId={offer.offerId}
          currentAmountCents={offer.amountCents}
          currency={offer.currency}
        />
      )}
    </div>
  );
}

/** A small dialog reusing the offer amount form to counter the latest offer. */
function CounterOfferDialog({
  open,
  onOpenChange,
  offerId,
  currentAmountCents,
  currency,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  offerId: string;
  currentAmountCents: number;
  currency: string;
}) {
  const router = useRouter();
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const placeholder = (currentAmountCents / 100).toFixed(2);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setInlineError(null);

    const dollars = Number.parseFloat(amount);
    if (!Number.isFinite(dollars) || dollars <= 0) {
      setInlineError('Enter a counter amount greater than zero.');
      return;
    }
    const amountCents = Math.round(dollars * 100);
    if (amountCents < 1 || amountCents > OFFER_AMOUNT_MAX) {
      setInlineError('Enter a valid counter amount.');
      return;
    }

    startTransition(async () => {
      const result = await counterOffer(offerId, amountCents, message || undefined);
      if (result.ok) {
        onOpenChange(false);
        setAmount('');
        setMessage('');
        router.refresh();
        return;
      }
      const msg = result.detail ?? 'Could not send the counter offer. Please try again.';
      setInlineError(msg);
      toast.error(msg);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Counter offer</DialogTitle>
            <DialogDescription>
              Propose a different price. This replaces the current offer of{' '}
              {formatMoney(currentAmountCents, currency)}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-group py-group">
            <div className="space-y-snug">
              <Label htmlFor={`counter-amount-${offerId}`}>Your counter</Label>
              <MoneyInput
                id={`counter-amount-${offerId}`}
                min="0.01"
                placeholder={placeholder}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </div>

            <div className="space-y-snug">
              <Label htmlFor={`counter-message-${offerId}`}>Message (optional)</Label>
              <Textarea
                id={`counter-message-${offerId}`}
                placeholder="Add a note…"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={2000}
                rows={3}
              />
            </div>

            {inlineError ? (
              <p role="alert" className="text-body text-destructive">
                {inlineError}
              </p>
            ) : null}
          </div>

          <DialogFooter>
            <Button type="submit" disabled={isPending} aria-busy={isPending}>
              {/* Width-stable: the spinner and "Sending…" used to resize the button. */}
              <PendingLabel pending={isPending} pendingLabel="Sending…">
                Send counter
              </PendingLabel>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
