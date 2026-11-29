// Screenshot each film page in the phone layout and list its visible controls.
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');
const AUTH = 'c:/dev/Marketplace/demo-video/noditto/auth';
const staged = JSON.parse(fs.readFileSync(path.join(__dirname, 'staged.json'), 'utf8'));
const OUT = path.join(__dirname, 'phone-probe');
fs.mkdirSync(OUT, { recursive: true });
const PAGES = [
  ['catalog', 'bob', '/'],
  ['listing', 'bob', '/listings/aaaaaaa1-0000-0000-0000-000000000001'],
  ['pay', 'bob', `/sales/${staged.phone_pay}`],
  ['inspect', 'bob', `/sales/${staged.phone_inspect}`],
  ['trade', 'carol', '/trades/92364d9a-85f4-46e6-bed0-f91388995be3'],
  ['tradedone', 'carol', '/trades/87891af7-baf2-4e19-92e7-6619ec5e7c84'],
  ['deals', 'alice', '/deals'],
  ['refs', 'bob', '/references'],
];
const only = process.argv[2];
(async () => {
  const browser = await chromium.launch({ args: ['--force-device-scale-factor=1'] });
  for (const [name, who, url] of PAGES) {
    if (only && only !== name) continue;
    const ctx = await browser.newContext({ storageState: `${AUTH}/${who}.json`, baseURL: 'http://localhost:3001',
      viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForTimeout(3500);
      await page.screenshot({ path: path.join(OUT, `${name}.png`) });
      const items = await page.evaluate(() => [...document.querySelectorAll('a, button, input, textarea, [role=button], [role=tab], [role=combobox]')]
        .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < innerHeight && getComputedStyle(e).visibility !== 'hidden'; })
        .map((e) => { const r = e.getBoundingClientRect(); const t = (e.getAttribute('aria-label') || e.innerText || e.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 40);
          return `${e.tagName.toLowerCase()}${e.getAttribute('role') ? '[' + e.getAttribute('role') + ']' : ''} "${t}" @${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`; }));
      fs.writeFileSync(path.join(OUT, `${name}.txt`), items.join('\n'));
      console.log(`${name}: ${items.length} controls`);
    } catch (e) { console.log(`${name}: ${String(e.message).split('\n')[0]}`); }
    await ctx.close();
  }
  await browser.close();
})();
