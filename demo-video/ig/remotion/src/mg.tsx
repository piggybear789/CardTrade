// Motion graphics. Each takes the time t (seconds) and its shot span, and is a pure
// function of them. Cue times come from CUES in film.ts (anchored to the voice).
import React from 'react';
import { Img, staticFile } from 'remotion';
import { CUES, Fmt, MgShot } from './edit';
import { clamp, p, E, fadeWin } from './ui';

const rnd = (n: number) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
const card: React.CSSProperties = { position: 'absolute', background: '#12121a', border: '1px solid #2a2a37', borderRadius: 26, boxShadow: '0 40px 100px rgba(0,0,0,.5)' };
const muted: React.CSSProperties = { color: '#9a9aab', fontWeight: 500 };
const asset = (f: string) => staticFile(`assets/${f}`);
const ICON: Record<string, string> = {
  check: 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M8.5 12.5l2.5 2.5 4.5-5',
  x: 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M15 9l-6 6M9 9l6 6',
  ret: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  money: 'M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2M12 9.8a2.2 2.2 0 1 0 0 4.4a2.2 2.2 0 1 0 0-4.4',
  shield: 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z',
  id: 'M4.5 4.5h15a2.5 2.5 0 0 1 2.5 2.5v10a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 2 17V7a2.5 2.5 0 0 1 2.5-2.5M8.5 8.6a2.4 2.4 0 1 0 0 4.8a2.4 2.4 0 1 0 0-4.8M5 16.5c.6-1.6 2-2.4 3.5-2.4s2.9.8 3.5 2.4M14.5 9.5h4.5M14.5 13h3.5',
  chat: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM8 9h8M8 12.5h5',
  receipt: 'M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1ZM8 8h8M8 12h8M8 16h5',
  clock: 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M12 6.5V12l3.5 2',
  user: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8M19 8v6M22 11h-6',
};
const Icon: React.FC<{ n: string; s: number; c: string; w?: number }> = ({ n, s, c, w = 2 }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round"><path d={ICON[n]} /></svg>
);
const IcoBox: React.FC<{ n: string; s: number; bg: string; c: string }> = ({ n, s, bg, c }) => (
  <div style={{ flex: 'none', width: s, height: s, borderRadius: 14, background: bg, display: 'grid', placeItems: 'center' }}><Icon n={n} s={s * 0.52} c={c} /></div>
);
const place = (x: number, y: number, s = 1, r = 0, o = 1): React.CSSProperties => ({ position: 'absolute', left: x, top: y, transform: `translate(-50%,-50%) scale(${s}) rotate(${r}deg)`, opacity: o });
/** A stamp that drops from `from`x and lands on `land`, then gives a little. */
function slam(t: number, land: number, from: number, d = 0.15) {
  if (t < land - d) return { s: 0, o: 0 };
  const a = p(t, land - d, d);
  const s = a < 1 ? from - (from - 1) * E.in(a) : 1 - 0.04 * Math.sin(p(t, land, 0.24) * Math.PI);
  return { s, o: clamp(a * 3) };
}
const stampStyle = (font: number, color: string): React.CSSProperties => ({
  color, border: `${Math.round(font * 0.07)}px solid ${color}`, borderRadius: 18, fontWeight: 700, letterSpacing: '.06em', lineHeight: 0.95,
  padding: `${font * 0.12}px ${font * 0.27}px ${font * 0.07}px`, whiteSpace: 'nowrap', textShadow: `0 0 40px ${color}55`, boxShadow: `0 0 60px ${color}40, inset 0 0 40px ${color}1f`, fontSize: font,
});

