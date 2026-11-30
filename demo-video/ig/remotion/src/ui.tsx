// The app frame (browser window or phone), the still captures inside it, and what is drawn
// over them: cursor or finger, highlight rings, captions and the chapter chip.
// Everything here is a pure function of the time t, in seconds.
import React from 'react';
import { Img, staticFile } from 'remotion';
import { Fmt, UiShot, Shot, Caption, Beat } from './edit';
import manifestDesk from './data/manifest-desk.json';
import manifestPhone from './data/manifest-phone.json';

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const p = (t: number, t0: number, d: number) => clamp((t - t0) / d);
export const E = {
  out: (x: number) => 1 - (1 - x) ** 3,
  out5: (x: number) => 1 - (1 - x) ** 5,
  inOut: (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2),
  back: (x: number) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2; },
  in: (x: number) => x * x * x,
};
export const fadeWin = (t: number, t0: number, t1: number, din = 0.3, dout = 0.3) => Math.min(p(t, t0, din), 1 - p(t, t1 - dout, dout));

type Manifest = Record<string, { w: number; h: number; boxes: Record<string, number[]> }>;
const MANIFEST: Record<Fmt, Manifest> = { desk: manifestDesk as Manifest, phone: manifestPhone as Manifest };

export const LAYOUT = {
  desk: {
    W: 1920, H: 1080, vw: 1280,
    // no subtitles (v7): the window takes the space they used, 1680 wide instead of 1440
    screen: { x: 120, y: 96, w: 1680, h: 945, r: 0 },
    frame: { x: 120, y: 60, w: 1680, h: 981, r: 14, chrome: 36 },
    chip: { x: 120, y: 18, cx: 0 },
    caption: { cy: 1000, font: 34, maxChars: 44, maxW: 1360 },
  },
  phone: {
    // Reels safe zones: top ~180 px, bottom ~400 px, right-hand buttons x > 950 from y ~1050
    W: 1080, H: 1920, vw: 390,
    // no subtitles (v7): the phone grows to 620 x 1240, still clear of the Reels overlays
    screen: { x: 218, y: 262, w: 644, h: 1288, r: 62 },
    frame: { x: 204, y: 248, w: 672, h: 1316, r: 76, chrome: 0 },
    chip: { x: 0, y: 206, cx: 540 },
    caption: { cy: 1446, font: 48, maxChars: 29, maxW: 820 },
  },
};

// ------------------------------------------------------------------ the frame
const Chrome: React.FC<{ url: string; w: number; h: number }> = ({ url, w, h }) => (
  <div style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, background: '#f3f3f6', borderBottom: '1px solid #e4e4ea' }}>
    {['#ff5f57', '#febc2e', '#28c840'].map((c, i) => (
      <div key={c} style={{ position: 'absolute', top: 12, left: 16 + i * 20, width: 12, height: 12, borderRadius: 6, background: c }} />
    ))}
    <div style={{ position: 'absolute', top: 7, left: w / 2 - 220, width: 440, height: 22, borderRadius: 7, background: '#fff', border: '1px solid #e2e2e9', color: '#6b6b78', font: '500 13px/20px Inter', textAlign: 'center' }}>{url}</div>
  </div>
);

/** Which beat is on screen, and the one it is dissolving from. */
function beatAt(shot: UiShot, t: number): { cur: number; prev: number; mix: number } {
  let cur = 0;
  shot.beats.forEach((b, i) => { if (t >= b.at) cur = i; });
  const mix = cur > 0 ? E.inOut(p(t, shot.beats[cur].at, 0.7)) : 1;
  return { cur, prev: Math.max(0, cur - 1), mix };
}

