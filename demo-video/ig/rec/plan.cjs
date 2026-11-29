// Build a recorder plan (demo-video record.mjs) for one format from shots.cjs.
// Usage: node plan.cjs desk|phone [dry]  -> rec/<fmt>/plan.json (or try_plan.json)
const fs = require('fs');
const path = require('path');
const { edit, TL } = require('../shots.cjs');

const fmt = process.argv[2];
const dry = process.argv[3] === 'dry';
if (!['desk', 'phone'].includes(fmt)) throw new Error('format: desk | phone');
const staged = JSON.parse(fs.readFileSync(path.join(__dirname, 'staged.json'), 'utf8'));
const list = edit(staged);

// Recording order: shots in edit order, but a shot with recordAfter goes right after it.
const ui = list.filter((s) => !s.mg && s.rec && s.rec[fmt]);
const order = ui.filter((s) => !s.recordAfter);
let pending = ui.filter((s) => s.recordAfter);
while (pending.length) {
  const before = pending.length;
  pending = pending.filter((s) => {
    const i = order.findIndex((x) => x.id === s.recordAfter);
    if (i < 0) return true;
    order.splice(i + 1, 0, s);
    return false;
  });
  if (pending.length === before) throw new Error('recordAfter cycle: ' + pending.map((s) => s.id).join(','));
}
const scenes = [];
for (const s of order) {
  if (s.setup && s.setup[fmt]) scenes.push({ id: `${s.id}_setup`, dur: 0.1, pre: 0, words: [], actions: s.setup[fmt], card: null });
  const dur = +(s.end - s.start).toFixed(3);
  const words = TL.words.filter((w) => w.t0 >= s.start - 0.05 && w.t0 < s.end).map((w) => [w.w, +(w.t0 - s.start).toFixed(3), +(w.t1 - s.start).toFixed(3)]);
  scenes.push({ id: s.id, dur, pre: 0, words, actions: s.rec[fmt], card: null });
}

const from = process.argv[4];
if (from) { const k = scenes.findIndex((x) => x.id === from || x.id === from + '_setup'); scenes.splice(0, k); }
const out = path.join(__dirname, fmt);
fs.mkdirSync(out, { recursive: true });
const plan = {
  url: 'http://localhost:3001/',
  viewport: fmt === 'desk' ? [1280, 720] : [390, 780],
  scale: 2, fps: 30, draft: false, dry, every: dry,
  is_mobile: fmt === 'phone', has_touch: fmt === 'phone',
  outdir: path.join(out, 'scenes'),
  hide: ['nextjs-portal', '[data-sonner-toaster]'],
  // film only: let the long Pay label fit on a phone (the cancel button no longer takes half)
  css: fmt === 'phone' ? '[role=dialog] .flex-row > button:first-child:not(:only-child){flex:0 0 auto !important}' : '',
  locale: 'en-AU', timezone: 'Australia/Sydney', color_scheme: 'light', brand: '#4f46e5',
  storage_state: 'c:/dev/Marketplace/demo-video/noditto/auth/bob.json',
  scenes,
};
fs.writeFileSync(path.join(out, dry ? 'try_plan.json' : 'plan.json'), JSON.stringify(plan, null, 1));
console.log(`${fmt}: ${scenes.length} scenes (${scenes.filter((s) => !s.id.endsWith('_setup')).length} shown), ${dry ? 'dry' : 'record'}`);
