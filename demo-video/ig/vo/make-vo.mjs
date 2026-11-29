// Generate full-script voice takes with word timing (ElevenLabs /with-timestamps).
// Usage: node make-vo.mjs <firstTake> <lastTake>   (existing takes are kept)
// Never prints the API key.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = fs.readFileSync(path.join(here, '..', '..', '..', '.env'), 'utf8');
const key = (env.match(/^\s*ELEVENLABS_API_KEY\s*=\s*(.+)$/m)?.[1] ?? '').trim().replace(/^['"]|['"]$/g, '');
const script = JSON.parse(fs.readFileSync(path.join(here, '..', 'script.json'), 'utf8'));
const text = script.paragraphs.map((p) => p.text).join('\n\n');
const [a = 1, b = 3] = process.argv.slice(2).map(Number);

for (let n = a; n <= b; n++) {
  const mp3 = path.join(here, `take${n}.mp3`);
  const js = path.join(here, `take${n}.json`);
  if (fs.existsSync(mp3) && fs.existsSync(js)) { console.log(`take${n}: kept`); continue; }
  const body = {
    text,
    model_id: script.voice.model,
    voice_settings: script.voice.settings,
    seed: 1000 + n,
  };
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${script.voice.voice_id}/with-timestamps?output_format=mp3_44100_128`,
    { method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify(body) },
  );
  if (!res.ok) { console.log(`take${n}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`); continue; }
  const d = await res.json();
  fs.writeFileSync(mp3, Buffer.from(d.audio_base64, 'base64'));
  fs.writeFileSync(js, JSON.stringify({ text, seed: body.seed, alignment: d.alignment, normalized_alignment: d.normalized_alignment }));
  console.log(`take${n}: ${(fs.statSync(mp3).size / 1024).toFixed(0)} KB, ${text.length} chars`);
}
