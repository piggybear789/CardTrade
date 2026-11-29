// Capture the app as STILL frames for the Remotion film. Playwright only drives the app
// to each state; a state is saved only once the page has stopped changing (no network,
// no DOM mutations for 700 ms, animations and transitions off, two identical screenshots
// in a row). Nothing is filmed live, so nothing can flicker.
//
//   node capture.cjs desk|phone [onlyStep]
// Writes capture/<fmt>/<state>.png (2x) and capture/<fmt>/manifest.json:
//   { <state>: { w, h, boxes: { <name>: [x, y, w, h] } } }   (CSS px of the viewport)
// SANDBOX ONLY: the staged sales and sessions belong to cardtrade_dev accounts.
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');

const fmt = process.argv[2];
const only = process.argv[3];
if (!['desk', 'phone'].includes(fmt)) throw new Error('format: desk | phone');
const PHONE = fmt === 'phone';
const BASE = 'http://localhost:3001';
const AUTH = 'c:/dev/Marketplace/demo-video/noditto/auth';
const ASSETS = 'c:/dev/Marketplace/demo-video/assets';
const OUT = path.join(__dirname, fmt);
const staged = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'rec', 'staged.json'), 'utf8'));
const TRADE_LIVE = '92364d9a-85f4-46e6-bed0-f91388995be3';
const TRADE_DONE = '87891af7-baf2-4e19-92e7-6619ec5e7c84';
const LISTING = '/listings/aaaaaaa1-0000-0000-0000-000000000001';
const VIEW = PHONE ? { width: 390, height: 780 } : { width: 1280, height: 720 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
const manifestFile = path.join(OUT, 'manifest.json');
const manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : {};

// Film-only page fixes: no motion, no caret, no toasts or dev overlay, production host in text.
const FREEZE_CSS = `*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;scroll-behavior:auto!important}
nextjs-portal,[data-sonner-toaster],[data-nextjs-toast]{display:none!important}
${PHONE ? '[role=dialog] .flex-row > button:first-child:not(:only-child){flex:0 0 auto !important}' : ''}`;
const PROD_HOST_JS = `(() => { const fix = (v) => v.split('http://localhost:3001').join('https://noditto.app').split('localhost:3001').join('noditto.app');
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) if (n.nodeValue.includes('localhost:3001')) n.nodeValue = fix(n.nodeValue);
  document.querySelectorAll('input').forEach((i) => { if (i.value.includes('localhost:3001')) i.value = fix(i.value); }); })()`;

let browser, ctx, page, who;
async function as(name) {
  if (who === name) return;
  if (ctx) await ctx.close();
  ctx = await browser.newContext({
    storageState: `${AUTH}/${name}.json`, baseURL: BASE, viewport: VIEW, deviceScaleFactor: 2,
    isMobile: PHONE, hasTouch: PHONE, locale: 'en-AU', timezoneId: 'Australia/Sydney', colorScheme: 'light', reducedMotion: 'reduce',
  });
  await ctx.addInitScript((css) => {
    const add = () => { if (document.getElementById('__film')) return; const s = document.createElement('style'); s.id = '__film'; s.textContent = css; (document.head || document.documentElement).appendChild(s); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
    new MutationObserver(add).observe(document, { childList: true, subtree: true });
  }, FREEZE_CSS);
  page = await ctx.newPage();
  page.setDefaultTimeout(45000);
  who = name;
}
async function go(url) { await page.goto(url, { waitUntil: 'domcontentloaded' }); await settle(); }

/** Wait until the page has stopped changing: network, fonts, images, DOM. */
async function settle(quietMs = 700, maxMs = 15000) {
  try { await page.waitForLoadState('networkidle', { timeout: 8000 }); } catch {}
  await page.evaluate(async ({ quietMs, maxMs }) => {
    await document.fonts.ready;
    // only images on screen (an off-screen lazy image never loads), and never wait forever
    const onScreen = [...document.images].filter((i) => { const r = i.getBoundingClientRect(); return !i.complete && r.bottom > 0 && r.top < innerHeight && r.width > 0; });
    await Promise.race([Promise.all(onScreen.map((i) => new Promise((r) => { i.onload = i.onerror = r; }))), new Promise((r) => setTimeout(r, 6000))]);
    await new Promise((resolve) => {
      let last = performance.now();
      const mo = new MutationObserver(() => { last = performance.now(); });
      mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
      const t0 = performance.now();
      const tick = () => { const now = performance.now(); if (now - last >= quietMs || now - t0 > maxMs) { mo.disconnect(); resolve(); } else setTimeout(tick, 50); };
      tick();
    });
  }, { quietMs, maxMs });
}

const L = (t) => {
  let l;
  if (typeof t === 'string') l = page.locator(t);
  else if (t.text) l = page.getByText(t.text, { exact: !!t.exact });
  else if (t.role) l = page.getByRole(t.role, t.name ? { name: t.name, exact: !!t.exact } : {});
  else if (t.css) l = page.locator(t.css);
  if (t.has) l = l.filter({ hasText: t.has });
  l = l.filter({ visible: true });
  return t.nth != null ? l.nth(t.nth) : l.first();
};
const click = async (t) => { await L(t).click(); await settle(); };
const wait = async (t) => { await L(t).waitFor({ state: 'visible' }); await settle(); };
/** Box of the smallest visible element whose text contains every string. */
async function rowBox(texts) {
  return page.evaluate((want) => {
    const els = [...document.querySelectorAll('body *')].filter((e) => {
      const t = e.innerText || ''; if (!want.every((w) => t.includes(w))) return false;
      const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < innerHeight && getComputedStyle(e).visibility !== 'hidden';
    });
    if (!els.length) return null;
    els.sort((a, b) => { const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return ra.width * ra.height - rb.width * rb.height; });
    const r = els[0].getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((v) => +v.toFixed(1));
  }, texts);
}
async function locBox(t) { const b = await L(t).boundingBox(); return b ? [b.x, b.y, b.width, b.height].map((v) => +v.toFixed(1)) : null; }
async function scrollTo(t, offset = PHONE ? 300 : 260) {
  await L(t).evaluate((el, off) => {
    let s = el.parentElement;
    while (s && s !== document.body) { const cs = getComputedStyle(s); if (/(auto|scroll)/.test(cs.overflowY) && s.scrollHeight > s.clientHeight + 4) break; s = s.parentElement; }
    const r = el.getBoundingClientRect();
    if (!s || s === document.body) window.scrollBy(0, r.top - off); else s.scrollTop += r.top - off;
  }, offset);
  await settle();
}

/** Save the current state once two consecutive screenshots are identical. */
async function snap(name, marks = {}) {
  await page.evaluate(PROD_HOST_JS);
  await settle();
  let prev = null, buf = null;
  for (let i = 0; i < 8; i++) {
    buf = await page.screenshot({ animations: 'disabled', caret: 'hide' });
    if (prev && buf.equals(prev)) break;
    prev = buf;
    await sleep(350);
    if (i === 7) console.warn(`${name}: page never fully settled, keeping the last frame`);
  }
  fs.writeFileSync(path.join(OUT, `${name}.png`), buf);
  const boxes = {};
  for (const [k, spec] of Object.entries(marks)) {
    const b = Array.isArray(spec) ? await rowBox(spec) : await locBox(spec);
    if (b) boxes[k] = b; else console.warn(`${name}: no box for ${k}`);
  }
  manifest[name] = { w: VIEW.width, h: VIEW.height, boxes };
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 1));
  console.log(`${name}: ${Object.keys(boxes).join(', ') || 'no boxes'}`);
}

