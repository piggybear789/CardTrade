'use client';

// components/trade/TradeContract.tsx
//
// The flagship real-time Trade Contract view (Req 11), on the same three pieces as the
// cash sale and deal rooms:
//
//   header        2-way swap · value each side · You ⇄ Ada ✓ · Trade_State
//   ┌ your move ─────────────────────┬ chat ──────┐
//   └────────────────────────────────┴────────────┘
//   ●──●──○──○──○   Collateral Send Receive Accept Released
//   Swap · Collateral · Demo                          (collapsed rows)
//
// The action card holds `ActionBar`, which remains the single place trade actions are
// wired — the state machine decides what appears, not this component (Req 11.3, 11.4).
// The rail is `deriveTradeSteps`, which reads the same TradeFacts the state machine
// consumes, so the two can never disagree.
//
// All live state arrives over the realtime channel, so Trade_State and hold changes
// render without a reload (Req 11.2), including the connection indicator (Req 11.5,
// shown only while degraded) and the fraud outcome (Req 8.4).

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { IntentLink as Link } from '@/components/ui/intent-link';
import { toast } from 'sonner';

import { formatContractDateTime, formatMoney, itemImageUrl } from '@/lib/format';
import {
  deliveryNotesFromDetails,
  summarizeHandover,
} from '@/lib/handover/terms';
import { TradeCashLeg, type TradeCashLegView } from './TradeCashLeg';
import {
  getTradeDeliveryAddresses,
  retrySettleTradeCash,
  saveTradeDeliveryAddress,
  type TradeAddressView,
} from '@/lib/actions/trades';
import {
  DeliveryAddressPanel,
  InspectionCountdown,
} from '@/components/fulfilment';
import { SwapIdentityRequirement } from '@/components/deals/DealVerificationNotice';
import { inspectionHoldRisk } from '@/domain/fulfilment';
import { TRADE_INSPECTION_HOURS } from '@/domain/fulfilment/inspection';
import { ContractStepCard } from '@/components/contract/ContractStepCard';

import { DesktopOnly } from '@/components/layout/Breakpoint';
import { FadeSwap } from '@/components/motion/FadeSwap';
import { Button } from '@/components/ui/button';
import { ActionBar } from '@/components/trade/ActionBar';
import { TradeNegotiationPanel } from '@/components/trade/TradeNegotiationPanel';
import { HoldStatus } from '@/components/trade/HoldStatus';
import {
  SavedCardRow,
  type SavedCardStatus,
} from '@/components/payments/SavedCardRow';
import { tradeFeeCentsFor } from '@/domain/trade/tradeFee';
import { tradeAcceptCopy } from '@/lib/handover/terms';
import { HandoverChangeBanner, type HandoverChangeView } from '@/components/trade/HandoverChangeBanner';
import {
  resolveTradeSideValues,
  tradeAgreedValueCents,
} from '@/domain/trade/tradeSideValues';
import { ShippingDeadline } from '@/components/trade/ShippingDeadline';
import { StateBadge } from '@/components/trade/StateBadge';
import { TradeHandoverTermsEditor } from '@/components/trade/TradeHandoverTermsEditor';
import { ReportDialog } from '@/components/reports/ReportDialog';
import {
  DirectionsLink,
  MapThumb,
  SummaryFigures,
  SummaryItem,
  SummaryList,
  SummaryRow,
} from '@/components/contract/ContractSummary';
import { TradeHistory } from '@/components/trade/TradeHistory';
import {
  ContractActionCard,
  ContractConversationPanel,
  ContractDetailList,
  ContractDetailRow,
  DittoBondExplainer,
  ContractFocusProvider,
  ContractHeader,
  ContractLiveRow,
  ContractMoneyTable,
  ContractProgressRail,
  DisputeEvidencePanel,
  useContractConversation,
  useContractFocus,
  type ContractActionTone,
  type ContractEvent,
  type ContractExchangeItem,
  ContractProgressStrip,
  FundsHeldMark,
} from '@/components/contract';
import { isTradeHoldsPlaced } from '@/lib/lifecycle';
import { PendingLabel } from '@/components/ui/pending-label';
import {
  TRADE_SECTIONS,
  currentStep,
  derivePostageSteps,
  deriveTradeSteps,
  type ContractStep,
} from '@/domain/contract';
import { ensureTradeConversation } from '@/lib/actions/trades';
import { availableActions } from '@/domain/state-machine/actions';
import {
  useTradeRealtime,
  type TradeRealtimeSeed,
  type TradeRow,
  type TradeTransitionRow,
} from '@/lib/realtime/useTradeRealtime';
import { deriveHoldLegs } from '@/domain/state-machine/holdLegs';
import type {
  TradeFacts,
  TradeState,
  TradeViewerContext,
  TradeViewerRole,
} from '@/domain/state-machine/types';
import type { ReactNode } from 'react';
import type { DisputeEvidenceEntry } from '@/lib/actions/disputeEvidence';

/**
 * Derive the aggregate TradeFacts snapshot the state machine needs from the live trade
 * row + holds. Mirrors the server-side derivation (which lives in a server-only module)
 * so it can run in the browser. Shipment/receipt/acceptance legs come from the
 * per-trader timestamps; hold activity from the live holds; the terms legs from each
 * side's accepted version against the current one, so a counter-offer clears both.
 *
 * Keep this in step with `factsFromTrade` in `lib/actions/tradeLifecycleStore.ts`. The
 * duplication exists because that module is `server-only`, not because the two are
 * allowed to disagree.
 *
 * The two hold-derived legs are NOT duplicated: they come from `deriveHoldLegs` in the
 * pure layer, which the mobile step-plan endpoint reads too. See that module for why.
 */
function deriveFacts(
  trade: TradeRow,
  holds: { trader_id: string; status: string; created_at?: string }[],
): TradeFacts {
  const holdLegs = deriveHoldLegs(holds, trade.initiator_id, trade.counterpart_id);
  return {
    termsAccepted: {
      initiator: trade.initiator_terms_accepted_version === trade.terms_version,
      counterpart: trade.counterpart_terms_accepted_version === trade.terms_version,
    },
    shipped: {
      initiator: trade.initiator_shipped_at != null,
      counterpart: trade.counterpart_shipped_at != null,
    },
    received: {
      initiator: trade.initiator_received_at != null,
      counterpart: trade.counterpart_received_at != null,
    },
    accepted: {
      initiator: trade.initiator_accepted_at != null,
      counterpart: trade.counterpart_accepted_at != null,
    },
    handoverConfirmed: {
      initiator: trade.initiator_handover_confirmed_at != null,
      counterpart: trade.counterpart_handover_confirmed_at != null,
    },
    fulfilmentMethod: trade.handover_method,
    ...holdLegs,
  };
}

/** How loudly the action card should read for each Trade_State. */
// LOCKED IS NOT AN OUTCOME. It painted the dock green for both traders mid-trade,
// so the one who had to post and the one waiting looked the same; the "Holds placed"
// mark now carries the reassurance and the dock says whose move it is.
const STATE_TONE: Partial<Record<TradeState, ContractActionTone>> = {
  COMPLETED: 'success',
  DISPUTED: 'danger',
  FRAUD_RESOLVED: 'danger',
};

