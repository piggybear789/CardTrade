'use client';

// components/listings/WatchButton.tsx
//
// Client entry point for saving / un-saving an item to the caller's WATCHLIST
// (Phase 4). It calls the `toggleWatch` server action inside a transition and
// optimistically flips the local watching state so the UI feels instant, then
// reconciles with the action result (rolling back on failure). Feedback is
// surfaced with a sonner toast.
//
// Visual variants:
//   * `icon`    — quiet glyph in listing chrome (catalog cards, detail header).
//   * `labeled` — full "Save" / "Saved" button.
//   * `action`  — round chip + label below (item detail action row).
//
// Visibility (authenticated, non-owner) is decided by the caller; the action
// re-enforces authentication, so this component only drives the interaction.

import { useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Icon } from '@/components/ui/icon';
import { HeartIcon } from '@/components/ui/icons';

import { ListingActionIcon } from '@/components/listings/ListingActionIcon';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { toggleWatch } from '@/lib/actions/watchlist';

/** Human-readable messages for the toggle-watch action error codes. */
const ERROR_MESSAGES: Record<string, string> = {
  unauthenticated: 'Please sign in to save this item.',
  'persistence-error': 'Could not update your saved items. Please try again.',
};

export interface WatchButtonProps {
  itemId: string;
  /** The server-computed initial watching state. */
  initialWatching: boolean;
  /**
   * `labeled` — full "Save"/"Saved" button;
   * `icon` — quiet glyph in listing chrome;
   * `action` — round chip + label (item detail action row).
   */
  variant?: 'labeled' | 'icon' | 'action';
  className?: string;
  /**
   * How many members have saved the item, drawn beside the heart (`icon` variant).
   * The server's figure; the member's own toggle is applied on top so the number
   * moves with the heart rather than waiting for a reload.
   */
  count?: number;
}

/**
 * A heart toggle that saves / un-saves {@link itemId} for the current user.
 * Optimistically toggles, calls {@link toggleWatch}, and reconciles the result.
 */
export function WatchButton({
  itemId,
  initialWatching,
  variant = 'labeled',
  className,
  count,
}: WatchButtonProps) {
  const [watching, setWatching] = useState(initialWatching);
  const [isPending, startTransition] = useTransition();
  // NEVER DISABLED WHILE SAVING. The heart flips on the tap and the request runs
  // behind it; greying the button out for the round trip was the only visible lag.
  // A second tap before the first answer is fine: Server Actions run one at a time,
  // in order, so two toggles land as two toggles. Only the NEWEST request's answer
  // is applied, so an older reply can never flip the heart back under the member.
  const latestRequest = useRef(0);
  // What the server last CONFIRMED, from every successful reply, older ones included.
  // A failure rolls back to this, never to the value an earlier tap showed, which the
  // server may never have saved.
  const confirmed = useRef(initialWatching);
  // A failure inside a burst of taps whose last reply succeeded still has to be said:
  // `toggleWatch` toggles, so a lost tap changes what the heart ends up meaning.
  const burstError = useRef<string | null>(null);

  function handleToggle() {
    setWatching((current) => !current);
    const request = ++latestRequest.current;

    startTransition(async () => {
      const result = await toggleWatch(itemId);
      if (result.ok) confirmed.current = result.watching;
      else burstError.current = result.error;
      if (request !== latestRequest.current) return;

      const failure = burstError.current;
      burstError.current = null;
      // The newest reply settles it: the server's answer on success, the last
      // confirmed state on failure.
      setWatching(result.ok ? result.watching : confirmed.current);
      if (failure !== null) {
        toast.error(ERROR_MESSAGES[failure] ?? 'Unable to update your saved items.');
      }
    });
  }

  const label = watching ? 'Saved' : 'Save';

  if (variant === 'action') {
    return (
      <ListingActionIcon
        icon={HeartIcon}
        label={label}
        onClick={handleToggle}
        aria-pressed={watching}
        aria-label={watching ? 'Remove from saved items' : 'Save item'}
        aria-busy={isPending}
        className={cn(
          watching && '[&_svg]:fill-destructive [&_svg]:text-destructive',
          className,
        )}
      />
    );
  }

  if (variant === 'icon') {
    const shown =
      count === undefined ? 0 : Math.max(0, count + Number(watching) - Number(initialWatching));
    return (
      <button
        type="button"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          handleToggle();
        }}
        aria-pressed={watching}
        aria-label={`${watching ? 'Remove from saved items' : 'Save item'}${
          shown > 0 ? `, saved by ${shown}` : ''
        }`}
        aria-busy={isPending}
        className={cn(
          // Same weight as the watching count: a glyph in the chrome, not a
          // chip on the photo. 闲鱼 keeps the artwork clean and puts 收藏
          // with the price / want-count.
          'relative inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors after:absolute md:after:-inset-2 hover:text-foreground border border-transparent focus:outline-none focus-visible:border-ring disabled:opacity-60 md:size-8',
          className,
        )}
      >
        {/* THE SAVED COLOUR LIVES ON THE GLYPH, NOT THE BUTTON. Callers restyle
            the button's text colour for their surface — the catalog chip passes
            `text-foreground`, the phone buyer bar `text-muted-foreground` — and
            `cn()` resolves the later of two text colours, so a `text-destructive`
            on the button lost to every caller that set one. `fill-current` then
            filled the heart with the winner: black on the catalog, grey on the
            listing bar, red only where nobody passed a colour. A class on the svg
            is outside that merge, so a saved heart is red on every surface. */}
        {/* A FILLED HEART when saved. Phosphor draws the outline from paths, so a
            `fill-*` class never filled it (the saved state read as an outline in a
            new colour); the `fill` weight is the solid twin of the glyph. */}
        <Icon icon={HeartIcon}
          weight={watching ? 'fill' : undefined}
          className={cn('size-3.5', watching && 'text-destructive')}
          aria-hidden
        />
        {shown > 0 ? (
          <span className="text-meta font-medium tabular-nums" aria-hidden>
            {shown}
          </span>
        ) : null}
      </button>
    );
  }

  return (
    <Button
      type="button"
      variant={watching ? 'secondary' : 'secondary'}
      size="lg"
      className={cn('w-full sm:w-auto', className)}
      onClick={handleToggle}
      aria-pressed={watching}
      aria-busy={isPending}
    >
      <Icon icon={HeartIcon}
        className={cn(watching && 'fill-destructive text-destructive')}
        aria-hidden
      />
      {label}
    </Button>
  );
}
