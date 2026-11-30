'use client';

// components/listings/ListingLink.tsx
//
// A link to a listing page that, on intent, warms the page AND its first photo.
//
// `IntentLink` already fetches the page itself on hover, focus or touch. On a listing the
// photo is the largest thing on screen and the last thing to arrive, so the tile also
// hands over its cover and `preloadListingHero` asks for it at the gallery's size. A
// Server Component can render this with a plain string `cover`; the intent handler stays
// on the client.

import { IntentLink, type IntentLinkProps } from '@/components/ui/intent-link';
import { preloadListingHero } from '@/components/listings/preloadListingHero';

export function ListingLink({
  cover,
  ...props
}: Omit<IntentLinkProps, 'onIntent'> & {
  /** The listing's first photo URL (`itemImageUrl(image_paths[0])`), if it has one. */
  cover?: string | null;
}) {
  return <IntentLink {...props} onIntent={cover ? () => preloadListingHero(cover) : undefined} />;
}
