'use client';

// components/layout/PrimaryNav.tsx
//
// The top bar's primary section links, split out as a client island for ONE
// reason: `SiteHeader` is a Server Component and cannot read the current path,
// so the nav had no way to say where you are. Three identical ghost buttons
// read as three equivalent offers rather than a position.
//
// The semantic attribute and the visible treatment ship together, deliberately.
// `aria-current="page"` with no visible style is half a fix — it tells assistive
// tech something sighted users cannot see.

import { IntentLink as Link } from '@/components/ui/intent-link';
import { usePathname } from 'next/navigation';

import { StartDealButton } from '@/components/deals/StartDealButton';
import { Button } from '@/components/ui/button';
import { DEAL_OPEN_PATH } from '@/lib/deals/paths';
import { cn } from '@/lib/utils';

interface NavLink {
  href: string;
  label: string;
  /**
   * How to decide "you are here".
   *
   * `exact` exists because `/listings/new` sits under a tree that Marketplace
   * also claims: a plain `startsWith` would light up Marketplace while you are
   * on the Sell form, so the two links would both claim to be current.
   */
  match: 'exact' | 'prefix';
  /**
   * Trees that belong to this link but do not sit under its `href`.
   *
   * Marketplace needs this because the catalog is served from `/` while listing
   * detail pages stayed at `/listings/[id]`. Prefix matching on `/` cannot reach
   * them — and would claim every route in the app if it could.
   */
  alsoPrefix?: string[];
  /** Sub-paths that belong to a different link and must not match this one. */
  except?: string[];
  /** Visibility, for a secondary link the bar sheds at narrower widths. */
  className?: string;
}

function isActive(pathname: string, link: NavLink): boolean {
  // `except` is checked first so a more specific link can veto a broader one
  // regardless of which clause would otherwise match.
  if (link.except?.some((path) => pathname === path || pathname.startsWith(`${path}/`))) {
    return false;
  }
  if (
    link.alsoPrefix?.some(
      (path) => pathname === path || pathname.startsWith(`${path}/`),
    )
  ) {
    return true;
  }
  if (link.match === 'exact') return pathname === link.href;
  return pathname === link.href || pathname.startsWith(`${link.href}/`);
}

export function PrimaryNav({ isAuthenticated }: { isAuthenticated: boolean }) {
  const pathname = usePathname();

  const links: NavLink[] = [
    {
      href: '/',
      label: 'Marketplace',
      match: 'exact',
      alsoPrefix: ['/listings'],
      except: ['/listings/new', '/listings/mine'],
    },
    // NO TRADES LINK. Trades is a member's own contract inbox, reached from the
    // workspace rail and the account menu like Purchases and Sales; the bar keeps to
    // destinations anyone can use.
    //
    // THE BAR SHEDS ITS SECONDARY LINKS AS IT NARROWS — Trusted Sellers below `lg`,
    // Private Deal below `xl` for a member — so the search beside it keeps a usable
    // width.
    //
    // The References search (0155), for guests and members alike: it is where a
    // buyer checks a seller before a deal and a vendor finds their graph. The
    // site menu carries it on narrower screens.
    {
      href: '/references',
      label: 'References',
      match: 'prefix',
      className: 'hidden lg:inline-flex',
    },
  ];

  return (
    // RETAIL WEIGHT: 16px semibold in full ink, the way Fanatics Collect, StockX and
    // eBay set their section links. At 14px medium grey the bar read as a tool's
    // chrome. Every link is the same ink, so "current" is carried by the iris
    // underline alone, the one violet mark in the header.
    <nav aria-label="Primary" className="hidden items-center text-foreground md:flex">
      {links.map((link) => {
        const active = isActive(pathname, link);
        return (
          <Button
            key={link.href}
            asChild
            variant="ghost"
            size="sm"
            className={cn(
              'relative text-lead font-semibold',
              link.className,
              active &&
                'after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:bg-iris',
            )}
          >
            <Link href={link.href} aria-current={active ? 'page' : undefined}>
              {link.label}
            </Link>
          </Button>
        );
      })}
      <StartDealButton
        variant="ghost"
        size="sm"
        // A guest's side of the bar is two short links rather than the member's
        // icon rail, so there is room for this link a breakpoint earlier.
        //
        // `/deals` is a page now, so it takes the same underline as the links when
        // you are on it.
        current={pathname === DEAL_OPEN_PATH}
        className={cn(
          'relative hidden text-lead font-semibold',
          isAuthenticated ? 'xl:inline-flex' : 'lg:inline-flex',
          pathname === DEAL_OPEN_PATH &&
            'after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:bg-iris',
        )}
      />
    </nav>
  );
}