// ------------------------------------------------------------------ hook
/** Damped swing from `from` to `to`, starting at t0. */
const swing = (t: number, t0: number, from: number, to: number) => {
  const d = Math.max(0, t - t0);
  return to + (from - to) * Math.exp(-3.4 * d) * Math.cos(6.5 * d);
};
export const Hook: React.FC<{ fmt: Fmt; t: number; shot: MgShot }> = ({ fmt, t, shot }) => {
  const C = CUES.hook;
  const desk = fmt === 'desk';
  const W = desk ? 1920 : 1080, H = desk ? 1080 : 1920;
  const end = shot.to;
  if (t > end + 0.1) return null;
  // ---- 1. gold against a card, on a balance
  const ph1 = 1 - E.inOut(p(t, C.tag - 0.6, 0.6));
  const red = clamp(p(t, C.thieves, 0.8)) * ph1;
  const goldIn = E.out5(p(t, C.gold, 0.8));
  const drop = p(t, C.card, 0.45);
  const cardY = (1 - E.out(drop)) * -260;
  const tilt = t < C.card ? swing(t, C.gold, 0, -9) : swing(t, C.card + 0.3, -9, 11);
  const th = (tilt * Math.PI) / 180;
  const cx = W / 2, py = desk ? 345 : 800, bw = desk ? 430 : 330, hang = desk ? 150 : 190;
  const lx = cx - bw * Math.cos(th), ly = py - bw * Math.sin(th), rx = cx + bw * Math.cos(th), ry = py + bw * Math.sin(th);
  const gw = desk ? 210 : 220, gh = desk ? 94 : 100;
  const goldBar = (
    <div style={{ width: gw, height: gh, transform: 'perspective(500px) rotateX(24deg)', borderRadius: 10, background: 'linear-gradient(135deg,#fde68a 0%,#f59e0b 45%,#b45309 100%)', boxShadow: 'inset 0 2px 0 rgba(255,255,255,.6), 0 20px 50px rgba(245,158,11,.4)', display: 'grid', placeItems: 'center', color: '#78350f', fontWeight: 700, fontSize: gh * 0.34, letterSpacing: '.08em' }}>GOLD</div>
  );
  const slab = <Img src={asset('charizard.png')} style={{ height: desk ? 190 : 220, borderRadius: 10, border: '5px solid #e5e7eb', boxShadow: '0 20px 50px rgba(0,0,0,.5)' }} />;
  const panLabel = (x: number, y: number, a: string, b: string, o: number) => (
    <div style={{ position: 'absolute', left: x - 230, width: 460, top: y, textAlign: 'center', opacity: o }}>
      <div style={{ fontSize: desk ? 40 : 44, fontWeight: 700 }}>{a}</div>
      <div style={{ ...muted, fontSize: desk ? 28 : 30, marginTop: 4 }}>{b}</div>
    </div>
  );
  const panBottom = (desk ? 200 : 250);
  const hl = E.out(p(t, C.head, 0.5));
  const more = E.back(p(t, C.card + 0.9, 0.4));
  // ---- 2. buying on Instagram today: the profile builds piece by piece as it is described,
  // then each warning sign is brought into focus (the rest of the profile dims).
  const n = Math.round(t * 30);
  const gone = t >= C.gone;
  const gl = gone ? p(t, C.gone, 0.5) : 0;
  const fadeEnd = 1 - p(t, end - 0.25, 0.25);
  const pw = desk ? 780 : 900;
  const phh = desk ? 520 : 540;
  const px0 = desk ? 190 : (W - pw) / 2, py0 = desk ? 250 : 330;
  const tagIn = E.out5(p(t, C.tag, 0.5));
  const cardIn = E.out5(p(t, C.card0, 0.6));
  const part = (t0: number) => { const a = E.out5(p(t, t0, 0.45)); return { opacity: a, transform: `translateY(${(1 - a) * 18}px)` }; };
  // what is in focus: 'hl' the vouch highlights, 'fam' the family highlights
  const focus = (k: 'hl' | 'fam') => {
    const [t0, t1] = k === 'hl' ? [C.vouches, C.photos] : [C.photos, C.pay];
    return Math.min(E.out(p(t, t0, 0.35)), 1 - E.out(p(t, t1 - 0.1, 0.35)));
  };
  const fHl = focus('hl'), fFam = focus('fam');
  const dimAll = Math.max(fHl, fFam);
  const dimOf = (own: number) => 1 - 0.7 * Math.max(0, dimAll - own);
  const HL: [string, string, number, boolean][] = [
    ['Vouches', '\u2705', 0, false], ['Vouches 2', '\u2705', 0.12, false], ['Legit', '\u{1F4AF}', 0.24, false],
    ['Family', '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}', 0, true], ['Dog', '\u{1F436}', 0.12, true],
  ];
  const hlEl = HL.map(([label, emo, dly, fam]) => {
    const c0 = (fam ? C.photos : C.vouches) + dly;
    const a = E.back(p(t, c0, 0.4));
    const on = fam ? fFam : fHl;
    return (
      <div key={label} style={{ textAlign: 'center', fontSize: 19, fontWeight: 600, opacity: clamp(a * 1.5) * dimOf(on), transform: `scale(${(0.6 + 0.4 * a) * (1 + 0.06 * on)})` }}>
        <div style={{ width: 92, height: 92, borderRadius: '50%', border: `4px solid ${on > 0.01 && !gone ? `rgba(251,146,60,${on})` : '#2a2a37'}`, display: 'grid', placeItems: 'center', fontSize: 40, background: '#1a1a24', boxShadow: on > 0.01 ? `0 0 ${30 * on}px rgba(251,146,60,.45)` : undefined }}>{emo}</div>
        <div style={{ marginTop: 8 }}>{label}</div>
      </div>
    );
  });
  const flags: [number, string, string][] = [
    [C.vouches, 'Tons of vouches', 'Screenshots anyone can fake'],
    [C.photos, 'Random family photos', 'Looks real, proves nothing'],
    [C.pay, 'You pay up front', 'Straight to their bank. No way back.'],
  ];
  const fW = desk ? 720 : 900, fH = desk ? 118 : 104, fGap = desk ? 22 : 16;
  const fx = desk ? 1010 : px0, fy = desk ? 250 + (phh - (4 * fH + 3 * fGap)) / 2 : py0 + phh + 40;
  const flagEl = (i: number, c: number, ti: string, sub: string, bad: boolean) => {
    const a = E.out5(p(t, c, 0.5));
    const col = bad ? '#f87171' : '#fb923c';
    return (
      <div key={i} style={{ position: 'absolute', left: fx, top: fy + i * (fH + fGap), width: fW, height: fH, display: 'flex', alignItems: 'center', gap: 24, padding: '0 28px', borderRadius: 20, background: bad ? 'rgba(127,29,29,.55)' : 'rgba(30,20,20,.88)', border: `2px solid ${col}`, opacity: a * fadeEnd, transform: `translateX(${(1 - a) * (desk ? 60 : 0)}px) translateY(${(1 - a) * (desk ? 0 : 24)}px)`, boxShadow: `0 20px 50px rgba(0,0,0,.45), 0 0 30px ${col}33` }}>
        <div style={{ flex: 'none', width: fH * 0.5, height: fH * 0.5, borderRadius: '50%', background: col, color: '#1a0505', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: fH * 0.3 }}>{bad ? '!' : i + 1}</div>
        <div>
          <div style={{ fontSize: desk ? 36 : 36, fontWeight: 700, lineHeight: 1.1 }}>{ti}</div>
          <div style={{ ...muted, fontSize: desk ? 25 : 26, marginTop: 2 }}>{sub}</div>
        </div>
      </div>
    );
  };
  const ac = E.out(p(t, C.gone + 0.15, 0.4));
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 55%, rgba(220,38,38,.28), rgba(220,38,38,0) 65%)', opacity: red }} />
      {ph1 > 0.001 && (
        <div style={{ position: 'absolute', inset: 0, opacity: ph1 }}>
          <div style={{ position: 'absolute', left: 0, right: 0, top: desk ? 60 : 330, textAlign: 'center', opacity: hl, transform: `translateY(${(1 - hl) * 20}px)` }}>
            <div style={{ fontSize: desk ? 76 : 84, fontWeight: 700, letterSpacing: '-0.035em', lineHeight: 1.05 }}>Rare cards now<br />outweigh gold</div>
            <div style={{ fontSize: desk ? 30 : 36, fontWeight: 700, letterSpacing: '.2em', color: '#c7c9ff', marginTop: desk ? 14 : 22 }}>PER GRAM</div>
          </div>
          {/* stand and beam */}
          <div style={{ position: 'absolute', left: cx - 5, top: py, width: 10, height: (desk ? 780 : 1290) - py, background: 'linear-gradient(180deg,#4b4b66,#2a2a3a)', borderRadius: 5, opacity: goldIn }} />
          <div style={{ position: 'absolute', left: cx - 130, top: (desk ? 780 : 1290) - 6, width: 260, height: 14, borderRadius: 7, background: '#2a2a3a', opacity: goldIn }} />
          <div style={{ position: 'absolute', left: cx - bw - 20, top: py - 8, width: bw * 2 + 40, height: 16, borderRadius: 8, background: 'linear-gradient(180deg,#e5e7eb,#9ca3af)', transform: `rotate(${tilt}deg)`, transformOrigin: '50% 50%', boxShadow: '0 8px 24px rgba(0,0,0,.4)', opacity: goldIn }} />
          <div style={{ position: 'absolute', left: cx - 22, top: py - 22, width: 44, height: 44, borderRadius: 22, background: '#fbbf24', boxShadow: '0 0 30px rgba(251,191,36,.5)', opacity: goldIn }} />
          {[[lx, ly], [rx, ry]].map(([x, y], i) => (
            <React.Fragment key={i}>
              <div style={{ position: 'absolute', left: x - 1.5, top: y, width: 3, height: hang, background: 'rgba(255,255,255,.35)', opacity: goldIn }} />
              <div style={{ position: 'absolute', left: x - 130, top: y + hang, width: 260, height: 12, borderRadius: 6, background: '#6b7280', opacity: goldIn }} />
            </React.Fragment>
          ))}
          <div style={{ position: 'absolute', left: lx - 150, top: ly + hang - gh - 40 + (1 - goldIn) * -120, width: 300, display: 'grid', placeItems: 'center', opacity: goldIn }}>{goldBar}</div>
          <div style={{ position: 'absolute', left: rx - 150, top: ry + hang - (desk ? 190 : 220) - 6 + cardY, width: 300, display: 'grid', placeItems: 'center', opacity: clamp(drop * 4) }}>{slab}</div>
          {panLabel(lx, ly + hang + panBottom * 0.2, 'Gold', '1 gram: worth less', goldIn)}
          {panLabel(rx, ry + hang + panBottom * 0.2, 'A rare card', '1 gram: worth more', clamp(drop * 3))}
          <div style={{ position: 'absolute', left: rx - 130, top: ry + hang + panBottom * 0.2 + (desk ? 120 : 130), width: 260, textAlign: 'center', opacity: clamp(more), transform: `scale(${0.7 + 0.3 * more})` }}>
            <span style={{ display: 'inline-block', background: '#4f46e5', borderRadius: 999, padding: '8px 22px', fontSize: desk ? 28 : 30, fontWeight: 700, boxShadow: '0 10px 30px rgba(79,70,229,.5)' }}>Thieves noticed</span>
          </div>
        </div>
      )}
      {t >= C.tag - 0.1 && (
        <>
          <div style={{ position: 'absolute', left: desk ? 0 : 0, right: 0, top: desk ? 120 : 200, display: 'flex', justifyContent: 'center', opacity: tagIn * fadeEnd, transform: `translateY(${(1 - tagIn) * 14}px)` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, background: 'linear-gradient(90deg,#f58529,#dd2a7b 50%,#8134af)', borderRadius: 999, padding: desk ? '10px 30px 10px 14px' : '12px 32px 12px 16px', fontSize: desk ? 30 : 32, fontWeight: 700, letterSpacing: '.08em', boxShadow: '0 10px 40px rgba(221,42,123,.45)', whiteSpace: 'nowrap' }}>
              <svg width={desk ? 34 : 38} height={desk ? 34 : 38} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="#fff" stroke="none" /></svg>
              BUYING A CARD ON INSTAGRAM TODAY
            </div>
          </div>
          <div style={{ position: 'absolute', left: px0, top: py0, width: pw, height: phh - 150 * (1 - E.out5(p(t, C.vouches - 0.25, 0.5))), opacity: cardIn * (gone ? 1 - 0.55 * gl : 1) * fadeEnd,
            transform: `translateY(${(1 - cardIn) * 50}px) translateX(${gone && gl < 1 ? (rnd(n) - 0.5) * 22 * (1 - gl) : 0}px)`,
            filter: gone ? `grayscale(${gl}) brightness(${1 - 0.3 * gl})` : undefined }}>
            <div style={{ ...card, inset: 0, position: 'absolute', background: '#0f0f14', padding: 34, overflow: 'hidden', border: '2px solid #2a2a37' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 30, opacity: dimOf(0) }}>
                <div style={{ width: 124, height: 124, borderRadius: '50%', padding: 5, background: 'linear-gradient(45deg,#f59e0b,#ec4899,#8b5cf6)', ...part(C.card0 + 0.1) }}>
                  <div style={{ width: '100%', height: '100%', borderRadius: '50%', background: 'linear-gradient(135deg,#334155,#0f172a)', border: '4px solid #0f0f14', display: 'grid', placeItems: 'center', fontSize: 50 }}>{'\u{1F0CF}'}</div>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 36, fontWeight: 700, ...part(C.name) }}>grail.vault.au</div>
                  <div style={{ display: 'flex', gap: 28, marginTop: 12, fontSize: 24, ...part(C.name + 0.25) }}>
                    {[['38', 'posts'], ['412', 'followers'], ['19', 'following']].map(([a, b]) => <div key={b}><b>{a}</b> <span style={muted}>{b}</span></div>)}
                  </div>
                </div>
              </div>
              <div style={{ marginTop: 20, fontSize: 24, lineHeight: 1.4, transform: part(C.bio).transform, opacity: part(C.bio).opacity * dimOf(0) }}>
                <b>Grail Vault</b><br />Slabs &amp; sealed {'\u{1F525}'} Fast postage<br />Vouches in highlights {'\u{1F447}'}
              </div>
              <div style={{ display: 'flex', gap: 26, marginTop: 24 }}>{hlEl}</div>
            </div>
          </div>
          {flags.map(([c, ti, sub], i) => flagEl(i, c, ti, sub, false))}
          {flagEl(3, C.gone + 0.35, 'Then they disappear', 'No card, no refund, no one to ask', true)}
        </>
      )}
      {gone && (
        <div style={{ position: 'absolute', left: px0, top: py0 + phh * 0.42, width: pw, display: 'grid', placeItems: 'center', opacity: ac * fadeEnd, transform: `rotate(-8deg) scale(${1.25 - 0.25 * ac})` }}>
          <div style={{ ...stampStyle(desk ? 66 : 64, '#ef4444'), background: 'rgba(15,5,5,.82)' }}>ACCOUNT DELETED</div>
        </div>
      )}
    </div>
  );
};

