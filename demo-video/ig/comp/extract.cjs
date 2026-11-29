// Extract every shown shot's frames at the exact on-screen size (no browser resampling).
// Usage: node extract.cjs desk|phone
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const fmt = process.argv[2];
const SIZE = { desk: [1440, 810], phone: [532, 1064] }[fmt]; // = layout.screen in build.cjs
const src = path.join(__dirname, '..', 'rec', fmt, 'scenes');
const dst = path.join(__dirname, 'frames', fmt);
for (const id of fs.readdirSync(src)) {
  if (id.endsWith('_setup')) continue;
  const raw = path.join(src, id, 'raw.mp4');
  if (!fs.existsSync(raw)) continue;
  const out = path.join(dst, id);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  execFileSync('ffmpeg', ['-loglevel', 'error', '-i', raw, '-vf', `scale=${SIZE[0]}:${SIZE[1]}:flags=lanczos`, '-q:v', '2', path.join(out, '%05d.jpg')]);
  fs.copyFileSync(path.join(src, id, 'events.json'), path.join(out, 'events.json'));
  console.log(`${id}: ${fs.readdirSync(out).length - 1} frames`);
}