export const AppFrame: React.FC<{ fmt: Fmt; shots: Shot[]; t: number }> = ({ fmt, shots, t }) => {
  const L = LAYOUT[fmt];
  const ui = shots.filter((s): s is UiShot => s.kind === 'ui');
  const first = ui[0];
  const ban = shots.find((s) => s.id === 'ban')!;
  if (t < first.from - 0.3 || t > ban.from + 0.6) return null;
  // the UI shot on screen, or the nearest one behind a motion graphic
  const now = shots.find((s) => t >= s.from && t < s.to)!;
  let shot: UiShot = now && now.kind === 'ui' ? now : ui.filter((s) => s.from <= t).pop() || first;
  let tt = t;
  if (now && now.kind === 'mg') {
    const next = ui.find((s) => s.from >= now.to - 0.01);
    // over a graphic, the first half shows where we were, the second where we are going
    if (next && t > (now.from + now.to) / 2) { shot = next; tt = next.from; } else tt = Math.min(t, shot.to - 0.01);
  }
  const enter = E.out5(p(t, first.from - 0.3, 0.7));
  const leave = E.inOut(p(t, ban.from - 0.1, 0.5));
  // graphics in front of the app blur it
  let blur = 0;
  for (const s of shots) if (s.kind === 'mg' && ['idcheck', 'dm', 'flow'].includes(s.mg)) blur = Math.max(blur, Math.min(E.out(p(t, s.from - 0.05, 0.35)), 1 - E.out(p(t, s.to - 0.2, 0.35))));
  const op = enter * (1 - leave);
  const y = (1 - enter) * 80 + leave * 40;
  const sc = 0.96 + 0.04 * enter - 0.03 * leave;
  const { cur, prev, mix } = beatAt(shot, tt);
  const k = L.screen.w / L.vw;
  const src = (b: Beat) => staticFile(`stills/${fmt}/${b.img}.png`);
  const F = L.frame;
  const frameStyle: React.CSSProperties = fmt === 'desk'
    ? { background: '#fff', boxShadow: '0 40px 120px rgba(0,0,0,.55), 0 0 0 1px rgba(255,255,255,.06)' }
    : { background: '#0d0d12', boxShadow: '0 40px 120px rgba(0,0,0,.6), inset 0 0 0 2px #2b2b35' };
  return (
    <div style={{ position: 'absolute', left: F.x, top: F.y, width: F.w, height: F.h, borderRadius: F.r, overflow: 'hidden', opacity: op,
      transform: `translateY(${y}px) scale(${sc})`, filter: blur > 0.001 ? `blur(${10 * blur}px) brightness(${1 - 0.55 * blur})` : undefined, ...frameStyle }}>
      {fmt === 'desk' && <Chrome url={shot.url} w={F.w} h={F.chrome} />}
      <div style={{ position: 'absolute', left: L.screen.x - F.x, top: L.screen.y - F.y, width: L.screen.w, height: L.screen.h, borderRadius: L.screen.r, overflow: 'hidden', background: '#fff' }}>
        {cur !== prev && mix < 1 && <Img src={src(shot.beats[prev])} style={{ position: 'absolute', width: L.screen.w, height: L.screen.h }} />}
        <Img src={src(shot.beats[cur])} style={{ position: 'absolute', width: L.screen.w, height: L.screen.h, opacity: mix }} />
        {now && now.kind === 'ui' && <Overlays fmt={fmt} shot={shot} t={t} k={k} cur={cur} />}
      </div>
    </div>
  );
};

// ------------------------------------------------------------------ cursor, finger, rings
// Hand-measured boxes (CSS px of the capture viewport) where the recorded element box is
// only a label line or a hidden element, so the focus would miss the thing being described.
const BOX_FIX: Record<Fmt, Record<string, Record<string, number[]>>> = {
  desk: {
    inspect: { inspect: [236, 90, 1012, 60] },                 // the Inspect step card at the top
    meet: { window: [224, 176, 1042, 58] },                    // the whole inspection-window banner
    trade: { verified: [862, 256, 390, 42] },                  // Dave Ellis, ID verified
    trade_holds: { onhold: [240, 343, 584, 80], window: [224, 176, 1042, 58] },
    trade_fraud: { fraud: [239, 617, 585, 26] },               // the whole "fraud by you" row
    deal_link: { link: [650, 146, 590, 98] },                  // link ready, URL and Copy link
  },
  phone: {
    inspect: { inspect: [16, 58, 358, 64] },                   // the Inspect step strip
    trade: { verified: [96, 6, 210, 46] },                     // Dave Ellis, ID verified
    meet: { place: [16, 494, 358, 110], inspect: [16, 112, 358, 48] },
    trade_holds: { onhold: [16, 268, 358, 72], window: [16, 112, 358, 48] },
    trade_fraud: { fraud: [10, 600, 370, 28] },
  },
};
function boxOf(fmt: Fmt, img: string, name: string): number[] | null {
  return BOX_FIX[fmt][img]?.[name] ?? MANIFEST[fmt][img]?.boxes?.[name] ?? null;
}
const center = (b: number[]) => [b[0] + b[2] / 2, b[1] + b[3] / 2];