// ------------------------------------------------------------------ logo
export const Logo: React.FC<{ fmt: Fmt; t: number; shot: MgShot }> = ({ fmt, t, shot }) => {
  const C = CUES.logo;
  if (t > shot.to + 0.4) return null;
  const desk = fmt === 'desk';
  const a = E.back(p(t, C.icon, 0.5)), b = E.out(p(t, C.word, 0.45)), out = E.inOut(p(t, shot.to - 0.15, 0.45));
  const sz = desk ? 230 : 300;
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
      <div style={{ textAlign: 'center' }}>
        <Img src={asset('icon.png')} style={{ width: sz, height: sz, margin: '0 auto', display: 'block', filter: 'drop-shadow(0 20px 60px rgba(244,63,94,.35))', transform: `scale(${(0.6 + 0.4 * a) * (1 - 0.15 * out)}) rotate(${(1 - a) * -25}deg)`, opacity: clamp(p(t, C.icon, 0.2)) * (1 - out) }} />
        <div style={{ fontSize: desk ? 112 : 132, fontWeight: 700, letterSpacing: '-0.045em', marginTop: desk ? 8 : 16, transform: `translateY(${(1 - b) * 26}px)`, opacity: b * (1 - out), filter: `blur(${(1 - b) * 6}px)` }}>NoDitto</div>
        <div style={{ ...muted, fontSize: desk ? 40 : 46, marginTop: desk ? 14 : 22, opacity: E.out(p(t, C.tag, 0.6)) * (1 - out), transform: `translateY(${(1 - E.out(p(t, C.tag, 0.6))) * 14}px)` }}>A marketplace just for cards</div>
      </div>
    </div>
  );
};

