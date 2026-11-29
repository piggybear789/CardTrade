// Tiny test call: can the API speak with this voice and model? Writes vo/try_<model>.mp3.
// Usage: node try-voice.mjs <voice_id> <model> "<text>". Never prints the API key.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = fs.readFileSync(path.join(here, '..', '..', '..', '.env'), 'utf8');
const key = (env.match(/^\s*ELEVENLABS_API_KEY\s*=\s*(.+)$/m)?.[1] ?? '').trim().replace(/^['"]|['"]$/g, '');
const [id, model, text] = process.argv.slice(2);
const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${id}?output_format=mp3_44100_128`, {
  method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' },
  body: JSON.stringify({ text, model_id: model }),
});
if (!res.ok) { console.log(`${model}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`); process.exit(0); }
const f = path.join(here, `try_${model}.mp3`);
fs.writeFileSync(f, Buffer.from(await res.arrayBuffer()));
console.log(`${model}: ok, ${(fs.statSync(f).size / 1024).toFixed(0)} KB`);
