'use client';

// components/messages/ChatThread.tsx
//
// Full-page participant conversation. The server supplies the first history and
// contract context; Realtime appends messages and refreshes that context whenever
// a new contract event arrives. Contract threads read as an ordered ledger above
// the human chat, while listing enquiries keep the familiar bottom-anchored flow.
//
// TWO WAYS TO RENDER, ONE COMPONENT. Live (the default) is the thread above. `preview`
// is the same thread as a still picture, for the moment between a click in the inbox
// pane and the server's answer (`ThreadPane`): no channel, no read receipt, no
// attachment signing, and `inert` so nothing in it can be used. It is this component
// rather than a lookalike on purpose — the pane bars line up across a shared seam
// (`threadGeometry`), and a second drawing of the bar is a second chance to miss.
//
// A live thread also hands its history to the inbox when it leaves the screen
// (`InboxProvider.rememberThread`), which is what lets the next preview of it show
// real messages instead of placeholders.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { IntentLink as Link } from '@/components/ui/intent-link';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/ui/icon';
import { CaretLeftIcon, CaretRightIcon, ShieldCheckIcon } from '@/components/ui/icons';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useInboxActions } from '@/components/messages/InboxProvider';
import {
  isOptimisticMessage,
  useConversationRealtime,
} from '@/lib/realtime/useConversationRealtime';
import {
  markConversationRead,
  type ConversationItemSummary,
  type ConversationTradeSummary,
  type ConversationSaleSummary,
  type ConversationShipment,
  type MessageRow,
} from '@/lib/actions/messages';
import { StorageImage } from '@/components/ui/storage-image';
import { CURRENCY_CODE, formatMoney, itemImageUrl } from '@/lib/format';
import { Avatar } from '@/components/ui/avatar';
import { CashSaleStatusBadge } from '@/components/sales/CashSaleStatusBadge';
import { StateBadge } from '@/components/trade/StateBadge';
import { MessageComposer } from '@/components/messages/MessageComposer';
import { MESSAGE_COLUMN, MessageLog } from '@/components/messages/MessageLog';
import {
  MESSAGE_GUTTER,
  PANE_BAR_MIN_H,
} from '@/components/messages/threadGeometry';
import { cn } from '@/lib/utils';

export interface ChatThreadProps {
  conversationId: string;
  currentUserId: string;
  otherName: string | null;
  otherAvatarPath?: string | null;
  item: ConversationItemSummary | null;
  trade?: ConversationTradeSummary | null;
  sale?: ConversationSaleSummary | null;
  shipment?: ConversationShipment | null;
  /**
   * Server-rendered history used for the first paint and live-log baseline.
   *
   * `null` only with `preview`, when this thread has not been open in this tab and its
   * history is simply not known yet: the log draws placeholder bubbles rather than the
   * "No messages yet" line, which would be a false statement about a thread that has
   * messages.
   */
  initialMessages: MessageRow[] | null;
  /**
   * Draw the thread as a still picture of itself. See the module note. The real thread
   * replaces it within a round trip, so it must have no side effects to undo.
   */
  preview?: boolean;
}

/** Stable empty history: the realtime hook re-merges whenever this identity changes. */
const NO_MESSAGES: MessageRow[] = [];

