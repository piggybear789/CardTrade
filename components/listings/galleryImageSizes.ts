// components/listings/galleryImageSizes.ts
//
// The painted widths of the listing gallery's photos, as `sizes` media-query lists.
//
// A module of its own, with no imports, because two things must agree on these strings
// byte for byte: `ImageGallery`, which draws the photos, and `preloadListingHero`, which
// fetches the first one from a catalog tile before the listing opens. If the preload asked
// for a different `sizes`, the browser could pick a different `srcset` candidate and
// download the photo twice. Kept out of `ImageGallery.tsx` so the catalog, which imports
// the preloader, does not pull the whole gallery (and its lightbox) into its bundle.

/**
 * Painted width of the main frame, for `srcset` selection.
 *
 * The desktop listing pane is one of two `lg:flex-1` columns, so the frame is
 * about half the content box once the thumbnail rail is taken off it. Below `lg`
 * the only caller of `stage` is a contract panel at full width.
 */
export const FRAME_SIZES = '(max-width: 1023px) 100vw, 45vw';

/**
 * Painted width of one carousel slide: a phone, edge to edge.
 */
export const SLIDE_SIZES = '100vw';