// ------------------------------------------------------------------ the ID check (selling)
const Face: React.FC<{ s: number; skin: string; hair: string }> = ({ s, skin, hair }) => (
  <svg width={s} height={s} viewBox="0 0 100 100">
    <rect width="100" height="100" fill="#1e293b" />
    <circle cx="50" cy="44" r="21" fill={skin} />
    <path d={`M29 40 Q30 18 50 18 Q71 18 71 40 Q64 28 50 29 Q36 28 29 40Z`} fill={hair} />
    <path d="M18 100 Q20 70 50 68 Q80 70 82 100Z" fill="#475569" />
    <circle cx="42" cy="45" r="2.2" fill="#0f172a" /><circle cx="58" cy="45" r="2.2" fill="#0f172a" />
    <path d="M43 55 Q50 60 57 55" stroke="#0f172a" strokeWidth="2.2" fill="none" strokeLinecap="round" />
  </svg>
);
export const IdCheck: React.FC<{ fmt: Fmt; t: number; shot: MgShot }> = ({ fmt, t, shot }) => {
  const C = CUES.idcheck;
  if (t < shot.from - 0.05 || t > shot.to + 0.4) return null;
  const desk = fmt === 'desk';
  const all = fadeWin(t, shot.from, shot.to + 0.35, 0.35, 0.35);
  const W = desk ? 1920 : 1080;
  const idIn = E.out5(p(t, C.id - 0.2, 0.55)), sfIn = E.out5(p(t, C.selfie - 0.3, 0.5));
  const imp = t >= C.impostor;
  const matched = t >= C.match && !imp;
  const refused = t >= C.refused;
  const banned = t >= C.banned;
  // layout: ID card and selfie side by side (desk) or stacked (phone)
  const idW = desk ? 560 : 760, idH = idW * 0.62;
  const sf = desk ? 300 : 300;
  const idX = desk ? W / 2 - 330 : W / 2, idY = desk ? 470 : 640;
  const sfX = desk ? W / 2 + 400 : W / 2, sfY = desk ? 470 : 1060;
  const linkC = imp ? '#ef4444' : matched ? '#22c55e' : '#6366f1';
  const scan = t >= C.photo && t < C.match ? ((t - C.photo) * 0.9) % 1 : -1;
  const shake = imp && t - C.impostor < 0.4 ? (1 - (t - C.impostor) / 0.4) * 14 * (rnd(Math.round(t * 30)) - 0.5) : 0;
  const status = banned ? ['x', '#f87171', 'Banned before? Refused, whatever the name.'] : refused ? ['x', '#f87171', 'Selfie doesn\u2019t match the ID. Not verified.'] : matched ? ['check', '#4ade80', 'Verified. They can sell.'] : t >= C.photo ? ['clock', '#a5b4fc', 'Checking photo ID and selfie\u2026'] : null;
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: all }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: desk ? 120 : 330, display: 'flex', justifyContent: 'center', gap: 16, opacity: E.out(p(t, C.stripe, 0.35)) }}>
        <div style={{ background: '#635bff', borderRadius: 999, padding: desk ? '10px 24px' : '12px 28px', fontSize: desk ? 26 : 32, fontWeight: 700 }}>Stripe Identity</div>
        <div style={{ background: 'rgba(255,255,255,.08)', borderRadius: 999, padding: desk ? '10px 24px' : '12px 28px', fontSize: desk ? 26 : 32, fontWeight: 600, opacity: E.out(p(t, C.minute, 0.35)) }}>About a minute</div>
      </div>
      <div style={{ ...place(idX, idY, 0.92 + 0.08 * idIn, 0, idIn), width: idW, height: idH, borderRadius: 26, background: 'linear-gradient(135deg,#e0e7ff,#c7d2fe)', color: '#1e1b4b', padding: idW * 0.06, boxShadow: `0 40px 100px rgba(0,0,0,.5), 0 0 0 ${t >= C.photo && t < C.selfie ? 4 : 0}px #818cf8`, overflow: 'hidden' }}>
        <div style={{ fontSize: idW * 0.04, fontWeight: 700, letterSpacing: '.16em', opacity: 0.7 }}>DRIVER LICENCE</div>
        <div style={{ display: 'flex', gap: idW * 0.05, marginTop: idW * 0.04 }}>
          <div style={{ borderRadius: 14, overflow: 'hidden', flex: 'none' }}><Face s={idW * 0.3} skin="#f1c27d" hair="#4b2e1a" /></div>
          <div style={{ flex: 1, paddingTop: 8 }}>
            {[0.75, 0.55, 0.9, 0.4].map((w, i) => <div key={i} style={{ height: idW * 0.032, width: `${w * 100}%`, borderRadius: 6, background: 'rgba(30,27,75,.25)', marginBottom: idW * 0.035 }} />)}
          </div>
        </div>
        {scan >= 0 && <div style={{ position: 'absolute', left: 0, right: 0, top: `${scan * 100}%`, height: 4, background: '#6366f1', boxShadow: '0 0 24px 6px rgba(99,102,241,.6)' }} />}
        {banned && <div style={{ ...place(idW / 2, idH / 2, slam(t, C.banned + 0.15, 2.2).s, -10, slam(t, C.banned + 0.15, 2.2).o), ...stampStyle(idW * 0.09, '#ef4444') }}>ALREADY BANNED</div>}
      </div>
      <div style={{ ...place(sfX + shake, sfY, 0.9 + 0.1 * sfIn, 0, sfIn), width: sf, height: sf, borderRadius: '50%', overflow: 'hidden', border: `6px solid ${linkC}`, boxShadow: `0 0 50px ${linkC}66` }}>
        {imp ? <Face s={sf} skin="#c68642" hair="#111827" /> : <Face s={sf} skin="#f1c27d" hair="#4b2e1a" />}
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: desk ? 805 : 1255, display: 'flex', justifyContent: 'center' }}>
        {status && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: desk ? 34 : 38, fontWeight: 700, color: status[1], background: 'rgba(12,12,20,.85)', border: `1.5px solid ${status[1]}55`, borderRadius: 999, padding: desk ? '14px 30px' : '16px 32px' }}>
            <Icon n={status[0]} s={desk ? 36 : 42} c={status[1]} w={2.4} />{status[2]}
          </div>
        )}
      </div>
    </div>
  );
};

