// NoDitto Instagram film compositor. window.init(timeline) builds the DOM once;
// window.renderAt(t) draws the frame at time t (a pure function of t).
'use strict';
let TL, L, FMT, root;
const S = {}; // elements
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const E = {
  out: (t) => 1 - (1 - t) ** 3,
  out5: (t) => 1 - (1 - t) ** 5,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  back: (t) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; },
  in: (t) => t * t * t,
};
const p = (t, t0, d) => clamp((t - t0) / d);
const mk = (tag, cls, parent, style, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (style) Object.assign(e.style, style);
  if (html != null) e.innerHTML = html;
  (parent || root).appendChild(e);
  return e;
};
const px = (v) => `${v}px`;
const set = (el, st) => { for (const k in st) { const v = st[k]; if (el.style[k] !== v) el.style[k] = v; } };
const show = (el, on) => { const c = el.classList.contains('hide'); if (on && c) el.classList.remove('hide'); if (!on && !c) el.classList.add('hide'); };
const fade = (t, t0, t1, din = 0.25, dout = 0.25) => Math.min(p(t, t0, din), 1 - p(t, t1 - dout, dout));
const rnd = (n) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
const pad5 = (n) => String(n).padStart(5, '0');

const ICON = {
  package: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  check: '<circle cx="12" cy="12" r="10"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/>',
  money: '<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2.2"/><path d="M6 12h.01M18 12h.01"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  id: '<rect width="20" height="15" x="2" y="4.5" rx="2.5"/><circle cx="8.5" cy="11" r="2.4"/><path d="M5 16.5c.6-1.6 2-2.4 3.5-2.4s2.9.8 3.5 2.4"/><path d="M14.5 9.5h4.5M14.5 13h3.5"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 12.5h5"/>',
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6.5V12l3.5 2"/>',
  userplus: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
  x: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6M9 9l6 6"/>',
  ret: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
};
const svg = (name, size, color, sw = 2) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${ICON[name]}</svg>`;

// ------------------------------------------------------------------ build
window.init = async (tl) => {
  TL = tl; L = tl.layout; FMT = tl.fmt;
  root = document.getElementById('root');
  set(root, { width: px(L.W), height: px(L.H) });
  document.body.style.width = px(L.W); document.body.style.height = px(L.H);
  buildBg();
  buildStage();
  buildChips();
  buildChat('hook');
  buildChat('dm2');
  buildLogo();
  buildFlow();
  buildBan();
  buildClose();
  buildCaption();
  await document.fonts.ready;
  measureChats();
  return true;
};

function buildBg() {
  S.bg = mk('div', 'abs', root, { inset: '0', background: '#07070c' });
  S.glowA = mk('div', 'abs', S.bg, { width: px(L.W * 1.1), height: px(L.W * 1.1), borderRadius: '50%', background: 'radial-gradient(circle, rgba(79,70,229,.42) 0%, rgba(79,70,229,0) 62%)' });
  S.glowB = mk('div', 'abs', S.bg, { width: px(L.W * 0.9), height: px(L.W * 0.9), borderRadius: '50%', background: 'radial-gradient(circle, rgba(192,38,211,.20) 0%, rgba(192,38,211,0) 62%)' });
  S.glowR = mk('div', 'abs', S.bg, { inset: '0', opacity: '0', background: 'radial-gradient(ellipse at 50% 45%, rgba(239,68,68,.30) 0%, rgba(239,68,68,0) 60%)' });
  S.grain = mk('div', 'abs', S.bg, { inset: '0', background: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,.35) 100%)' });
}

function buildStage() {
  const sc = L.screen;
  if (FMT === 'desk') {
    const w = L.window;
    S.frameBox = mk('div', 'window', root, { left: px(w.x), top: px(w.y), width: px(w.w), height: px(w.h), borderRadius: px(w.r) });
    const ch = mk('div', 'chrome', S.frameBox, { height: px(w.chrome) });
    ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => mk('div', 'dot', ch, { left: px(16 + i * 20), background: c }));
    S.url = mk('div', 'url', ch, { left: px(w.w / 2 - 210), width: '420px' });
    S.screen = mk('div', 'screen', S.frameBox, { left: '0', top: px(w.chrome), width: px(sc.w), height: px(sc.h) });
  } else {
    const d = L.device;
    S.frameBox = mk('div', 'device', root, { left: px(d.x), top: px(d.y), width: px(d.w), height: px(d.h), borderRadius: px(d.r) });
    S.screen = mk('div', 'screen', S.frameBox, { left: px(sc.x - d.x), top: px(sc.y - d.y), width: px(sc.w), height: px(sc.h), borderRadius: px(sc.r) });
  }
  S.imgA = mk('img', 'frame', S.screen, { width: px(sc.w), height: px(sc.h) });
  S.imgB = mk('img', 'frame', S.screen, { width: px(sc.w), height: px(sc.h), opacity: '0' });
  S.ov = mk('div', 'abs', S.screen, { inset: '0' });
  S.ripples = [0, 1, 2].map(() => mk('div', 'ripple hide', S.ov));
  S.touch = mk('div', 'touch hide', S.ov, { width: '58px', height: '58px' });
  S.cursor = mk('div', 'cursor hide', S.ov, {}, '<svg width="30" height="30" viewBox="0 0 30 30"><path d="M5 3 L5 24 L10.5 18.6 L14.3 27 L18 25.4 L14.3 17.2 L22 17.2 Z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>');
  S.rings = [0, 1].map(() => mk('div', 'ring hide', S.ov));
  S.labels = [0, 1].map(() => mk('div', 'label hide', S.ov));
  // the screen-sized splash used by the phone's chat beats
  S.screenMg = mk('div', 'abs hide', S.screen, { inset: '0' });
}

function buildChips() {
  const f = FMT === 'desk' ? 17 : 24;
  S.chipRow = mk('div', 'abs', root, { display: 'flex', alignItems: 'center', gap: px(FMT === 'desk' ? 14 : 16) });
  S.chip = mk('div', 'chip', S.chipRow, { position: 'relative', fontSize: px(f) }, '<i></i><span></span>');
  S.strip = mk('div', 'strip', S.chipRow, { position: 'relative', fontSize: px(f), padding: FMT === 'desk' ? '6px 14px' : '8px 18px' });
}

// ------------------------------------------------------------------ chat illustration
const CHAT = {
  hook: {
    name: '@vault_grails', av: 'linear-gradient(135deg,#f59e0b,#ef4444)', status: 'Active now',
    intro: ['Vault Grails', 'vault_grails \u00b7 Instagram', '14.2K followers \u00b7 312 posts'],
    items: [
      { k: 'intro' },
      { k: 'img', side: 'in', cue: 'img' },
      { k: 'text', side: 'in', cue: 'price', text: 'PSA 9 Charizard \u{1F525} A$1,200, still got it' },
      { k: 'text', side: 'in', cue: 'ff', text: 'PayPal friends &amp; family only \u{1F64F}' },
      { k: 'text', side: 'in', cue: 'vouch', text: 'Tons of vouches, check my highlights' },
      { k: 'receipt', side: 'out', cue: 'sent', text: '<b>A$1,200.00 sent</b><br><span style="opacity:.8">PayPal \u00b7 Friends &amp; family</span>' },
      { k: 'sys', cue: 'block', text: 'This account isn\u2019t available' },
    ],
  },
  dm2: {
    name: '@jess.collects', av: 'linear-gradient(135deg,#22c55e,#0ea5e9)', status: 'Active now',
    intro: ['Jess', 'jess.collects \u00b7 Instagram', '1,204 followers \u00b7 58 posts'],
    items: [
      { k: 'intro' },
      { k: 'text', side: 'in', cue: 'ask', text: 'Is the Charizard still available? \u{1F64C}' },
      { k: 'text', side: 'out', cue: 'reply', text: 'Yep! Sending you a NoDitto link \u{1F517}' },
    ],
  },
};
function chatGeom() {
  // Desktop: a phone mock in the middle of the frame. Phone: a large chat panel inside the
  // Reels safe area, so the DM reads at full size instead of as a phone inside a phone.
  if (FMT === 'phone') return { card: true, x: 80, y: 236, w: 920, h: 1130, k: 2.0, img: 130 };
  return { card: false, w: 500, h: 880, x: (L.W - 500) / 2, y: 62, k: 1.25, img: 200 };
}
function buildChat(id) {
  const g = chatGeom();
  const k = g.k;
  let shell;
  if (g.card) shell = mk('div', 'abs hide', root, { left: px(g.x), top: px(g.y), width: px(g.w), height: px(g.h) });
  else shell = mk('div', 'device hide', root, { left: px(g.x - 14), top: px(g.y - 14), width: px(g.w + 28), height: px(g.h + 28), borderRadius: '60px' });
  const chat = mk('div', 'chat', shell, g.card
    ? { inset: '0', borderRadius: '48px', border: '1px solid #26262f', boxShadow: '0 40px 120px rgba(0,0,0,.6)' }
    : { left: '14px', top: '14px', width: px(g.w), height: px(g.h), borderRadius: '46px' });
  const d = CHAT[id];
  const hd = mk('div', 'hd', chat, { height: px(78 * k), padding: `${px(14 * k)} ${px(18 * k)} 0`, gap: px(12 * k) });
  const av = mk('div', 'av', hd, { width: px(42 * k), height: px(42 * k), background: d.av });
  const who = mk('div', '', hd);
  const nm = mk('div', 'nm', who, { fontSize: px(18 * k) }, d.name);
  const st = mk('div', 'st', who, { fontSize: px(13.5 * k) }, d.status);
  // older messages slide under the header through a short fade, not a hard edge
  const fadeTop = `linear-gradient(to bottom, transparent 0, #000 ${px(22 * k)})`;
  const area = mk('div', 'abs', chat, { left: px(16 * k), right: px(16 * k), top: px(86 * k), bottom: px(74 * k), overflow: 'hidden', WebkitMaskImage: fadeTop, maskImage: fadeTop });
  const list = mk('div', 'abs', area, { left: '0', right: '0', top: '0' });
  const bar = mk('div', 'bar', chat, { height: px(66 * k), padding: `0 ${px(20 * k)}`, fontSize: px(15 * k) }, '<span>Message\u2026</span>');
  const items = d.items.map((it) => {
    let el;
    if (it.k === 'intro') {
      el = mk('div', 'abs', list, { left: '0', right: '0', textAlign: 'center', paddingTop: px(6 * k) });
      mk('div', '', el, { width: px(56 * k), height: px(56 * k), borderRadius: '50%', background: d.av, margin: '0 auto' });
      mk('div', '', el, { fontSize: px(19 * k), fontWeight: '700', marginTop: px(10 * k) }, d.intro[0]);
      mk('div', 'muted', el, { fontSize: px(13.5 * k), marginTop: px(3 * k) }, d.intro[1]);
      mk('div', 'muted', el, { fontSize: px(13.5 * k), marginTop: px(2 * k) }, d.intro[2]);
      mk('div', '', el, { display: 'inline-block', marginTop: px(12 * k), padding: `${px(7 * k)} ${px(16 * k)}`, borderRadius: px(10 * k), background: '#26262f', fontSize: px(13.5 * k), fontWeight: '600' }, 'View profile');
    } else if (it.k === 'img') {
      el = mk('div', 'bubble in', list, { padding: px(6 * k), width: px((g.img + 12) * k), borderRadius: px(20 * k) });
      mk('img', '', el, { width: px(g.img * k), height: px(g.img * 1.375 * k), borderRadius: px(15 * k), objectFit: 'cover' }).src = `${TL.assets}/charizard.png`;
    } else if (it.k === 'sys') {
      el = mk('div', 'sys', list, { fontSize: px(14 * k) }, it.text);
    } else {
      el = mk('div', `bubble ${it.side}`, list, { padding: `${px(11 * k)} ${px(15 * k)}`, fontSize: px(16.5 * k) }, it.text);
      if (it.k === 'receipt') set(el, { background: '#1d1b4b', border: `${px(1.5 * k)} solid #4f46e5` });
    }
    return { ...it, el };
  });
  // the closing line for the hook
  let slam = null;
  if (id === 'hook') {
    slam = mk('div', 'slam hide', root, { zIndex: '5' });
    const fs = FMT === 'desk' ? 120 : 112;
    slam.innerHTML = `<h1 style="font-size:${fs}px">Sent A$1,200.<br><em>Got nothing.</em></h1>`;
  }
  S[id] = { shell, chat, av, nm, st, bar, list, area, items, slam, k };
}
function measureChats() {
  for (const id of ['hook', 'dm2']) {
    const c = S[id];
    show(c.shell, true); if (FMT === 'phone') show(S.screenMg, true);
    let y = 0;
    const gap = 10 * c.k;
    for (const it of c.items) {
      it.h = it.el.offsetHeight;
      it.y = y;
      y += it.h + gap + (it.k === 'sys' ? 6 * c.k : 0) + (it.k === 'intro' ? 14 * c.k : 0);
      set(it.el, { top: px(it.y) });
    }
    c.areaH = c.area.offsetHeight;
    show(c.shell, false); if (FMT === 'phone') show(S.screenMg, false);
  }
}
function drawChat(id, t, shot) {
  const c = S[id];
  const C = TL.cues[id];
  let bottom = 0;
  for (const it of c.items) {
    const t0 = it.cue ? C[it.cue] : -1;
    const a = t0 < 0 ? 1 : p(t, t0, 0.28);
    const on = t >= t0;
    show(it.el, on);
    if (!on) continue;
    bottom = it.y + it.h;
    const e = E.back(a);
    const sx = it.side === 'out' ? 'right' : 'left';
    set(it.el, { opacity: String(clamp(a * 1.6)), transform: `translateY(${(1 - e) * 18 * c.k}px) scale(${0.86 + 0.14 * e})`, transformOrigin: `${sx} bottom` });
  }
  const scroll = Math.max(0, bottom - c.areaH);
  set(c.list, { transform: `translateY(${-scroll}px)` });
  if (id === 'hook') {
    const blocked = t >= C.block;
    c.nm.innerHTML = blocked ? '@vault_grails' : '@vault_grails';
    c.st.textContent = blocked ? 'Unavailable' : 'Active now';
    set(c.av, { filter: blocked ? 'grayscale(1) brightness(.5)' : 'none' });
    c.bar.firstChild.textContent = blocked ? 'You can\u2019t reply to this conversation' : 'Message\u2026';
    for (const it of c.items) if (it.side === 'in' || it.k === 'intro') set(it.el, { filter: blocked ? 'grayscale(1) brightness(.7)' : 'none' });
    // shudder when they block you
    const sh = p(t, C.block, 0.35);
    const amp = t >= C.block && sh < 1 ? (1 - sh) * 9 : 0;
    const n = Math.round(t * 30);
    set(c.chat, { transform: amp ? `translate(${(rnd(n) - 0.5) * amp}px, ${(rnd(n + 7) - 0.5) * amp}px)` : 'none' });
    // closing line
    const s = c.slam;
    const on = t >= C.slam && t < shot.end;
    show(s, on);
    if (on) {
      const a = E.out5(p(t, C.slam, 0.32));
      set(s, { opacity: String(clamp(p(t, C.slam, 0.12))) });
      set(s.firstChild, { transform: `scale(${1.12 - 0.12 * a})`, filter: `blur(${(1 - a) * 8}px)` });
    }
  }
}

