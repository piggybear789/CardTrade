import React from 'react';
import { Composition } from 'remotion';
import { Film } from './Film';
import { DURATION, FPS } from './edit';

const frames = Math.round(DURATION * FPS);

export const Root: React.FC = () => (
  <>
    <Composition id="desk" component={Film} durationInFrames={frames} fps={FPS} width={1920} height={1080} defaultProps={{ fmt: 'desk' as const }} />
    <Composition id="phone" component={Film} durationInFrames={frames} fps={FPS} width={1080} height={1920} defaultProps={{ fmt: 'phone' as const }} />
  </>
);