/**
 * One item on either side of the agreed swap.
 *
 * `isShopfront` is load-bearing for money, not presentation: a binder's `fmvCents`
 * is an indicative "from" price for a whole inventory, so it must never be summed
 * into a side value. See `resolveTradeSideValues`.
 */
export interface TradeGood {
  id: string;
  title: string;
  fmvCents: number;
  imagePath: string | null;
  /** The listing is a binder or bulk lot (0064), so `fmvCents` is a "from" price. */
  isShopfront?: boolean;
}

/** What each side agreed to hand over, resolved on the server. */
export interface TradeGoods {
  yours: TradeGood[];
  theirs: TradeGood[];
  cashAmountCents: number;
  /** Whether the viewer pays the cash or receives it. */
  cashDirection: 'incoming' | 'outgoing';
}

/** Summed `fmvCents` of one side, before the binder rule is applied. */
function sideGoodsCents(items: TradeGood[]): number {
  return items.reduce((total, item) => total + item.fmvCents, 0);
}

/** Map trade goods into the shared exchange-panel item shape. */
function toExchangeItems(items: TradeGood[]): ContractExchangeItem[] {
  return items.map((item) => {
    const url = itemImageUrl(item.imagePath);
    return {
      id: item.id,
      title: item.title,
      // A Multiple items listing's `fmvCents` is the whole inventory's "from" price,
      // not what this side is worth (0081, `resolveTradeSideValues`), so show none.
      valueCents: item.isShopfront ? null : item.fmvCents,
      images: url ? [url] : [],
    };
  });
}

/**
 * Name what is travelling in one direction, for a delivery lane.
 *
 * Titles rather than a count: "Pikachu · 2016 Evolutions" tells the reader which
 * parcel this lane is about, where "1 item" tells them nothing they did not
 * already know from the fact that a lane exists.
 */
function parcelLabel(items: TradeGood[] | undefined): string | null {
  if (!items || items.length === 0) return null;
  if (items.length <= 2) return items.map((item) => item.title).join(' · ');
  return `${items[0].title} and ${items.length - 1} more`;
}

/** Reputation summary for one trader, shown in the compact party line. */
export interface TradeParty {
  name: string;
  /** Avatar object path, or null. A PATH, not a URL. */
  avatarPath?: string | null;
  verified: boolean;
  rating: number | null;
  ratingCount: number;
  /** Optional social media handles keyed by platform slug (0085). */
  socialLinks?: Record<string, string> | null;
}

export interface TradeContractProps {
  tradeId: string;
  /** The two participants, resolved on the server from the trade row. */
  initiatorId: string;
  counterpartId: string;
  /** The viewer's role relative to this trade, resolved on the server. */
  viewerRole: TradeViewerRole;
  /**
   * The trade, its holds and its transition history as the server rendered them.
   *
   * The room paints from these immediately and swaps to live rows when the
   * Realtime channel connects. Without a seed the body waited on a client fetch,
   * so the server's work produced HTML with no contract in it.
   */
  seed?: TradeRealtimeSeed;
  /** The agreed goods and cash, so both traders can see the whole deal. */
  goods?: TradeGoods;
  /** Compact reputation context for both traders, resolved on the server. */
  participants?: { initiator: TradeParty; counterpart: TradeParty };
  /**
   * The viewer's saved card as the server already knew it. Seeds every
   * `SavedCardRow` in the room so the card block does not grow in under the
   * accept controls a moment after they paint.
   */
  paymentMethod?: SavedCardStatus | null;
  /**
   * The postal addresses as the server read them, for a posted trade. Seeds the
   * address panel so it paints final instead of "No address yet." followed by the
   * real address a fetch later. The room still re-reads on a state change.
   */
  initialAddresses?: TradeAddressView;
  /**
   * Whether the cash receiver can take payouts right now. Used to warn before
   * completion; after completion `manual_reconciliation` is the source of truth.
   */
  cashReceiverPayoutReady?: boolean;
  /**
   * The cash leg the platform holds (ESC-05/06), read under RLS by the page. Null for
   * a trade with no cash, or one agreed before the switch (the legacy notice renders).
   */
  cashLeg?: TradeCashLegView | null;
  /** An undecided meeting-change proposal on a COLLATERAL_PENDING trade (ESC-04). */
  handoverChange?: HandoverChangeView | null;
  /**
   * Slot for the Demo panel (task 15.3). The panel is a separate deliverable; this view
   * accepts it as a prop and mounts it in the collapsed detail rows.
   */
  demoPanel?: ReactNode;
  /**
   * Participant evidence on file, when this trade is DISPUTED (0082).
   *
   * Loaded by the page rather than fetched here — see the matching note on
   * `CashSaleViewProps`.
   */
  disputeEvidence?: DisputeEvidenceEntry[];
  /**
   * The review affordance for a finished trade — the "Leave a review" trigger,
   * or a marker saying one has already been left.
   *
   * A SLOT, because whether a review exists is a server read and this view is a
   * client component. It renders inside the action card rather than as a strip
   * under the room: on a completed trade "rate this" IS the next thing to do, so
   * it belongs in the one place that answers that question.
   */
  reviewAction?: ReactNode;
}

