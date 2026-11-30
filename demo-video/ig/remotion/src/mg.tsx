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
  // ---- 2. buying a card on Instagram today, told inside the app. The profile builds as it is
  // described; its Vouches and Family highlights open as stories; the DM where you pay; the
  // slab that turns up fake; then the page that no longer exists. Panel coordinates are
  // 600 x 640 and scaled to the format.
  const n = Math.round(t * 30);
  // v10: the story fades to black on the silence before the reveal
  const fadeEnd = (1 - p(t, end - 0.25, 0.25)) * (1 - E.inOut(p(t, C.hush, 0.9)));
  // v8: the panel fills the frame's height (desk 112-1021, phone 270-1518, above the Reels overlay)
  const PW = 600, PH = desk ? 640 : 780, sc = desk ? 1.42 : 1.6;
  const pLeft = (W - PW * sc) / 2, pTop = desk ? 112 : 270;
  const tagIn = E.out5(p(t, C.tag, 0.5));
  const cardIn = E.out5(p(t, C.card0, 0.6));
  const part = (t0: number) => { const a = E.out5(p(t, t0, 0.45)); return { opacity: a, transform: `translateY(${(1 - a) * 16}px)` }; };
  const pop = (t0: number) => { const a = E.back(p(t, t0, 0.4)); return { opacity: clamp(a * 1.5), transform: `scale(${0.6 + 0.4 * a})` }; };
  const storyIn = E.out5(p(t, C.vouches, 0.45)) * (1 - E.inOut(p(t, C.pay - 0.2, 0.35)));
  const famIn = E.inOut(p(t, C.photos, 0.45));
  const dmIn = E.out5(p(t, C.pay - 0.1, 0.45));
  const slabIn = E.back(p(t, C.fake, 0.5));
  const goneIn = E.inOut(p(t, C.gone, 0.5)) * (1 - E.inOut(p(t, C.fake - 0.15, 0.45)));
  const shake = t >= C.vanish && t < C.vanish + 0.45 ? (rnd(n) - 0.5) * 20 * (1 - p(t, C.vanish, 0.45)) : 0;
  const HL: [string, string][] = [['Vouches', '\u2705'], ['Vouches 2', '\u2705'], ['Legit', '\u{1F4AF}'], ['Family', '\u{1F3D6}\uFE0F'], ['Dog', '\u{1F436}']];
  const hlCx = (i: number) => 28 + i * 112 + 42, hlCy = 450;
  const abs = (x: number, y: number, extra: React.CSSProperties = {}): React.CSSProperties => ({ position: 'absolute', left: x, top: y, ...extra });
  const bubble = (mine: boolean, t0: number, y: number, body: React.ReactNode) => {
    const a = E.back(p(t, t0, 0.35));
    return (
      <div style={abs(0, y, { width: PW, display: 'flex', justifyContent: mine ? 'flex-end' : 'flex-start', padding: '0 24px', boxSizing: 'border-box', opacity: clamp(a * 1.5), transform: `translateY(${(1 - a) * 14}px)` })}>
        <div style={{ maxWidth: 400, padding: '12px 18px', borderRadius: 22, fontSize: 22, lineHeight: 1.3, background: mine ? 'linear-gradient(135deg,#7c3aed,#db2777)' : '#26262f' }}>{body}</div>
      </div>
    );
  };
  const vouch = (i: number, text: string, rot: number) => (
    <div key={i} style={abs(65, 112 + i * 140, { width: 470, background: '#fff', color: '#111', borderRadius: 18, padding: '16px 18px', display: 'flex', gap: 14, alignItems: 'center', boxShadow: '0 14px 30px rgba(0,0,0,.45)', rotate: `${rot}deg`, ...pop(C.vouches + 0.1 + i * 0.28) })}>
      <div style={{ flex: 'none', width: 44, height: 44, borderRadius: 22, background: ['#fbbf24', '#60a5fa', '#34d399'][i] }} />
      <div>
        <div style={{ width: 110, height: 12, borderRadius: 6, background: '#d4d4d8', marginBottom: 8 }} />
        <div style={{ fontSize: 23, fontWeight: 600 }}>{text}</div>
      </div>
    </div>
  );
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
        </div>
      )}
      {t >= C.tag - 0.1 && (
        <>
          <div style={{ position: 'absolute', left: 0, right: 0, top: desk ? 38 : 182, display: 'flex', justifyContent: 'center', opacity: tagIn * fadeEnd, transform: `translateY(${(1 - tagIn) * 14}px)` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, background: 'linear-gradient(90deg,#f58529,#dd2a7b 50%,#8134af)', borderRadius: 999, padding: desk ? '10px 30px 10px 14px' : '12px 32px 12px 16px', fontSize: desk ? 30 : 32, fontWeight: 700, letterSpacing: '.08em', boxShadow: '0 10px 40px rgba(221,42,123,.45)', whiteSpace: 'nowrap' }}>
              <svg width={desk ? 34 : 38} height={desk ? 34 : 38} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="#fff" stroke="none" /></svg>
              BUYING A CARD ON INSTAGRAM TODAY
            </div>
          </div>
          <div style={{ position: 'absolute', left: pLeft, top: pTop, width: PW, height: PH, transform: `scale(${sc}) translateY(${(1 - cardIn) * 40}px) translateX(${shake}px)`, transformOrigin: '0 0', opacity: cardIn * fadeEnd,
            borderRadius: 30, overflow: 'hidden', background: '#0b0b10', border: '2px solid #26262f', boxShadow: '0 40px 100px rgba(0,0,0,.55)' }}>
            {/* the profile */}
            <div style={abs(0, 0, { width: PW, height: PH })}>
              <div style={abs(28, 22, { fontSize: 28, fontWeight: 700, ...part(C.name) })}>grail.vault.au <span style={{ color: '#9a9aab', fontSize: 22 }}>{'\u2304'}</span></div>
              <div style={abs(28, 76, { width: 120, height: 120, borderRadius: 60, padding: 5, boxSizing: 'border-box', background: 'linear-gradient(45deg,#f59e0b,#ec4899,#8b5cf6)', ...pop(C.card0 + 0.1) })}>
                <div style={{ width: '100%', height: '100%', borderRadius: '50%', background: 'linear-gradient(135deg,#334155,#0f172a)', border: '4px solid #0b0b10', display: 'grid', placeItems: 'center', fontSize: 50 }}>{'\u{1F0CF}'}</div>
              </div>
              <div style={abs(180, 102, { width: 400, display: 'flex', justifyContent: 'space-around', textAlign: 'center', ...part(C.name + 0.25) })}>
                {[['38', 'posts'], ['412', 'followers'], ['19', 'following']].map(([a, b]) => <div key={b}><div style={{ fontSize: 30, fontWeight: 700 }}>{a}</div><div style={{ ...muted, fontSize: 20 }}>{b}</div></div>)}
              </div>
              <div style={abs(28, 214, { fontSize: 22, lineHeight: 1.4, ...part(C.bio) })}><b>Grail Vault</b><br />Slabs &amp; sealed {'\u{1F525}'} Fast postage<br />Vouches in highlights {'\u{1F447}'}</div>
              <div style={abs(28, 330, { width: PW - 56, display: 'flex', gap: 12, ...part(C.bio + 0.25) })}>
                <div style={{ flex: 1, height: 48, borderRadius: 12, background: '#3b82f6', display: 'grid', placeItems: 'center', fontSize: 21, fontWeight: 700 }}>Follow</div>
                <div style={{ flex: 1, height: 48, borderRadius: 12, background: '#26262f', display: 'grid', placeItems: 'center', fontSize: 21, fontWeight: 700 }}>Message</div>
              </div>
              {HL.map(([label, emo], i) => (
                <div key={label} style={abs(hlCx(i) - 50, hlCy - 42, { width: 100, textAlign: 'center', fontSize: 18, fontWeight: 600, ...pop(C.bio + 0.45 + i * 0.1) })}>
                  <div style={{ margin: '0 auto', width: 84, height: 84, borderRadius: 42, border: '3px solid #3f3f4d', display: 'grid', placeItems: 'center', fontSize: 36, background: '#16161e' }}>{emo}</div>
                  <div style={{ marginTop: 8 }}>{label}</div>
                </div>
              ))}
              <div style={abs(0, 566, { width: PW, height: 2, background: '#1e1e28', opacity: part(C.bio + 0.6).opacity })} />
              <div style={abs(PW / 2 - 14, 580, { opacity: part(C.bio + 0.6).opacity })}><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M3 15h18M9 3v18M15 3v18" /></svg></div>
              {PH > 640 && [0, 1, 2].map((i) => (
                <div key={`post${i}`} style={abs(i * 201, 622, { width: 198, height: PH - 622, borderRadius: 2, background: ['linear-gradient(135deg,#f59e0b,#b45309)', 'linear-gradient(135deg,#60a5fa,#1e3a8a)', 'linear-gradient(135deg,#f472b6,#831843)'][i], display: 'grid', placeItems: 'center', fontSize: 64, ...part(C.bio + 0.75 + i * 0.1) })}>{['🃏', '📦', '🔥'][i]}</div>
              ))}
            </div>
            {/* the highlights, played as stories: vouches, then family */}
            {storyIn > 0.001 && (
              <div style={abs(0, 0, { width: PW, height: PH, background: '#000', transformOrigin: `${hlCx(famIn > 0.5 ? 3 : 0)}px ${hlCy}px`, transform: `scale(${0.14 + 0.86 * storyIn})`, borderRadius: 42 * (1 - storyIn), opacity: clamp(storyIn * 2), overflow: 'hidden' })}>
                <div style={abs(16, 14, { width: PW - 32, display: 'flex', gap: 6 })}>
                  {[0, 1].map((k) => {
                    const fill = k === 0 ? p(t, C.vouches, C.photos - C.vouches) : p(t, C.photos, C.pay - C.photos);
                    return <div key={k} style={{ flex: 1, height: 4, borderRadius: 2, background: 'rgba(255,255,255,.3)' }}><div style={{ width: `${fill * 100}%`, height: '100%', borderRadius: 2, background: '#fff' }} /></div>;
                  })}
                </div>
                <div style={abs(16, 32, { display: 'flex', alignItems: 'center', gap: 12, fontSize: 20, fontWeight: 700 })}>
                  <div style={{ width: 40, height: 40, borderRadius: 20, background: 'linear-gradient(135deg,#334155,#0f172a)', display: 'grid', placeItems: 'center', fontSize: 20 }}>{'\u{1F0CF}'}</div>
                  grail.vault.au <span style={{ ...muted, fontSize: 18 }}>{famIn > 0.5 ? 'Family' : 'Vouches'} {'\u00B7'} 2w</span>
                </div>
                <div style={abs(-PW * famIn, 0, { width: PW, height: PH })}>
                  {vouch(0, 'legit seller!! got my charizard \u{1F525}', -3)}
                  {vouch(1, '10/10 fast postage \u{1F64F}', 2)}
                  {vouch(2, 'trusted \u{1F4AF} will buy again', -1.5)}
                  <div style={abs(190, 552, { background: '#facc15', color: '#111', fontWeight: 700, fontSize: 26, padding: '8px 18px', borderRadius: 12, rotate: '-6deg', ...pop(C.vouches + 0.95) })}>100% LEGIT {'\u2705'}</div>
                </div>
                <div style={abs(PW * (1 - famIn), 0, { width: PW, height: PH })}>
                  <div style={abs(40, 96, { width: 520, height: 440, borderRadius: 18, overflow: 'hidden', background: 'linear-gradient(180deg,#7dd3fc 0%,#bae6fd 55%,#fde68a 56%,#fcd34d 100%)' })}>
                    <div style={abs(0, 150, { width: 520, textAlign: 'center', fontSize: 130, letterSpacing: -20 })}>{'\u{1F469}\u{1F467}\u{1F468}\u{1F415}'}</div>
                    <div style={abs(390, 30, { fontSize: 80 })}>{'\u2600\uFE0F'}</div>
                    <div style={abs(30, 320, { fontSize: 70 })}>{'\u{1F3D6}\uFE0F'}</div>
                  </div>
                  <div style={abs(150, 560, { background: '#fff', color: '#111', fontWeight: 700, fontSize: 24, padding: '8px 18px', borderRadius: 12, rotate: '3deg', ...pop(C.photos + 0.5) })}>beach day w the fam {'\u2764\uFE0F'}</div>
                </div>
              </div>
            )}
            {/* the DM where you pay */}
            {dmIn > 0.001 && (
              <div style={abs(PW * (1 - dmIn), 0, { width: PW, height: PH, background: '#0b0b10' })}>
                <div style={abs(0, 0, { width: PW, height: 84, borderBottom: '2px solid #1e1e28', display: 'flex', alignItems: 'center', gap: 14, padding: '0 22px', boxSizing: 'border-box' })}>
                  <span style={{ fontSize: 34, color: '#d4d4d8' }}>{'\u2039'}</span>
                  <div style={{ width: 46, height: 46, borderRadius: 23, background: goneIn > 0.5 ? '#3f3f4d' : 'linear-gradient(135deg,#334155,#0f172a)', display: 'grid', placeItems: 'center', fontSize: 22 }}>{goneIn > 0.5 ? '' : '\u{1F0CF}'}</div>
                  <div>
                    <div style={{ fontSize: 23, fontWeight: 700 }}>{goneIn > 0.5 ? 'Instagram User' : 'grail.vault.au'}</div>
                    <div style={{ ...muted, fontSize: 17 }}>{goneIn > 0.5 ? 'No longer on Instagram' : 'Active now'}</div>
                  </div>
                </div>
                {bubble(true, C.pay - 0.05, 112, 'Still got the Charizard?')}
                {bubble(false, C.pay + 0.3, 186, 'yep $1,200 \u{1F525} bank transfer only, ships today')}
                {bubble(true, C.pay + 0.7, 296, <div style={{ minWidth: 300 }}><div style={{ fontWeight: 700 }}>{'\u2713'} Transfer sent</div><div style={{ fontSize: 30, fontWeight: 700, margin: '4px 0' }}>A$1,200.00</div><div style={{ fontSize: 18, opacity: 0.85 }}>to Grail Vault {'\u00B7'} just now</div></div>)}
                {/* what arrives: sometimes, a fake */}
                {t >= C.fake && (
                  <div style={abs(0, 84, { width: PW, height: PH - 84, background: `rgba(5,5,9,${0.94 * clamp(p(t, C.fake, 0.3))})`, opacity: 1 - goneIn })}>
                    <div style={abs(0, 26, { width: PW, textAlign: 'center', opacity: part(C.fake).opacity })}><span style={{ background: '#26262f', borderRadius: 999, padding: '8px 18px', fontSize: 21, fontWeight: 700 }}>{'\u{1F4E6}'} Delivered</span></div>
                    <div style={abs(PW / 2, 300, { transform: `translate(-50%,-50%) scale(${0.5 + 0.5 * slabIn}) rotate(${t > C.stamp ? Math.sin((t - C.stamp) * 30) * 3 * (1 - p(t, C.stamp, 0.5)) : 0}deg)`, opacity: clamp(slabIn * 2) })}>
                      <Img src={asset('charizard.png')} style={{ height: 380, borderRadius: 10, border: '5px solid #e5e7eb', boxShadow: '0 20px 50px rgba(0,0,0,.6)', filter: `saturate(${1 - 0.5 * p(t, C.stamp, 0.3)})` }} />
                    </div>
                    {(() => { const st = slam(t, C.stamp, 2.2); return st.o > 0 && (
                      <div style={place(PW / 2, 300, st.s, -14, st.o)}><div style={{ ...stampStyle(84, '#ef4444'), background: 'rgba(15,5,5,.75)' }}>FAKE</div></div>
                    ); })()}
                    <div style={abs(0, 500, { width: PW, textAlign: 'center', fontSize: 24, fontWeight: 600, color: '#d4d4d8', fontStyle: 'italic', opacity: part(C.stamp + 0.45).opacity })}>Looked great in the photos.</div>
                  </div>
                )}
              </div>
            )}
            {/* other times, the page is simply gone */}
            {goneIn > 0.001 && (
              <div style={abs(0, 0, { width: PW, height: PH, background: '#0b0b10', opacity: goneIn, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '0 50px', boxSizing: 'border-box' })}>
                <div style={{ width: 96, height: 96, borderRadius: 48, background: '#26262f', display: 'grid', placeItems: 'center', marginBottom: 26 }}><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#9a9aab" strokeWidth="1.8"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6M3 3l18 18" /></svg></div>
                <div style={{ fontSize: 30, fontWeight: 700 }}>Sorry, this page isn&apos;t available.</div>
                <div style={{ ...muted, fontSize: 21, marginTop: 14, lineHeight: 1.4 }}>The link may be broken, or the page may have been removed.</div>
                <div style={{ color: '#60a5fa', fontSize: 21, fontWeight: 600, marginTop: 20 }}>Go back to Instagram</div>
              </div>
            )}
          </div>
        </>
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
