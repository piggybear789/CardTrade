// Generate the films' sound kit with ElevenLabs, once, into demo-video/sounds/.
// Existing files are kept (delete one to regenerate it). Reads ELEVENLABS_API_KEY from
// the project's .env and never prints it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = fs.readFileSync(path.join(here, '..', '.env'), 'utf8');
const key = (env.match(/^\s*ELEVENLABS_API_KEY\s*=\s*(.+)$/m)?.[1] ?? '').trim().replace(/^['"]|['"]$/g, '');
if (!key) throw new Error('ELEVENLABS_API_KEY missing from .env');
const out = path.join(here, 'sounds');
fs.mkdirSync(out, { recursive: true });

const SFX = {
  click: { text: 'A single soft, crisp mouse click on a quiet trackpad, close-miked, no room echo', duration_seconds: 0.5 },
  key: { text: 'A single soft laptop keyboard keystroke, muted and short, close-miked', duration_seconds: 0.5 },
  lock: { text: 'A low, warm, satisfying digital lock-in tone, like a secure vault confirming, short and clean, subtle', duration_seconds: 1.2 },
  whoosh: { text: 'A quiet, airy transition whoosh, short and smooth, modern product video', duration_seconds: 0.8 },
};
const MUSIC = {
  prompt:
    'Modern, confident instrumental for a startup launch video. Clean electronic production, warm synth pads, ' +
    'tight muted drums at 100 BPM, a simple melodic hook. Starts low and tense for the first ten seconds, settles ' +
    'into a steady, optimistic groove that sits under a voice-over, and lifts with a fuller chorus for the final ' +
    'fifteen seconds. No vocals.',
  music_length_ms: 100_000,
};

async function call(url, body, file) {
  const dest = path.join(out, file);
  if (fs.existsSync(dest)) return console.log(`${file}: kept`);
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
  console.log(`${file}: ${(fs.statSync(dest).size / 1024).toFixed(0)} KB`);
}

const sub = await fetch('https://api.elevenlabs.io/v1/user/subscription', { headers: { 'xi-api-key': key } });
if (sub.ok) {
  const s = await sub.json();
  console.log(`plan ${s.tier}: ${s.character_count} of ${s.character_limit} characters used this period`);
} else console.log(`subscription read: HTTP ${sub.status}`);

for (const [name, body] of Object.entries(SFX)) {
  await call('https://api.elevenlabs.io/v1/sound-generation', { ...body, prompt_influence: 0.6 }, `${name}.mp3`);
}
await call('https://api.elevenlabs.io/v1/music', MUSIC, 'music.mp3');