/** Banner when cash is waiting on payout setup or a failed transfer. */
function TradeCashSettlementNotice({
  trade,
  cashDirection,
  cashAmountCents,
  cashReceiverPayoutReady,
}: {
  trade: TradeRow;
  cashDirection: 'incoming' | 'outgoing';
  cashAmountCents: number;
  cashReceiverPayoutReady: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [cleared, setCleared] = useState(false);

  if (cashAmountCents <= 0 || cleared) return null;

  const pendingAfterComplete =
    trade.state === 'COMPLETED' && trade.manual_reconciliation;
  // Trades have no CANCELLED state — a failed hold simply never reaches
  // COLLATERAL_LOCKED — so only the two terminal states end the reminder.
  const waitingBeforeComplete =
    trade.state !== 'COMPLETED' &&
    trade.state !== 'FRAUD_RESOLVED' &&
    !cashReceiverPayoutReady;

  if (!pendingAfterComplete && !waitingBeforeComplete) return null;

  const iReceive = cashDirection === 'incoming';
  const amount = formatMoney(cashAmountCents, trade.currency);

  return (
    <div className="rounded-lg bg-muted/80 px-group py-cozy text-body">
      {pendingAfterComplete ? (
        <>
          <p className="font-medium">
            {iReceive
              ? `${amount} cash is waiting on your payout setup`
              : `${amount} cash is waiting on their payout setup`}
          </p>
          <p className="mt-tight text-muted-foreground">
            {iReceive
              ? // Says PAYOUT SETUP, not "DittoShield". That brand names the identity
                // check, which since 0069 is a different step — and one this member
                // has already passed, or they could not have entered the trade.
                'Finish payout setup so Stripe can pay the cash into your account, then retry.'
              : 'They need to finish payout setup before Stripe can move the cash. You can retry once they have.'}
          </p>
          <div className="mt-cozy flex flex-wrap gap-snug">
            {iReceive ? (
              <Button asChild size="sm" variant="secondary">
                <Link href="/profile?tab=payouts">Set up payouts</Link>
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              disabled={isPending}
              onClick={() => {
                startTransition(async () => {
                  const result = await retrySettleTradeCash(trade.id);
                  if (!result.ok) {
                    toast.error(
                      result.error === 'not-ready'
                        ? iReceive
                          ? 'Finish payout setup first, then try again.'
                          : 'They still need to finish payout setup.'
                        : 'Cash could not be settled yet. Try again shortly.',
                    );
                    return;
                  }
                  setCleared(true);
                  
                });
              }}
            >
              <PendingLabel pending={isPending} pendingLabel="Settling…" spinner={false}>
                Retry cash settlement
              </PendingLabel>
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="font-medium">
            {iReceive
              ? `Cash of ${amount} settles after you finish payout setup`
              : `Cash of ${amount} settles after they finish payout setup`}
          </p>
          <p className="mt-tight text-muted-foreground">
            You can keep trading. Stripe sends the cash once the receiver has set up payouts.
          </p>
          {iReceive ? (
            <Button asChild size="sm" variant="secondary" className="mt-cozy">
              <Link href="/profile?tab=payouts">Set up payouts</Link>
            </Button>
          ) : null}
        </>
      )}
    </div>
  );
}

/** True while either trader may still change face-to-face / postage terms. */
function canEditHandoverTerms(trade: TradeRow): boolean {
  return (
    (trade.state === 'NEGOTIATING' ||
      trade.state === 'COLLATERAL_PENDING' ||
      trade.state === 'COLLATERAL_LOCKED') &&
    trade.initiator_shipped_at == null &&
    trade.counterpart_shipped_at == null
  );
}

/** True when method-specific details (place or postage) are filled in. */
function areHandoverDetailsFilled(trade: TradeRow): boolean {
  if (trade.handover_method === 'IN_PERSON') {
    return Boolean(trade.meeting_location?.trim());
  }
  if (trade.handover_method === 'DELIVERY') {
    return trade.delivery_cost_cents != null;
  }
  return false;
}

// `TradeTrackingRefresh` WAS HERE. It asked the carrier about both parcels on a click,
// and it was removed rather than hidden: the route now asks on every visit to the room
// (`scheduleTradeTrackingCheck`) and Realtime delivers the answer, so a button could only
// ever duplicate work the page had already done. `syncTradeTracking` survives as the
// mobile API's entry point (`/api/mobile/trades/sync-tracking`); nothing on the web calls
// it now.

function trackingLabel(
  carrier: string | null | undefined,
  number: string | null | undefined,
): string {
  if (!carrier?.trim() || !number?.trim()) return 'Not shipped yet';
  return `${carrier.trim()} · ${number.trim()}`;
}

/**
 * DELIVERY terms as postage + free-text notes. Putting the whole
 * `delivery_details` blob under a bare "Delivery" label left the panel looking
 * empty when notes were blank — cash sales show cost as the value instead.
 */
function deliveryTermsRows(trade: TradeRow) {
  const cost = trade.delivery_cost_cents;
  const notes = deliveryNotesFromDetails(trade.delivery_details);
  return [
    {
      label: 'Postage',
      value:
        cost == null ? 'Not set' : cost === 0 ? 'Free' : formatMoney(cost, trade.currency),
      muted: cost == null,
    },
    ...(notes
      ? [{ label: 'Notes', hint: notes, value: '' as const }]
      : []),
  ];
}

/** Map state-machine audit rows onto the shared timeline shape. */
function toContractEvents(
  transitions: TradeTransitionRow[],
): ContractEvent[] {
  return transitions.map((row) => ({
    id: row.id,
    event: row.event,
    detail: `${row.from_state.replace(/_/g, ' ').toLowerCase()} → ${row.to_state
      .replace(/_/g, ' ')
      .toLowerCase()}`,
    created_at: row.created_at,
    actor_id: row.requested_by,
  }));
}

/**
 * WHERE ARE THE PARCELS — the posted trade's four-step plan, then the controls for
 * whichever step is live.
 *
 * ONE CARD, AND ALMOST NO PROSE. This briefly grew a "Now: before posting — step 1
 * of 4" header and a "What happens next" list underneath, and the three of them
 * said the same thing three ways: the rail marks the live step, the header named
 * it, and the list restated every step the rail had already drawn. The rail's
 * captions carry the sequence; the lanes below say whose move it is. Each step's
 * full sentence is still one tap away on its own tick.
 */
function TradePostagePlan({
  steps,
  deadline,
  children,
}: {
  steps: ContractStep[];
  /**
   * The dispatch clock, hung off the step it constrains.
   *
   * It used to be a full-width banner above the plan, where the deadline and the
   * step it is a deadline FOR were two unrelated blocks — the reader had to work
   * out that "post within 9 days" was about the second tick.
   */
  deadline?: ReactNode;
  /** The live step's own controls — the address lanes and tracking. */
  children: ReactNode;
}) {
  return (
    <section className="space-y-group surface rounded-xl bg-card p-group">
      <ContractProgressRail
        steps={steps}
        numbered
        captions
        annotations={deadline ? { 'postage-posted': deadline } : undefined}
      />
      {children}
    </section>
  );
}

/** Terms row — meeting / delivery, editable until first ship. */
function TradeTermsRow({
  trade,
  viewerRole,
  addresses,
  counterpartName,
  postageSteps,
  mineParcel,
  theirsParcel,
  deadline,
  exchange,
  money,
  footnote,
}: {
  /** The "You send" / "You get" summary rows, above the handover row. */
  exchange?: ReactNode;
  /** The "Money" summary row, after the handover row. */
  money?: ReactNode;
  /** One line under the rows: whether the terms can still change. */
  footnote?: ReactNode;
  trade: TradeRow;
  viewerRole: TradeViewerRole;
  /** Postal addresses the viewer is entitled to see. Posted trades only. */
  addresses: TradeAddressView;
  counterpartName: string;
  /** The four-step postage plan. Posted trades only. */
  postageSteps?: ContractStep[];
  /** What is coming to the viewer, named on its lane. */
  mineParcel?: string | null;
  /** What the viewer is posting out. */
  theirsParcel?: string | null;
  /**
   * The dispatch clock, when the trade has one.
   *
   * A PROP, because `ContractDetailList` renders only children whose type is
   * `ContractDetailRow` and drops everything else. This was passed as a
   * sibling of the rows, so it was silently discarded on every posted trade —
   * the same class of bug as the one recorded at the `TradeTermsRow` call
   * site, and the reason that list now logs what it drops. It belongs in Terms
   * regardless: the deadline is a term of the handover.
   *
   * Now rendered as a chip on the rail's "Posted" tick rather than as a banner.
   */
  deadline?: ReactNode;
}) {
  const editable = canEditHandoverTerms(trade);
  const summary = trade.handover_method
    ? summarizeHandover({
        handover_method: trade.handover_method,
        meeting_location: trade.meeting_location,
        delivery_cost_cents: trade.delivery_cost_cents,
        delivery_details: trade.delivery_details,
        currency: trade.currency,
      })
    : 'Not agreed yet';

  const myTracking = trackingLabel(
    viewerRole === 'INITIATOR'
      ? trade.initiator_tracking_carrier
      : trade.counterpart_tracking_carrier,
    viewerRole === 'INITIATOR'
      ? trade.initiator_tracking_number
      : trade.counterpart_tracking_number,
  );
  const theirTracking = trackingLabel(
    viewerRole === 'INITIATOR'
      ? trade.counterpart_tracking_carrier
      : trade.initiator_tracking_carrier,
    viewerRole === 'INITIATOR'
      ? trade.counterpart_tracking_number
      : trade.initiator_tracking_number,
  );

  return (
    <ContractDetailRow
      id={TRADE_SECTIONS.terms}
      aliases={[TRADE_SECTIONS.exchange]}
      // SUMMARY (UX review 2026-11-27): what is swapped, where and when, and the
      // money, as one fact sheet. Was Exchange and Terms.
      label="Summary"
      summary={summary}
      action={
        editable ? (
          <TradeHandoverTermsEditor
            trade={trade}
            triggerLabel={trade.handover_method ? 'Edit terms' : 'Set meeting'}
          />
        ) : null
      }
      contentClassName="space-y-cozy"
    >
      <SummaryList>
      {exchange}
      {trade.handover_method === null ? (
        <SummaryRow label="Handover">
          <p className="text-muted-foreground">
            Not agreed yet. Choose face to face or delivery, then fill in the details.
          </p>
        </SummaryRow>
      ) : trade.handover_method === 'IN_PERSON' ? (
        <SummaryRow label="Meet">
          {!areHandoverDetailsFilled(trade) ? (
            <p className="text-muted-foreground">No meeting place yet.</p>
          ) : (
            <div className="flex items-start gap-cozy">
              <MapThumb lat={trade.meeting_lat} lng={trade.meeting_lng} label={trade.meeting_location} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{trade.meeting_location}</p>
                <p className="text-meta text-muted-foreground" suppressHydrationWarning>
                  {formatContractDateTime(trade.meeting_at) ?? 'No time agreed yet'}
                </p>
                <DirectionsLink lat={trade.meeting_lat} lng={trade.meeting_lng} label={trade.meeting_location} />
              </div>
            </div>
          )}
        </SummaryRow>
      ) : (
        /* POSTED. The plan owns the tab: the four steps, then the live step's
           controls inside it, then what follows. Everything below used to be a
           flat stack of tables under the deadline, in no particular order and
           with no statement of where the trade had got to.

           The address lanes are deliberately NOT gated on
           `areHandoverDetailsFilled` (F40): an address must be settable before
           the postage cost is agreed, since you need to know where a parcel is
           going to price it. The old gate made the panel unreachable whenever
           `delivery_cost_cents` was null — which is exactly when you need it. */
        <SummaryRow label="Post">
        <TradePostagePlan steps={postageSteps ?? []} deadline={deadline}>
          {trade.delivery_cost_cents != null ? (
            <ContractMoneyTable
              ariaLabel="Postage terms"
              rows={deliveryTermsRows(trade)}
            />
          ) : null}

          <DeliveryAddressPanel
            mine={addresses.mine}
            theirs={addresses.theirs}
            // Four words. The lane's own chip already names who is being waited
            // on, so this only has to say why the address is not here yet.
            theirsPending={
              addresses.theirs
                ? null
                : trade.state === 'NEGOTIATING' ||
                    trade.state === 'COLLATERAL_PENDING'
                  ? 'Shared once collateral locks.'
                  : 'Not added yet.'
            }
            counterpartName={counterpartName}
            mineParcel={mineParcel}
            theirsParcel={theirsParcel}
            editable={editable}
            onSave={async (address) => {
              const result = await saveTradeDeliveryAddress(trade.id, address);
              return result.ok
                ? { ok: true as const }
                : {
                    ok: false as const,
                    message:
                      result.detail ??
                      'Could not save the address. Please try again.',
                  };
            }}
          />

          {/* NO REFRESH CONTROL. Opening this room asks both carriers by itself
              (`scheduleTradeTrackingCheck`, wired in the route), and the answer arrives
              over Realtime. A carrier-confirmed delivery is the only thing that can start
              an inspection clock — a trader's own word records receipt but never starts a
              clock that can end in a payout against them — and that is exactly why it
              should not have depended on somebody remembering to press a button. */}

          {/* Only once something is actually in the post. Two rows both reading
              "Not shipped yet" is a table whose entire content is that it has
              none — and the rail above already says so. */}
          {myTracking !== 'Not shipped yet' ||
          theirTracking !== 'Not shipped yet' ? (
            <ContractMoneyTable
              ariaLabel="Shipment tracking"
              rows={[
                {
                  label: 'Your tracking',
                  hint: myTracking,
                  value: '',
                  muted: myTracking === 'Not shipped yet',
                },
                {
                  label: 'Their tracking',
                  hint: theirTracking,
                  value: '',
                  muted: theirTracking === 'Not shipped yet',
                },
              ]}
            />
          ) : null}
        </TradePostagePlan>
        </SummaryRow>
      )}
      {money}
      </SummaryList>
      {footnote ? <p className="text-meta text-muted-foreground">{footnote}</p> : null}
    </ContractDetailRow>
  );
}

/**
 * The live Trade Contract view. Bootstrapped with the participants + viewer role from
 * the server; all live state comes from the realtime hook.
 *
 * SPLIT FROM ITS PROVIDER, matching `CashSaleView`. The room used to render
 * `ContractFocusProvider` itself, which meant anything in this component calling
 * `useContractFocus` read the default context instead of the provider's — and that
 * default is a deliberate no-op, so a focus button would have compiled, rendered, and
 * silently done nothing. The provider has to sit ABOVE the consumer.
 */
export function TradeContract(props: TradeContractProps) {
  return (
    <ContractFocusProvider>
      <TradeContractRoom {...props} />
    </ContractFocusProvider>
  );
}

function TradeContractRoom({
  tradeId,
  initiatorId,
  counterpartId,
  viewerRole,
  seed,
  goods,
  participants,
  paymentMethod = null,
  initialAddresses,
  cashReceiverPayoutReady = true,
  cashLeg = null,
  handoverChange = null,
  demoPanel,
  disputeEvidence = [],
  reviewAction,
}: TradeContractProps) {
  const { focusSection } = useContractFocus();
  const { trade, holds, transitions, connectionStatus } = useTradeRealtime(
    tradeId,
    seed,
  );

  const viewer = useMemo<TradeViewerContext | null>(() => {
    if (!trade) return null;
    return { role: viewerRole, facts: deriveFacts(trade, holds) };
  }, [trade, holds, viewerRole]);

  // Postal addresses are NOT on the trade row — that row is Realtime-published, and
  // an address has no business being broadcast. They are read through the
  // cookie-bound client so RLS decides disclosure, which means re-reading when the
  // state changes: the counterpart's address becomes visible at COLLATERAL_LOCKED,
  // and a realtime state change alone would not fetch it.
  const [addresses, setAddresses] = useState<TradeAddressView>(
    () => initialAddresses ?? { mine: null, theirs: null },
  );
  const isDeliveryTrade = trade?.handover_method === 'DELIVERY';
  const tradeState = trade?.state;

  const refreshAddresses = useCallback(async () => {
    if (!tradeId) return;
    const next = await getTradeDeliveryAddresses(tradeId);
    setAddresses(next);
  }, [tradeId]);

  // The state the seed was read in. The mount-time fetch is skipped when the server
  // already supplied the answer for this state; a later state change still re-reads,
  // because entering COLLATERAL_LOCKED is what unlocks the counterpart's address.
  const seededState = useRef(initialAddresses ? tradeState : undefined);
  useEffect(() => {
    if (!isDeliveryTrade) return;
    if (seededState.current !== undefined && seededState.current === tradeState) return;
    seededState.current = undefined;
    void refreshAddresses();
  }, [isDeliveryTrade, tradeState, refreshAddresses]);

  // How many actions the state machine permits the viewer right now — drives the
  // "no actions available" helper text (Req 11.4).
  const permittedActionCount =
    trade && viewer ? availableActions(trade.state, viewer).length : 0;

  // An accepted trade is a contract room just like a Cash_Sale or Deal, so it gets the
  // same participant-only chat. Trades accepted before the thread existed self-heal on
  // first view (demo-contract-ux Req 1, 2).
  const chat = useContractConversation(
    trade?.conversation_id ?? null,
    async () => {
      if (!trade) return null;
      const result = await ensureTradeConversation(trade.id);
      return result.ok ? result.conversationId : null;
    },
    { enabled: trade !== null },
  );

  const me = viewerRole === 'INITIATOR' ? participants?.initiator : participants?.counterpart;
  const them = viewerRole === 'INITIATOR' ? participants?.counterpart : participants?.initiator;
  const myUserId = viewerRole === 'INITIATOR' ? initiatorId : counterpartId;
  const theirName = them?.name ?? 'the other trader';

  // The inspection window, for the progress bar in the header and the phone's step
  // card. Null on every other step, which then fills by steps instead.
  const stepClock =
    trade?.state === 'INSPECTION' && trade.inspection_deadline_at
      ? {
          deadlineAt: trade.inspection_deadline_at,
          windowHours: TRADE_INSPECTION_HOURS,
          viewerMustAct: !(viewerRole === 'INITIATOR'
            ? trade.initiator_accepted_at
            : trade.counterpart_accepted_at),
        }
      : null;

  // The SAME rule that sizes the collateral and the charged fee. Disclosure has to
  // agree with the charge — that is the point of disclosing before charging — so this
  // reads the shared definition rather than summing the two sides itself. On a binder
  // trade the two sides are equal by construction, which is what the room says.
  const viewerIsInitiator = viewerRole === 'INITIATOR';
  const disclosedSides = resolveTradeSideValues({
    initiatorGoodsCents: sideGoodsCents(
      (viewerIsInitiator ? goods?.yours : goods?.theirs) ?? [],
    ),
    counterpartGoodsCents: sideGoodsCents(
      (viewerIsInitiator ? goods?.theirs : goods?.yours) ?? [],
    ),
    counterpartIsShopfront: ((viewerIsInitiator ? goods?.theirs : goods?.yours) ?? []).some(
      (item) => item.isShopfront,
    ),
  });
  const theirsValueCents = viewerIsInitiator
    ? disclosedSides.counterpartSideCents
    : disclosedSides.initiatorSideCents;

  // What the room HEADLINES. The per-side figures above still size collateral
  // and the fee; they are no longer set against each other as a headline, for
  // the reason in `tradeAgreedValueCents`.
  const agreedValueCents = tradeAgreedValueCents({
    declaredValueCents: trade?.declared_value_cents,
    initiatorSideCents: disclosedSides.initiatorSideCents,
    counterpartSideCents: disclosedSides.counterpartSideCents,
    cashAmountCents: goods?.cashAmountCents ?? 0,
  });

  // Each trader's fee is `TRADE_FEE_BPS` (2%) of what THEY receive, so the viewer's own fee is sized
  // from the other side's bundle plus any cash coming to them. Derived here rather
  // than read from `trade_fees`, because the fee has to be disclosed BEFORE it is
  // charged — the row does not exist until both sides have accepted.
  const cashCents = goods?.cashAmountCents ?? 0;
  const cashToMe = goods?.cashDirection === 'incoming' ? cashCents : 0;
  const myFeeCents = tradeFeeCentsFor(theirsValueCents + cashToMe, trade?.currency ?? null);
  const heldCents = holds.reduce((sum, hold) => sum + hold.amount_cents, 0);
  // The viewer's live hold, for the Summary's Money row.
  const myHold =
    holds.find((hold) => hold.trader_id === myUserId && hold.status === 'ACTIVE') ??
    holds.find((hold) => hold.trader_id === myUserId);

  // The soonest authorisation to lapse across both traders' collateral. If it falls
  // before the inspection deadline, the window outlives the thing backing it and the
  // room says so — silently shortening the window would remove a stated right, and
  // extending it would promise a guarantee the provider has already released.
  const earliestHoldExpiry = holds.reduce<string | null>((soonest, hold) => {
    if (hold.status !== 'ACTIVE' || !hold.expires_at) return soonest;
    if (!soonest) return hold.expires_at;
    return hold.expires_at < soonest ? hold.expires_at : soonest;
  }, null);
  const history = toContractEvents(transitions);
  const latestEvent = history.length > 0 ? history[history.length - 1] : null;

  const steps =
    trade && viewer
      ? deriveTradeSteps({
          state: trade.state,
          viewerRole,
          facts: viewer.facts,
          counterpartyName: theirName,
          addresses:
            trade.handover_method === 'DELIVERY'
              ? {
                  mine:
                    viewerRole === 'INITIATOR'
                      ? trade.initiator_delivery_address_configured
                      : trade.counterpart_delivery_address_configured,
                  theirs:
                    viewerRole === 'INITIATOR'
                      ? trade.counterpart_delivery_address_configured
                      : trade.initiator_delivery_address_configured,
                }
              : undefined,
        })
      : [];
  const step = currentStep(steps);

  // Whether each trader has an address on the contract, read from the row's own
  // configured flags rather than from `addresses` — the viewer is not entitled to
  // READ the counterparty's address until collateral locks, but they are always
  // entitled to know whether one exists, which is what gates posting.
  const addressLegs = trade
    ? {
        mine:
          viewerRole === 'INITIATOR'
            ? trade.initiator_delivery_address_configured
            : trade.counterpart_delivery_address_configured,
        theirs:
          viewerRole === 'INITIATOR'
            ? trade.counterpart_delivery_address_configured
            : trade.initiator_delivery_address_configured,
      }
    : { mine: false, theirs: false };

  // The postage journey, separate from the contract-wide plan above. See
  // `derivePostageSteps` for why the Terms tab does not reuse `steps`.
  const postageSteps =
    trade && viewer && trade.handover_method === 'DELIVERY'
      ? derivePostageSteps({
          state: trade.state,
          viewerRole,
          facts: viewer.facts,
          counterpartyName: theirName,
          addresses: addressLegs,
          cashLabel: cashToMe > 0 ? formatMoney(cashToMe, trade.currency) : null,
        })
      : undefined;

  return (
    <>
      {/* Height budget and the room's own inset, declared once — see the note in
          CashSaleView for the 5rem breakdown and why the frame is painted here
          rather than by the shell. At `lg` this is exactly the shell content
          box, so the header, action card and details/chat row divide it and the
          panes scroll internally instead of growing the page (F37). */}
      <div className="flex min-h-0 flex-1 flex-col gap-group md:px-group md:pt-group lg:h-[calc(100dvh-5rem-1px-env(safe-area-inset-top))] lg:flex-none">
        {/* Desktop only. Below `md` the room is a thread, and the chat bar
            already carries this title, value and counterparty — a second copy
            of them was the first 76px of every phone contract. */}
        <DesktopOnly>
          {/* The title names the COUNTERPARTY, not the contract type. "2-way
              trade" described every trade in the product, and plain "Trade"
              printed the same word the rail beside it was already showing. Who
              you are trading with is the one thing that distinguishes this room
              from the next one in the list.

              "2-way Trade" survives as the DOMAIN term in code and comments,
              where it does contrast with a cash sale and a deal. */}
          <ContractHeader
            money={
              // `trade &&` as well as `goods`: a figure with no currency in scope is
              // exactly the thing this migration exists to stop, so show nothing
              // rather than fall back to a default denomination.
              goods && trade ? formatMoney(agreedValueCents, trade.currency) : undefined
            }
            // A SENTENCE, NOT A DIAGRAM. This was `You ⇄ test`, two avatar chips
            // with shields and a glyph between them, which spent the whole left
            // half of the strip restating something the reader already knows —
            // that they are in this trade — and named the counterparty in the
            // same weight as the word "You". Who you are trading with is the
            // heading. Their verification and rating are on the Exchange cards,
            // beside the goods those figures are meant to qualify.
            title={them ? `Trade with ${them.name}` : 'Trade'}
            status={trade ? <StateBadge state={trade.state} /> : null}
            assurance={trade && isTradeHoldsPlaced(trade.state) ? <FundsHeldMark kind="holds" /> : null}
            progress={<ContractProgressStrip steps={steps} clock={stepClock} />}
            connectionStatus={connectionStatus}
          />
        </DesktopOnly>

        {/* Seeded from the server, so this is only ever null if the room is
            mounted without one. It used to be null on every open — the hook
            started at `null` and this gate threw away five server queries, so
            the contract did not exist until hydration had finished and a client
            fetch had returned. `app/(workspace)/trades/[id]/loading.tsx` had
            already gone by then, which is what made the room feel like it
            arrived late. */}
        {trade === null ? null : (
          <>
            {trade.state === 'NEGOTIATING' && me && them ? (
              <SwapIdentityRequirement
                youVerified={me.verified}
                theyVerified={them.verified}
                theirName={them.name}
              />
            ) : null}

            {goods && cashLeg ? (
              <TradeCashLeg
                trade={trade}
                leg={cashLeg}
                cashDirection={goods.cashDirection}
                cashAmountCents={goods.cashAmountCents}
                cashReceiverPayoutReady={cashReceiverPayoutReady}
              />
            ) : goods ? (
              <TradeCashSettlementNotice
                trade={trade}
                cashDirection={goods.cashDirection}
                cashAmountCents={goods.cashAmountCents}
                cashReceiverPayoutReady={cashReceiverPayoutReady}
              />
            ) : null}

            {/* The inspection clock. A deadline that exists but is never shown is a
                trap, and until 0057 a trade had no deadline at all: an unresponsive
                counterpart parked both traders' collateral until the card
                authorisation lapsed, which removes the guarantee rather than
                resolving anything. */}
            {trade.state === 'INSPECTION' ? (
              <InspectionCountdown
                deadlineAt={trade.inspection_deadline_at}
                viewerMustAct={
                  !(viewerRole === 'INITIATOR'
                    ? trade.initiator_accepted_at
                    : trade.counterpart_accepted_at)
                }
                holdRisk={inspectionHoldRisk(
                  trade.inspection_deadline_at,
                  earliestHoldExpiry,
                )}
                expiryConsequence="If nobody acts, the trade completes on its own and both holds are released."
                hideOnPhone
              />
            ) : null}

            <ContractLiveRow
              detailsTitle="Trade"
              detailsMeta={
                <>
                  <StateBadge state={trade.state} />
                  {goods ? (
                    <span className="display-value text-foreground">
                      {formatMoney(agreedValueCents, trade.currency)}
                    </span>
                  ) : null}
                </>
              }
              conversation={
                <ContractConversationPanel
                  conversationId={chat.conversationId}
                  currentUserId={myUserId}
                  counterpartyName={theirName}
                  counterpartyAvatarPath={them?.avatarPath}
                  counterparty={
                    them
                      ? { verified: them.verified, rating: them.rating, ratingCount: them.ratingCount }
                      : null
                  }
                  backHref="/trades"
                  status={<StateBadge state={trade.state} />}
                  // No "Holds placed" here (UX review 2026-11-27): on a phone this
                  // bar is the whole top of the room, and the timeline already
                  // records the holds. The bar keeps the item, price and status.
                  progress={
                    <ContractStepCard
                      steps={steps}
                      thumb={itemImageUrl(
                        (goods?.yours[0] ?? goods?.theirs[0])?.imagePath ?? null,
                      )}
                      waitingFor={theirName}
                      clock={stepClock}
                    />
                  }
                  subject={{
                    title: (goods?.yours[0] ?? goods?.theirs[0])?.title ?? 'Trade',
                    thumb: itemImageUrl(
                      (goods?.yours[0] ?? goods?.theirs[0])?.imagePath ?? null,
                    ),
                    price: goods ? formatMoney(agreedValueCents, trade.currency) : null,
                  }}
                  placeholder="Message about the trade…"
                  emptyHint="Use chat to coordinate shipping and receipt."
                  failed={chat.failed}
                  onRetry={chat.retry}
                  // Reporting is about the counterparty, so it sits with them
                  // in the subject bar rather than in the action dock, whose
                  // menu is for the contract's current step.
                  menu={
                    trade.state !== 'NEGOTIATING' ? (
                      <ReportDialog
                        targetType="user"
                        targetId={
                          viewerRole === 'INITIATOR' ? counterpartId : initiatorId
                        }
                        triggerLabel={`Report ${theirName}`}
                      />
                    ) : null
                  }
                  actions={
                    <FadeSwap id={`${trade.state}:${step?.id ?? 'complete'}`}>
                    {/* The negotiation panel gets the dock to itself. Its card row is full
                        width, which leaves the step's title no room beside it. */}
                    {viewer && trade.state === 'NEGOTIATING' ? (
                      <div className="px-cozy py-snug">
                        <TradeNegotiationPanel
                          tradeId={tradeId}
                          viewer={viewer}
                          counterpartyId={
                            viewerRole === 'INITIATOR' ? counterpartId : initiatorId
                          }
                          counterpartyName={theirName}
                          termsVersion={trade.terms_version}
                          terms={{
                            cashAmountCents: trade.cash_amount_cents,
                            cashDirection: trade.cash_direction,
                            handoverMethod: trade.handover_method,
                            meetingLocation: trade.meeting_location,
                            meetingLat: trade.meeting_lat,
                            meetingLng: trade.meeting_lng,
                            meetingPlaceId: trade.meeting_place_id,
                            meetingAt: trade.meeting_at,
                            deliveryDetails: trade.delivery_details,
                            deliveryCostCents: trade.delivery_cost_cents,
                            offerMessage: trade.offer_message,
                            counterpartGoodsDescription: trade.counterpart_goods_description,
                          }}
                          paymentMethod={paymentMethod}
                          // Collateral is sized on what the viewer RECEIVES, which is
                          // `theirsValueCents` — the same `resolveTradeSideValues`
                          // output `placeBondsForAgreedTrade` bonds against. Withheld
                          // entirely when a side is unvalued, because that trade is
                          // refused at placement and quoting $0.00 would promise a
                          // free hold on a trade that cannot start.
                          acceptCost={
                            goods && theirsValueCents > 0
                              ? {
                                  feeText: formatMoney(myFeeCents, trade.currency),
                                  feeLabel: 'NoDitto fee',
                                  collateralText: formatMoney(
                                    theirsValueCents,
                                    trade.currency,
                                  ),
                                  // One builder for the dialog's sentences (design
                                  // §1.12) so they cannot drift from the constants.
                                  copy: tradeAcceptCopy({
                                    cashMinor: 0,
                                    payerIsViewer: false,
                                    bondMinor: theirsValueCents,
                                    currency: trade.currency,
                                  }),
                                }
                              : null
                          }
                          liveUpdates={connectionStatus === 'live'}
                        />
                      </div>
                    ) : (
                    <ContractActionCard
                      appearance="dock"
                      step={step}
                      waitingFor={theirName}
                      tone={STATE_TONE[trade.state]}
                      // An outcome to read, not a control — it was a paragraph
                      // child, which now lands in the button column.
                      note={
                        trade.state === 'FRAUD_RESOLVED'
                          ? "The other trader's deposit was paid to you."
                          : undefined
                      }
                    >
                      {viewer &&
                      trade.state === 'COLLATERAL_PENDING' &&
                      permittedActionCount === 0 ? (
                        <SavedCardRow
                          data-dock="block"
                          initialStatus={paymentMethod}
                          className="w-full sm:max-w-sm"
                        />
                      ) : null}

                      {handoverChange && trade.state === 'COLLATERAL_PENDING' ? (
                        <HandoverChangeBanner
                          data-dock="block"
                          change={handoverChange}
                          viewerId={viewerRole === 'INITIATOR' ? initiatorId : counterpartId}
                          otherName={them?.name ?? 'The other trader'}
                          current={{ meetingLocation: trade.meeting_location, meetingAt: trade.meeting_at }}
                        />
                      ) : null}
                      {viewer && trade.state !== 'NEGOTIATING' && permittedActionCount > 0 ? (
                        <ActionBar
                          tradeId={tradeId}
                          state={trade.state}
                          viewer={viewer}
                          handoverMethod={trade.handover_method}
                          counterpartName={them?.name}
                          // Nobody should be posting a card to an address they do not
                          // have. The shipment dialog says so rather than failing later.
                          recipientAddressKnown={
                            trade.handover_method !== 'DELIVERY' ||
                            addresses.theirs !== null
                          }
                          paymentMethod={paymentMethod}
                        />
                      ) : null}

                      {/* BOTH TRADERS GET A WAY IN — see the matching note in
                          CashSaleView. In DISPUTED the ActionBar offers only "Report
                          fraud", which is an escalation, so without this the accused
                          trader's only visible control was to counter-accuse. */}
                      {trade.state === 'DISPUTED' ? (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => focusSection(TRADE_SECTIONS.dispute)}
                        >

                          {trade.dispute_raised_by === myUserId
                            ? 'Review the dispute'
                            : 'Respond to the dispute'}
                        </Button>
                      ) : null}

                      {trade.state === 'COMPLETED' ? reviewAction : null}
                    </ContractActionCard>
                    )}
                    </FadeSwap>
                  }
                />
              }
            >
              <ContractDetailList>

              {/* CALLED, NOT RENDERED — and that is the fix, not a style choice.
                  `ContractDetailList` selects its rows with
                  `child.type === ContractDetailRow`, so `<TradeTermsRow />` (whose type
                  is `TradeTermsRow`) was silently discarded and this entire tab
                  disappeared, taking the delivery-address panel with it. A posted trade
                  past collateral then demanded an address it gave no way to add.
                  Invoking the helper makes the child the `ContractDetailRow` it
                  returns. `ContractDetailList` now also logs anything it drops. */}
              {trade
                ? TradeTermsRow({
                    trade,
                    // Exchange and Terms are ONE tab (2026-11-27): each was half a
                    // panel, and both are the agreed terms (what, then where).
                    exchange: goods ? (
                      <>
                  {/* On a binder trade the listing on the other side is an
                      inventory, not the goods — so the panel below would show a
                      binder title and a "from" price where the actual cards belong.
                      This is the statement of what changes hands, it is part of the
                      terms, and it is what an arbitrator reads. */}
                  {trade.counterpart_goods_description ? (
                    <div className="mb-cozy space-y-snug text-body">
                      <p className="font-medium">
                        {viewerRole === 'INITIATOR'
                          ? 'Cards you are getting from their listing'
                          : 'Cards you are giving from your listing'}
                      </p>
                      <p className="whitespace-pre-wrap break-words text-pretty text-muted-foreground">
                        {trade.counterpart_goods_description}
                      </p>
                      <p className="text-body text-muted-foreground">
                        This listing has multiple items, so nothing in it is held.
                        This description is what the two of you agreed to swap.
                      </p>
                    </div>
                  ) : null}

                  {/* No standalone identity disclosure. "You are dealing with
                      <name>" sat above the ledger on every visit to Exchange,
                      restating what each side of that ledger now says for
                      itself with an "Identity verified" line under the trader's
                      name. One banner, permanently, for a fact already on
                      screen twice. */}
                  {/* ONE LEDGER (UX review 2026-11-27): what you send, then what you
                      get, in a single box. The names and ID badges it used to repeat
                      are in the header and the chat bar. */}
                  <SummaryRow label="You send">
                    <div className="space-y-snug">
                      {goods.yours.length === 0 && goods.cashDirection !== 'outgoing' ? (
                        <p className="text-muted-foreground">You are putting up no goods.</p>
                      ) : null}
                      {toExchangeItems(goods.yours).map((item) => (
                        <SummaryItem
                          key={item.id}
                          title={item.title}
                          subtitle={item.subtitle}
                          images={item.images}
                          valueCents={item.valueCents}
                          currency={trade.currency}
                        />
                      ))}
                      {goods.cashDirection === 'outgoing' && goods.cashAmountCents > 0 ? (
                        <SummaryFigures rows={[{ label: 'Cash you pay via Stripe', value: formatMoney(goods.cashAmountCents, trade.currency) }]} />
                      ) : null}
                    </div>
                  </SummaryRow>
                  <SummaryRow label="You get">
                    <div className="space-y-snug">
                      {goods.theirs.length === 0 && goods.cashDirection !== 'incoming' ? (
                        <p className="text-muted-foreground">They are putting up no goods.</p>
                      ) : null}
                      {toExchangeItems(goods.theirs).map((item) => (
                        <SummaryItem
                          key={item.id}
                          title={item.title}
                          subtitle={[`From ${theirName}`, item.subtitle].filter(Boolean).join(' · ')}
                          images={item.images}
                          valueCents={item.valueCents}
                          currency={trade.currency}
                        />
                      ))}
                      {goods.cashDirection === 'incoming' && goods.cashAmountCents > 0 ? (
                        <SummaryFigures rows={[{ label: 'Cash they pay via Stripe', value: formatMoney(goods.cashAmountCents, trade.currency) }]} />
                      ) : null}
                    </div>
                  </SummaryRow>
                      </>
                    ) : null,
                    money: goods ? (
                      <SummaryRow label="Money">
                        <SummaryFigures
                          rows={[
                            // The Trade_Fee this viewer pays; no row when it is 0.
                            ...(myFeeCents > 0
                              ? [{ label: 'Your NoDitto fee', value: formatMoney(myFeeCents, trade.currency) }]
                              : []),
                            ...(goods.cashAmountCents > 0
                              ? []
                              : [{ label: 'Cash', value: 'None either way', muted: true }]),
                            ...(myHold
                              ? [{
                                  label: myHold.status === 'ACTIVE' ? 'On hold on your card' : 'Your hold',
                                  value: formatMoney(myHold.amount_cents, trade.currency),
                                }]
                              : []),
                          ]}
                        />
                      </SummaryRow>
                    ) : null,
                    footnote: goods ? (
                      <>
                        {trade.state === 'NEGOTIATING'
                          ? 'Either of you can still counter these terms. Nothing is held until you both accept the same version.'
                          : 'You both agreed to this swap, so it is locked in.'}
                        {goods.cashAmountCents > 0
                          ? ' Stripe settles the cash once the trade completes, so whoever receives it needs payout details on file.'
                          : null}
                      </>
                    ) : null,
                    viewerRole,
                    addresses,
                    counterpartName: theirName,
                    postageSteps,
                    // The lane TO the viewer carries what they receive, which is
                    // the counterparty's side of the swap — not their own.
                    mineParcel: parcelLabel(goods?.theirs),
                    theirsParcel: parcelLabel(goods?.yours),
                    // Renders nothing for IN_PERSON, which has no deadline and
                    // never races the ~7-day collateral authorisation window.
                    deadline: (
                      <ShippingDeadline
                        compact
                        deadlineAt={trade.shipping_deadline_at}
                        overdueAt={trade.shipping_overdue_at}
                        viewerShipped={Boolean(
                          viewerRole === 'INITIATOR'
                            ? trade.initiator_shipped_at
                            : trade.counterpart_shipped_at,
                        )}
                        counterpartShipped={Boolean(
                          viewerRole === 'INITIATOR'
                            ? trade.counterpart_shipped_at
                            : trade.initiator_shipped_at,
                        )}
                      />
                    ),
                  })
                : null}

              {/* NO PAYMENT TAB. It held one figure and said it twice — a
                  "Cash amount" row and a "You pay via Stripe" row printing the
                  same number with two labels — and the Exchange ledger beside
                  it was already showing that cash as a line in the column that
                  pays it. A whole tab, one tap away, to restate the first tab.
                  Its only non-duplicated fact was that Stripe settles on
                  completion and the receiver needs payout details, which is now
                  the second sentence of the Exchange footnote. On a
                  goods-for-goods trade the tab said "No cash component" — a tab
                  whose entire content was that it had none.

                  Sections are now: Exchange, Terms, Collateral, History. */}
              <ContractDetailRow
                id={TRADE_SECTIONS.collateral}
                label="Collateral"
                // One line, and it sets up the table below it. It used to run
                // to two sentences restating what the tab is called, while the
                // fact a reader actually wants — is my money gone? — was three
                // paragraphs further down.
                // No explainer line: the hold summary at the top of the tab now
                // says "A temporary hold, not a payment" beside the amount.
                summary={
                  holds.length === 0
                    ? 'Nothing on the line yet'
                    : `${formatMoney(heldCents, trade.currency)} across ${holds.length} hold${
                        holds.length === 1 ? '' : 's'
                      }`
                }
                contentClassName="gap-cozy"
              >
                {/* THE FACTS BEFORE THE EXPLANATION. This was the other way
                    round, so opening "Collateral" — to find out what is on the
                    line — began with a tutorial and put the actual holds last.
                    Both traders bond now; the verified exemption is gone,
                    because it left every trade with no collateral and made a
                    dispute or fraud finding unpayable. See
                    `domain/bond/bondPolicy.ts`. */}
                <HoldStatus
                  holds={holds}
                  initiatorId={initiatorId}
                  counterpartId={counterpartId}
                  viewerRole={viewerRole}
                  counterpartName={theirName}
                  currency={trade.currency}
                />
                <DittoBondExplainer counterpartName={theirName} />
              </ContractDetailRow>

              {/* Dispute evidence (0082). Only while disputed or resolved — see the
                  matching note in CashSaleView. */}
              {trade && (trade.state === 'DISPUTED' || trade.state === 'FRAUD_RESOLVED') ? (
                <ContractDetailRow
                  id={TRADE_SECTIONS.dispute}
                  label="Dispute"
                  variant="destructive"
                  summary={
                    disputeEvidence.length > 0
                      ? `${disputeEvidence.length} submission${disputeEvidence.length === 1 ? '' : 's'}`
                      : 'Nothing submitted yet'
                  }
                >
                  <DisputeEvidencePanel
                    caseKind="TRADE"
                    caseRef={trade.id}
                    entries={disputeEvidence}
                    disputeReason={trade.dispute_reason}
                    disputedAt={trade.disputed_at}
                    raisedByName={
                      trade.dispute_raised_by
                        ? trade.dispute_raised_by === myUserId
                          ? 'you'
                          : theirName
                        : null
                    }
                    canSubmit={trade.state === 'DISPUTED'}
                  />
                </ContractDetailRow>
              ) : null}

              <ContractDetailRow
                label="History"
                summary={
                  latestEvent
                    ? `${history.length} events · ${latestEvent.event
                        .toLowerCase()
                        .replace(/_/g, ' ')}`
                    : 'Nothing has happened yet'
                }
              >
                <TradeHistory
                  events={history}
                  myUserId={myUserId}
                  counterpartId={viewerRole === 'INITIATOR' ? counterpartId : initiatorId}
                  counterpartName={theirName}
                  steps={steps}
                  nowUntil={stepClock?.deadlineAt ?? null}
                  holdAmountCents={holds[0]?.amount_cents ?? null}
                  currency={trade.currency}
                />
              </ContractDetailRow>

              {demoPanel ? (
                <ContractDetailRow label="Demo" summary="Fire simulated Stripe webhooks">
                  {demoPanel}
                </ContractDetailRow>
              ) : null}
            </ContractDetailList>
            </ContractLiveRow>
          </>
        )}
      </div>
    </>
  );
}