export function ChatThread({
  conversationId,
  currentUserId,
  otherName,
  otherAvatarPath = null,
  item,
  trade = null,
  sale = null,
  shipment = null,
  initialMessages,
  preview = false,
}: ChatThreadProps) {
  const router = useRouter();
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Contract status, amount, fulfillment, and destination are Server Component
  // props. Debounce event bursts into one RSC refresh; Next merges the payload
  // without discarding the draft or this component's scroll state.
  const refreshContractContext = useCallback(
    (_message: MessageRow) => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = setTimeout(() => {
        refreshTimerRef.current = null;
        router.refresh();
      }, 100);
    },
    [router],
  );

  useEffect(
    () => () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    },
    [],
  );

  const {
    messages,
    historyReady,
    connectionStatus,
    addOptimistic,
    settleOptimistic,
  } = useConversationRealtime(conversationId, {
    initialMessages: initialMessages ?? NO_MESSAGES,
    onSystemMessage: refreshContractContext,
    enabled: !preview,
  });
  const historyKnown = initialMessages !== null;

  // HAND THE HISTORY TO THE INBOX ON THE WAY OUT, so the next time this thread is
  // clicked its preview shows these messages rather than placeholders. On unmount, not
  // on every change: nothing reads the copy while this thread is on screen, and the
  // inbox keeps it current with Realtime once it is off it. Placeholders for sends still
  // in flight stay behind — the copy is a record of what the server has.
  // The callbacks-only context, so a message in some OTHER conversation does not
  // re-render this one.
  const rememberThread = useInboxActions()?.rememberThread;
  const latestRef = useRef({ messages, shipment });
  useEffect(() => {
    latestRef.current = { messages, shipment };
  });
  useEffect(() => {
    if (preview || !rememberThread) return;
    return () => {
      rememberThread(conversationId, {
        messages: latestRef.current.messages.filter(
          (message) => !isOptimisticMessage(message),
        ),
        shipment: latestRef.current.shipment,
      });
    };
  }, [conversationId, preview, rememberThread]);

  const logRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const didPositionRef = useRef(false);
  const displayName = otherName?.trim() || 'NoDitto member';
  const itemThumb = item ? itemImageUrl(item.imagePath) : null;
  const underContract = Boolean(trade || sale);
  const subject = Boolean(item || underContract);
  const title = item ? item.title : trade ? `Trade with ${displayName}` : displayName;
  // A trade thread states the step it is waiting on, in the plan's own words: the
  // imperative when it is the viewer's ("Your move · Post your card"), the waiting
  // sentence otherwise. Read by `getConversationDetail`; absent on a preview.
  const tradeMove = trade?.nextMove ?? null;
  const tradeYourMove = tradeMove?.owner === 'you' || tradeMove?.owner === 'both';

  // Contract money always wins over listing FMV. A trade has no honest price to
  // show here without its Trade_Side_Value, and several simultaneous binder
  // contracts have no single amount, so both deliberately omit the figure.
  const price = sale
    ? sale.activeContractCount > 1
      ? null
      : formatMoney(sale.agreedPriceCents, sale.currency)
    : trade
      ? null
      : item?.priceCents != null
        ? formatMoney(item.priceCents, item.currency ?? CURRENCY_CODE)
        : null;

  // THE CONTRACT'S STATUS IS A BADGE, not a word in a muted sentence. A single live
  // sale renders `CashSaleStatusBadge` — the same one the inbox rows and the room
  // use, so the three cannot disagree about the same sale. Several active contracts
  // and a listing's own state (Reserved, Sold) stay as text: neither is a contract
  // status the badge knows.
  const saleBadge = sale && sale.activeContractCount === 1 ? sale.status : null;
  // THE SLOT THAT ANSWERS "WHERE DO I STAND" SHOULD NEVER BE BLANK.
  //
  // `saleBadge` fills it whenever a contract exists. On a listing enquiry nothing
  // did, so the bar showed a price and a name and left the most consequential fact
  // about the thread — that the price is an asking price and nothing is held — to a
  // muted line above the composer that members read past.
  //
  // This is deliberately in the BAR and not a band of its own: the bar is sticky and
  // already reserves two lines, so it is the one place this fact can get more
  // prominent without adding a rule that only one of the two panes has.
  //
  // It is not quite free, and the note in `PANE_BAR_MIN_H` is the thing to read before
  // touching this row. A Badge is 20px against the 22.4px `text-body` line beside it, so
  // the text sets the row height today; a taller badge would set it instead, and the
  // bar's height is what has to stay under the shared floor for the pane borders to
  // line up.
  //
  // `outline`, the quietest variant, matching `REFUNDED` in `CASH_SALE_STATUS_MAP`: a
  // hairline and no fill. The tinted tones mean "a contract is at this stage" and there
  // is no contract, so a tint would misreport the situation in the other direction.
  const showNoContract = Boolean(item) && !underContract;
  const statusText = trade
    ? tradeMove
      ? tradeYourMove
        ? `Your move · ${tradeMove.label}`
        : tradeMove.label
      : null
    : sale
    ? sale.activeContractCount > 1
      ? `${sale.activeContractCount} active contracts`
      : null
    : item?.status && item.status !== 'AVAILABLE'
      ? item.status.toLowerCase().replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
      : null;
  const offline = connectionStatus === 'error';
  // A trade's title already names the other trader, so the meta line does not repeat it.
  const meta = [statusText, subject && !trade ? displayName : null].filter(Boolean).join(' · ');

  const dock: {
    href: string;
    label: string;
    underContract: boolean;
  } | null = trade
    ? { href: `/trades/${trade.id}`, label: 'Open contract', underContract: true }
    : sale
      ? sale.activeContractCount > 1
        ? {
            href: sale.viewerRole === 'BUYER' ? '/purchases' : '/sales',
            label: 'View contracts',
            underContract: true,
          }
        : { href: `/sales/${sale.id}`, label: 'Open contract', underContract: true }
      : item
        ? {
            href: `/listings/${item.id}`,
            label: 'View listing',
            underContract: false,
          }
        : null;

  // Keep scrolling scoped to the log. A short contract ledger remains top-aligned
  // because it has no overflow; a long thread still opens at its newest message.
  //
  // A LAYOUT EFFECT, NOT A PASSIVE ONE. `useEffect` runs after the browser has painted,
  // so a client navigation into a long thread drew it scrolled to the TOP for one frame
  // and then snapped to the newest message — and every incoming message painted one
  // frame below the fold before the pin caught up. Pinning before paint means the
  // first frame the reader sees is already the right one.
  useLayoutEffect(() => {
    const log = logRef.current;
    if (!log) return;
    if (!didPositionRef.current || isNearBottomRef.current) {
      log.scrollTop = log.scrollHeight;
    }
    didPositionRef.current = true;
  }, [messages.length]);

  // Signed attachment URLs resolve after their rows mount. Preserve the bottom
  // pin through those intrinsic-content changes only while following the latest.
  //
  // THE LOG IS OBSERVED AS WELL AS ITS CONTENT. The content does not change size when
  // the BOX around it shrinks — the composer growing a line, an attachment chip or a
  // send error appearing above the field, the phone keyboard resizing the viewport —
  // and each of those cut the newest message off the bottom with nothing to re-pin it.
  useEffect(() => {
    const log = logRef.current;
    const content = contentRef.current;
    if (!log || !content || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (isNearBottomRef.current) log.scrollTop = log.scrollHeight;
    });
    observer.observe(content);
    observer.observe(log);
    return () => observer.disconnect();
  }, []);

  const inboundCount = useMemo(
    () =>
      messages.filter(
        (message) =>
          message.kind === 'USER' && message.sender_id !== currentUserId,
      ).length,
    [messages, currentUserId],
  );
  useEffect(() => {
    // A preview is not the member reading the thread yet; the real one that replaces
    // it writes the receipt.
    if (preview) return;
    void markConversationRead(conversationId);
  }, [conversationId, inboundCount, preview]);

  return (
    <section
      aria-label="Conversation"
      // ONE SURFACE FOR THE WHOLE COLUMN, at every width.
      //
      // This was `max-md:bg-card`, so on a desktop viewport the bar and the composer
      // were `--card` and the log between them fell through to the tinted page
      // background — three bands in one column, beside an inbox pane that is `--card`
      // throughout. Nothing was using the tint to separate anything: the bars already
      // carry borders, and `MessageLog`'s timeline markers are explicitly `bg-card` so
      // they can punch a hole in the rail behind them, which only lands on a card
      // surface. The phone was already correct; this is the desktop catching up.
      className="flex min-h-0 w-full flex-1 flex-col bg-card"
      // A preview is a picture: nothing in it can be focused, clicked or typed into,
      // with no visual change, so the swap to the live thread changes nothing you see.
      inert={preview || undefined}
      aria-busy={preview || undefined}
    >
      <header
        className={cn(
          'sticky top-0 z-10 flex shrink-0 items-center gap-cozy border-b bg-card py-2.5',
          // Shared with the inbox pane's bar so the two bottom borders are one line —
          // see the constant's own note. A phone has no seam and no inbox pane beside
          // it; there the back chevron (44px) simply makes the bar taller than this.
          PANE_BAR_MIN_H,
          MESSAGE_GUTTER,
        )}
      >
        <Link
          href="/messages"
          transitionTypes={['nav-back']}
          // `size-9 -ml-2.5`, down from `size-11 -ml-1.5`. On a 414px phone the bar
          // holds this, a thumbnail, a title block and an "Open contract" button;
          // a 44px chevron with 12px of gap after it was a fifth of the row for a
          // glyph 20px wide. 36px is the phone control height everywhere else in the
          // app and the negative margin pulls the hit area into the gutter, so the
          // title gains 14px and the chevron stays a comfortable target.
          className="-ml-2.5 -mr-2 inline-flex size-9 shrink-0 touch-manipulation items-center justify-center rounded-md border border-transparent text-foreground transition-colors hover:bg-foreground/5 focus:outline-none focus-visible:border-ring md:hidden"
          aria-label="Back to messages"
        >
          <Icon
            icon={CaretLeftIcon}
            className="size-5"
            aria-hidden
          />
        </Link>

        {/* 40px, the same footprint as the avatar it replaces on a listing thread, with
            the inset hairline the inbox rows draw instead of a 1px border box. */}
        {itemThumb ? (
          <StorageImage
            src={itemThumb}
            alt=""
            width={40}
            height={40}
            className="size-10 shrink-0 rounded-lg object-cover outline outline-1 -outline-offset-1 outline-foreground/[0.08]"
            loading="lazy"
          />
        ) : (
          <Avatar avatarPath={otherAvatarPath} displayName={displayName} size="md" />
        )}

        <div className="min-w-0 flex-1">
          {/* ONE LINE AT EVERY WIDTH. A two-line title on a phone made the bar a
              stack of three lines in which the third — price, status, counterparty —
              was the smallest and the most useful. Truncated, the title is still
              identifiable (the thumbnail beside it does half the work) and the
              status line gets read. The full title is one tap away in the room. */}
          <h2
            title={title}
            className="truncate text-lead font-semibold leading-tight tracking-tight"
          >
            {title}
          </h2>
          {/* A ROW, NOT A SENTENCE. Price as a figure, status as a badge, then the
              counterparty; the badge cannot live inside a truncating `<p>`, so this is
              flex with the text parts each truncating on their own. */}
          {/* `overflow-hidden`: the badges are `shrink-0`, so on a narrow phone the row
              ran past its column and the status badge was drawn under the dock button.
              On a phone the last 1rem fades, so a clipped badge reads as "more" rather
              than as a word cut in half. */}
          <div className="mt-0.5 flex min-w-0 items-center gap-snug overflow-hidden text-body text-muted-foreground max-sm:[mask-image:linear-gradient(to_right,black_calc(100%-1rem),transparent)]">
            {price ? (
              <span className="display-value shrink-0 font-semibold text-foreground">{price}</span>
            ) : null}
            {saleBadge ? <CashSaleStatusBadge status={saleBadge} className="shrink-0" /> : null}
            {trade?.state ? <StateBadge state={trade.state} className="shrink-0" /> : null}
            {/* Same weight as `CashSaleStatusBadge` above, deliberately. The two are
                mutually exclusive, so they never sit side by side — but they occupy
                one slot, and a member moving between threads sees them in the same
                place. A lighter weight here would read as an accident rather than as
                a distinction; `outline` against the filled tones already carries
                "this is not a live contract status". */}
            {showNoContract ? (
              <Badge variant="outline" className="shrink-0">
                No contract
              </Badge>
            ) : null}
            {/* On a phone a contract thread shows the status badge alone: the step
                label beside it ("Frozen for review") only ever fit as a cut-off word. */}
            {meta ? (
              <span className={cn('min-w-0 truncate', underContract && 'max-sm:hidden')}>
                {meta}
              </span>
            ) : null}
            {offline ? (
              <span className="shrink-0 text-destructive" role="status">
                Offline
              </span>
            ) : null}
          </div>
        </div>

        {/* TONAL, not outlined (2026-11-28): the bar names where the deal lives, and
            an outlined box beside the title read as a form control dropped into the
            chrome. The trailing caret says it goes somewhere. FILLED ONLY ON YOUR MOVE:
            then opening the room IS the next action, and the button is the way to it. */}
        {dock ? (
          <Button
            asChild
            variant={tradeYourMove ? 'default' : 'secondary'}
            size="sm"
            className="shrink-0 gap-tight pr-snug"
          >
            <Link href={dock.href} transitionTypes={['nav-forward']}>
              {/* "Open contract" is a quarter of a phone's bar; below `sm` the verb goes,
                  and the status line beside it gets the width back. */}
              {dock.label === 'Open contract' ? (
                <>
                  <span className="sm:hidden">Contract</span>
                  <span className="max-sm:hidden">Open contract</span>
                </>
              ) : (
                dock.label
              )}
              <Icon icon={CaretRightIcon} />
            </Link>
          </Button>
        ) : null}
      </header>

      <div
        ref={logRef}
        className={cn(
          // `pb-group`, the gap between runs (`MessageLog`), so the newest run sits as far
          // from the composer as from its own neighbour above.
          'min-h-0 flex-1 overflow-y-auto overscroll-contain pb-group pt-group',
          MESSAGE_GUTTER,
        )}
        role="log"
        aria-label={`Conversation with ${displayName}`}
        aria-live={historyReady && !preview ? 'polite' : 'off'}
        aria-busy={!historyReady || preview}
        onScroll={(event) => {
          const log = event.currentTarget;
          isNearBottomRef.current =
            log.scrollHeight - log.scrollTop - log.clientHeight < 80;
        }}
      >
        <div
          ref={contentRef}
          className={cn(
            MESSAGE_COLUMN,
            'flex min-h-full flex-col',
            // "Empty" is a fact about a KNOWN history. An unknown one is laid out the
            // way its messages will be, so the placeholders sit where the bubbles land.
            historyKnown && messages.length === 0
              ? 'justify-center'
              : underContract
                ? 'justify-start'
                : 'justify-end',
          )}
        >
          {historyKnown ? (
            <MessageLog
              conversationId={conversationId}
              messages={messages}
              currentUserId={currentUserId}
              counterpartyName={displayName}
              counterpartyAvatarPath={otherAvatarPath}
              emptyHint="No messages yet. Say hello to start the conversation."
              shipment={shipment}
              saleContext={
                sale
                  ? {
                      id: sale.id,
                      allowUnscopedLegacy: sale.contractCount === 1,
                      fromShopfront: sale.fromShopfront,
                      fulfillmentMethod: sale.fulfillmentMethod,
                    }
                  : null
              }
              showAvatars
              showReadReceipt
              signAttachments={!preview}
            />
          ) : null}
        </div>
      </div>

      {/* THE "NO CONTRACT YET" NOTE RIDES IN THE COMPOSER'S DOCK, ABOVE THE PILL, and
          that position is the one rule here that must not move.

          THE TOP OF THE PANE IS A SHARED SEAM AND THE BOTTOM IS NOT. The note was
          briefly moved directly under the subject bar — nearer the "View listing"
          button it explains — and that broke the layout. `InboxTwoPane` draws its own
          bar with the same `PANE_BAR_MIN_H` and `border-b` as this pane's header
          precisely so the two bottom borders read as ONE line across both panes. A
          band inserted under the header puts a second rule on this side only and
          pushes the log down, so the conversation starts lower than the thread list
          beside it — the "step down an edge" `threadGeometry` exists to prevent. The
          panes share no bottom edge, so the dock is free.

          IN THE DOCK, NOT A BAND OF ITS OWN (2026-11-28). It was a full-width tinted
          strip between the log and the composer: a third band in a column that is
          otherwise one white surface. As a centred line over the pill, with the
          shield that says "safety" rather than an (i) that says "footnote", it is
          read at the moment it matters, as you type. The always-visible statement of
          the same fact is the "No contract" badge in the bar — see `showNoContract`.

          `showNoContract`, not `dock && !dock.underContract`. Those two expressions
          are equivalent today — `dock.underContract` is false only on the `item`
          branch — and that is the problem: one fact with two derivations, which is
          the shape that drifts the moment a fourth `dock` branch appears. */}
      <MessageComposer
        conversationId={conversationId}
        // A preview can share the DOM with the thread it is replacing, which is hidden
        // but still mounted (`ThreadPane`), so the two field ids must differ.
        inputId={preview ? 'message-composer-preview' : 'message-composer'}
        contentClassName={MESSAGE_COLUMN}
        notice={
          showNoContract ? (
            <p className="flex items-center justify-center gap-tight text-center text-meta text-muted-foreground">
              <Icon icon={ShieldCheckIcon} className="size-3.5 shrink-0" />
              No contract yet. Messages don&apos;t reserve anything or hold payment.
            </p>
          ) : null
        }
        optimistic={{
          currentUserId,
          add: addOptimistic,
          settle: settleOptimistic,
        }}
      />
    </section>
  );
}
