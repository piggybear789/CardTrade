// The edit: every shot is anchored to a word of the voice-over (vo/timeline.json).
// A shot is either a motion graphic (mg) or a recording of the real app, with one set
// of actions per format (desk: 1280x720, phone: 390x780). Recording scenes named
// "*_setup" run before their shot and are never shown (jump cuts).
const fs = require('fs');
const path = require('path');

const AUTH = 'c:/dev/Marketplace/demo-video/noditto/auth';
const ASSETS = 'c:/dev/Marketplace/demo-video/assets';
const TL = JSON.parse(fs.readFileSync(path.join(__dirname, 'vo', 'timeline.json'), 'utf8'));
const TRADE_LIVE = '92364d9a-85f4-46e6-bed0-f91388995be3';
const TRADE_DONE = '87891af7-baf2-4e19-92e7-6619ec5e7c84';
const LISTING = '/listings/aaaaaaa1-0000-0000-0000-000000000001';

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9']/g, '');
/** Absolute time of the nth occurrence of `word` in paragraph `pid`, plus `off`. */
function A(pid, word, off = 0, nth = 1) {
  // exact word (with its punctuation) first, so "you." is the last "you", not the first
  const exact = TL.words.filter((w) => w.p === pid && w.w.toLowerCase() === word.toLowerCase());
  const ws = exact.length >= nth ? exact : TL.words.filter((w) => w.p === pid && norm(w.w) === norm(word));
  if (ws.length < nth) throw new Error(`anchor ${pid}:${word}#${nth} not found`);
  return +(ws[nth - 1].t0 + off).toFixed(3);
}

const as = (who) => ({ as: `${AUTH}/${who}.json` });
const W = (target, extra = {}) => ({ wait_for: target, timeout_ms: 60000, ...extra });
/** Box of the smallest visible element whose text contains every string. */
function markRow(name, texts, opts = {}) {
  const js = `(() => { const want = ${JSON.stringify(texts)};
    const els = [...document.querySelectorAll(${JSON.stringify(opts.within || 'body *')})].filter((e) => {
      const t = e.innerText || ''; if (!want.every((w) => t.includes(w))) return false;
      const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < innerHeight && getComputedStyle(e).visibility !== 'hidden'; });
    if (!els.length) return null;
    els.sort((a, b) => { const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return ra.width * ra.height - rb.width * rb.height; });
    const r = els[0].getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })()`;
  return { mark: name, js };
}
// Film only: show the production host instead of the dev server in page text.
const PROD_HOST = { eval: `(() => { const fix = (v) => v.split('http://localhost:3001').join('https://noditto.app').split('localhost:3001').join('noditto.app');
  const run = () => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) if (n.nodeValue.includes('localhost:3001')) n.nodeValue = fix(n.nodeValue);
    document.querySelectorAll('input').forEach((i) => { if (i.value.includes('localhost:3001')) i.value = fix(i.value); }); };
  run(); if (!window.__dvHost) { window.__dvHost = new MutationObserver(run); window.__dvHost.observe(document.body, { subtree: true, childList: true, characterData: true }); } })()`, settle_ms: 150 };const lock = (at) => ({ sfx: 'lock', ...(at ? { at } : {}) });

const tracking = () => '36LDN' + String(Date.now()).slice(-7);

/**
 * staged: { desk_pay, desk_inspect, phone_pay, phone_inspect } sale ids.
 * Returns the ordered shot list. `rec` holds the actions per format; `edit` the
 * on-screen extras (callouts by mark name, strips, chapter).
 */
