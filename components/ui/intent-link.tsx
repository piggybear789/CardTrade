'use client';

// components/ui/intent-link.tsx
//
// A `next/link` that fetches the WHOLE destination page as soon as the member shows they
// are about to open it, so the click lands on a page that is already in the browser.
//
// ── WHY THIS EXISTS ───────────────────────────────────────────────────────────────────
//
// Almost every page here is dynamic (it reads the session cookie), and without Cache
// Components Next prefetches a dynamic route only down to its nearest `loading.js`. This
// app deliberately has none (see structure.md: a navigation holds the current page until
// the next one is ready). So a plain `<Link>` prefetched next to nothing, and every click
// waited a full server render before anything moved. That wait is the "it takes a moment
// to load" feeling.
//
// `prefetch={true}` fetches the full page, but on every link that enters the viewport: a
// catalog grid would be one server render per tile, per scroll. This prefetches the full
// page only on INTENT:
//
//   * a mouse resting on the link for `HOVER_INTENT_MS` (a pointer sweeping across a grid
//     or a menu does not fire),
//   * a press starting on it (`pointerdown` / `touchstart` precede the click by roughly
//     100ms, which is most of a fast Sydney round trip). A press that turns into a
//     scroll (`pointercancel`) disarms at once, so scrolling a phone grid does not
//     prefetch every tile a finger lands on,
//   * KEYBOARD focus. Only `:focus-visible` counts: menus move focus to whatever item
//     the pointer crosses, and treating that as intent fetched every item on the way.
//
// Before intent the link behaves exactly like `<Link>` (the caller's `prefetch`, default
// `auto`); `prefetch={false}` turns all of this off.
//
// ── WHY IT DISARMS ────────────────────────────────────────────────────────────────────
//
// A link left on `prefetch={true}` stays expensive. After every navigation, revalidating
// Server Action and `router.refresh()`, Next re-prefetches every VISIBLE link at its own
// strategy (`pingVisibleLinks`), and a contract room refreshes on each Realtime event, so
// an armed rail link would re-render its whole page on the server each time. So the link
// goes back to the caller's `prefetch` `DISARM_AFTER_MS` after the pointer or focus
// leaves it. The page already fetched stays in the router cache for
// `experimental.staleTimes.static` (30s, `next.config.ts`), so a click after the link has
// disarmed still lands on it, and an invalidation marks it stale rather than serving it.
//
// ── WHAT IT MUST NOT BE USED FOR ──────────────────────────────────────────────────────
//
// A prefetch RENDERS the destination on the server, so it runs whatever that render runs.
// Never point one at a route handler (`/api/**`, `/auth/**`), or at a page whose render
// writes (marks something read, claims something). Pages here keep side effects in
// actions or client effects, which a prefetch does not trigger; keep it that way.

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type FocusEvent,
  type PointerEvent,
  type TouchEvent,
} from 'react';

/** How long a mouse must rest on a link before it counts as intent. */
const HOVER_INTENT_MS = 60;

/** How long a link stays on a full prefetch after the pointer or focus has left it. */
const DISARM_AFTER_MS = 1500;

export type IntentLinkProps = ComponentProps<typeof Link> & {
  /**
   * Runs each time intent starts on this link, for anything else worth warming
   * alongside the page (e.g. the listing's first photo, `ListingLink`). Keep it
   * idempotent: a member can hover the same link more than once.
   */
  onIntent?: () => void;
};

/** True when focus arrived from the keyboard (or the browser treats it as such). */
function isKeyboardFocus(element: Element): boolean {
  try {
    return element.matches(':focus-visible');
  } catch {
    // A browser without `:focus-visible` throws on the selector. Treat it as keyboard
    // focus: the cost is the old behaviour, a prefetch per focused menu item.
    return true;
  }
}