// ------------------------------------------------------------------ the DM before a private deal
export const Dm: React.FC<{ fmt: Fmt; t: number; shot: MgShot }> = ({ fmt, t, shot }) => {
  const C = CUES.dm;
  if (t < shot.from - 0.05 || t > shot.to + 0.35) return null;
  const desk = fmt === 'desk';
  const k = desk ? 1.25 : 2;
  const w = desk ? 520 : 920, h = desk ? 600 : 900, x = ((desk ? 1920 : 1080) - w) / 2, y = desk ? 200 : 300;
  const a = E.out5(p(t, shot.from - 0.05, 0.7)), out = E.inOut(p(t, shot.to - 0.1, 0.5));
  const bub = (cue: number, side: 'in' | 'out', text: string, top: number) => {
    const e = E.back(p(t, cue, 0.3));
    return t < cue ? null : (
      <div style={{ position: 'absolute', top, [side === 'in' ? 'left' : 'right']: 20 * k, maxWidth: '78%', background: side === 'in' ? '#26262f' : '#4f46e5', borderRadius: 22 * k, padding: `${11 * k}px ${15 * k}px`, fontSize: 17 * k, fontWeight: 500, opacity: clamp(e * 1.6), transform: `translateY(${(1 - e) * 16}px) scale(${0.88 + 0.12 * e})`, transformOrigin: `${side === 'in' ? 'left' : 'right'} bottom` }}>{text}</div>
    );
  };
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, height: h, opacity: a * (1 - out), transform: `translateY(${(1 - a) * 60 + out * 40}px)` }}>
      <div style={{ ...card, inset: 0, background: '#0f0f14', borderRadius: 40 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 * k, padding: `${18 * k}px ${22 * k}px`, borderBottom: '1px solid #22222b' }}>
          <div style={{ width: 44 * k, height: 44 * k, borderRadius: '50%', background: 'linear-gradient(135deg,#22c55e,#0ea5e9)' }} />
          <div><div style={{ fontSize: 18 * k, fontWeight: 700 }}>jess.collects</div><div style={{ ...muted, fontSize: 13 * k }}>Active now</div></div>
        </div>
        {bub(C.ask, 'in', 'Is the Charizard still available? \u{1F64C}', 110 * k)}
        {bub(C.reply, 'out', 'Yep! Sending you a NoDitto link \u{1F517}', 180 * k)}
      </div>
    </div>
  );
};

