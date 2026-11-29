// Phone layout, interactive states: details sheet, collateral tab, buy sheet, pay sheet,
// guest catalog, and the deal composer's terms step.
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');
const AUTH = 'c:/dev/Marketplace/demo-video/noditto/auth';
const OUT = path.join(__dirname, 'phone-probe');
const staged = JSON.parse(fs.readFileSync(path.join(__dirname, 'staged.json'), 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ args: ['--force-device-scale-factor=1'] });
  const open = async (who) => {
    const ctx = await browser.newContext({ ...(who ? { storageState: `${AUTH}/${who}.json` } : {}), baseURL: 'http://localhost:3001',
      viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });
    const p = await ctx.newPage(); p.setDefaultTimeout(20000); return p;
  };
  const shot = (p, n) => p.screenshot({ path: path.join(OUT, `${n}.png`) });
  const list = async (p, n) => fs.writeFileSync(path.join(OUT, `${n}.txt`), (await p.evaluate(() => [...document.querySelectorAll('[role=dialog] button, [role=dialog] [role=tab], [role=dialog] a')]
    .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4; })
    .map((e) => { const r = e.getBoundingClientRect(); return `${e.tagName.toLowerCase()}${e.getAttribute('role') ? '[' + e.getAttribute('role') + ']' : ''} "${(e.getAttribute('aria-label') || e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40)}" @${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`; }))).join('\n'));
  const step = async (name, fn) => { try { await fn(); console.log(`${name}: ok`); } catch (e) { console.log(`${name}: ${String(e.message).split('\n')[0]}`); } };

  await step('guest', async () => { const p = await open(null); await p.goto('/'); await sleep(3500); await shot(p, 'guest'); });
  await step('tradesheet', async () => {
    const p = await open('carol'); await p.goto('/trades/92364d9a-85f4-46e6-bed0-f91388995be3'); await sleep(3000);
    await p.getByRole('button', { name: /^Inspect Step/ }).click(); await sleep(1500); await shot(p, 'tradesheet'); await list(p, 'tradesheet');
    await p.getByRole('tab', { name: /Collateral/ }).click(); await sleep(1200); await shot(p, 'tradecollateral');
    await p.mouse.wheel(0, 500); await sleep(800); await shot(p, 'tradecollateral2');
  });
  await step('buysheet', async () => {
    const p = await open('bob'); await p.goto('/listings/aaaaaaa1-0000-0000-0000-000000000001'); await sleep(3000);
    await p.getByRole('button', { name: 'Buy', exact: true }).click(); await sleep(2500); await shot(p, 'buysheet'); await list(p, 'buysheet');
  });
  await step('paysheet', async () => {
    const p = await open('bob'); await p.goto(`/sales/${staged.phone_pay}`); await sleep(3000);
    await p.getByRole('button', { name: 'Accept terms and pay', exact: true }).click(); await sleep(3000); await shot(p, 'paysheet'); await list(p, 'paysheet');
  });
  await step('salesheet', async () => {
    const p = await open('bob'); await p.goto(`/sales/${staged.phone_inspect}`); await sleep(3000);
    await p.getByRole('button', { name: /^Inspect Step/ }).click(); await sleep(1500); await shot(p, 'salesheet'); await list(p, 'salesheet');
  });
  await step('moreactions', async () => {
    const p = await open('bob'); await p.goto(`/sales/${staged.phone_inspect}`); await sleep(3000);
    await p.getByRole('button', { name: 'More actions' }).filter({ visible: true }).last().click(); await sleep(1200); await shot(p, 'moreactions'); await list(p, 'moreactions');
  });
  await browser.close();
})();
