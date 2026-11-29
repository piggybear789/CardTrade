// Build comp/<fmt>.timeline.json: layout, shots (with frame maps, cursor, clicks,
// callout boxes), captions, chapter chips and cues. Usage: node build.cjs desk|phone
const fs = require('fs');
const path = require('path');
const { edit, TL } = require('../shots.cjs');
const { cues } = require('./cues.cjs');

const fmt = process.argv[2];
const staged = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'rec', 'staged.json'), 'utf8'));
const FPS = 30;
const LAYOUT = {
  desk: {
    W: 1920, H: 1080, vw: 1280, vh: 720,
    screen: { x: 240, y: 106, w: 1440, h: 810, r: 0 },
    window: { x: 240, y: 70, w: 1440, h: 846, chrome: 36, r: 14 },
    chip: { x: 240, y: 22 },
    caption: { cx: 960, cy: 998, maxW: 1360, font: 34, maxChars: 44 },
  },
  // Reels safe zones: the header covers the top ~180 px, the username / caption / audio
  // overlay the bottom ~400 px, and the like/comment/share column x > 950 from y ~1050.
  // So: chip at 206, device 280-1372, caption centred at 1442 and at most ~820 px wide.
  phone: {
    W: 1080, H: 1920, vw: 390, vh: 780,
    screen: { x: 274, y: 294, w: 532, h: 1064, r: 54 },
    device: { x: 260, y: 280, w: 560, h: 1092, r: 68 },
    chip: { cx: 540, y: 206 },
    caption: { cx: 540, cy: 1442, maxW: 820, font: 48, maxChars: 29 },
  },
}[fmt];
const URLS = { reveal: 'noditto.app', buy1: 'noditto.app/listings/1999-charizard', tr: 'noditto.app/trades', deal: 'noditto.app/deals', refs: 'noditto.app/references/carol', sale: 'noditto.app/sales' };
const urlFor = (id) => (id === 'reveal' ? URLS.reveal : id === 'buy1' ? URLS.buy1 : id.startsWith('tr') ? URLS.tr : ['d2', 'd3', 'd5'].includes(id) ? URLS.deal : id === 'refs' ? URLS.refs : URLS.sale);

const list = edit(staged);
const shots = [];
for (const s of list) {
  const base = { id: s.id, start: s.start, end: s.end };
  if (s.mg) { shots.push({ ...base, type: 'mg', mg: s.mg }); continue; }
  const dir = path.join(__dirname, 'frames', fmt, s.id);
  const ev = JSON.parse(fs.readFileSync(path.join(dir, 'events.json'), 'utf8'));
  const n = ev.frames;
  const slot = s.end - s.start;
  const speed = Math.max(1, n / FPS / slot); // only ever speed up an overrun
  const boxes = {};
  for (const [name, frame, x, y, w, h] of ev.boxes || []) boxes[name] = [x, y, w, h, frame];
  const placeOf = (c) => (typeof c.place === 'string' ? c.place : c.place && c.place[fmt]) || 'auto';
  const callouts = (s.callouts || []).filter((c) => boxes[c.mark]).map((c) => ({ box: boxes[c.mark].slice(0, 4), from: c.from, to: c.to ?? s.end, label: c.label, place: placeOf(c) }));
  for (const c of s.callouts || []) if (!boxes[c.mark]) console.warn(`${s.id}: no box for ${c.mark}`);
  shots.push({
    ...base, type: 'ui', chapter: s.chapter, strip: s.strip, url: urlFor(s.id),
    dir: 'file:///' + dir.split(path.sep).join('/'), n, speed,
    cursor: ev.cursor, clicks: ev.clicks.map((c) => [c[0], c[1], c[2]]), callouts,
    sfx: (ev.sfx || []).map(([name, t]) => ({ name, t: +(s.start + t / speed).toFixed(3) })),
  });
}