/** Cursor path for a desktop shot: it travels to each tap and each ring, then rests. */
function cursorAt(fmt: Fmt, shot: UiShot, t: number): number[] {
  const stops: { t: number; at: number[] }[] = [];
  shot.beats.forEach((b) => {
    for (const r of b.rings || []) { const bx = boxOf(fmt, b.img, r.box); if (bx) stops.push({ t: r.at - 0.05, at: [bx[0] + Math.min(bx[2] * 0.8, bx[2] - 24), bx[1] + bx[3] * 0.7] }); }
    if (b.tap) { const bx = boxOf(fmt, b.img, b.tap.box); if (bx) stops.push({ t: b.tap.at - 0.06, at: center(bx) }); }
  });
  stops.sort((a, b) => a.t - b.t);
  let pos = [880, 560];
  let prevT = shot.from;
  for (const s of stops) {
    const start = Math.max(prevT + 0.15, s.t - 0.7);
    if (t < start) return pos;
    if (t < s.t) {
      const e = E.inOut(p(t, start, s.t - start));
      const dx = s.at[0] - pos[0], dy = s.at[1] - pos[1];
      const arc = Math.sin(Math.PI * e) * Math.min(40, Math.hypot(dx, dy) * 0.1);
      const d = Math.hypot(dx, dy) || 1;
      return [pos[0] + dx * e - (dy / d) * arc, pos[1] + dy * e + (dx / d) * arc];
    }
    pos = s.at; prevT = s.t;
  }
  return pos;
}

