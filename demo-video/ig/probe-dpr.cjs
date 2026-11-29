const pw = require('@playwright/test');
const { chromium } = pw;
(async () => {
  console.log('playwright', require('@playwright/test/package.json').version);
  const variants = [
    ['default', {}],
    ['force-dsf arg', { args: ['--force-device-scale-factor=2'] }],
    ['headless new', { args: ['--headless=new'] }],
  ];
  for (const [name, opts] of variants) {
    try {
      const browser = await chromium.launch({ headless: true, ...opts });
      const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      await page.setContent('<div style="font:40px sans-serif">dpr</div>');
      const cdp = await ctx.newCDPSession(page);
      const b = Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64');
      const s = await page.screenshot();
      console.log(`${name}: dpr ${await page.evaluate(() => devicePixelRatio)}, cdp ${b.readUInt32BE(16)}x${b.readUInt32BE(20)}, pw ${s.readUInt32BE(16)}x${s.readUInt32BE(20)}`);
      await browser.close();
    } catch (e) {
      console.log(`${name}: ${String(e).split('\n')[0]}`);
    }
  }
})();
