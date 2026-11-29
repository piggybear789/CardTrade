// The hook, in four moves:
//   1. a graded Charizard, full frame from the first frame (the thumbnail);
//   2. it lands on a balance against a gold bar and outweighs it ("worth more per gram than gold");
//   3. "the era of thieves": the light goes red and the card is snatched off the scale;
//   4. the scam, told as a story: the seller's Instagram (their post is that card, for sale),
//      you DM, you pay, and they vanish. "Sent A$1,200. Got nothing."
// Pure function of t. Cues are words of the voice-over (CUES.hook in edit.ts).
import React from 'react';
import { Img, staticFile } from 'remotion';
import { CUES, Fmt, MgShot } from './edit';
import { clamp, p, E } from './ui';
import { Em } from './emoji';

const rnd = (n: number) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
const lerp = (a: number, b: number, x: number) => a + (b - a) * x;
const muted: React.CSSProperties = { color: '#9a9aab', fontWeight: 500 };
/** Step response of a damped spring: 0 at x=0, settles at 1. */
const spring = (x: number, w = 9, z = 3.2) => (x <= 0 ? 0 : 1 - Math.exp(-z * x) * Math.cos(w * x));

// ------------------------------------------------------------------ pieces
/** The card in a grading slab, with a holo sheen that sweeps across it. */
const Slab: React.FC<{ h: number; t: number; glow?: number }> = ({ h, t, glow = 0 }) => {
  const w = h * 0.62;
  const sweep = ((t * 0.55) % 1.6) - 0.3; // -0.3..1.3, a pass every ~3 s
  return (
    <div style={{ width: w, height: h, borderRadius: h * 0.035, padding: h * 0.03, background: 'linear-gradient(160deg, rgba(255,255,255,.55), rgba(220,226,240,.22) 40%, rgba(255,255,255,.4))',
      boxShadow: `0 ${h * 0.06}px ${h * 0.16}px rgba(0,0,0,.55), inset 0 0 0 2px rgba(255,255,255,.55), 0 0 ${h * 0.25}px rgba(251,191,36,${0.35 * glow})`, position: 'relative' }}>
      <div style={{ height: h * 0.13, borderRadius: h * 0.012, background: 'linear-gradient(180deg,#fafafa,#e5e7eb)', color: '#111827', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: `0 ${h * 0.03}px`, fontWeight: 700 }}>
        <div style={{ fontSize: h * 0.026, lineHeight: 1.25 }}>1999 POKEMON 1ST ED.<br />CHARIZARD HOLO #4</div>
        <div style={{ textAlign: 'right', fontSize: h * 0.022, lineHeight: 1.15 }}>GEM MT<div style={{ fontSize: h * 0.06, lineHeight: 1 }}>10</div></div>
      </div>
      <div style={{ position: 'relative', marginTop: h * 0.02, height: h * 0.79, borderRadius: h * 0.012, overflow: 'hidden', background: '#111' }}>
        <Img src={staticFile('assets/charizard.png')} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        <div style={{ position: 'absolute', inset: 0, mixBlendMode: 'overlay', background: `linear-gradient(115deg, rgba(255,255,255,0) ${(sweep - 0.18) * 100}%, rgba(255,255,255,.85) ${sweep * 100}%, rgba(255,255,255,0) ${(sweep + 0.18) * 100}%)` }} />
        <div style={{ position: 'absolute', inset: 0, mixBlendMode: 'color-dodge', opacity: 0.22, background: `linear-gradient(${60 + t * 40}deg, #f0abfc, #93c5fd, #86efac, #fde68a, #f0abfc)` }} />
      </div>
    </div>
  );
};