/** Drop-in for `next/link`: same props, plus a full prefetch on intent. */
export function IntentLink({
  prefetch,
  onIntent,
  onPointerEnter,
  onPointerLeave,
  onPointerDown,
  onPointerCancel,
  onFocus,
  onBlur,
  onTouchStart,
  ...props
}: IntentLinkProps) {
  // Armed PER DESTINATION. A list can hand this same instance a different `href` (a
  // row reused for another thread), and the new destination has shown no intent yet.
  const destination = typeof props.href === 'string' ? props.href : JSON.stringify(props.href);
  const [armedFor, setArmedFor] = useState<string | null>(null);
  // Mirrors `armedFor` synchronously, so two intent events in one tick arm once.
  const armedForRef = useRef<string | null>(null);
  const armed = armedFor === destination;
  const hoverTimer = useRef<number | null>(null);
  const disarmTimer = useRef<number | null>(null);
  const enabled = prefetch !== false;

  const clearHover = useCallback(() => {
    if (hoverTimer.current !== null) {
      window.clearTimeout(hoverTimer.current);
      hoverTimer.current = null;
    }
  }, []);

  const clearDisarm = useCallback(() => {
    if (disarmTimer.current !== null) {
      window.clearTimeout(disarmTimer.current);
      disarmTimer.current = null;
    }
  }, []);

  useEffect(
    () => () => {
      clearHover();
      clearDisarm();
    },
    [clearHover, clearDisarm],
  );

  const arm = useCallback(() => {
    clearHover();
    clearDisarm();
    if (!enabled || armedForRef.current === destination) return;
    armedForRef.current = destination;
    setArmedFor(destination);
    onIntent?.();
  }, [clearDisarm, clearHover, destination, enabled, onIntent]);

  const disarm = useCallback(() => {
    clearHover();
    clearDisarm();
    if (armedForRef.current === null) return;
    armedForRef.current = null;
    setArmedFor(null);
  }, [clearDisarm, clearHover]);

  const scheduleDisarm = useCallback(() => {
    clearHover();
    if (armedForRef.current === null) return;
    clearDisarm();
    disarmTimer.current = window.setTimeout(disarm, DISARM_AFTER_MS);
  }, [clearDisarm, clearHover, disarm]);

  return (
    <Link
      {...props}
      // `true` while armed: the full page, not the shell. Otherwise, the caller's choice.
      prefetch={enabled && armed ? true : prefetch}
      onPointerEnter={(event: PointerEvent<HTMLAnchorElement>) => {
        onPointerEnter?.(event);
        if (!enabled) return;
        // Back before the disarm fired: stay armed, nothing to fetch again.
        clearDisarm();
        if (armed || event.pointerType !== 'mouse') return;
        clearHover();
        hoverTimer.current = window.setTimeout(arm, HOVER_INTENT_MS);
      }}
      onPointerLeave={(event: PointerEvent<HTMLAnchorElement>) => {
        onPointerLeave?.(event);
        scheduleDisarm();
      }}
      onPointerDown={(event: PointerEvent<HTMLAnchorElement>) => {
        onPointerDown?.(event);
        arm();
      }}
      // A press the browser took over for scrolling. On a phone most scroll gestures
      // start on a tile, so this stands the prefetch down at once: Next drops a task
      // it has not sent yet (`cancelPrefetchTask`), and the tile goes back to its
      // ordinary `auto` prefetch, which on a dynamic page is next to free.
      onPointerCancel={(event: PointerEvent<HTMLAnchorElement>) => {
        onPointerCancel?.(event);
        disarm();
      }}
      onFocus={(event: FocusEvent<HTMLAnchorElement>) => {
        onFocus?.(event);
        if (isKeyboardFocus(event.currentTarget)) arm();
      }}
      onBlur={(event: FocusEvent<HTMLAnchorElement>) => {
        onBlur?.(event);
        scheduleDisarm();
      }}
      onTouchStart={(event: TouchEvent<HTMLAnchorElement>) => {
        onTouchStart?.(event);
        arm();
      }}
    />
  );
}