// ------------------------------------------------------------------ goods back first, then the money
export const Flow: React.FC<{ fmt: Fmt; t: number; shot: MgShot }> = ({ fmt, t, shot }) => {
  const C = CUES.flow;
  if (t < shot.from - 0.1 || t > shot.to + 0.35) return null;
  const desk = fmt === 'desk';
  const all = fadeWin(t, shot.from, shot.to + 0.35, 0.3, 0.35);
  const steps: [string, string, string][] = [['ret', 'Card goes back', 'Tracked, on the way to the seller'], ['check', 'Delivery confirmed', 'By the carrier, not anyone\u2019s word'], ['money', 'You get your money back', 'Released by NoDitto']];
  const cw = desk ? 510 : 820, ch = desk ? 330 : 236, gx = 56, gy = 54;
  const x0 = ((desk ? 1920 : 1080) - (desk ? cw * 3 + gx * 2 : cw)) / 2, y0 = desk ? 330 : 470;
  const ts = [C.s1, C.s2, C.s3];
  const hd = E.out(p(t, shot.from, 0.35));
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: all }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: desk ? 178 : 300, textAlign: 'center', fontSize: desk ? 60 : 58, fontWeight: 700, letterSpacing: '-0.03em', opacity: hd, transform: `translateY(${(1 - hd) * 18}px)` }}>Not what you paid for?</div>
      {steps.map(([ic, ti, sub], i) => {
        const a = E.back(p(t, ts[i], 0.42));
        const glow = i === 2 ? clamp(p(t, ts[2] + 0.2, 0.4)) : 0;
        const x = desk ? x0 + i * (cw + gx) : x0, y = desk ? y0 : y0 + i * (ch + gy);
        const green = i === 2;
        return (
          <div key={i} style={{ ...card, left: x, top: y, width: cw, height: ch, padding: desk ? 38 : 34, display: desk ? 'block' : 'flex', alignItems: 'center', gap: 30, opacity: clamp(p(t, ts[i], 0.2)), transform: `translateY(${(1 - a) * 40}px) scale(${0.92 + 0.08 * a})`, boxShadow: `0 40px 100px rgba(0,0,0,.5)${glow ? `, 0 0 0 2px rgba(34,197,94,${0.6 * glow}), 0 0 60px rgba(34,197,94,${0.3 * glow})` : ''}` }}>
            <IcoBox n={ic} s={desk ? 86 : 84} bg={green ? 'rgba(34,197,94,.14)' : 'rgba(99,102,241,.16)'} c={green ? '#4ade80' : '#a5b4fc'} />
            <div style={desk ? { marginTop: 28 } : undefined}>
              <div style={{ fontSize: desk ? 40 : 42, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.15 }}>{ti}</div>
              <div style={{ ...muted, fontSize: desk ? 25 : 27, marginTop: 10, lineHeight: 1.3 }}>{sub}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

// ------------------------------------------------------------------ the ban
const BAN = {
  desk: { cardW: 860, cardH: 300, av: 170, name: 56, sub: 28, a: [960, 455], c: [470, 450, 0.56], stamp: 168, stamp2: 64, s2: [90, 178], pack: { w: 840, x: 840, y: 168, hdr: 150, row: 102, padB: 34 }, policeX: 1380, acct: [960, 480, 920, 392], shake: 24 },
  phone: { cardW: 900, cardH: 340, av: 176, name: 58, sub: 30, a: [540, 790], c: [540, 452, 0.62], stamp: 172, stamp2: 66, s2: [90, 200], pack: { w: 840, x: 120, y: 640, hdr: 160, row: 118, padB: 36 }, policeX: 540, acct: [540, 830, 880, 420], shake: 26 },
};
const ROWS: [string, string, string][] = [
  ['id', 'Verified ID', 'Their name and photo ID, checked by Stripe'], ['chat', 'Messages and photos', 'Everything said in the deal'],
  ['receipt', 'Payments and tracking', 'What was paid, and what was posted'], ['clock', 'Dispute timeline', 'Every step, with times'],
];
export const Ban: React.FC<{ fmt: Fmt; t: number; shot: MgShot }> = ({ fmt, t, shot }) => {
  const C = CUES.ban;
  if (t < shot.from - 0.05 || t > shot.to + 0.5) return null;
  const G = BAN[fmt], P = G.pack, desk = fmt === 'desk';
  const n = Math.round(t * 30);
  const out = E.inOut(p(t, shot.to - 0.1, 0.5));
  const kick = (t0: number, amp: number, d = 0.45) => (t >= t0 && t < t0 + d ? (1 - (t - t0) / d) ** 2 * amp : 0);
  const amp = Math.max(kick(C.stamp, G.shake), kick(C.forgood, G.shake * 0.45), kick(C.police, G.shake * 0.3));
  const toC = E.inOut(p(t, C.pack - 0.15, 0.6));
  const drift = 1 + 0.035 * E.inOut(p(t, C.card, C.stamp - C.card));
  const profIn = E.back(p(t, C.card, 0.5));
  const gx = G.a[0] + (G.c[0] - G.a[0]) * toC, gy = G.a[1] + (G.c[1] - G.a[1]) * toC;
  const gs = (drift + (G.c[2] - drift) * toC) * (0.9 + 0.1 * profIn);
  const gray = clamp(p(t, C.stamp, 0.2));
  const s1 = slam(t, C.stamp, 2.6), s2 = slam(t, C.forgood, 2.0);
  const shock = (land: number) => { const r = p(t, land, 0.55); return { opacity: t >= land && r < 1 ? 0.7 * (1 - r) : 0, transform: `scale(${1 + 0.32 * E.out(r)})` }; };
  const rowsP = [C.i1, C.i2, C.i3, C.i4].map((x) => E.out(p(t, x - 0.04, 0.3)));
  const packH = P.hdr + ROWS.length * P.row + P.padB;
  const H = P.hdr + rowsP.reduce((s, v) => s + v, 0) * P.row + P.padB * rowsP[0];
  const pin = E.out5(p(t, C.pack, 0.55));
  const title = 'POLICE EVIDENCE PACK';
  const typed = Math.round(clamp(p(t, C.ptype0, C.ptype1 - C.ptype0)) * title.length);
  const caret = t >= C.pack && t < C.ptype1 + 0.5 && n % 16 < 10;
  const ps = slam(t, C.police, 2.2);
  const rec = E.inOut(p(t, C.newacct - 0.1, 0.5));
  const link = t >= C.blocked ? Math.max(0, 1 - (t - C.blocked) / 0.7) : 0;
  const ain = E.out5(p(t, C.newacct, 0.55));
  const blocked = t >= C.blocked;
  const bk = blocked ? p(t, C.blocked, 0.4) : 1;
  const ash = blocked && bk < 1 ? (1 - bk) * 16 * (rnd(n) - 0.5) : 0;
  const handle = 'grail.vault.au.2';
  const hk = Math.round(clamp(p(t, C.newacct + 0.3, 0.9)) * handle.length);
  const fill = clamp(p(t, C.verify, Math.max(0.3, C.blocked - C.verify - 0.05)));
  const glitch = blocked && bk < 0.6 ? 1 - bk / 0.6 : 0;
  const [ax, ay, aw, ah] = G.acct;
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: clamp(p(t, shot.from, 0.25)) * (1 - out) }}>
      <div style={{ position: 'absolute', inset: 0, transform: amp ? `translate(${(rnd(n) - 0.5) * amp}px, ${(rnd(n + 3) - 0.5) * amp}px)` : undefined }}>
        <div style={{ position: 'absolute', inset: 0, transformOrigin: '50% 45%', transform: `scale(${1 - 0.05 * rec})`, opacity: 1 - 0.25 * rec, filter: rec > 0.001 ? `blur(${6 * rec * (1 - 0.5 * link)}px) brightness(${1 - 0.62 * rec + 0.4 * link})` : undefined }}>
          <div style={{ position: 'absolute', left: 0, top: 0, transformOrigin: '0 0', transform: `translate(${gx}px, ${gy + (1 - profIn) * 120}px) scale(${gs})`, opacity: clamp(p(t, C.card, 0.25)) }}>
            <div style={{ ...card, left: -G.cardW / 2, top: -G.cardH / 2, width: G.cardW, height: G.cardH, padding: 40, display: 'flex', alignItems: 'center', gap: 36, filter: gray ? `grayscale(${gray}) brightness(${1 - 0.6 * gray}) blur(${1.4 * gray}px)` : undefined }}>
              <div style={{ flex: 'none', width: G.av, height: G.av, borderRadius: '50%', background: 'linear-gradient(135deg,#334155,#0f172a)', display: 'grid', placeItems: 'center', fontSize: G.av * 0.42 }}>{'\u{1F0CF}'}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: G.name, fontWeight: 700, letterSpacing: '-0.03em', whiteSpace: 'nowrap' }}>grail.vault.au</div>
                <div style={{ ...muted, fontSize: G.sub, marginTop: 8 }}>412 followers {'\u00b7'} &ldquo;tons of vouches&rdquo;</div>
              </div>
            </div>
            <div style={{ ...place(0, 0, s1.s, -8, s1.o), ...stampStyle(G.stamp, '#ef4444') }}>BANNED<div style={{ position: 'absolute', inset: -12, border: '6px solid #ef4444', borderRadius: 22, ...shock(C.stamp) }} /></div>
            <div style={{ ...place(G.s2[0], G.s2[1], s2.s, -4, s2.o), ...stampStyle(G.stamp2, '#ef4444'), letterSpacing: '.22em' }}>FOR GOOD</div>
          </div>
          <div style={{ ...card, left: P.x + (desk ? (1 - pin) * 260 : 0), top: P.y + (packH - H) / 2 + (desk ? 0 : (1 - pin) * 200), width: P.w, height: H, overflow: 'hidden', opacity: clamp(p(t, C.pack, 0.3)) }}>
            <div style={{ position: 'absolute', left: 36, right: 36, top: 0, height: P.hdr, display: 'flex', alignItems: 'center', gap: 20, borderBottom: '1px solid #2a2a37' }}>
              <IcoBox n="shield" s={desk ? 64 : 74} bg="rgba(96,165,250,.14)" c="#93c5fd" />
              <div>
                <div style={{ fontSize: desk ? 32 : 36, fontWeight: 700, letterSpacing: '.06em', whiteSpace: 'nowrap', minHeight: '1.2em' }}>{title.slice(0, typed)}{caret && <span style={{ display: 'inline-block', width: 3, height: '0.95em', marginLeft: 3, verticalAlign: '-0.12em', background: '#93c5fd' }} />}</div>
                <div style={{ ...muted, fontSize: desk ? 20 : 23, marginTop: 6, opacity: E.out(p(t, C.ptype1, 0.35)) }}>Case ND-24817 {'\u00b7'} prepared by NoDitto staff</div>
              </div>
            </div>
            {ROWS.map(([ic, a, b], i) => (
              <div key={a} style={{ position: 'absolute', left: 36, right: 36, top: P.hdr + i * P.row, height: P.row, display: 'flex', alignItems: 'center', gap: 22, opacity: rowsP[i], transform: `translateX(${(1 - rowsP[i]) * -44}px)` }}>
                <IcoBox n={ic} s={desk ? 62 : 72} bg="rgba(255,255,255,.06)" c="#e4e4f0" />
                <div><div style={{ fontSize: desk ? 28 : 32, fontWeight: 700 }}>{a}</div><div style={{ ...muted, fontSize: desk ? 20 : 23, marginTop: 3 }}>{b}</div></div>
              </div>
            ))}
          </div>
          <div style={{ ...place(G.policeX, P.y + packH - 24, ps.s, -6, ps.o), ...stampStyle(desk ? 54 : 44, '#60a5fa'), color: '#93c5fd', background: 'rgba(10,12,24,.72)', letterSpacing: '.08em' }}>READY FOR POLICE</div>
        </div>
        <div style={{ ...card, ...place(ax + ash, ay + (1 - ain) * 160, 0.96 + 0.04 * ain, 0, clamp(p(t, C.newacct, 0.3))), width: aw, height: ah, padding: 46,
          borderColor: blocked ? 'rgba(239,68,68,.6)' : '#2a2a37',
          boxShadow: blocked ? `0 40px 100px rgba(0,0,0,.5), 0 0 0 2px rgba(239,68,68,${0.75 - 0.3 * bk}), 0 0 ${60 * (1 - bk) + 30}px rgba(239,68,68,.35)` : '0 40px 100px rgba(0,0,0,.5)',
          textShadow: glitch ? `${(3 + rnd(n) * 4) * glitch}px 0 rgba(255,0,70,.8), ${-(3 + rnd(n + 1) * 4) * glitch}px 0 rgba(0,220,255,.7)` : undefined }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}><IcoBox n="user" s={desk ? 64 : 72} bg="rgba(255,255,255,.06)" c="#e4e4f0" /><div style={{ fontSize: desk ? 36 : 40, fontWeight: 700 }}>New seller account</div></div>
          <div style={{ ...muted, fontSize: desk ? 22 : 25, marginTop: 28 }}>Display name</div>
          <div style={{ marginTop: 10, height: desk ? 64 : 72, borderRadius: 14, border: '1.5px solid #33334a', padding: '0 20px', display: 'flex', alignItems: 'center', fontSize: desk ? 32 : 36, fontWeight: 600 }}>{handle.slice(0, hk)}{t > C.newacct && t < C.verify && n % 16 < 9 ? '|' : ''}</div>
          <div style={{ marginTop: 28, height: 12, borderRadius: 6, background: '#24243a', overflow: 'hidden' }}><div style={{ height: '100%', width: `${fill * 100}%`, background: blocked ? '#ef4444' : 'linear-gradient(90deg,#6366f1,#a78bfa)' }} /></div>
          <div style={{ marginTop: 20, fontSize: desk ? 32 : 34, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 12, whiteSpace: 'nowrap' }}>
            {blocked ? <><Icon n="x" s={desk ? 36 : 40} c="#f87171" w={2.2} /><span style={{ color: '#f87171' }}>ID matches a banned account. Blocked.</span></> : t >= C.verify ? <span style={{ ...muted, fontWeight: 600 }}>Checking photo ID with Stripe{'\u2026'}</span> : null}
          </div>
        </div>
      </div>
      <div style={{ position: 'absolute', inset: 0, background: '#ef4444', mixBlendMode: 'screen', opacity: t >= C.stamp ? 0.38 * (1 - E.out(p(t, C.stamp, 0.4))) : 0 }} />
    </div>
  );
};

