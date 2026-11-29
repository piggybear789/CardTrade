// Emoji as Twemoji SVGs (public/assets/twemoji, CC-BY 4.0), so they render the same on any
// machine; headless Chrome on Linux draws colour-font emoji as nothing.
import React from 'react';
import { Img, staticFile } from 'remotion';

const file = (c: string) => [...c].map((ch) => ch.codePointAt(0)!.toString(16)).filter((h) => h !== 'fe0f').join('-');
export const Em: React.FC<{ c: string; s?: number | string }> = ({ c, s = '1.1em' }) => (
  <Img src={staticFile(`assets/twemoji/${file(c)}.svg`)} style={{ width: s, height: s, display: 'inline-block', verticalAlign: '-0.18em' }} />
);
