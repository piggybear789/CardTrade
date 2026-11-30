// components/listings/photoLabel.ts
//
// The one style for a label drawn over a catalog cover: "Multiple items" and "New".
//
// THE HEART CHIP'S FAMILY (2026-11-30): opaque card, a `foreground/10` hairline, ink
// text, `rounded-md` (the radius tier for labels over photos). On a photo a label has
// to hold its own edge, which a tint would not. The two labels used to be two styles,
// "New" white with 4px corners and "Multiple items" a dark tint, both shorter than the
// heart chip in the other corner, so one cover could carry three unrelated chips.
//
// A FIXED 24px HEIGHT rather than padding around the text, so every label is the same
// height whatever it says. `CatalogItemCard` sets the stack 10px in, which puts a
// label on the same centre line as the 32px heart chip 6px in.
//
// A plain module rather than an export of `NewListingPill`, which is a client module:
// `CatalogItemCard` also renders inside Server Components, which cannot read a value
// out of one.

/** Classes for a label over a catalog cover. */
export const PHOTO_LABEL =
  'inline-flex h-6 items-center gap-1 rounded-md border border-foreground/10 bg-card px-2 text-meta font-semibold leading-none text-foreground';
