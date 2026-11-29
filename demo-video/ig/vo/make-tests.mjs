// Test takes of one excerpt in Mike's voice, across models and settings.
// Writes vo/tests/<name>.mp3. Existing files are kept. Never prints the API key.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = fs.readFileSync(path.join(here, '..', '..', '..', '.env'), 'utf8');
const key = (env.match(/^\s*ELEVENLABS_API_KEY\s*=\s*(.+)$/m)?.[1] ?? '').trim().replace(/^['"]|['"]$/g, '');
const VOICE = 'zfc8CJQpe8Kqyl0vvCzo'; // Mike - 2D & 3D POV/Storytime (Voice Library)
const TEXT = [
  "The best cards are now worth more per gram than gold. And that's made this the era of thieves.",
  'A small Instagram profile that claims to have tons of vouches. Random family photos.',
  'Then they disappear.',
  '',
  "That's why we built NoDitto. A marketplace just for cards, where your money is protected from the moment you pay.",
  '',
  'Something new we offer is a way to trade cards safely. In a trade, both sides have to be ID-verified. Before you meet, you both put a hold on your card, like a hotel does at check-in.',
  'The hold stays on through an inspection period after the handover. If they rob you or hand you a fake, and we can prove it, their hold can cover you.',
].join('\n');
const TAKES = {
  'A_v4': { model_id: 'eleven_v4' },
  'B_v4_loose': { model_id: 'eleven_v4', voice_settings: { stability: 0.35, similarity_boost: 0.8 } },
  'C_mlv2': { model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.42, similarity_boost: 0.8, style: 0.25, use_speaker_boost: true } },
  'D_mlv2_steady': { model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.58, similarity_boost: 0.8, style: 0.1, use_speaker_boost: true } },
};
const out = path.join(here, 'tests');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'excerpt.txt'), TEXT);
for (const [name, body] of Object.entries(TAKES)) {
  const f = path.join(out, `${name}.mp3`);
  if (fs.existsSync(f)) { console.log(`${name}: kept`); continue; }
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_128`, {
    method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' },
    body: JSON.stringify({ text: TEXT, seed: 7, ...body }),
  });
  if (!res.ok) { console.log(`${name}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`); continue; }
  fs.writeFileSync(f, Buffer.from(await res.arrayBuffer()));
  console.log(`${name}: ${(fs.statSync(f).size / 1024).toFixed(0)} KB`);
}
console.log(`${TEXT.length} chars per take`);

