'use client';

// components/listings/preloadListingHero.ts
//
// Starts downloading a listing's first photo, at the size the listing page will paint
// it, the moment a member shows intent to open that listing (a resting pointer, focus,
// a touch on its catalog tile). With the page itself prefetched by `IntentLink`, the
// photo is the remaining wait: the page painted at once and the gallery stayed empty
// for one more round trip to the image optimizer.
//
// ONE PRELOAD, FOR THE GALLERY THIS VIEWPORT WILL SHOW. The listing page mounts two
// galleries, the desktop stage from `lg` and the phone carousel below it, and SSR
// cannot know which one is visible, which is why `ImageGallery` uses a priority hint
// rather than a preload (see `hero` there). Here, in the browser at the moment of
// intent, the viewport is known, so exactly one image is asked for and it is the one
// that will be used.
//
// THE REQUEST MUST MATCH THE GALLERY'S BYTE FOR BYTE, or the browser downloads the
// photo twice. `getImageProps` with the same `src`, `fill` and `sizes` that
// `StorageImage` passes to `next/image` yields the same `srcset`, and the browser picks
// the same candidate from it. A URL the optimizer cannot serve is drawn as a plain
// `<img src>` by `StorageImage`, so it is preloaded as that plain URL.

import { getImageProps } from 'next/image';
import { preload } from 'react-dom';

import { FRAME_SIZES, SLIDE_SIZES } from '@/components/listings/galleryImageSizes';
import { isOptimizableImageUrl } from '@/lib/images/optimizable';

/** The breakpoint at which the listing page swaps the carousel for the stage (`lg`). */
const DESKTOP_GALLERY_QUERY = '(min-width: 1024px)';

const preloaded = new Set<string>();

/** Preload `src` as the listing page's first gallery photo. Safe to call repeatedly. */
export function preloadListingHero(src: string | null | undefined): void {
  if (!src || typeof window === 'undefined') return;
  const sizes = window.matchMedia(DESKTOP_GALLERY_QUERY).matches ? FRAME_SIZES : SLIDE_SIZES;
  const key = `${sizes}|${src}`;
  if (preloaded.has(key)) return;
  preloaded.add(key);

  if (!isOptimizableImageUrl(src)) {
    preload(src, { as: 'image' });
    return;
  }
  const { props } = getImageProps({ src, alt: '', fill: true, sizes });
  preload(props.src, {
    as: 'image',
    imageSrcSet: props.srcSet,
    imageSizes: props.sizes,
  });
}