// ------------------------------------------------------------------ logo
function buildLogo() {
  S.logo = mk('div', 'abs hide', root, { inset: '0', display: 'grid', placeItems: 'center' });
  const box = mk('div', '', S.logo, { textAlign: 'center' });
  const sz = FMT === 'desk' ? 230 : 300;
  S.logoIcon = mk('img', '', box, { width: px(sz), height: px(sz), margin: '0 auto', filter: 'drop-shadow(0 20px 60px rgba(244,63,94,.35))' });
  S.logoIcon.src = `${TL.assets}/icon.png`;
  S.logoWord = mk('div', '', box, { fontSize: px(FMT === 'desk' ? 112 : 132), fontWeight: '700', letterSpacing: '-0.045em', marginTop: px(FMT === 'desk' ? 8 : 16) }, 'NoDitto');
}
function drawLogo(t, shot) {
  const C = TL.cues.logo;
  const on = t >= shot.start && t < shot.end + 0.35;
  show(S.logo, on);
  if (!on) return;
  const a = E.back(p(t, C.icon, 0.5));
  const b = E.out(p(t, C.word, 0.45));
  const out = E.inOut(p(t, shot.end - 0.1, 0.45));
  set(S.logoIcon, { transform: `scale(${(0.6 + 0.4 * a) * (1 - 0.15 * out)}) rotate(${(1 - a) * -25}deg)`, opacity: String(clamp(p(t, C.icon, 0.2)) * (1 - out)) });
  set(S.logoWord, { transform: `translateY(${(1 - b) * 26}px)`, opacity: String(b * (1 - out)), filter: `blur(${(1 - b) * 6}px)` });
}