// ------------------------------------------------------------------ end card
export const Close: React.FC<{ fmt: Fmt; t: number; shot: MgShot }> = ({ fmt, t, shot }) => {
  const C = CUES.close;
  if (t < shot.from - 0.05) return null;
  const desk = fmt === 'desk';
  const a = E.back(p(t, C.logo, 0.55)), w = E.out(p(t, C.logo + 0.12, 0.45)), g = E.out(p(t, C.tag, 0.45)), g2 = E.out(p(t, C.tag2, 0.45)), u = E.back(p(t, C.url, 0.5));
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: clamp(p(t, shot.from, 0.45)), display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
      <Img src={asset('icon.png')} style={{ width: desk ? 150 : 210, height: desk ? 150 : 210, transform: `scale(${0.7 + 0.3 * a})`, opacity: clamp(p(t, C.logo, 0.2)) }} />
      <div style={{ fontSize: desk ? 96 : 124, fontWeight: 700, letterSpacing: '-0.045em', marginTop: desk ? 4 : 10, opacity: w, transform: `translateY(${(1 - w) * 20}px)` }}>NoDitto</div>
      <div style={{ fontSize: desk ? 40 : 50, fontWeight: 600, letterSpacing: '-0.02em', marginTop: desk ? 26 : 34, maxWidth: desk ? 1100 : 900, lineHeight: 1.25, opacity: g, transform: `translateY(${(1 - g) * 18}px)` }}>Buy, sell and swap cards with people you&rsquo;ve never met.</div>
      <div style={{ ...muted, fontSize: desk ? 30 : 40, marginTop: desk ? 14 : 18, opacity: g2, transform: `translateY(${(1 - g2) * 14}px)` }}>Without breaking a sweat.</div>
      <div style={{ marginTop: desk ? 40 : 56, fontSize: desk ? 34 : 46, fontWeight: 700, padding: desk ? '14px 34px' : '18px 44px', borderRadius: 999, background: '#4f46e5', boxShadow: '0 20px 60px rgba(79,70,229,.5)', opacity: clamp(p(t, C.url, 0.2)), transform: `scale(${0.8 + 0.2 * u})` }}>noditto.app</div>
    </div>
  );
};
