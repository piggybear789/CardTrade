// Sign sandbox members in on the dev server and save their sessions for the
// demo-video recorder. Reads E2E_SEED_PASSWORD from .env.local; never prints it.
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');

const env = fs.readFileSync(path.join(__dirname, '..', '..', '.env.local'), 'utf8');
const m = env.match(/^E2E_SEED_PASSWORD=(.*)$/m);
if (!m) throw new Error('E2E_SEED_PASSWORD missing from .env.local');
const password = m[1].trim().replace(/^['"]|['"]$/g, '');
const who = process.argv.slice(2);

(async () => {
  const browser = await chromium.launch();
  for (const name of who) {
    const ctx = await browser.newContext({ baseURL: 'http://localhost:3001' });
    const page = await ctx.newPage();
    await page.goto('/sign-in');
    await page.getByLabel(/email/i).fill(`${name}@example.com`);
    await page.getByLabel(/password/i).first().fill(password);
    await page.getByRole('button', { name: /^sign in$/i }).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/sign-in'), { timeout: 30000 });
    fs.mkdirSync(path.join(__dirname, 'auth'), { recursive: true });
    await ctx.storageState({ path: path.join(__dirname, 'auth', `${name}.json`) });
    console.log(`${name}: signed in, landed on ${new URL(page.url()).pathname}`);
    await ctx.close();
  }
  await browser.close();
})();