// ------------------------------------------------------------------ return-then-refund flow
function buildFlow() {
  S.flow = mk('div', 'abs hide', root, { inset: '0' });
  const steps = [
    ['ret', 'Card goes back', 'Tracked, on the way to the seller'],
    ['check', 'Delivery confirmed', 'By the carrier, not by anyone\u2019s word'],
    ['money', 'You get your money back', 'Released by NoDitto'],
  ];
  const desk = FMT === 'desk';
  const cw = desk ? 510 : 820, ch = desk ? 330 : 236, gapX = 56, gapY = 54;
  const totalW = desk ? cw * 3 + gapX * 2 : cw;
  const x0 = (L.W - totalW) / 2;
  const y0 = desk ? 330 : 470;
  S.flowHead = mk('div', 'abs', S.flow, { left: '0', right: '0', top: px(desk ? 178 : 300), textAlign: 'center', fontSize: px(desk ? 60 : 58), fontWeight: '700', letterSpacing: '-0.03em' }, 'Not what you paid for?');
  S.flowSteps = steps.map(([ic, title, sub], i) => {
    const x = desk ? x0 + i * (cw + gapX) : x0;
    const y = desk ? y0 : y0 + i * (ch + gapY);
    const card = mk('div', 'card', S.flow, { left: px(x), top: px(y), width: px(cw), height: px(ch), padding: px(desk ? 38 : 34) });
    const icon = mk('div', 'ico', card, { width: px(desk ? 86 : 84), height: px(desk ? 86 : 84), background: i === 2 ? 'rgba(34,197,94,.14)' : 'rgba(99,102,241,.16)' }, svg(ic, desk ? 46 : 44, i === 2 ? '#4ade80' : '#a5b4fc', 2));
    if (!desk) set(card, { display: 'flex', alignItems: 'center', gap: '30px' });
    const txt = mk('div', '', card, desk ? { marginTop: '28px' } : {});
    mk('div', '', txt, { fontSize: px(desk ? 40 : 42), fontWeight: '700', letterSpacing: '-0.02em', lineHeight: '1.15' }, title);
    mk('div', 'muted', txt, { fontSize: px(desk ? 25 : 27), marginTop: '10px', lineHeight: '1.3' }, sub);
    const num = mk('div', 'pill', card, { right: px(24), top: px(24), fontSize: px(desk ? 18 : 22), padding: '4px 12px', background: 'rgba(255,255,255,.06)', color: '#a1a1b5' }, String(i + 1));
    return { card, icon, x, y, num };
  });
  // connectors
  S.flowLinks = [0, 1].map((i) => {
    const a = S.flowSteps[i], b = S.flowSteps[i + 1];
    const st = desk
      ? { left: px(a.x + cw + 10), top: px(y0 + ch / 2 - 2), width: px(gapX - 20), height: '4px' }
      : { left: px(x0 + 84 / 2 + 34 - 2), top: px(a.y + ch + 8), width: '4px', height: px(gapY - 16) };
    return mk('div', 'abs', S.flow, { ...st, background: 'linear-gradient(90deg,#6366f1,#22c55e)', borderRadius: '2px', transformOrigin: desk ? 'left center' : 'center top' });
  });
}
function drawFlow(t, shot) {
  const on = t >= shot.start - 0.1 && t < shot.end + 0.3;
  show(S.flow, on);
  if (!on) return;
  const C = TL.cues.flow;
  const all = fade(t, shot.start, shot.end + 0.3, 0.3, 0.35);
  set(S.flow, { opacity: String(all) });
  set(S.flowHead, { opacity: String(E.out(p(t, shot.start, 0.35))), transform: `translateY(${(1 - E.out(p(t, shot.start, 0.35))) * 18}px)` });
  const ts = [C.s1, C.s2, C.s3];
  S.flowSteps.forEach((s, i) => {
    const a = E.back(p(t, ts[i], 0.42));
    set(s.card, { opacity: String(clamp(p(t, ts[i], 0.2))), transform: `translateY(${(1 - a) * 40}px) scale(${0.92 + 0.08 * a})` });
    const glow = i === 2 ? clamp(p(t, ts[2] + 0.2, 0.4)) : 0;
    set(s.card, { boxShadow: glow ? `0 40px 100px rgba(0,0,0,.5), 0 0 0 2px rgba(34,197,94,${0.6 * glow}), 0 0 60px rgba(34,197,94,${0.3 * glow})` : '0 40px 100px rgba(0,0,0,.5)' });
  });
  S.flowLinks.forEach((l, i) => {
    const a = E.inOut(p(t, ts[i] + 0.2, 0.45));
    set(l, { transform: FMT === 'desk' ? `scaleX(${a})` : `scaleY(${a})` });
  });
}