// ------------------------------------------------------------------ the states
const STEPS = {
  async catalog() {
    await as('guest'); await go('/'); await wait({ text: 'All listings' });
    await snap('catalog', { trust: ['Every seller ID-checked by Stripe'], held: ['Payment held until you accept the card'], card: { text: '1999 Pok\u00e9mon Base Set Charizard' } });
  },
  async buy() {
    await as('bob'); await go(LISTING);
    const buyBtn = PHONE ? { role: 'button', name: 'Buy', exact: true } : { role: 'button', name: 'Buy now' };
    await wait(buyBtn);
    await snap('listing', { buy: buyBtn });
    await go(`/sales/${staged[`${fmt}_pay`]}`);
    await wait({ role: 'button', name: 'Accept terms and pay', exact: true });
    await click({ role: 'button', name: 'Accept terms and pay', exact: true });
    await wait({ css: '[role=dialog]' }); await wait({ text: 'Visa' }); await sleep(1500); await settle();
    const payBtn = { css: '[role=dialog] button', has: 'Accept terms and pay ' };
    await snap('pay_dialog', { pay: payBtn });
    await click(payBtn);
    await page.getByText('Payment held').first().waitFor({ timeout: 90000 }); await settle(1200);
    await snap('paid', { held: ['Payment held', 'Payment confirmed'] });
  },
  async ship() {
    await as('alice'); await go(`/sales/${staged[`${fmt}_pay`]}`);
    await wait({ role: 'button', name: 'Add tracking' }); await click({ role: 'button', name: 'Add tracking' });
    await click('#ship-carrier'); await click({ role: 'option', name: 'Australia Post' });
    await L('#ship-tracking').fill('36LDN' + String(Date.now()).slice(-7)); await settle();
    await snap('ship_dialog', { record: { role: 'button', name: 'Record shipment' } });
    await click({ role: 'button', name: 'Record shipment' });
    await page.getByText('Shipped').first().waitFor(); await settle(1200);
    await snap('shipped', { shipped: ['Shipped', 'marked the item as shipped'] });
  },
  async inspect() {
    await as('bob'); await go(`/sales/${staged[`${fmt}_pay`]}`);
    await wait({ role: 'button', name: 'Confirm delivery' }); await click({ role: 'button', name: 'Confirm delivery' });
    await wait({ css: '[role=dialog]' }); await click({ css: '[role=dialog] button', has: 'Confirm delivery' });
    await wait({ role: 'button', name: 'Complete purchase' }); await settle(1200);
    await snap('inspect', { inspect: ['Inspect', 'Step 5 of 5'], complete: { role: 'button', name: 'Complete purchase' } });
    await click({ role: 'button', name: 'Complete purchase' });
    await wait({ role: 'button', name: 'Complete without evidence' });
    await click({ role: 'button', name: 'Complete without evidence' });
    await page.getByText('completed the purchase').first().waitFor({ timeout: 60000 }); await settle(1000);
  },
  async seller_paid() {
    await as('alice'); await go(`/sales/${staged[`${fmt}_pay`]}`);
    if (PHONE) { await wait({ role: 'button', name: 'Complete' }); await click({ role: 'button', name: 'Complete' }); }
    await wait({ text: 'You receive' }); await settle(800);
    await snap('seller_paid', { receive: ['Buyer pays', 'You receive'] });
  },
  async meet() {
    await as('bob'); await go(`/sales/${staged.meet}`);
    if (PHONE) { await wait({ role: 'button', name: 'Inspect Step' }); await click({ role: 'button', name: 'Inspect Step' }); }
    await wait({ role: 'button', name: 'Complete purchase' }); await settle(800);
    await snap('meet', { place: ['Meet in person', 'Town Hall'], window: ['Inspection window'], inspect: ['Inspect'], complete: { role: 'button', name: 'Complete purchase' } });
  },
  async trade() {
    await as('carol'); await go(`/trades/${TRADE_LIVE}`);
    await wait('[aria-label^="Trade state: "]');
    await snap('trade', { verified: { text: 'ID verified' }, youget: ['You get'] });
    if (PHONE) { await wait({ role: 'button', name: 'Inspect Step' }); await click({ role: 'button', name: 'Inspect Step' }); }
    await wait({ role: 'tab', name: 'Collateral' }); await click({ role: 'tab', name: 'Collateral' }); await settle(800);
    await snap('trade_holds', {
      holds: ['Your hold', 'Dave Ellis\u2019 hold'], onhold: ['On hold on your card'],
      window: ['Inspection window'], fraud: ['Support finds fraud by you'],
    });
    await scrollTo({ text: 'Support finds fraud by you' });
    await snap('trade_fraud', { fraud: ['Support finds fraud by you'], holds: ['Your hold', 'Dave Ellis\u2019 hold'] });
  },
  async trade_done() {
    await as('carol'); await go(`/trades/${TRADE_DONE}`);
    await wait('[aria-label^="Trade state: "]');
    if (PHONE) { await wait({ role: 'button', name: 'Complete' }); await click({ role: 'button', name: 'Complete' }); }
    await wait({ role: 'tab', name: 'Collateral' }); await click({ role: 'tab', name: 'Collateral' }); await settle(800);
    await snap('trade_done', { released: ['Your hold', 'Released'] });
  },
  async deal() {
    await as('alice'); await go('/deals');
    await wait({ role: 'button', name: 'Next' });
    await page.locator('input[type=file]').first().setInputFiles(`${ASSETS}/charizard.png`); await settle(1500);
    await page.getByRole('textbox', { name: 'Title' }).fill('Charizard PSA 9');
    await page.getByRole('textbox', { name: 'What are you selling?' }).fill('The Charizard from our chat.');
    await click({ role: 'combobox', name: 'Category' }); await click({ role: 'option', name: 'Pok\u00e9mon' });
    await click({ role: 'combobox', name: 'Condition' }); await click({ role: 'option', name: 'Graded' });
    await click({ role: 'button', name: 'Next' });
    await wait({ role: 'spinbutton', name: 'Price' });
    await page.getByRole('spinbutton', { name: 'Price' }).fill('180'); await settle(1000);
    await snap('deal_terms', { price: { role: 'spinbutton', name: 'Price' }, getlink: { role: 'button', name: 'Get link' } });
    await click({ role: 'button', name: 'Get link' });
    await wait({ role: 'button', name: 'Copy' }); await settle(1200);
    if (PHONE) await scrollTo({ role: 'button', name: 'Copy link' }, 170);
    await snap('deal_link', { link: PHONE ? ['Expires', 'Copy link'] : ['Your link is ready'], copy: { role: 'button', name: 'Copy' } });
    if (!PHONE) {
      await scrollTo({ text: 'Only people with the link can open it' });
      await snap('deal_private', { private: ['Only people with the link can open it'] });
    }
    const token = new URL(page.url()).searchParams.get('link');
    await as('bob'); await go(`/t/${token}`);
    await wait({ css: 'button', has: 'Join' }); await click({ css: 'button', has: 'Join' });
    await page.waitForURL(/\/sales\//, { timeout: 60000 }); await settle(1200);
    if (PHONE) { await wait({ role: 'button', name: 'Step 1 of' }); await click({ role: 'button', name: 'Step 1 of' }); }
    await wait({ text: 'Held by NoDitto until you accept' });
    await scrollTo({ text: 'Held by NoDitto until you accept' }, PHONE ? 380 : 300);
    await snap('deal_buyer', { protect: ['Held by NoDitto until you accept'] });
  },
  async refs() {
    await as('bob'); await go('/references');
    const input = PHONE ? 'input[placeholder="@handle, name or link"]' : 'input[aria-label="Paste a profile link, handle, or name"]';
    await wait(input);
    await page.locator(input).first().fill('Carol'); await wait({ role: 'option' }); await settle(800);
    await snap('refs_search', { option: { css: '[role=option]', has: 'Carol', nth: 0 }, input });
    await click({ css: '[role=option]', has: 'Carol', nth: 0 });
    await page.getByText('Positive').first().waitFor(); await settle(1200);
    await snap('refs_page', { refs: ['References', 'Positive'] });
  },
  async dispute() {
    await as('bob'); await go(`/sales/${staged[`${fmt}_inspect`]}`);
    if (PHONE) {
      await wait({ role: 'button', name: 'Inspect Step' }); await click({ role: 'button', name: 'Inspect Step' });
      await wait({ role: 'button', name: 'Report a problem' }); await click({ role: 'button', name: 'Report a problem' });
    } else {
      await wait({ role: 'button', name: 'Complete purchase' });
      await click({ css: 'button[aria-label="More actions"]', nth: -1 }); await click({ role: 'button', name: 'Report a problem' });
    }
    await wait('[role=dialog] textarea');
    await page.locator('[role=dialog] textarea').fill("Cert number doesn't match the slab."); await settle();
    const raise = { css: '[role=dialog] button', has: 'Raise dispute' };
    await snap('report', { raise, text: '[role=dialog] textarea' });
    await click(raise);
    await page.getByText(PHONE ? 'Disputed' : 'Dispute raised').first().waitFor({ timeout: 60000 }); await settle(1200);
    if (PHONE) await scrollTo({ text: 'Held by NoDitto until you accept' }, 380);
    await snap('disputed', { dispute: PHONE ? ['Held by NoDitto until you accept'] : ['Dispute raised'] });
  },
};

(async () => {
  browser = await chromium.launch();
  const order = Object.keys(STEPS);
  for (const k of only ? [only] : order) {
    const t0 = Date.now();
    try { await STEPS[k](); } catch (e) {
      console.error(`STEP ${k} FAILED: ${String(e.message || e).split('\n')[0]}`);
      try { await page.screenshot({ path: path.join(OUT, `_fail_${k}.png`) }); } catch {}
    }
    console.log(`  (${k} ${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
  await browser.close();
})();