const Overlays: React.FC<{ fmt: Fmt; shot: UiShot; t: number; k: number; cur: number }> = ({ fmt, shot, t, k, cur }) => {
  const L = LAYOUT[fmt];
  const els: React.ReactNode[] = [];
  const beat = shot.beats[cur];
  const beatEnd = cur + 1 < shot.beats.length ? shot.beats[cur + 1].at : shot.to;
  // Focus: everything but the box dims, the box itself lifts a little off the page, and a
  // plain label names it. Only on the beat that owns it, once that still is fully on screen.
  (beat.rings || []).forEach((r, i) => {
    const bx = boxOf(fmt, beat.img, r.box);
    if (!bx) return;
    const t0 = Math.max(r.at, beat.at + 0.4);
    const t1 = Math.min(r.until ?? beatEnd, beatEnd) - 0.05;
    if (t < t0 || t > t1) return;
    const a = E.out(p(t, t0, 0.4));
    const o = Math.min(E.out(p(t, t0, 0.35)), 1 - E.inOut(p(t, t1 - 0.3, 0.3)));
    // a generous margin so the box keeps its context, kept inside the screen
    const pad = r.pad ?? (fmt === 'desk' ? 34 : 22);
    const x = Math.max(6, bx[0] * k - pad), y = Math.max(6, bx[1] * k - pad);
    const w = Math.min(L.screen.w - 6, bx[0] * k + bx[2] * k + pad) - x, h = Math.min(L.screen.h - 6, bx[1] * k + bx[3] * k + pad) - y;
    const f = fmt === 'desk' ? 24 : 26;
    const labelH = f * 1.25 + 24;
    const lines = fmt === 'phone' && r.label.length > 30 ? 2 : 1;
    const lh = lines === 2 ? labelH + f * 1.25 : labelH;
    const above = r.place === 'below' ? false : r.place === 'above' ? true : y - lh - 14 > 8;
    const ly = above ? y - lh - 14 : Math.min(L.screen.h - lh - 10, y + h + 14);
    const lift = 1 + 0.015 * a;
    const labelW = Math.min(L.screen.w - 36, fmt === 'desk' ? 760 : 500);
    els.push(
      // the dim: a huge spread shadow around the box leaves only the box clear
      <div key={`d${i}`} style={{ position: 'absolute', left: x, top: y, width: w, height: h, borderRadius: 18, boxShadow: `0 0 0 4000px rgba(9,9,16,${0.55 * o})` }} />,
      // the lift: the same still, cropped to the box, a touch larger and casting a shadow
      <div key={`f${i}`} style={{ position: 'absolute', left: x, top: y, width: w, height: h, borderRadius: 18, overflow: 'hidden', opacity: o, transform: `scale(${lift})`, boxShadow: `0 ${18 * a}px ${48 * a}px rgba(0,0,0,.5)`, background: '#fff' }}>
        <Img src={staticFile(`stills/${fmt}/${beat.img}.png`)} style={{ position: 'absolute', left: -x, top: -y, width: L.screen.w, height: L.screen.h }} />
      </div>,
      // the label is centred on the box, kept inside the screen
      <div key={`l${i}`} style={{ position: 'absolute', left: clamp(x + w / 2 - labelW / 2, 18, L.screen.w - labelW - 18), width: labelW, top: ly, display: 'flex', justifyContent: 'center', opacity: o, transform: `translateY(${(1 - a) * (above ? 10 : -10)}px)` }}>
        <div style={{ maxWidth: labelW, background: '#fff', color: '#0f0f14', borderRadius: 14, padding: '12px 22px', font: `700 ${f}px/1.25 Inter`, letterSpacing: '-0.01em', textAlign: 'center', boxShadow: '0 12px 34px rgba(0,0,0,.4)' }}>{r.label}</div>
      </div>,
    );
  });
  // a tap: a ripple where the cursor / finger lands
  for (const b of shot.beats) {
    if (!b.tap) continue;
    const bx = boxOf(fmt, b.img, b.tap.box);
    if (!bx) continue;
    const [cx, cy] = center(bx).map((v) => v * k);
    const d = t - b.tap.at;
    if (fmt === 'phone' && d > -0.45 && d < 0.4) {
      const s = d < 0 ? 1 + 0.3 * (-d / 0.45) : d < 0.12 ? 0.82 : 0.82 + 0.2 * p(d, 0.12, 0.2);
      const o = d < 0 ? clamp(1 - -d / 0.45) * 1.3 : 1 - p(d, 0.15, 0.25);
      els.push(<div key="finger" style={{ position: 'absolute', left: cx - 30, top: cy - 30, width: 60, height: 60, borderRadius: 30, background: 'rgba(255,255,255,.4)', border: '3px solid rgba(255,255,255,.95)', boxShadow: '0 6px 18px rgba(0,0,0,.28), 0 0 0 1px rgba(0,0,0,.15)', transform: `scale(${s})`, opacity: clamp(o) }} />);
    }
    if (d >= 0 && d < 0.5) {
      const e = E.out(d / 0.5), rad = 12 + 32 * e;
      els.push(<div key={`rip${b.img}`} style={{ position: 'absolute', left: cx - rad, top: cy - rad, width: rad * 2, height: rad * 2, borderRadius: rad, border: `3px solid ${fmt === 'phone' ? 'rgba(255,255,255,.95)' : 'rgba(99,102,241,.9)'}`, opacity: 0.9 * (1 - e) }} />);
    }
  }
  if (fmt === 'desk') {
    const [x, y] = cursorAt(fmt, shot, t).map((v) => v * k);
    const press = shot.beats.some((b) => b.tap && t - b.tap.at > -0.06 && t - b.tap.at < 0.12);
    els.push(
      <svg key="cursor" width="30" height="30" viewBox="0 0 30 30" style={{ position: 'absolute', left: x - 5, top: y - 3, filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.35))', transform: `scale(${press ? 0.88 : 1})`, transformOrigin: '5px 3px' }}>
        <path d="M5 3 L5 24 L10.5 18.6 L14.3 27 L18 25.4 L14.3 17.2 L22 17.2 Z" fill="#fff" stroke="#111" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>,
    );
  }
  return <>{els}</>;
};

// ------------------------------------------------------------------ captions and chips
export const Captions: React.FC<{ fmt: Fmt; caps: Caption[]; t: number; hideAfter: number }> = ({ fmt, caps, t, hideAfter }) => {
  const c = caps.find((x) => t >= x.t0 && t < x.t1);
  if (!c || t >= hideAfter) return null;
  const L = LAYOUT[fmt].caption;
  const a = E.out(p(t, c.t0, 0.14));
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: L.cy - L.font * 0.9, display: 'flex', justifyContent: 'center', opacity: a, transform: `translateY(${(1 - a) * 10}px)`, zIndex: 20 }}>
      <div style={{ maxWidth: L.maxW, background: '#4f46e5', borderRadius: 18, padding: fmt === 'desk' ? '12px 26px' : '16px 30px', font: `700 ${L.font}px/1.2 Inter`, letterSpacing: '-0.015em', color: '#fff', whiteSpace: 'nowrap', boxShadow: '0 14px 40px rgba(49,46,129,.5)' }}>
        {c.words.map((w, i) => <span key={i} style={{ opacity: t >= w.t0 - 0.04 ? 1 : 0.5 }}>{(i ? ' ' : '') + w.w}</span>)}
      </div>
    </div>
  );
};