// ------------------------------------------------------------------ the ban
// Four beats, one focal point each: the scammer's profile; BANNED slammed over it, then
// FOR GOOD; the profile steps aside while the police evidence pack is built row by row;
// then everything recedes and a new account, front and centre, is refused.
const BAN = {
  desk: {
    card: { w: 860, h: 300, pad: 40, av: 170, name: 56, sub: 28, thumb: [120, 165] },
    a: { cx: 960, cy: 455 }, c: { cx: 470, cy: 450, s: 0.56 },
    stamp: { font: 168, bw: 11, rot: -8 }, stamp2: { font: 64, bw: 8, rot: -4, dx: 90, dy: 178 },
    pack: { w: 840, x: 840, y: 168, hdr: 150, row: 102, padB: 34, icon: 64, title: 32, sub: 20, rowIcon: 62, rowA: 28, rowB: 20, pad: 36 },
    police: { font: 54, rot: -6, cx: 1380 },
    acct: { w: 920, h: 392, cx: 960, cy: 480, pad: 46, head: 36, label: 22, field: 32, msg: 32 },
    shake: 24,
  },
  phone: {
    card: { w: 900, h: 340, pad: 44, av: 176, name: 58, sub: 30, thumb: [128, 176] },
    a: { cx: 540, cy: 790 }, c: { cx: 540, cy: 452, s: 0.62 },
    stamp: { font: 172, bw: 11, rot: -8 }, stamp2: { font: 66, bw: 8, rot: -4, dx: 90, dy: 200 },
    pack: { w: 840, x: 120, y: 640, hdr: 160, row: 118, padB: 36, icon: 74, title: 36, sub: 23, rowIcon: 72, rowA: 32, rowB: 23, pad: 40 },
    police: { font: 44, rot: -6, cx: 540 },
    acct: { w: 880, h: 420, cx: 540, cy: 830, pad: 46, head: 40, label: 25, field: 36, msg: 34 },
    shake: 26,
  },
};
function buildBan() {
  const G = BAN[FMT];
  S.ban = mk('div', 'abs hide', root, { inset: '0' });
  S.banInner = mk('div', 'abs', S.ban, { inset: '0' });
  S.banBack = mk('div', 'abs', S.banInner, { inset: '0', transformOrigin: '50% 45%' });
  // the banned profile, its stamps and their shockwaves move as one group
  S.banGroup = mk('div', 'abs', S.banBack, { left: '0', top: '0', width: '0', height: '0', transformOrigin: '0 0' });
  const c = G.card;
  S.prof = mk('div', 'card', S.banGroup, { left: px(-c.w / 2), top: px(-c.h / 2), width: px(c.w), height: px(c.h), padding: px(c.pad), display: 'flex', alignItems: 'center', gap: px(c.pad * 0.9) });
  mk('div', '', S.prof, { flex: 'none', width: px(c.av), height: px(c.av), borderRadius: '50%', background: 'linear-gradient(135deg,#f59e0b,#ef4444)' });
  const pt = mk('div', '', S.prof, { flex: '1', minWidth: '0' });
  mk('div', '', pt, { fontSize: px(c.name), fontWeight: '700', letterSpacing: '-0.03em', whiteSpace: 'nowrap' }, '@vault_grails');
  mk('div', 'muted', pt, { fontSize: px(c.sub), marginTop: '8px' }, 'Seller \u00b7 Sydney');
  const th = mk('img', '', S.prof, { flex: 'none', width: px(c.thumb[0]), height: px(c.thumb[1]), borderRadius: '12px', objectFit: 'cover', boxShadow: '0 10px 30px rgba(0,0,0,.45)' });
  th.src = `${TL.assets}/charizard.png`;
  const stamp = (txt, st, cls = 'stamp') => {
    const el = mk('div', cls, S.banGroup, { fontSize: px(st.font), borderWidth: px(st.bw), padding: `${px(st.font * 0.12)} ${px(st.font * 0.27)} ${px(st.font * 0.07)}`, whiteSpace: 'nowrap', opacity: '0' }, txt);
    const ring = mk('div', 'abs', el, { inset: px(-st.bw), border: `${px(Math.max(5, st.bw * 0.6))} solid currentColor`, borderRadius: '22px', opacity: '0' });
    return { el, ring };
  };
  S.stamp = stamp('BANNED', G.stamp);
  S.stamp2 = stamp('FOR GOOD', { ...G.stamp2, font: G.stamp2.font });
  set(S.stamp2.el, { letterSpacing: '.22em' });
  // the evidence pack: a header that is typed out, then four rows; the card grows with them
  const P = G.pack;
  S.pack = mk('div', 'card', S.banBack, { left: px(P.x), top: px(P.y), width: px(P.w), height: px(P.hdr), overflow: 'hidden' });
  const hd = mk('div', 'abs', S.pack, { left: px(P.pad), right: px(P.pad), top: '0', height: px(P.hdr), display: 'flex', alignItems: 'center', gap: '20px', borderBottom: '1px solid #2a2a37' });
  mk('div', 'ico', hd, { width: px(P.icon), height: px(P.icon), background: 'rgba(96,165,250,.14)' }, svg('shield', P.icon * 0.54, '#93c5fd', 2));
  const ht = mk('div', '', hd, { minWidth: '0' });
  S.packTitle = mk('div', '', ht, { fontSize: px(P.title), fontWeight: '700', letterSpacing: '.06em', whiteSpace: 'nowrap', minHeight: '1.2em' });
  S.packSub = mk('div', 'muted', ht, { fontSize: px(P.sub), marginTop: '6px', letterSpacing: '.03em' }, 'Case ND-24817 \u00b7 prepared by NoDitto staff');
  const rows = [
    ['id', 'Verified ID', 'Their name and photo ID, checked by Stripe'],
    ['chat', 'Messages and photos', 'Everything said in the deal'],
    ['receipt', 'Payments and tracking', 'What was paid, and what was posted'],
    ['clock', 'Dispute timeline', 'Every step, with times'],
  ];
  S.packRows = rows.map(([ic, a, b], i) => {
    const r = mk('div', 'abs', S.pack, { left: px(P.pad), right: px(P.pad), top: px(P.hdr + i * P.row), height: px(P.row), display: 'flex', alignItems: 'center', gap: px(P.rowIcon * 0.34) });
    mk('div', 'ico', r, { width: px(P.rowIcon), height: px(P.rowIcon), background: 'rgba(255,255,255,.06)' }, svg(ic, P.rowIcon * 0.5, '#e4e4f0', 1.9));
    const tx = mk('div', '', r);
    mk('div', '', tx, { fontSize: px(P.rowA), fontWeight: '700' }, a);
    mk('div', 'muted', tx, { fontSize: px(P.rowB), marginTop: '3px' }, b);
    return r;
  });
  S.packH = P.hdr + rows.length * P.row + P.padB;
  S.police = mk('div', 'stamp blue', S.banBack, { fontSize: px(G.police.font), borderWidth: '8px', padding: '14px 28px 9px', letterSpacing: '.08em', whiteSpace: 'nowrap', opacity: '0', background: 'rgba(10,12,24,.72)' }, 'READY FOR POLICE');
  S.policeRing = mk('div', 'abs', S.police, { inset: '-8px', border: '5px solid currentColor', borderRadius: '22px', opacity: '0' });
  // a new account, refused
  const A_ = G.acct;
  S.acct = mk('div', 'card', S.banInner, { width: px(A_.w), height: px(A_.h), padding: px(A_.pad), opacity: '0' });
  const ah = mk('div', '', S.acct, { display: 'flex', alignItems: 'center', gap: '18px' });
  mk('div', 'ico', ah, { width: px(A_.head * 1.8), height: px(A_.head * 1.8), background: 'rgba(255,255,255,.06)' }, svg('userplus', A_.head, '#e4e4f0', 1.9));
  mk('div', '', ah, { fontSize: px(A_.head), fontWeight: '700', letterSpacing: '-0.02em' }, 'New seller account');
  mk('div', 'muted', S.acct, { fontSize: px(A_.label), marginTop: px(A_.pad * 0.6) }, 'Display name');
  S.acctField = mk('div', '', S.acct, { marginTop: '10px', height: px(A_.field * 2), borderRadius: '14px', border: '1.5px solid #33334a', padding: '0 20px', display: 'flex', alignItems: 'center', fontSize: px(A_.field), fontWeight: '600' });
  S.acctBar = mk('div', '', S.acct, { marginTop: px(A_.pad * 0.6), height: '12px', borderRadius: '6px', background: '#24243a', overflow: 'hidden' });
  S.acctFill = mk('div', '', S.acctBar, { height: '100%', width: '0', background: 'linear-gradient(90deg,#6366f1,#a78bfa)' });
  S.acctMsg = mk('div', '', S.acct, { marginTop: px(A_.pad * 0.45), fontSize: px(A_.msg), fontWeight: '700', display: 'flex', alignItems: 'center', gap: '12px', whiteSpace: 'nowrap' });
  S.banFlash = mk('div', 'abs', S.ban, { inset: '0', background: '#ef4444', opacity: '0', mixBlendMode: 'screen' });
}
function place(el, x, y, sc = 1, rot = 0, op = 1) {
  set(el, { left: px(x), top: px(y), transform: `translate(-50%,-50%) scale(${sc}) rotate(${rot}deg)`, opacity: String(op) });
}
/** A stamp that drops from `from`x and lands at `land`, settling with a small give. */
function slam(el, t, land, from, x, y, rot, d = 0.15) {
  if (t < land - d) { set(el, { opacity: '0' }); return; }
  const a = p(t, land - d, d);
  let sc = from - (from - 1) * E.in(a);
  if (a >= 1) sc = 1 - 0.04 * Math.sin(p(t, land, 0.24) * Math.PI);
  place(el, x, y, sc, rot, clamp(a * 3));
}
function shock(ring, t, land) {
  const r = p(t, land, 0.55);
  set(ring, { opacity: String(t >= land && r < 1 ? 0.7 * (1 - r) : 0), transform: `scale(${1 + 0.32 * E.out(r)})` });
}
function drawBan(t, shot) {
  const on = t >= shot.start - 0.05 && t < shot.end + 0.5;
  show(S.ban, on);
  if (!on) return;
  const C = TL.cues.ban;
  const G = BAN[FMT];
  const P = G.pack;
  const n = Math.round(t * 30);
  const out = E.inOut(p(t, shot.end - 0.1, 0.5));
  set(S.ban, { opacity: String(clamp(p(t, shot.start, 0.25)) * (1 - out)) });
  // every slam kicks the stage, decaying
  const kick = (t0, amp, d = 0.45) => (t >= t0 && t < t0 + d ? (1 - (t - t0) / d) ** 2 * amp : 0);
  const amp = Math.max(kick(C.stamp, G.shake), kick(C.forgood, G.shake * 0.45), kick(C.police, G.shake * 0.3));
  set(S.banInner, { transform: amp ? `translate(${(rnd(n) - 0.5) * amp}px, ${(rnd(n + 3) - 0.5) * amp}px)` : 'none' });
  set(S.banFlash, { opacity: String(t >= C.stamp ? 0.38 * (1 - E.out(p(t, C.stamp, 0.4))) : 0) });
  const pulse = t >= C.blocked ? 0.6 * (1 - E.out(p(t, C.blocked, 0.8))) : 0;
  set(S.glowR, { opacity: String(clamp((clamp(p(t, C.stamp, 0.3)) * (1 - 0.45 * E.inOut(p(t, C.pack, 1))) + pulse) * (1 - out))) });

  // 1-2: the profile, then the stamps; 3: the group steps aside for the pack
  const toC = E.inOut(p(t, C.pack - 0.15, 0.6));
  const drift = 1 + 0.035 * E.inOut(p(t, C.card, C.stamp - C.card));
  const profIn = E.back(p(t, C.card, 0.5));
  const gx = G.a.cx + (G.c.cx - G.a.cx) * toC, gy = G.a.cy + (G.c.cy - G.a.cy) * toC;
  const gs = (drift + (G.c.s - drift) * toC) * (0.9 + 0.1 * profIn);
  set(S.banGroup, { transform: `translate(${gx}px, ${gy + (1 - profIn) * 120}px) scale(${gs})`, opacity: String(clamp(p(t, C.card, 0.25))) });
  const gray = clamp(p(t, C.stamp, 0.2));
  set(S.prof, { filter: gray ? `grayscale(${gray}) brightness(${1 - 0.6 * gray}) blur(${1.4 * gray}px)` : 'none' });
  slam(S.stamp.el, t, C.stamp, 2.6, 0, 0, G.stamp.rot);
  shock(S.stamp.ring, t, C.stamp);
  slam(S.stamp2.el, t, C.forgood, 2.0, G.stamp2.dx, G.stamp2.dy, G.stamp2.rot);
  shock(S.stamp2.ring, t, C.forgood);

  // 3: the pack slides in, its title is typed as it is named, rows land on their words
  const pin = E.out5(p(t, C.pack, 0.55));
  const rowsP = [C.i1, C.i2, C.i3, C.i4].map((x) => E.out(p(t, x - 0.04, 0.3)));
  const H = P.hdr + rowsP.reduce((s, v) => s + v, 0) * P.row + P.padB * rowsP[0];
  const desk = FMT === 'desk';
  // grows from its centre, so the header alone never sits stranded at the top
  const top = P.y + (S.packH - H) / 2;
  set(S.pack, { left: px(P.x + (desk ? (1 - pin) * 260 : 0)), top: px(top + (desk ? 0 : (1 - pin) * 200)), height: px(H), opacity: String(clamp(p(t, C.pack, 0.3))) });
  const title = 'POLICE EVIDENCE PACK';
  const typed = Math.round(clamp(p(t, C.ptype0, C.ptype1 - C.ptype0)) * title.length);
  const caret = t >= C.pack && t < C.ptype1 + 0.5 && n % 16 < 10 ? '<span style="display:inline-block;width:3px;height:.95em;margin-left:3px;vertical-align:-0.12em;background:#93c5fd"></span>' : '';
  const html = title.slice(0, typed) + caret;
  if (S.packTitle.dataset.h !== html) { S.packTitle.dataset.h = html; S.packTitle.innerHTML = html; }
  const sub = E.out(p(t, C.ptype1, 0.35));
  set(S.packSub, { opacity: String(sub), transform: `translateY(${(1 - sub) * 8}px)` });
  S.packRows.forEach((r, i) => set(r, { opacity: String(rowsP[i]), transform: `translateX(${(1 - rowsP[i]) * -44}px)` }));
  slam(S.police, t, C.police, 2.2, G.police.cx, P.y + S.packH - 24, G.police.rot);
  shock(S.policeRing, t, C.police);

  // 4: everything recedes; a new account comes front and centre and is refused
  const rec = E.inOut(p(t, C.newacct - 0.1, 0.5));
  const link = t >= C.blocked ? Math.max(0, 1 - (t - C.blocked) / 0.7) : 0; // the old ban flares when the ID matches
  set(S.banBack, { filter: rec > 0.001 ? `blur(${6 * rec * (1 - 0.5 * link)}px) brightness(${1 - 0.62 * rec + 0.4 * link})` : 'none', transform: `scale(${1 - 0.05 * rec})`, opacity: String(1 - 0.25 * rec) });
  const A_ = G.acct;
  const ain = E.out5(p(t, C.newacct, 0.55));
  const blocked = t >= C.blocked;
  const bk = blocked ? p(t, C.blocked, 0.4) : 1;
  const sh = blocked && bk < 1 ? (1 - bk) * 16 : 0;
  place(S.acct, A_.cx + (sh ? (rnd(n) - 0.5) * sh : 0), A_.cy + (1 - ain) * 160, 0.96 + 0.04 * ain, 0, clamp(p(t, C.newacct, 0.3)));
  const handle = '@grail_vault_2';
  const k = Math.round(clamp(p(t, C.newacct + 0.3, 0.9)) * handle.length);
  S.acctField.textContent = handle.slice(0, k) + (t > C.newacct && t < C.verify && n % 16 < 9 ? '|' : '');
  const fill = clamp(p(t, C.verify, Math.max(0.3, C.blocked - C.verify - 0.05)));
  set(S.acctFill, { width: `${fill * 100}%`, background: blocked ? '#ef4444' : 'linear-gradient(90deg,#6366f1,#a78bfa)' });
  const msg = blocked ? 'x' : t >= C.verify ? 'v' : '';
  if (S.acctMsg.dataset.m !== msg) {
    S.acctMsg.dataset.m = msg;
    S.acctMsg.innerHTML = msg === 'x' ? `${svg('x', A_.msg * 1.15, '#f87171', 2.2)}<span style="color:#f87171">ID matches a banned account. Blocked.</span>`
      : msg === 'v' ? `<span class="muted" style="font-weight:600">Checking photo ID with Stripe\u2026</span>` : '';
  }
  const glitch = blocked && bk < 0.6 ? 1 - bk / 0.6 : 0;
  set(S.acct, {
    boxShadow: blocked ? `0 40px 100px rgba(0,0,0,.5), 0 0 0 2px rgba(239,68,68,${0.75 - 0.3 * bk}), 0 0 ${60 * (1 - bk) + 30}px rgba(239,68,68,.35)` : '0 40px 100px rgba(0,0,0,.5)',
    textShadow: glitch ? `${(3 + rnd(n) * 4) * glitch}px 0 rgba(255,0,70,.8), ${-(3 + rnd(n + 1) * 4) * glitch}px 0 rgba(0,220,255,.7)` : 'none',
    borderColor: blocked ? 'rgba(239,68,68,.6)' : '#2a2a37',
  });
}

