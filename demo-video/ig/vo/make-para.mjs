// Re-record one paragraph of script.json as its own take, with the neighbouring paragraphs
// as context so the delivery fits the rest of take1. Writes <name>.mp3, <name>.json and
// <name>.words.json ("p" = the paragraph's index), ready for CHOICE in assemble.py.
// Usage: ELEVENLABS_API_KEY=... node make-para.mjs <pid> <name> <seed>
// Never prints the API key.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const key = (process.env.ELEVENLABS_API_KEY ?? '').trim();
if (!key) { console.log('ELEVENLABS_API_KEY not set'); process.exit(1); }
const [pid, name, seed = '3001'] = process.argv.slice(2);
const script = JSON.parse(fs.readFileSync(path.join(here, '..', 'script.json'), 'utf8'));
const i = script.paragraphs.findIndex((p) => p.id === pid);
if (i < 0) { console.log(`no paragraph ${pid}`); process.exit(1); }
const text = script.paragraphs[i].text;
const body = {
  text,
  model_id: script.voice.model,
  voice_settings: script.voice.settings,
  seed: Number(seed),
  previous_text: script.paragraphs[i - 1]?.text,
  next_text: script.paragraphs[i + 1]?.text,
};
const res = await fetch(
  `https://api.elevenlabs.io/v1/text-to-speech/${script.voice.voice_id}/with-timestamps?output_format=mp3_44100_128`,
  { method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify(body) },
);
if (!res.ok) { console.log(`${name}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`); process.exit(1); }
const d = await res.json();
fs.writeFileSync(path.join(here, `${name}.mp3`), Buffer.from(d.audio_base64, 'base64'));
fs.writeFileSync(path.join(here, `${name}.json`), JSON.stringify({ text, seed: body.seed, alignment: d.alignment }));
// words from the character alignment (same rule as analyze.py)
const al = d.alignment;
const words = [];
let cur = '', t0 = 0, t1 = 0;
al.characters.forEach((c, k) => {
  if (/\s/.test(c)) { if (cur) words.push({ w: cur, t0: +t0.toFixed(3), t1: +t1.toFixed(3), p: i }); cur = ''; return; }
  if (!cur) t0 = al.character_start_times_seconds[k];
  cur += c; t1 = al.character_end_times_seconds[k];
});
if (cur) words.push({ w: cur, t0: +t0.toFixed(3), t1: +t1.toFixed(3), p: i });
fs.writeFileSync(path.join(here, `${name}.words.json`), JSON.stringify(words));
console.log(`${name}: seed ${seed}, ${words.length} words, ${(words.at(-1).t1 - words[0].t0).toFixed(2)} s spoken`);