export const Chips: React.FC<{ fmt: Fmt; shots: Shot[]; t: number }> = ({ fmt, shots, t }) => {
  const i = shots.findIndex((s) => t >= s.from && t < s.to);
  const s = shots[i];
  if (!s) return null;
  const chapter = s.kind === 'ui' ? s.chapter : s.chapter;
  if (!chapter || chapter === 'Private deals') return null;
  const strip = s.kind === 'ui' ? s.strip : undefined;
  let since = s.from;
  for (let k = i - 1; k >= 0; k--) { const c = shots[k].kind === 'ui' ? (shots[k] as UiShot).chapter : (shots[k] as { chapter?: string }).chapter; if (c === chapter) since = shots[k].from; else break; }
  const a = E.out(p(t, since, 0.35));
  const L = LAYOUT[fmt].chip;
  const f = fmt === 'desk' ? 17 : 24;
  return (
    <div style={{ position: 'absolute', top: L.y, left: fmt === 'desk' ? L.x : 0, right: fmt === 'desk' ? undefined : 0, display: 'flex', justifyContent: fmt === 'desk' ? 'flex-start' : 'center', alignItems: 'center', gap: 14, opacity: a, zIndex: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, font: `700 ${f}px Inter`, letterSpacing: '.14em', textTransform: 'uppercase', color: '#c7c9ff' }}>
        <i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 5, background: '#818cf8', boxShadow: '0 0 12px #818cf8' }} />{chapter}
      </div>
      {strip && <div style={{ background: 'rgba(12,12,20,.88)', color: '#fff', borderRadius: 999, font: `600 ${f}px Inter`, padding: fmt === 'desk' ? '6px 14px' : '8px 18px', border: '1px solid rgba(255,255,255,.08)' }}>{strip}</div>}
    </div>
  );
};

/** Numbered steps for the private deal: 1 chat, 2 price, 3 link. */
export const DealRail: React.FC<{ fmt: Fmt; t: number; from: number; s2: number; s3: number; to: number }> = ({ fmt, t, from, s2, s3, to }) => {
  if (t < from - 0.05 || t > to + 0.3) return null;
  const desk = fmt === 'desk';
  const o = Math.min(E.out(p(t, from, 0.5)), 1 - E.out(p(t, to - 0.2, 0.4)));
  const cur = t >= s3 ? 2 : t >= s2 ? 1 : 0;
  const f = desk ? 24 : 32, dot = desk ? 40 : 54;
  const items = ['Chat', 'Price', 'Link'];
  const L = LAYOUT[fmt].chip;
  return (
    <div style={{ position: 'absolute', top: desk ? 14 : 196, left: 0, right: 0, display: 'flex', justifyContent: desk ? 'flex-start' : 'center', paddingLeft: desk ? L.x : 0, gap: desk ? 14 : 22, opacity: o, zIndex: 20 }}>
      {items.map((ti, i) => {
        const on = i === cur, done = i < cur;
        return (
          <div key={ti} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: desk ? '4px 18px 4px 6px' : '6px 24px 6px 8px', borderRadius: 999, background: on ? '#4f46e5' : 'rgba(255,255,255,.08)', opacity: on ? 1 : done ? 0.75 : 0.5, font: `700 ${f}px Inter`, boxShadow: on ? '0 8px 26px rgba(79,70,229,.5)' : undefined, transform: `scale(${on ? 1.06 : 1})` }}>
            <div style={{ width: dot, height: dot, borderRadius: '50%', background: on ? '#fff' : 'rgba(255,255,255,.16)', color: on ? '#4f46e5' : '#fff', display: 'grid', placeItems: 'center' }}>{done ? '\u2713' : i + 1}</div>{ti}
          </div>
        );
      })}
    </div>
  );
};