// ------------------------------------------------------------------ end card
function buildClose() {
  const desk = FMT === 'desk';
  S.close = mk('div', 'abs hide', root, { inset: '0' });
  const pick = ['reveal', 'buy2', 'tr2'];
  S.closeShots = pick.map((id, i) => {
    const s = TL.shots.find((x) => x.id === id);
    const w = desk ? 620 : 380, h = desk ? 349 : 760;
    const im = mk('img', '', S.close, { position: 'absolute', width: px(w), height: px(h), borderRadius: px(desk ? 14 : 30), boxShadow: '0 30px 80px rgba(0,0,0,.6)', objectFit: 'cover', filter: 'blur(1.6px)' });
    im.src = `${s.dir}/${pad5(s.n)}.jpg`;
    return { im, w, h, i };
  });
  S.closeDim = mk('div', 'abs', S.close, { inset: '0', background: 'radial-gradient(ellipse at 50% 50%, rgba(7,7,12,.74) 0%, rgba(7,7,12,.95) 72%)' });
  const box = mk('div', 'abs', S.close, { left: '0', right: '0', top: '0', bottom: '0', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' });
  S.cIcon = mk('img', '', box, { width: px(desk ? 150 : 210), height: px(desk ? 150 : 210) });
  S.cIcon.src = `${TL.assets}/icon.png`;
  S.cWord = mk('div', '', box, { fontSize: px(desk ? 96 : 124), fontWeight: '700', letterSpacing: '-0.045em', marginTop: px(desk ? 4 : 10) }, 'NoDitto');
  S.cTag = mk('div', '', box, { fontSize: px(desk ? 40 : 50), fontWeight: '600', letterSpacing: '-0.02em', marginTop: px(desk ? 26 : 34), maxWidth: px(desk ? 1100 : 900), lineHeight: '1.25' },
    'Buy, sell and swap cards with people you\u2019ve never met.');
  S.cTag2 = mk('div', 'muted', box, { fontSize: px(desk ? 30 : 40), marginTop: px(desk ? 14 : 18) }, 'Without crossing your fingers.');
  S.cUrl = mk('div', '', box, { marginTop: px(desk ? 40 : 56), fontSize: px(desk ? 34 : 46), fontWeight: '700', padding: desk ? '14px 34px' : '18px 44px', borderRadius: '999px', background: '#4f46e5', boxShadow: '0 20px 60px rgba(79,70,229,.5)' }, 'noditto.app');
}
function drawClose(t, shot) {
  const on = t >= shot.start - 0.05;
  show(S.close, on);
  if (!on) return;
  const C = TL.cues.close;
  const desk = FMT === 'desk';
  set(S.close, { opacity: String(clamp(p(t, shot.start, 0.45))) });
  const drift = (t - shot.start) * (desk ? 6 : 8);
  S.closeShots.forEach(({ im, w, h, i }) => {
    const off = i - 1;
    const x = (desk ? 960 + off * 520 : 540 + off * 330) - w / 2;
    const y = (desk ? 540 + Math.abs(off) * 40 : 960 + Math.abs(off) * 60) - h / 2 - drift;
    set(im, { left: px(x), top: px(y), transform: `rotate(${off * (desk ? 7 : 9)}deg) scale(${1 + 0.02 * (t - shot.start)})`, opacity: '0.55' });
  });
  const a = E.back(p(t, C.logo, 0.55));
  set(S.cIcon, { transform: `scale(${0.7 + 0.3 * a})`, opacity: String(clamp(p(t, C.logo, 0.2))) });
  const w = E.out(p(t, C.logo + 0.12, 0.45));
  set(S.cWord, { opacity: String(w), transform: `translateY(${(1 - w) * 20}px)` });
  const g = E.out(p(t, C.tag, 0.45));
  set(S.cTag, { opacity: String(g), transform: `translateY(${(1 - g) * 18}px)` });
  const g2 = E.out(p(t, TL.cues.close.tag + 3.2, 0.45));
  set(S.cTag2, { opacity: String(g2), transform: `translateY(${(1 - g2) * 14}px)` });
  const u = E.back(p(t, C.url, 0.5));
  set(S.cUrl, { opacity: String(clamp(p(t, C.url, 0.2))), transform: `scale(${0.8 + 0.2 * u})` });
}

// ------------------------------------------------------------------ captions
function buildCaption() {
  const c = L.caption;
  S.cap = mk('div', 'cap hide', root, { left: px(c.cx), fontSize: px(c.font), padding: FMT === 'desk' ? '12px 26px' : '16px 30px', zIndex: '9' });
  S.capKey = null;
}
function drawCaption(t) {
  const caps = TL.captions;
  const closeShot = TL.shots.find((s) => s.mg === 'close');
  const c = caps.find((x) => t >= x.t0 && t < x.t1);
  if (!c || t >= closeShot.start + 0.2) { show(S.cap, false); return; }
  show(S.cap, true);
  const key = c.t0;
  if (S.capKey !== key) {
    S.cap.innerHTML = c.words.map((w) => `<span>${w.w.replace(/&/g, '&amp;')}</span>`).join(' ');
    S.capKey = key;
  }
  const spans = S.cap.children;
  c.words.forEach((w, i) => { const v = t >= w.t0 - 0.04 ? '1' : '0.5'; if (spans[i].style.opacity !== v) spans[i].style.opacity = v; });
  const a = E.out(p(t, c.t0, 0.14));
  const h = S.cap.offsetHeight;
  set(S.cap, { top: px(L.caption.cy - h / 2 + (1 - a) * 10), opacity: String(a) });
}

// ------------------------------------------------------------------ chapter chip
function drawChips(t, shot, i) {
  const lbl = (s) => (s.type === 'ui' ? s.chapter : s.mg === 'dm2' ? 'Private deals' : s.mg === 'flow' || s.mg === 'ban' ? 'If it goes wrong' : null);
  const chapter = lbl(shot);
  const strip = shot.type === 'ui' ? shot.strip : null;
  const on = !!chapter;
  show(S.chipRow, on);
  if (!on) return;
  S.chip.lastChild.textContent = chapter;
  S.strip.textContent = strip || '';
  show(S.strip, !!strip);
  // fade in when the chapter changes
  let since = shot.start;
  for (let k = i - 1; k >= 0; k--) { if (lbl(TL.shots[k]) === chapter) since = TL.shots[k].start; else break; }
  const a = E.out(p(t, since, 0.3));
  set(S.chip, { opacity: String(a) });
  if (FMT === 'desk') set(S.chipRow, { left: px(L.chip.x), top: px(L.chip.y) });
  else { const w = S.chipRow.offsetWidth; set(S.chipRow, { left: px(L.chip.cx - w / 2), top: px(L.chip.y) }); }
}

// ------------------------------------------------------------------ the app frames
const sc = () => L.screen.w / L.vw;
function frameOf(shot, t) {
  const local = (t - shot.start) * shot.speed;
  return clamp(Math.floor(local * TL.fps + 1e-6), 0, shot.n - 1);
}
async function setImg(img, src) {
  if (img.dataset.src === src) return;
  img.dataset.src = src;
  img.src = src;
  try { await img.decode(); } catch (e) { /* missing frame: keep last */ }
}
function drawPointer(shot, f, t) {
  const k = sc();
  const cur = shot.cursor[f];
  if (FMT === 'desk') {
    show(S.touch, false);
    show(S.cursor, !!cur);
    if (cur) set(S.cursor, { left: px(cur[0] * k - 5), top: px(cur[1] * k - 3) });
    let r = 0;
    for (const [cf, x, y] of shot.clicks) {
      const d = (f - cf) / TL.fps;
      if (d < 0 || d > 0.45 || r >= S.ripples.length) continue;
      const e = E.out(d / 0.45);
      const rad = 10 + 30 * e;
      const el = S.ripples[r++];
      show(el, true);
      set(el, { left: px(x * k - rad), top: px(y * k - rad), width: px(rad * 2), height: px(rad * 2), opacity: String(0.9 * (1 - e)) });
    }
    for (; r < S.ripples.length; r++) show(S.ripples[r], false);
  } else {
    show(S.cursor, false);
    // a finger dot, only around taps
    let best = null;
    for (const [cf, x, y] of shot.clicks) {
      const d = (f - cf) / TL.fps;
      if (d >= -0.35 && d <= 0.32) { best = { d, x, y }; break; }
    }
    show(S.touch, !!best);
    if (best) {
      const pos = cur && best.d < 0 ? cur : [best.x, best.y];
      const s = best.d < 0 ? 1 + 0.25 * (-best.d / 0.35) : best.d < 0.1 ? 0.8 : 0.8 + 0.2 * p(best.d, 0.1, 0.15);
      const op = best.d < 0 ? clamp(1 - -best.d / 0.35) * 1.4 : 1 - p(best.d, 0.12, 0.2);
      set(S.touch, { left: px(pos[0] * k - 29), top: px(pos[1] * k - 29), transform: `scale(${s})`, opacity: String(clamp(op)) });
    }
    let r = 0;
    for (const [cf, x, y] of shot.clicks) {
      const d = (f - cf) / TL.fps;
      if (d < 0 || d > 0.5 || r >= S.ripples.length) continue;
      const e = E.out(d / 0.5);
      const rad = 20 + 34 * e;
      const el = S.ripples[r++];
      show(el, true);
      set(el, { left: px(x * k - rad), top: px(y * k - rad), width: px(rad * 2), height: px(rad * 2), opacity: String(0.85 * (1 - e)), borderColor: 'rgba(255,255,255,.95)' });
    }
    for (; r < S.ripples.length; r++) show(S.ripples[r], false);
  }
}
function drawCallouts(shot, t) {
  const k = sc();
  const live = shot.callouts.filter((c) => t >= c.from && t < c.to);
  for (let i = 0; i < 2; i++) {
    const c = live[i];
    show(S.rings[i], !!c); show(S.labels[i], !!c);
    if (!c) continue;
    const a = E.back(p(t, c.from, 0.32));
    const o = Math.min(clamp(p(t, c.from, 0.16)), 1 - p(t, c.to - 0.16, 0.16));
    const pad = FMT === 'desk' ? 7 : 6;
    const [bx, by, bw, bh] = c.box;
    const x = bx * k - pad, y = by * k - pad, w = bw * k + pad * 2, h = bh * k + pad * 2;
    set(S.rings[i], { left: px(x), top: px(y), width: px(w), height: px(h), opacity: String(o), transform: `scale(${1.06 - 0.06 * a})` });
    const lb = S.labels[i];
    if (lb.dataset.t !== c.label) {
      lb.dataset.t = c.label; lb.textContent = c.label;
      const f = FMT === 'desk' ? 21 : 23;
      set(lb, { fontSize: px(f), padding: FMT === 'desk' ? '9px 18px' : '10px 18px', whiteSpace: FMT === 'desk' ? 'nowrap' : 'normal', maxWidth: px(L.screen.w - 36), textAlign: 'center', lineHeight: '1.25' });
    }
    const lw = lb.offsetWidth, lh = lb.offsetHeight;
    const above = c.place === 'below' ? false : c.place === 'above' ? true : y - lh - 12 > 10;
    let lx = x + w / 2 - lw / 2;
    lx = Math.max(14, Math.min(L.screen.w - lw - 14, lx));
    const ly = above ? y - lh - 12 : Math.min(L.screen.h - lh - 12, y + h + 12);
    set(lb, { left: px(lx), top: px(ly), opacity: String(o), transform: `translateY(${(1 - a) * (above ? 8 : -8)}px)` });
  }
}

// ------------------------------------------------------------------ frame
function stageState(t) {
  // which shot, and how visible the app (window/device) is
  const shots = TL.shots;
  let i = shots.findIndex((s) => t >= s.start && t < s.end);
  if (i < 0) i = shots.length - 1;
  return { i, shot: shots[i] };
}
window.renderAt = async (t) => {
  const { i, shot } = stageState(t);
  const shots = TL.shots;
  // background drift
  const W = L.W, H = L.H;
  set(S.glowA, { left: px(-W * 0.35 + Math.sin(t * 0.21) * 40), top: px(-W * 0.55 + Math.cos(t * 0.17) * 30) });
  set(S.glowB, { left: px(W * 0.45 + Math.cos(t * 0.19) * 40), top: px(H - W * 0.4 + Math.sin(t * 0.23) * 30) });
  if (!(shot.mg === 'ban')) set(S.glowR, { opacity: '0' });

  // ---- the app frame (window / device)
  const reveal = shots.find((s) => s.id === 'reveal');
  const ban = shots.find((s) => s.mg === 'ban');
  const logo = shots.find((s) => s.mg === 'logo');
  let appIn = 1, appY = 0, appS = 1, blur = 0;
  const appOn = t >= reveal.start - 0.2 && t < ban.start + 0.4;
  if (appOn) {
    const enter = E.out5(p(t, reveal.start - 0.2, 0.6));
    const leave = E.inOut(p(t, ban.start - 0.05, 0.4));
    appIn = enter * (1 - leave); appY = (1 - enter) * 70 + leave * 30; appS = 0.96 + 0.04 * enter - 0.03 * leave;
    // illustrations over the app: blur it
    const over = shots.filter((s) => s.mg === 'dm2' || s.mg === 'flow');
    for (const o of over) blur = Math.max(blur, Math.min(E.out(p(t, o.start - 0.05, 0.3)), 1 - E.out(p(t, o.end - 0.05, 0.3))));
  }
  show(S.frameBox, appOn);
  if (appOn) {
    set(S.frameBox, { opacity: String(appIn), transform: `translateY(${appY}px) scale(${appS})`, filter: blur > 0.001 ? `blur(${10 * blur}px) brightness(${1 - 0.55 * blur})` : 'none' });
    // which shot's frames: the current UI shot, else the nearest UI shot (for blurred/background use)
    let ui = shot.type === 'ui' ? shot : null;
    if (!ui) {
      const prev = shots.slice(0, i).reverse().find((s) => s.type === 'ui');
      const next = shots.slice(i + 1).find((s) => s.type === 'ui');
      ui = (shot.mg === 'dm2' || shot.mg === 'flow') ? (t - shot.start < (shot.end - shot.start) / 2 ? prev : next) || prev || next : prev || next;
    }
    if (ui) {
      const tt = shot.type === 'ui' ? t : (ui.end <= t ? ui.end - 1e-3 : ui.start);
      const f = frameOf(ui, tt);
      await setImg(S.imgA, `${ui.dir}/${pad5(f + 1)}.jpg`);
      if (FMT === 'desk') S.url.textContent = ui.url;
      // a short dissolve when the chapter changes between two app shots
      const prevUi = i > 0 && shots[i - 1].type === 'ui' ? shots[i - 1] : null;
      const dx = shot.type === 'ui' && prevUi && prevUi.chapter !== shot.chapter ? p(t, shot.start, 0.2) : 1;
      if (dx < 1) { await setImg(S.imgB, `${prevUi.dir}/${pad5(prevUi.n)}.jpg`); set(S.imgB, { opacity: String(1 - dx) }); } else set(S.imgB, { opacity: '0' });
      const pointerOn = shot.type === 'ui';
      if (pointerOn) { drawPointer(shot, f, t); drawCallouts(shot, t); }
      else { show(S.cursor, false); show(S.touch, false); S.ripples.forEach((r) => show(r, false)); S.rings.forEach((r) => show(r, false)); S.labels.forEach((r) => show(r, false)); }
    }
  }
  // ---- illustrations
  for (const id of ['hook', 'dm2']) {
    const s = shots.find((x) => x.mg === id);
    const c = S[id];
    const on = t >= s.start - 0.05 && t < s.end + (id === 'hook' ? 0 : 0.3);
    show(c.shell, on);
    if (on) {
      // the hook is the first frame: no entrance, it is simply there
      const a = id === 'hook' ? 1 : E.out5(p(t, s.start - 0.05, 0.5));
      const out = E.inOut(p(t, s.end - 0.15, 0.4));
      set(c.shell, { opacity: String(clamp(a * 1.5) * (1 - out)), transform: `translateY(${(1 - a) * 80 + out * 60}px) scale(${0.95 + 0.05 * a})` });
      drawChat(id, t, s);
    } else if (c.slam) show(c.slam, false);
  }
  drawLogo(t, logo);
  drawFlow(t, shots.find((s) => s.mg === 'flow'));
  drawBan(t, ban);
  drawClose(t, shots.find((s) => s.mg === 'close'));
  drawChips(t, shot, i);
  drawCaption(t);
  return true;
};