function shots(staged) {
  return [
    { id: 'hook', mg: 'hook', start: 0 },
    { id: 'logo', mg: 'logo', start: A('reveal', 'We', -0.3) },
    {
      id: 'reveal', start: A('reveal', "It's", -0.25), chapter: 'The marketplace', strip: 'Anyone browsing',
      callouts: [{ mark: 'trust', from: A('reveal', 'nobody', -0.1), label: 'Photo ID and a selfie, checked by Stripe' }],
      rec: {
        desk: [as('guest'), { goto: '/' }, W({ text: 'All listings' }), { cursor: [1010, 640] },
          { hover: { text: '1999 Pok\u00e9mon Base Set Charizard' }, at: 'cards', sec: 0.9, hold: 0.2 },
          markRow('trust', ['Every seller ID-checked by Stripe']),
          { hover: { text: 'Every seller ID-checked by Stripe' }, at: 'nobody', sec: 0.8, hold: 0.2 }],
        phone: [as('guest'), { goto: '/' }, W({ text: 'All listings' }), { pause: 0.4 },
          markRow('trust', ['Every seller ID-checked by Stripe'])],
      },
    },
    {
      id: 'buy1', start: A('buy', 'When', -0.3), chapter: 'Buying', strip: 'Buyer',
      rec: {
        desk: [as('bob'), { goto: LISTING }, W({ role: 'button', name: 'Buy now' }), { cursor: [1080, 600] }, { pause: 0.15 },
          { click: { role: 'button', name: 'Buy now' }, sec: 0.35 }, W({ role: 'button', name: 'Reserve item and agree terms' })],
        phone: [as('bob'), { goto: LISTING }, W({ role: 'button', name: 'Buy', exact: true }), { cursor: [300, 640] }, { pause: 0.15 },
          { click: { role: 'button', name: 'Buy', exact: true }, sec: 0.3 }, W({ role: 'button', name: 'Reserve item and agree terms' })],
      },
    },
    {
      id: 'buy2', start: A('buy', 'your', -0.25), chapter: 'Buying', strip: 'Buyer',
      callouts: [{ mark: 'held', from: A('buy', 'us,', -0.1), label: 'Held by NoDitto, not the seller' }],
      setup: {
        desk: [{ goto: `/sales/${staged.desk_pay}` }, W({ role: 'button', name: 'Accept terms and pay', exact: true }),
          { click: { role: 'button', name: 'Accept terms and pay', exact: true }, sec: 0.3 }, W({ role: 'dialog' }), W({ text: 'Visa' }), { wait_for: 2500 }],
        phone: [{ goto: `/sales/${staged.phone_pay}` }, W({ role: 'button', name: 'Accept terms and pay', exact: true }),
          { click: { role: 'button', name: 'Accept terms and pay', exact: true }, sec: 0.3 }, W({ role: 'dialog' }), W({ text: 'Visa' }), { wait_for: 2500 }],
      },
      rec: {
        desk: [{ pause: 0.15 }, { click: { css: '[role=dialog] button', has_text: 'Accept terms and pay ' }, sec: 0.45 },
          W({ text: 'Payment held' }), markRow('held', ['Payment held', 'Payment confirmed']), lock(),
          { hover: { text: 'Payment held' }, sec: 0.6, hold: 0.1 }],
        phone: [{ pause: 0.15 }, { click: { css: '[role=dialog] button', has_text: 'Accept terms and pay ' }, sec: 0.4 },
          W({ text: 'Payment held' }), markRow('held', ['Payment held', 'Payment confirmed']), lock()],
      },
    },
    {
      id: 'buy3', start: A('buy', 'They', -0.25), chapter: 'Buying', strip: 'Seller',
      callouts: [{ mark: 'shipped', from: A('buy', 'tracking,', -0.05), label: 'Tracked, so you both see it' }],
      setup: {
        desk: [as('alice'), { goto: `/sales/${staged.desk_pay}` }, W({ role: 'button', name: 'Add tracking' }), { click: { role: 'button', name: 'Add tracking' }, sec: 0.3 },
          { click: '#ship-carrier', sec: 0.3 }, { click: { role: 'option', name: 'Australia Post' }, sec: 0.3 }, { wait_for: 500 }],
        phone: [as('alice'), { goto: `/sales/${staged.phone_pay}` }, W({ role: 'button', name: 'Add tracking' }), { click: { role: 'button', name: 'Add tracking' }, sec: 0.3 },
          { click: '#ship-carrier', sec: 0.3 }, { click: { role: 'option', name: 'Australia Post' }, sec: 0.3 }, { wait_for: 500 }],
      },
      rec: {
        desk: [{ type: tracking(), into: '#ship-tracking', cps: 22, sec: 0.35 }, { wait_for: 900 },
          { click: { role: 'button', name: 'Record shipment' }, sec: 0.4 }, W({ text: 'Shipped' }), markRow('shipped', ['Shipped', 'marked the item as shipped'])],
        phone: [{ type: tracking(), into: '#ship-tracking', cps: 22, sec: 0.3 }, { wait_for: 900 },
          { click: { role: 'button', name: 'Record shipment' }, sec: 0.35 }, W({ text: 'Shipped' }), markRow('shipped', ['Shipped', 'marked the item as shipped'])],
      },
    },
    {
      id: 'buy4', start: A('buy', 'you', -0.25, 2), chapter: 'Buying', strip: 'Buyer',
      callouts: [{ mark: 'inspect', from: A('buy', 'week', -0.1), label: '7 days to check it' }],
      setup: {
        desk: [as('bob'), { goto: `/sales/${staged.desk_pay}` }, W({ role: 'button', name: 'Confirm delivery' }), { click: { role: 'button', name: 'Confirm delivery' }, sec: 0.3 },
          W({ role: 'dialog' }), { wait_for: 900 }],
        phone: [as('bob'), { goto: `/sales/${staged.phone_pay}` }, W({ role: 'button', name: 'Confirm delivery' }), { click: { role: 'button', name: 'Confirm delivery' }, sec: 0.3 },
          W({ role: 'dialog' }), { wait_for: 900 }],
      },
      rec: {
        desk: [{ click: { css: '[role=dialog] button', has_text: 'Confirm delivery' }, sec: 0.3 }, W({ role: 'button', name: 'Complete purchase' }),
          markRow('inspect', ['Inspect', 'Step 5 of 5'])],
        phone: [{ click: { css: '[role=dialog] button', has_text: 'Confirm delivery' }, sec: 0.3 }, W({ role: 'button', name: 'Complete purchase' }),
          markRow('inspect', ['Inspect', 'Step 5 of 5'])],
      },
    },
    {
      id: 'buy5', start: A('buy', 'and', -0.25), chapter: 'Buying', strip: 'Buyer',
      rec: {
        desk: [{ click: { role: 'button', name: 'Complete purchase' }, sec: 0.45 }, W({ role: 'button', name: 'Complete without evidence' }), { pause: 0.3 },
          { click: { role: 'button', name: 'Complete without evidence' }, sec: 0.4 }, W({ text: 'completed the purchase' }), { wait_for: 300 }],
        phone: [{ click: { role: 'button', name: 'Complete purchase' }, sec: 0.4 }, W({ role: 'button', name: 'Complete without evidence' }), { pause: 0.3 },
          { click: { role: 'button', name: 'Complete without evidence' }, sec: 0.35 }, W({ text: 'completed the purchase' }), { wait_for: 300 }],
      },
    },
    {
      id: 'buy6', start: A('buy', 'or', -0.25), chapter: 'Buying', strip: 'Seller',
      callouts: [{ mark: 'receive', from: A('buy', 'or', 0), label: 'Full price to the seller' }],
      rec: {
        desk: [as('alice'), { goto: `/sales/${staged.desk_pay}` }, W({ text: 'You receive' }), markRow('receive', ['Buyer pays', 'You receive']),
          { hover: { text: 'You receive' }, sec: 0.6 }],
        phone: [as('alice'), { goto: `/sales/${staged.phone_pay}` }, W({ role: 'button', name: 'Complete' }), { click: { role: 'button', name: 'Complete' }, sec: 0.3 },
          W({ text: 'You receive' }), { wait_for: 500 }, markRow('receive', ['Buyer pays', 'You receive'])],
      },
    },
    {
      id: 'tr1', start: A('trade', 'Swaps', -0.3), chapter: 'Swapping', strip: 'Both traders',
      setup: {
        phone: [as('carol'), { goto: `/trades/${TRADE_LIVE}` }, W({ role: 'button', name: 'Inspect Step' }),
          { click: { role: 'button', name: 'Inspect Step' }, sec: 0.3 }, W({ role: 'tab', name: 'Collateral' }), { wait_for: 600 }],
      },
      rec: {
        desk: [as('carol'), { goto: `/trades/${TRADE_LIVE}` }, W('[aria-label^="Trade state: "]'), { cursor: [760, 520] },
          { hover: { text: 'You get' }, sec: 0.7, hold: 0.2 }],
        phone: [{ pause: 0.3 }],
      },
    },
    {
      id: 'tr2', start: A('trade', 'Before', -0.25), chapter: 'Swapping', strip: 'Both traders',
      callouts: [
        { mark: 'holds', from: A('trade', 'both', -0.1), to: A('trade', 'like', -0.15), label: 'Both cards on hold', place: { phone: 'below' } },
        { mark: 'onhold', from: A('trade', 'hotel', -0.15), label: 'Like a hotel at check-in: a hold, not a charge' },
      ],
      rec: {
        desk: [{ click: { role: 'tab', name: 'Collateral' }, at: 'meet', sec: 0.5 }, { wait_for: 700 },
          markRow('holds', ['Your hold', 'Dave Ellis\u2019 hold']), markRow('onhold', ['On hold on your card', 'Nothing is charged']),
          lock('put'), lock('card'), { hover: { text: 'On hold on your card' }, at: 'hotel', sec: 0.6 }],
        phone: [{ click: { role: 'tab', name: 'Collateral' }, at: 'meet', sec: 0.4 }, { wait_for: 700 },
          markRow('holds', ['Your hold', 'Dave Ellis\u2019 hold']), markRow('onhold', ['On hold on your card', 'Nothing is charged']),
          lock('put'), lock('card')],
      },
    },
    {
      id: 'tr3', start: A('trade', 'If', -0.25), chapter: 'Swapping', strip: 'Both traders',
      callouts: [{ mark: 'fraud', from: A('trade', 'fake,', -0.1), label: 'Proven fraud? Their hold can cover you' }],
      rec: {
        desk: [markRow('fraud', ['Support finds fraud by you']), { hover: { text: 'Support finds fraud by you' }, at: 'hand', sec: 0.7 }],
        phone: [markRow('fraud', ['Support finds fraud by you'])],
      },
    },
    {
      id: 'tr4', start: A('trade', 'If', -0.25, 2), chapter: 'Swapping', strip: 'Both traders',
      callouts: [{ mark: 'released', from: A('trade', 'drops', -0.15), label: 'Done? The holds just drop off' }],
      rec: {
        desk: [{ goto: `/trades/${TRADE_DONE}` }, W('[aria-label^="Trade state: "]'), { click: { role: 'tab', name: 'Collateral' }, sec: 0.5 },
          { wait_for: 700 }, markRow('released', ['Your hold', 'Released']), { hover: { text: 'Released' }, at: 'drops', sec: 0.6 }],
        phone: [{ goto: `/trades/${TRADE_DONE}` }, W({ role: 'button', name: 'Complete' }), { click: { role: 'button', name: 'Complete' }, sec: 0.3 },
          W({ role: 'tab', name: 'Collateral' }), { click: { role: 'tab', name: 'Collateral' }, sec: 0.4 }, { wait_for: 700 },
          markRow('released', ['Your hold', 'Released'])],
      },
    },
    { id: 'dm2', mg: 'dm2', start: A('deal', 'Already', -0.3) },
    {
      id: 'd2', start: A('deal', 'Set', -0.25), chapter: 'Private deals', strip: 'Seller',
      setup: {
        desk: [as('alice'), { goto: '/deals' }, W({ role: 'button', name: 'Next' }), { upload: `${ASSETS}/charizard.png` },
          { type: 'Charizard PSA 9', into: { role: 'textbox', name: 'Title' }, cps: 40 },
          { type: 'The Charizard from our chat.', into: { role: 'textbox', name: 'What are you selling?' }, cps: 60 },
          { click: { role: 'combobox', name: 'Category' }, sec: 0.25 }, { click: { role: 'option', name: 'Pok\u00e9mon' }, sec: 0.25 },
          { click: { role: 'combobox', name: 'Condition' }, sec: 0.25 }, { click: { role: 'option', name: 'Graded' }, sec: 0.25 }, { wait_for: 500 }],
        phone: [as('alice'), { goto: '/deals' }, W({ role: 'button', name: 'Next' }), { upload: `${ASSETS}/charizard.png` },
          { type: 'Charizard PSA 9', into: { role: 'textbox', name: 'Title' }, cps: 40 },
          { type: 'The Charizard from our chat.', into: { role: 'textbox', name: 'What are you selling?' }, cps: 60 },
          { click: { role: 'combobox', name: 'Category' }, sec: 0.25 }, { click: { role: 'option', name: 'Pok\u00e9mon' }, sec: 0.25 },
          { click: { role: 'combobox', name: 'Condition' }, sec: 0.25 }, { click: { role: 'option', name: 'Graded' }, sec: 0.25 }, { wait_for: 500 },
          { scroll: { role: 'button', name: 'Next' } }],
      },
      rec: {
        desk: [{ click: { role: 'button', name: 'Next' }, at: 'private', sec: 0.4 }, W({ role: 'spinbutton', name: 'Price' }),
          { type: '180', into: { role: 'spinbutton', name: 'Price' }, cps: 7, at: 'price', sec: 0.4 }],
        phone: [{ click: { role: 'button', name: 'Next' }, at: 'private', sec: 0.35 }, W({ role: 'spinbutton', name: 'Price' }),
          { type: '180', into: { role: 'spinbutton', name: 'Price' }, cps: 7, at: 'price', sec: 0.35 }],
      },
    },
    {
      id: 'd3', start: A('deal', 'and', -0.25), chapter: 'Private deals', strip: 'Seller',
      rec: {
        desk: [{ click: { role: 'button', name: 'Get link' }, sec: 0.35 }, W({ role: 'button', name: 'Copy' }), PROD_HOST,
          { hover: { role: 'button', name: 'Copy' }, sec: 0.5 }],
        phone: [{ scroll: { role: 'button', name: 'Get link' } }, { click: { role: 'button', name: 'Get link' }, sec: 0.3 }, W({ role: 'button', name: 'Copy' }), PROD_HOST, { scroll: { role: 'button', name: 'Copy link' }, offset: 170 }],
      },
    },
    {
      id: 'd5', start: A('deal', 'and', -0.25, 2), chapter: 'Private deals', strip: 'Seller', recordAfter: 'd3',
      callouts: [{ mark: 'private', from: A('deal', 'never', -0.15), label: 'Never listed. Only your buyer sees it.' }],
      rec: {
        desk: [PROD_HOST, { scroll: { text: 'Only people with the link can open it' }, offset: 260 }, markRow('private', ['Only people with the link can open it']),
          { hover: { text: 'Only people with the link can open it' }, sec: 0.7 }],
        phone: [PROD_HOST, markRow('private', ['Expires', 'Copy link'])],
      },
    },
    {
      id: 'd4', start: A('deal', 'They', -0.25), chapter: 'Private deals', strip: 'Buyer', recordAfter: 'd5',
      callouts: [{ mark: 'protect', from: A('deal', 'same', -0.1), label: 'Same protection as any sale' }],
      rec: {
        desk: [as('bob'), { eval: "location.href = '/t/' + new URLSearchParams(location.search).get('link')", settle_ms: 300 },
          W({ css: 'button', has_text: 'Join' }), { cursor: [900, 560] }, { click: { css: 'button', has_text: 'Join' }, sec: 0.35 },
          W('[aria-label^="Sale status: "]'), { wait_for: 600 }, { scroll: { text: 'Held by NoDitto until you accept' }, offset: 300 }, markRow('protect', ['Held by NoDitto until you accept'])],
        phone: [as('bob'), { eval: "location.href = '/t/' + new URLSearchParams(location.search).get('link')", settle_ms: 300 },
          W({ css: 'button', has_text: 'Join' }), { click: { css: 'button', has_text: 'Join' }, sec: 0.3 },
          W({ role: 'button', name: 'Step 1 of' }), { click: { role: 'button', name: 'Step 1 of' }, sec: 0.3 },
          W({ text: 'Held by NoDitto until you accept' }), { wait_for: 500 }, { scroll: { text: 'Held by NoDitto until you accept' }, offset: 380 }, markRow('protect', ['Held by NoDitto until you accept'])],
      },
    },
    {
      id: 'refs', start: A('refs', 'Before', -0.3), chapter: 'References', strip: 'Anyone',
      callouts: [{ mark: 'refs', from: A('refs', 'verified', -0.15), label: 'Written by ID-verified collectors' }],
      rec: {
        desk: [as('bob'), { goto: '/references' }, W('input[aria-label="Paste a profile link, handle, or name"]'), { cursor: [720, 420] },
          { type: 'Carol', into: 'input[aria-label="Paste a profile link, handle, or name"]', cps: 9, at: 'deal', sec: 0.4 },
          W({ role: 'option' }), { pause: 0.25 }, { click: { css: '[role=option]', has_text: 'Carol', nth: 0 }, sec: 0.4 },
          W({ text: 'Positive' }), { wait_for: 800 }, markRow('refs', ['References', 'Positive'])],
        phone: [as('bob'), { goto: '/references' }, W('input[placeholder="@handle, name or link"]'),
          { type: 'Carol', into: 'input[placeholder="@handle, name or link"]', cps: 9, at: 'deal', sec: 0.35 },
          W({ role: 'option' }), { pause: 0.25 }, { click: { css: '[role=option]', has_text: 'Carol', nth: 0 }, sec: 0.35 },
          W({ text: 'Positive' }), { wait_for: 800 }, markRow('refs', ['References', 'Positive'])],
      },
    },
    {
      id: 'x1', start: A('dispute', 'If', -0.3), chapter: 'If it goes wrong', strip: 'Buyer',
      callouts: [{ mark: 'dispute', from: A('dispute', 'for,', -0.05), label: 'Payment stays held' }],
      setup: {
        desk: [{ goto: `/sales/${staged.desk_inspect}` }, W({ role: 'button', name: 'Complete purchase' }),
          { click: { css: 'button[aria-label="More actions"]', nth: -1 }, sec: 0.3 }, { click: { role: 'button', name: 'Report a problem' }, sec: 0.3 },
          W('[role=dialog] textarea'), { wait_for: 500 }],
        phone: [{ goto: `/sales/${staged.phone_inspect}` }, W({ role: 'button', name: 'Inspect Step' }),
          { click: { role: 'button', name: 'Inspect Step' }, sec: 0.3 }, W({ role: 'button', name: 'Report a problem' }), { wait_for: 500 }, { click: { role: 'button', name: 'Report a problem' }, sec: 0.3 },
          W('[role=dialog] textarea'), { wait_for: 500 }],
      },
      rec: {
        desk: [{ type: "Cert number doesn't match.", into: '[role=dialog] textarea', cps: 40, sec: 0.3 },
          { click: { css: '[role=dialog] button', has_text: 'Raise dispute' }, sec: 0.4 }, W({ text: 'Dispute raised' }), { wait_for: 400 },
          markRow('dispute', ['Dispute raised'])],
        phone: [{ type: "Cert number doesn't match.", into: '[role=dialog] textarea', cps: 40, sec: 0.3 },
          { click: { css: '[role=dialog] button', has_text: 'Raise dispute' }, sec: 0.35 }, W({ text: 'Disputed' }), { wait_for: 600 },
          { scroll: { text: 'Held by NoDitto until you accept' }, offset: 380 }, markRow('dispute', ['Held by NoDitto until you accept'])],
      },
    },
    { id: 'flow', mg: 'flow', start: A('dispute', 'it', -0.25) },
    { id: 'ban', mg: 'ban', start: A('ban', 'And', -0.35) },
    { id: 'close', mg: 'close', start: A('close', 'NoDitto.', -0.45) },
  ];
}

/** Shot list with resolved end times. */
function edit(staged) {
  const list = shots(staged).sort((a, b) => a.start - b.start);
  for (let i = 0; i < list.length; i++) list[i].end = i + 1 < list.length ? list[i + 1].start : TL.duration;
  return list;
}

module.exports = { edit, A, TL };
