// Stage a sandbox cash sale (Bob buys from Alice) with Playwright directly.
//   node stage.cjs pay <itemId>      -> AGREEMENT with delivery terms proposed (ready to pay)
//   node stage.cjs inspect <itemId>  -> paid, shipped, delivered: INSPECTION
// Prints {"saleId": ...}. Sandbox (cardtrade_dev) accounts only.
const { chromium } = require('@playwright/test');
const AUTH = 'c:/dev/Marketplace/demo-video/noditto/auth';
const [mode, itemId] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function retry(label, fn, tries = 3) {
  for (let i = 1; ; i++) {
    try { return await fn(); } catch (e) {
      if (i >= tries) throw new Error(`${label}: ${String(e.message || e).split('\n')[0]}`);
      console.error(`${label}: retry ${i}`);
      await sleep(2000);
    }
  }
}

(async () => {
  const browser = await chromium.launch();
  const ctx = async (who) => browser.newContext({ storageState: `${AUTH}/${who}.json`, baseURL: 'http://localhost:3001', viewport: { width: 1280, height: 720 } });
  const bob = await (await ctx('bob')).newPage();
  bob.setDefaultTimeout(30000);

  await bob.goto(`/listings/${itemId}`);
  await bob.getByRole('button', { name: 'Buy now' }).filter({ visible: true }).first().click();
  const reserve = bob.getByRole('button', { name: 'Reserve item and agree terms' });
  await reserve.waitFor();
  await sleep(2500);
  await reserve.click();
  await bob.waitForURL(/\/sales\/[0-9a-f-]{36}/, { timeout: 60000 });
  const saleId = bob.url().match(/\/sales\/([0-9a-f-]{36})/)[1];

  await retry('propose', async () => {
    await bob.getByRole('button', { name: 'Set delivery details' }).filter({ visible: true }).first().click();
    await bob.getByRole('button', { name: /Ship the item/ }).filter({ visible: true }).first().click();
    const dlg = bob.getByRole('dialog', { name: /handover terms/i });
    await dlg.waitFor();
    const addr = dlg.getByLabel(/Your delivery address/i).first();
    await addr.click();
    await addr.fill('1 Martin Place Sydney');
    await dlg.getByRole('option').filter({ hasText: 'NSW' }).first().click({ timeout: 20000 });
    await sleep(600);
    await dlg.getByRole('button', { name: 'Propose terms' }).click();
    await dlg.waitFor({ state: 'detached', timeout: 25000 });
  });

  if (mode === 'inspect') {
    await retry('pay', async () => {
      await bob.reload();
      await bob.getByRole('button', { name: 'Accept terms and pay', exact: true }).filter({ visible: true }).first().click();
      const dlg = bob.getByRole('dialog');
      await dlg.getByText('Visa').first().waitFor();
      await sleep(2500);
      await dlg.getByRole('button', { name: /^Accept terms and pay / }).click();
      await bob.getByText('Payment held').first().waitFor({ timeout: 60000 });
    });
    const alice = await (await ctx('alice')).newPage();
    alice.setDefaultTimeout(30000);
    await retry('ship', async () => {
      await alice.goto(`/sales/${saleId}`);
      await alice.getByRole('button', { name: 'Add tracking' }).filter({ visible: true }).first().click();
      await alice.locator('#ship-carrier').click();
      await alice.getByRole('option', { name: 'Australia Post' }).click();
      await alice.locator('#ship-tracking').fill('36LDN' + String(Date.now()).slice(-7));
      await sleep(900);
      await alice.getByRole('button', { name: 'Record shipment' }).click();
      await alice.getByRole('dialog').waitFor({ state: 'detached', timeout: 30000 });
    });
    await retry('deliver', async () => {
      await bob.goto(`/sales/${saleId}`);
      await bob.getByRole('button', { name: 'Confirm delivery' }).filter({ visible: true }).first().click();
      await sleep(900);
      await bob.getByRole('dialog').getByRole('button', { name: 'Confirm delivery' }).click();
      await bob.getByRole('button', { name: 'Complete purchase' }).filter({ visible: true }).first().waitFor({ timeout: 60000 });
    });
  }
  console.log(JSON.stringify({ saleId, mode, itemId }));
  await browser.close();
})().catch((e) => { console.error(String(e.message || e).split('\n')[0]); process.exit(1); });