/** A small gold bar, drawn in three faces, with its own glint. */
const GoldBar: React.FC<{ w: number; t: number }> = ({ w, t }) => {
  const h = w * 0.42, d = w * 0.16;
  const g = ((t * 0.5 + 0.4) % 1.7) - 0.35;
  return (
    <svg width={w + d} height={h + d} viewBox={`0 0 ${w + d} ${h + d}`} style={{ overflow: 'visible', filter: 'drop-shadow(0 18px 30px rgba(0,0,0,.5)) drop-shadow(0 0 30px rgba(245,158,11,.35))' }}>
      <defs>
        <linearGradient id="gfront" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fcd34d" /><stop offset="0.55" stopColor="#f59e0b" /><stop offset="1" stopColor="#b45309" /></linearGradient>
        <linearGradient id="gtop" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fef3c7" /><stop offset="1" stopColor="#fbbf24" /></linearGradient>
        <linearGradient id="gglint" x1="0" y1="0" x2="1" y2="0">
          <stop offset={clamp(g - 0.12)} stopColor="#fff" stopOpacity="0" /><stop offset={clamp(g)} stopColor="#fff" stopOpacity=".75" /><stop offset={clamp(g + 0.12)} stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`${d},0 ${w + d},0 ${w},${d} 0,${d}`} fill="url(#gtop)" />
      <polygon points={`${w},${d} ${w + d},0 ${w + d},${h} ${w},${h + d}`} fill="#92400e" />
      <rect x="0" y={d} width={w} height={h} fill="url(#gfront)" />
      <rect x="0" y={d} width={w} height={h} fill="url(#gglint)" />
      <text x={w / 2} y={d + h * 0.47} textAnchor="middle" fontFamily="Inter" fontWeight="700" fontSize={h * 0.24} fill="#78350f" letterSpacing="2">FINE GOLD</text>
      <text x={w / 2} y={d + h * 0.8} textAnchor="middle" fontFamily="Inter" fontWeight="700" fontSize={h * 0.2} fill="#78350f" opacity=".8">999.9</text>
    </svg>
  );
};

const PHOTOS: [string, string, string][] = [
  ['#fde68a', '#f59e0b', '\u{1F436}'], ['#fbcfe8', '#ec4899', '\u{1F382}'], ['#bfdbfe', '#3b82f6', '\u{1F3D6}\u{FE0F}'],
  ['#d9f99d', '#65a30d', '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}'], ['#fed7aa', '#ea580c', '\u{1F35D}'], ['#e9d5ff', '#9333ea', '\u{1F408}'],
  ['#a7f3d0', '#059669', '\u{1F384}'], ['#c7d2fe', '#4f46e5', '\u{1F476}'],
];

// ------------------------------------------------------------------ layout
const G = {
  desk: { W: 1920, H: 1080, pivot: [960, 300], arm: 430, str: 250, pan: 300, slabHero: 640, slabPan: 250, gold: 190, base: 900,
    prof: { w: 700, h: 860, y: 70, xc: 960, xs: 600 }, dm: { w: 600, h: 640, x: 1000, y: 160 }, k: 1 },
  phone: { W: 1080, H: 1920, pivot: [540, 560], arm: 350, str: 300, pan: 270, slabHero: 900, slabPan: 230, gold: 170, base: 1300,
    prof: { w: 920, h: 1090, y: 280, xc: 540, xs: 540 }, dm: { w: 880, h: 560, x: 100, y: 820 }, k: 1.22 },
};

