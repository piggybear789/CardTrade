'use client';

// components/layout/MarketplaceNav.tsx
//
// Desktop rail navigation for the shared marketplace workspace. Below `lg`,
// section links are hidden — MobileBottomNav owns hubs — but catalog filters
// (primaryExtras) still render here so they mount once under Marketplace.

import type { ReactNode } from 'react';
import { IntentLink as Link } from '@/components/ui/intent-link';
import { useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { Icon } from '@/components/ui/icon';

import {
  MARKETPLACE_NAV_GROUPS,
  STAFF_NAV_GROUP,
  isMarketplaceSectionActive,
  staffNavLinksFor,
  type MarketplaceNavGroup,
} from '@/components/layout/marketplace-nav-config';
import { useWorkspaceChrome, useWorkspaceUnread } from '@/components/layout/WorkspaceChrome';
import { CountBadge } from '@/components/ui/count-badge';
import { cn } from '@/lib/utils';

/**
 * Re-read on history changes: Next navigations and the catalog's own filter writes
 * both go through pushState / replaceState. Patched once for the page, however many
 * rails are mounted.
 */
const urlListeners = new Set<() => void>();
let historyPatched = false;
function subscribeToUrl(onChange: () => void) {
  if (!historyPatched) {
    historyPatched = true;
    const notify = () => urlListeners.forEach((listener) => listener());
    const { pushState, replaceState } = window.history;
    window.history.pushState = function (...args) {
      pushState.apply(this, args);
      notify();
    };
    window.history.replaceState = function (...args) {
      replaceState.apply(this, args);
      notify();
    };
    window.addEventListener('popstate', notify);
  }
  urlListeners.add(onChange);
  return () => {
    urlListeners.delete(onChange);
  };
}

function readSavedFilter(): boolean {
  return new URLSearchParams(window.location.search).get('saved') === '1';
}

export function MarketplaceNav({
  primaryExtras,
}: {
  /**
   * Controls belonging to the Marketplace group — the catalog filters. Rendered
   * directly beneath it so the section and the thing that narrows it stay
   * together. Visible on mobile even when the section links are not.
   */
  primaryExtras?: ReactNode;
} = {}) {
  const pathname = usePathname();
  // Saved is the catalog with `?saved=1`, so Browse all and Saved share a path.
  // Read through `useSyncExternalStore` with a `false` server snapshot, NOT
  // `useSearchParams`: the rail renders in layouts that can be prerendered, where
  // the search params are unknown, and reading them there broke hydration on
  // every page in production builds (React #418).
  const savedFilter = useSyncExternalStore(subscribeToUrl, readSavedFilter, () => false);
  // Read from the workspace provider rather than a prop, so the loading
  // skeleton can draw this same nav without a profile read of its own. See
  // `components/layout/WorkspaceChrome.tsx`.
  const { staff, signedIn } = useWorkspaceChrome();
  // The rows whose sections hold something waiting on the member.
  const unread = useWorkspaceUnread();
  const waiting: Record<string, number> = {
    '/offers': unread.offers,
    '/messages': unread.messages,
    '/notifications': unread.notifications,
  };

  const staffLinks = staff ? staffNavLinksFor(staff) : [];
  const groups: readonly MarketplaceNavGroup[] =
    staffLinks.length > 0
      ? [...MARKETPLACE_NAV_GROUPS, { ...STAFF_NAV_GROUP, links: staffLinks }]
      : MARKETPLACE_NAV_GROUPS;

  // Browse already has Marketplace + catalog filters in this rail. Contracts
  // through You are reachable from the header and the bottom hubs; keeping them
  // here crowds the filters on the one page that needs the space.
  const onCatalogBrowse = pathname === '/';

  return (
    // `gap-cozy`, not `gap-5`. Eleven links across four labelled groups is 613px of
    // rail on its own — before the title, the CTA, or any filters — which
    // overflowed a 1366x768 laptop by itself. Each group already announces
    // itself with an uppercase label, so the extra 8px per boundary was
    // separating things that were not in danger of running together.
    <nav aria-label="Marketplace sections" className="flex flex-col gap-cozy">
      {groups.map((group) => {
        const isMarketplace = group.label === 'Marketplace';
        if (onCatalogBrowse && (group.label === 'Contracts' || group.label === 'Selling' || group.label === 'You')) {
          return null;
        }
        return (
          // Non-Marketplace groups are desktop-only. Keeping empty wrappers in
          // the flex column used to burn `gap-5` strips of whitespace on mobile.
          <div
            key={group.label}
            className={cn(!isMarketplace && 'hidden md:block')}
          >
            <div className="hidden md:block">
              <p className="market-label px-cozy pb-tight text-muted-foreground">
                {group.label}
              </p>
              <ul className="flex flex-col gap-0.5">
                {group.links.map((link) => {
                  // Saving needs an account; for a guest the row was a link to sign-in.
                  if (!signedIn && link.href === '/?saved=1') return null;
                  const active =
                    link.href === '/?saved=1'
                      ? pathname === '/' && savedFilter
                      : link.href === '/'
                        ? isMarketplaceSectionActive(pathname, '/') && !(pathname === '/' && savedFilter)
                        : isMarketplaceSectionActive(pathname, link.href);
                  const Glyph = link.icon;
                  const count = waiting[link.href] ?? 0;
                  return (
                    <li key={link.href} className="w-full">
                      <Link
                        href={link.href}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          // `py-snug` gives a 40px row. The rail is desktop-only
                          // (`hidden md:block`), where WCAG 2.2 asks 24px of a
                          // pointer target, so this clears the floor comfortably
                          // and the rows stay easy to hit while scanning.
                          // `text-body`. The rail used to hold its own 15px `nav`
                          // token, justified as "a step above body" when body was
                          // 13px. At 14px that step was one pixel — not a register,
                          // just a paragraph that did not match — so the token was
                          // retired. `font-medium` on the active row carries scan
                          // weight instead.
                          'relative flex items-center gap-cozy rounded-md px-cozy py-snug text-body transition-colors border border-transparent focus:outline-none focus-visible:border-ring',
                          // A NEUTRAL SURFACE AND A 2px VIOLET MARKER, not a
                          // violet slab. The accent pair reads the state in
                          // lilac text on a lilac wash, which was legible
                          // enough — but the rail stacks up to eleven of these
                          // and the one that is active should not be the
                          // loudest colour on the page. Violet is for the
                          // section's action button and for money.
                          //
                          // The earlier note against a low-alpha wash still
                          // holds and is why this is not `iris/10`: that
                          // measured 1.12:1 on the rail and was invisible.
                          // `foreground/6` is a tint of the INK, so it darkens
                          // the surface ~5% against `--sidebar` and reads as a
                          // step, with weight and full-strength text carrying
                          // the rest.
                          active
                            ? 'bg-foreground/[0.06] font-semibold text-foreground before:absolute before:left-0 before:top-1/2 before:h-4 before:w-0.5 before:-translate-y-1/2 before:rounded-full before:bg-iris before:content-[""]'
                            : 'font-medium text-foreground/85 hover:bg-muted/70 hover:text-foreground',
                        )}
                      >
                        {/* THE CURRENT SECTION'S GLYPH IS FILLED, Instagram's tab rule:
                            outline at rest, solid where you are. A second "you are
                            here" signal that does not depend on colour. */}
                        <Icon
                          icon={Glyph}
                          weight={active ? 'fill' : undefined}
                          className={cn(
                            'size-[1.125rem] shrink-0',
                            active ? 'text-foreground' : 'text-muted-foreground',
                          )}
                          aria-hidden="true"
                        />
                        {link.label}
                        <CountBadge count={count} className="ml-auto" />
                        {count > 0 ? <span className="sr-only">, {count} waiting</span> : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>

            {primaryExtras && isMarketplace ? primaryExtras : null}
          </div>
        );
      })}
    </nav>
  );
}