// Captions: sentences -> clauses (at commas) -> balanced chunks no wider than maxChars,
// never ending on a small word; short neighbouring clauses of one sentence are merged.
const words = TL.words;
const MAX = LAYOUT.caption.maxChars;
const SMALL = new Set(['a', 'an', 'the', 'to', 'of', 'with', 'and', 'or', 'in', 'on', 'at', 'for', 'your', 'their', 'has', 'have', 'is', 'it', 'they', 'you', 'can', 'that', 'what', 'until', 'not', 'just', 'once', 'when', 'before', 'if', 'so', 'we', "it's", 'new', 'other', 'exact', 'every']);
const GOOD_START = new Set(['and', 'but', 'or', 'then', 'so', 'has', 'have', 'with', 'before', 'until', 'once', 'if', 'when', 'not', 'like', 'to', 'your', 'their']);
const len = (ws) => ws.map((w) => w.w).join(' ').length;
function balance(ws) {
  if (len(ws) <= MAX) return [ws];
  const n = ws.length;
  const best = new Array(n + 1).fill(Infinity); const prev = new Array(n + 1).fill(-1);
  best[0] = 0;
  for (let j = 1; j <= n; j++) {
    for (let i = 0; i < j; i++) {
      const L = len(ws.slice(i, j));
      if (L > MAX && j - i > 1) continue;
      const last = ws[j - 1].w.toLowerCase().replace(/[^a-z']/g, '');
      const nextWord = j < n ? ws[j].w.toLowerCase().replace(/[^a-z']/g, '') : '';
      const pen = (j < n && SMALL.has(last) ? 600 : 0) - (j < n && GOOD_START.has(nextWord) ? 150 : 0);
      const cost = best[i] + (MAX - L) ** 2 + pen + 300; // +300 per chunk: prefer fewer chunks
      if (cost < best[j]) { best[j] = cost; prev[j] = i; }
    }
  }
  const out = []; let j = n;
  while (j > 0) { out.unshift(ws.slice(prev[j], j)); j = prev[j]; }
  return out;
}
const sentences = [];
let sent = [];
for (let i = 0; i < words.length; i++) {
  sent.push(words[i]);
  const next = words[i + 1];
  if (/[.?!]$/.test(words[i].w) || !next || next.p !== words[i].p) { sentences.push(sent); sent = []; }
}
const chunks = [];
for (const s of sentences) {
  const clauses = [];
  let c = [];
  for (const w of s) { c.push(w); if (/[,;:]$/.test(w.w)) { clauses.push(c); c = []; } }
  if (c.length) clauses.push(c);
  const merged = [];
  for (const cl of clauses) {
    const prevCl = merged[merged.length - 1];
    if (prevCl && len([...prevCl, ...cl]) <= MAX && (len(prevCl) < MAX * 0.55 || len(cl) < MAX * 0.4)) merged[merged.length - 1] = [...prevCl, ...cl];
    else merged.push(cl);
  }
  for (const cl of merged) chunks.push(...balance(cl));
}
const caps = chunks.map((ws) => ({ t0: ws[0].t0 - 0.06, words: ws.map((w) => ({ w: w.w, t0: w.t0, t1: w.t1 })) }));
for (let i = 0; i < caps.length; i++) {
  const last = caps[i].words[caps[i].words.length - 1];
  const nextStart = i + 1 < caps.length ? caps[i + 1].t0 : TL.duration;
  caps[i].t1 = Math.min(nextStart, last.t1 + 0.45);
}

const C = cues();
const out = { fmt, fps: FPS, duration: TL.duration, layout: LAYOUT, shots, captions: caps, cues: C, staged,
  assets: 'file:///' + path.join(__dirname, 'assets').split(path.sep).join('/') };
fs.writeFileSync(path.join(__dirname, `${fmt}.timeline.json`), JSON.stringify(out));
const fast = shots.filter((s) => s.speed > 1.05).map((s) => `${s.id} x${s.speed.toFixed(2)}`);
console.log(`${fmt}: ${shots.length} shots, ${caps.length} captions${fast.length ? ', sped up: ' + fast.join(', ') : ''}`);