export const Hook: React.FC<{ fmt: Fmt; t: number; shot: MgShot }> = ({ fmt, t, shot }) => {
  const C = CUES.hook;
  if (t > shot.to + 0.3) return null;
  const desk = fmt === 'desk';
  const L = G[fmt];
  const { W, H } = L;
  const n = Math.round(t * 30);

  // ---------------- act 1-3: the hero card, the balance, the theft
  const actOut = 1 - E.inOut(p(t, C.profile - 0.55, 0.5));
  const toPan = E.inOut(p(t, C.scale - 0.15, 0.75));          // hero -> right pan
  const scaleIn = E.out(p(t, C.scale - 0.25, 0.5));
  const goldIn = p(t, C.scale, 0.35);                          // the bar drops onto the left pan
  const goldLand = C.scale + 0.35;
  const cardLand = C.scale + 0.6;
  const snatch = p(t, C.thieves - 0.12, 0.3);
  // beam angle, degrees, positive = right (card) side down
  const ang = -9 * spring(t - goldLand) + 25 * spring(t - cardLand, 8, 2.6) - 26 * spring(t - (C.thieves + 0.1), 10, 3);
  const th = (ang * Math.PI) / 180;
  const [px, py] = L.pivot;
  const endL = [px - L.arm * Math.cos(th), py - L.arm * Math.sin(th)];
  const endR = [px + L.arm * Math.cos(th), py + L.arm * Math.sin(th)];
  const panY = (e: number[]) => e[1] + L.str;
  const red = clamp(p(t, C.era, 1.4)) * actOut;
  // the hero: big and centred, then it shrinks onto the right pan
  const heroH = lerp(L.slabHero, L.slabPan, toPan);
  const restX = endR[0], restY = panY(endR) - L.slabPan / 2 - 6;
  const float = Math.sin(t * 1.6) * (1 - toPan) * 10;
  let hx = lerp(W / 2, restX, toPan), hy = lerp(desk ? 520 : 800, restY, toPan) + float;
  let sx = 1, sy = 1, blur = 0;
  if (snatch > 0) { const e = E.in(snatch); hy -= e * (H * 0.9); sy = 1 + 0.6 * e; sx = 1 - 0.25 * e; blur = 10 * e; }
  const heroRot = lerp(-6 + Math.sin(t * 1.1) * 2, ang * 0.2, toPan);
  const intro = E.out5(p(t, 0, 0.6));
  const glow = 1 - toPan * 0.7;
  const label = (x: number, y: number, a: string, b: string, o: number, hot = false) => (
    <div style={{ position: 'absolute', left: x - 220, width: 440, top: y, textAlign: 'center', opacity: o }}>
      <div style={{ fontSize: desk ? 34 : 40, fontWeight: 700, color: hot ? '#fde68a' : '#fff' }}>{a}</div>
      <div style={{ ...muted, fontSize: desk ? 22 : 27, marginTop: 4 }}>{b}</div>
    </div>
  );
  const pan = (e: number[], key: string) => (
    <React.Fragment key={key}>
      <svg style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }} width={W} height={H}>
        <line x1={e[0]} y1={e[1]} x2={e[0] - L.pan * 0.42} y2={panY(e)} stroke="#a5a6c9" strokeWidth={2.5} opacity={0.75} />
        <line x1={e[0]} y1={e[1]} x2={e[0] + L.pan * 0.42} y2={panY(e)} stroke="#a5a6c9" strokeWidth={2.5} opacity={0.75} />
      </svg>
      <div style={{ position: 'absolute', left: e[0] - L.pan / 2, top: panY(e) - 4, width: L.pan, height: 22, borderRadius: '6px 6px 60px 60px', background: 'linear-gradient(180deg,#e4e4f0,#7c7d9c)', boxShadow: '0 14px 30px rgba(0,0,0,.45)' }} />
    </React.Fragment>
  );
  const goldY = lerp(-200, panY(endL) - L.gold * 0.58 - 2, E.in(goldIn));
  const title = E.out(p(t, C.scale, 0.4));

  // ---------------- act 4: the profile, the DM, the vanishing
  const prIn = E.out5(p(t, C.profile - 0.2, 0.6));
  const dmIn = E.out5(p(t, C.dm - 0.2, 0.6));
  const gone = t >= C.gone;
  const gl = gone ? p(t, C.gone, 0.45) : 0;
  const P = L.prof, k = L.k;
  const prX = lerp(P.xc, P.xs, dmIn) - P.w / 2;
  const hl = clamp(p(t, C.vouches, 0.3));
  const fam = (i: number) => E.back(p(t, C.photos + i * 0.08, 0.35));
  const tile = desk ? (P.w - 72 - 8) / 3 : (P.w - 88 - 8) / 3;
  const endFade = 1 - p(t, shot.to - 0.25, 0.25);
  const glitchOut = gone ? 1 - p(t, C.gone + 0.25, 0.25) : 1;
  const bub = (cue: number, side: 'me' | 'them', body: React.ReactNode) => {
    const e = E.back(p(t, cue, 0.3));
    if (t < cue) return null;
    return (
      <div style={{ display: 'flex', justifyContent: side === 'me' ? 'flex-end' : 'flex-start', marginTop: 14 * k }}>
        <div style={{ maxWidth: '80%', background: side === 'me' ? '#4f46e5' : '#26262f', borderRadius: 24 * k, padding: `${12 * k}px ${18 * k}px`, fontSize: 24 * k, fontWeight: 500, lineHeight: 1.3,
          opacity: clamp(e * 1.6), transform: `translateY(${(1 - e) * 16}px) scale(${0.88 + 0.12 * e})`, transformOrigin: side === 'me' ? 'right bottom' : 'left bottom' }}>{body}</div>
      </div>
    );
  };
  const ghost = gone ? clamp(p(t, C.gone + 0.05, 0.3)) : 0;
  const gotNothing = E.out(p(t, C.nothing, 0.4));

  return (
    <div style={{ position: 'absolute', inset: 0, opacity: endFade }}>
      {/* warm light behind the gold, red light for the thieves */}
      <div style={{ position: 'absolute', inset: 0, opacity: (0.5 + 0.5 * glow) * actOut, background: `radial-gradient(ellipse at 50% ${desk ? 48 : 42}%, rgba(251,191,36,.20), rgba(251,191,36,0) 55%)` }} />
      <div style={{ position: 'absolute', inset: 0, opacity: red, background: 'radial-gradient(ellipse at 50% 50%, rgba(220,38,38,.42), rgba(220,38,38,0) 68%)' }} />
      <div style={{ position: 'absolute', inset: 0, opacity: clamp(p(t, C.dm, 0.6)) * (gone ? 1 : 0.6) * 0.8, background: 'radial-gradient(ellipse at 50% 60%, rgba(220,38,38,.25), rgba(220,38,38,0) 65%)' }} />

      {actOut > 0.001 && (
        <div style={{ position: 'absolute', inset: 0, opacity: actOut }}>
          <div style={{ position: 'absolute', left: 0, right: 0, top: desk ? 60 : 330, textAlign: 'center', fontSize: desk ? 30 : 38, fontWeight: 700, letterSpacing: '.2em', color: '#fde68a', opacity: title, transform: `translateY(${(1 - title) * -12}px)` }}>GRAM FOR GRAM</div>
          {/* the balance */}
          <div style={{ position: 'absolute', inset: 0, opacity: scaleIn, transform: `translateY(${(1 - scaleIn) * 40}px)` }}>
            <div style={{ position: 'absolute', left: px - 7, top: py, width: 14, height: L.base - py, borderRadius: 7, background: 'linear-gradient(90deg,#6b6c8c,#d4d5ea,#6b6c8c)' }} />
            <div style={{ position: 'absolute', left: px - 130, top: L.base - 8, width: 260, height: 26, borderRadius: 13, background: 'linear-gradient(180deg,#d4d5ea,#5d5e7c)', boxShadow: '0 20px 40px rgba(0,0,0,.5)' }} />
            <div style={{ position: 'absolute', left: px - L.arm - 10, top: py - 6, width: (L.arm + 10) * 2, height: 12, borderRadius: 6, background: 'linear-gradient(180deg,#e4e4f0,#7c7d9c)', transform: `rotate(${ang}deg)`, transformOrigin: '50% 50%' }} />
            <div style={{ position: 'absolute', left: px - 16, top: py - 16, width: 32, height: 32, borderRadius: 16, background: '#e4e4f0', boxShadow: '0 0 0 6px rgba(228,228,240,.15)' }} />
            {pan(endL, 'l')}
            {pan(endR, 'r')}
            {goldIn > 0 && <div style={{ position: 'absolute', left: endL[0] - L.gold * 0.58, top: goldY, transform: `rotate(${t < goldLand ? -8 * (1 - goldIn) : 0}deg)` }}><GoldBar w={L.gold} t={t} /></div>}
            {label(endL[0], panY(endL) + 40, '1 gram of gold', 'the classic store of value', clamp(p(t, C.gold - 0.3, 0.35)))}
            {label(endR[0], panY(endR) + 40, '1 gram of a grail card', 'worth far more', clamp(p(t, C.more, 0.35)) * (1 - clamp(snatch * 3)), true)}
            {snatch > 0.6 && label(endR[0], panY(endR) + 40, 'Gone.', 'snatched', clamp(p(t, C.thieves + 0.25, 0.3)))}
          </div>
          {/* the card itself, hero then cargo */}
          <div style={{ position: 'absolute', left: hx, top: hy, transform: `translate(-50%,-50%) rotate(${heroRot}deg) scale(${sx * (0.9 + 0.1 * intro)}, ${sy * (0.9 + 0.1 * intro)})`, opacity: intro * (1 - clamp((snatch - 0.7) * 4)), filter: blur ? `blur(${blur}px)` : undefined }}>
            <Slab h={heroH} t={t} glow={glow} />
          </div>
        </div>
      )}

      {/* the seller's profile */}
      {t >= C.profile - 0.3 && (
        <div style={{ position: 'absolute', left: prX, top: P.y, width: P.w, height: P.h, opacity: prIn * glitchOut,
          transform: `translateY(${(1 - prIn) * 60}px) translateX(${gone && gl < 1 ? (rnd(n) - 0.5) * 30 * (1 - gl) : 0}px) scale(${desk ? 1 : 1 - 0.04 * dmIn})`,
          filter: gone ? `hue-rotate(${gl * 90}deg) contrast(${1 + gl})` : !desk && dmIn > 0 ? `brightness(${1 - 0.45 * dmIn})` : undefined }}>
          <div style={{ position: 'absolute', inset: 0, background: '#0f0f14', border: '1px solid #2a2a37', borderRadius: 26, boxShadow: '0 40px 100px rgba(0,0,0,.5)', padding: 36 * (desk ? 1 : 1.1), overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 30 * k }}>
              <div style={{ width: 120 * k, height: 120 * k, borderRadius: '50%', padding: 5, background: 'linear-gradient(45deg,#f59e0b,#ec4899,#8b5cf6)', flex: 'none' }}>
                <div style={{ width: '100%', height: '100%', borderRadius: '50%', background: 'linear-gradient(135deg,#334155,#0f172a)', border: '4px solid #0f0f14', display: 'grid', placeItems: 'center', fontSize: 50 * k }}><Em c={'\u{1F0CF}'} /></div>
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 32 * k, fontWeight: 700 }}>grail.vault.au</div>
                <div style={{ display: 'flex', gap: 26 * k, marginTop: 12 * k, fontSize: 21 * k }}>
                  {[['38', 'posts'], ['412', 'followers'], ['19', 'following']].map(([a, b]) => <div key={b}><b>{a}</b> <span style={muted}>{b}</span></div>)}
                </div>
              </div>
            </div>
            <div style={{ marginTop: 18 * k, fontSize: 21 * k, lineHeight: 1.4 }}>
              <b>Grail Vault</b><br />Slabs &amp; sealed <Em c={'\u{1F525}'} /> Fast postage<br />Vouches in highlights <Em c={'\u{1F447}'} />
            </div>
            <div style={{ display: 'flex', gap: 24 * k, marginTop: 20 * k }}>
              {['Vouches', 'Vouches 2', 'Legit', 'Sold'].map((h, i) => {
                const pulse = hl * (1 + 0.08 * Math.sin((t - C.vouches) * 6 + i));
                return (
                  <div key={h} style={{ textAlign: 'center', fontSize: 16 * k, fontWeight: 600 }}>
                    <div style={{ width: 84 * k, height: 84 * k, borderRadius: '50%', border: `${3 * k}px solid ${hl > 0 ? `rgba(129,140,248,${hl})` : '#2a2a37'}`, display: 'grid', placeItems: 'center', fontSize: 32 * k, transform: `scale(${hl ? pulse : 1})`, background: '#1a1a24' }}><Em c={i < 2 ? '\u2705' : i === 2 ? '\u{1F4AF}' : '\u{1F4E6}'} /></div>
                    <div style={{ marginTop: 8 * k }}>{h}</div>
                  </div>
                );
              })}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 4, marginTop: 24 * k }}>
              {/* their newest post: the card you want, for sale */}
              <div style={{ position: 'relative', height: tile, borderRadius: 6, overflow: 'hidden', background: 'linear-gradient(135deg,#1e1b4b,#0f172a)', display: 'grid', placeItems: 'center', boxShadow: `0 0 0 ${3 * clamp(p(t, C.profile + 0.5, 0.3))}px #f59e0b` }}>
                <div style={{ transform: 'rotate(-4deg)' }}><Slab h={tile * 0.82} t={t} /></div>
                <div style={{ position: 'absolute', left: 8, right: 8, bottom: 8, background: 'rgba(0,0,0,.72)', borderRadius: 8, padding: '6px 8px', fontSize: 17 * k, fontWeight: 700, textAlign: 'center' }}>FOR SALE {'\u00b7'} A$1,200</div>
              </div>
              {PHOTOS.map((ph, i) => (
                <div key={i} style={{ height: tile, borderRadius: 6, background: `linear-gradient(135deg, ${ph[0]}, ${ph[1]})`, display: 'grid', placeItems: 'center', fontSize: 62 * k, opacity: clamp(fam(i) * 1.4), transform: `scale(${0.85 + 0.15 * fam(i)})` }}><Em c={ph[2]} /></div>
              ))}
            </div>
          </div>
          {/* the card you are after */}
          <div style={{ position: 'absolute', left: desk ? -10 : 20, top: -22, opacity: clamp(p(t, C.profile + 0.5, 0.3)) * (1 - dmIn * (desk ? 0 : 1)), background: '#f59e0b', color: '#1c1917', borderRadius: 999, padding: `${8 * k}px ${18 * k}px`, fontSize: 22 * k, fontWeight: 700, boxShadow: '0 10px 30px rgba(245,158,11,.35)' }}>Selling the card you want</div>
        </div>
      )}

      {/* the DM: you buy it */}
      {t >= C.dm - 0.3 && (
        <div style={{ position: 'absolute', left: L.dm.x, top: L.dm.y, width: L.dm.w, height: L.dm.h, opacity: dmIn * (gone ? 1 - 0.15 * gl : 1), transform: `translate${desk ? 'X' : 'Y'}(${(1 - dmIn) * (desk ? 80 : 120)}px)` }}>
          <div style={{ position: 'absolute', inset: 0, background: '#0f0f14', border: '1px solid #2a2a37', borderRadius: 32, boxShadow: '0 40px 100px rgba(0,0,0,.6)', overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 * k, padding: `${18 * k}px ${24 * k}px`, borderBottom: '1px solid #22222b' }}>
              <div style={{ width: 52 * k, height: 52 * k, borderRadius: '50%', background: ghost ? '#3f3f46' : 'linear-gradient(135deg,#334155,#0f172a)', display: 'grid', placeItems: 'center', fontSize: 26 * k }}>{ghost ? '' : <Em c={'\u{1F0CF}'} />}</div>
              <div>
                <div style={{ fontSize: 24 * k, fontWeight: 700 }}>{ghost ? 'Instagram user' : 'grail.vault.au'}</div>
                <div style={{ ...muted, fontSize: 18 * k }}>{ghost ? 'Account unavailable' : 'Active now'}</div>
              </div>
            </div>
            <div style={{ padding: `${10 * k}px ${22 * k}px` }}>
              {bub(C.m1, 'me', <>Is the Charizard still available? I’ll take it <Em c={'\u{1F64C}'} /></>)}
              {bub(C.m2, 'them', <>Yours! A$1,200, bank transfer only <Em c={'\u{1F44D}'} /></>)}
              {bub(C.m3, 'me', <span><b>{'\u2713'} Sent A$1,200</b><br /><span style={{ opacity: 0.8, fontSize: '0.85em' }}>Bank transfer receipt</span></span>)}
            </div>
            {gone && (
              <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: `${16 * k}px ${24 * k}px`, borderTop: '1px solid #22222b', textAlign: 'center', ...muted, fontSize: 20 * k, opacity: ghost }}>You can&rsquo;t reply to this conversation.</div>
            )}
          </div>
        </div>
      )}

      {gone && (
        <div style={{ position: 'absolute', left: desk ? prX : 0, width: desk ? P.w : W, top: desk ? 340 : 520, textAlign: 'center', opacity: E.out(p(t, C.gone + 0.35, 0.4)), padding: desk ? 0 : '0 70px' }}>
          <div style={{ fontSize: desk ? 44 : 56, fontWeight: 700, letterSpacing: '-0.02em' }}>Sorry, this page isn&rsquo;t available.</div>
          <div style={{ ...muted, fontSize: desk ? 24 : 30, marginTop: 16 }}>The link may be broken, or the profile may have been removed.</div>
        </div>
      )}
      {t >= C.nothing && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: desk ? 880 : 1300, display: 'flex', justifyContent: 'center', opacity: gotNothing, transform: `scale(${0.9 + 0.1 * E.back(p(t, C.nothing, 0.4))})` }}>
          <div style={{ fontSize: desk ? 48 : 56, fontWeight: 700, letterSpacing: '-0.02em', color: '#fca5a5', background: 'rgba(40,8,12,.85)', border: '2px solid rgba(239,68,68,.6)', borderRadius: 18, padding: desk ? '12px 30px' : '16px 34px' }}>Sent A$1,200. Got nothing.</div>
        </div>
      )}
    </div>
  );
};
