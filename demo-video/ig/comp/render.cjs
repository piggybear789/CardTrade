// Render the film frame by frame in Chromium.
//   node render.cjs desk|phone stills 1.2,5,12.8      -> stills/<fmt>_<t>.png and stills/<fmt>_sheet.png
//   node render.cjs desk|phone video [from] [to] [out] -> out/<fmt>_video.mp4 (no audio)
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { pathToFileURL } = require('url');
const { chromium } = require('@playwright/test');

const [fmt, mode, a1, a2, a3] = process.argv.slice(2);
const tl = JSON.parse(fs.readFileSync(path.join(__dirname, `${fmt}.timeline.json`), 'utf8'));
const { W, H } = tl.layout;

(async () => {
  const browser = await chromium.launch({ args: ['--force-device-scale-factor=1', '--allow-file-access-from-files', '--disable-web-security', '--force-color-profile=srgb', '--hide-scrollbars'] });
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => console.error('pageerror', String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') console.error('console', m.text().slice(0, 300)); });
  await page.goto(pathToFileURL(path.join(__dirname, 'comp.html')).toString());
  await page.evaluate((t) => window.init(t), tl);
  const render = async (t) => { await page.evaluate((x) => window.renderAt(x), t); };

  if (mode === 'stills') {
    const dir = path.join(__dirname, 'stills');
    fs.mkdirSync(dir, { recursive: true });
    const ts = a1.split(',').map(Number);
    const files = [];
    for (const t of ts) {
      await render(t);
      const f = path.join(dir, `${fmt}_${t.toFixed(2)}.png`);
      await page.screenshot({ path: f });
      files.push([f, t]);
    }
    // contact sheet
    const cols = fmt === 'desk' ? 3 : 5;
    const tw = fmt === 'desk' ? 640 : 324, th = Math.round(tw * H / W);
    const rows = Math.ceil(files.length / cols);
    const html = `<body style="margin:0;background:#222;width:${cols * tw}px">${files.map(([f, t]) =>
      `<div style="position:relative;display:inline-block;width:${tw}px;height:${th}px;vertical-align:top"><img src="${pathToFileURL(f)}" style="width:${tw}px;height:${th}px"><span style="position:absolute;left:4px;top:2px;color:#f43f5e;font:bold 15px sans-serif;background:#000a;padding:1px 4px">${t.toFixed(2)}</span></div>`).join('')}</body>`;
    const sheet = await browser.newPage({ viewport: { width: cols * tw, height: rows * th } });
    const sheetDir = path.join(dir, 'sheets');
    fs.mkdirSync(sheetDir, { recursive: true });
    const sheetHtml = path.join(sheetDir, `${fmt}_sheet.html`);
    fs.writeFileSync(sheetHtml, html);
    await sheet.goto(pathToFileURL(sheetHtml).toString());
    await sheet.waitForTimeout(500);
    // a unique name per run: image reads are cached by path
    const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(8, 14);
    const sheetPng = path.join(sheetDir, `${fmt}_${stamp}.png`);
    await sheet.screenshot({ path: sheetPng });
    console.log(`stills: ${files.length}, sheet ${sheetPng}`);
  } else {
    const from = a1 ? Number(a1) : 0;
    const to = a2 ? Number(a2) : tl.duration;
    const outDir = path.join(__dirname, 'out');
    fs.mkdirSync(outDir, { recursive: true });
    const out = a3 || path.join(outDir, `${fmt}_video.mp4`);
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(tl.fps), '-c:v', 'mjpeg', '-i', '-',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', '-r', String(tl.fps), '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise((r) => ff.on('close', r));
    const n0 = Math.round(from * tl.fps), n1 = Math.round(to * tl.fps);
    const t0 = Date.now();
    for (let n = n0; n < n1; n++) {
      await render(n / tl.fps);
      const buf = await page.screenshot({ type: 'jpeg', quality: 95 });
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
      if ((n - n0) % 300 === 0) console.log(`${fmt} frame ${n}/${n1} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
    }
    ff.stdin.end();
    await done;
    console.log(`wrote ${out} in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
