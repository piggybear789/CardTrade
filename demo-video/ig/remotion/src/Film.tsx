// One film, two formats. Layers back to front: background, app frame, motion graphics,
// chapter chip, captions.
import React, { useMemo } from 'react';
import { AbsoluteFill, useCurrentFrame, continueRender, delayRender, staticFile } from 'remotion';
import { Fmt, FPS, shots as makeShots, captions, MgShot, CUES } from './edit';
import { AppFrame, Captions, Chips, DealRail, LAYOUT, clamp, p } from './ui';
import { Hook, Logo, IdCheck, Dm, Flow, Ban, Close } from './mg';

// Inter, loaded before the first frame is drawn
const fontHandle = delayRender('fonts');
Promise.all(
  [['500', 'Inter-Medium.ttf'], ['600', 'Inter-SemiBold.ttf'], ['700', 'Inter-Bold.ttf']].map(([w, f]) =>
    new FontFace('Inter', `url(${staticFile(`assets/${f}`)})`, { weight: w }).load().then((ff) => document.fonts.add(ff)),
  ),
).then(() => continueRender(fontHandle)).catch(() => continueRender(fontHandle));

const MG: Record<string, React.FC<{ fmt: Fmt; t: number; shot: MgShot }>> = { hook: Hook, logo: Logo, idcheck: IdCheck, dm: Dm, flow: Flow, ban: Ban, close: Close };

export const Film: React.FC<{ fmt: Fmt }> = ({ fmt }) => {
  const t = useCurrentFrame() / FPS;
  const shots = useMemo(() => makeShots(fmt), [fmt]);
  const caps = useMemo(() => captions(LAYOUT[fmt].caption.maxChars), [fmt]);
  const L = LAYOUT[fmt];
  const ban = shots.find((s) => s.id === 'ban')!;
  const close = shots.find((s) => s.id === 'close')!;
  // red under the ban, from the stamp until the shot ends
  const red = clamp(p(t, CUES.ban.stamp, 0.3)) * (1 - p(t, ban.to - 0.1, 0.5)) * (t >= ban.from ? 1 : 0);
  const W = L.W, H = L.H;
  return (
    <AbsoluteFill style={{ background: '#07070c', color: '#fff', fontFamily: 'Inter, sans-serif', overflow: 'hidden', WebkitFontSmoothing: 'antialiased' }}>
      <div style={{ position: 'absolute', width: W * 1.1, height: W * 1.1, borderRadius: '50%', left: -W * 0.35 + Math.sin(t * 0.21) * 40, top: -W * 0.55 + Math.cos(t * 0.17) * 30, background: 'radial-gradient(circle, rgba(79,70,229,.42) 0%, rgba(79,70,229,0) 62%)' }} />
      <div style={{ position: 'absolute', width: W * 0.9, height: W * 0.9, borderRadius: '50%', left: W * 0.45 + Math.cos(t * 0.19) * 40, top: H - W * 0.4 + Math.sin(t * 0.23) * 30, background: 'radial-gradient(circle, rgba(192,38,211,.20) 0%, rgba(192,38,211,0) 62%)' }} />
      <div style={{ position: 'absolute', inset: 0, opacity: red, background: 'radial-gradient(ellipse at 50% 45%, rgba(239,68,68,.30) 0%, rgba(239,68,68,0) 60%)' }} />
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,.35) 100%)' }} />
      <AppFrame fmt={fmt} shots={shots} t={t} />
      {shots.filter((s): s is MgShot => s.kind === 'mg').map((s) => { const C = MG[s.mg]; return <C key={s.id} fmt={fmt} t={t} shot={s} />; })}
      <DealRail fmt={fmt} t={t} from={CUES.deal.s1} s2={CUES.deal.s2} s3={CUES.deal.s3} to={CUES.deal.end} />
      <Chips fmt={fmt} shots={shots} t={t} />
      {/* v12: subtitles back, small, at the very bottom (under the phone; over the window's foot on desktop) */}
      <Captions fmt={fmt} caps={caps} t={t} hideAfter={close.from + 0.2} />
    </AbsoluteFill>
  );
};
