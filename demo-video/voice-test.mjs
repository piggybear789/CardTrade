// Render the trade beat in Mark (library voices, used by id), Chris and Charlie for an
// A/B listen. Never prints the key.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = fs.readFileSync(path.join(here, '..', '.env'), 'utf8');
const key = (env.match(/^\s*ELEVENLABS_API_KEY\s*=\s*(.+)$/m)?.[1] ?? '').trim().replace(/^['"]|['"]$/g, '');
const H = { 'xi-api-key': key };
const out = path.join(here, 'voice-test');
fs.mkdirSync(out, { recursive: true });

const TEXT =
  'Now the part nobody else does: swaps. Carol and Dave agree a trade, and each puts down trade collateral, ' +
  'a temporary hold on their card for the value of the trade. No money moves. If someone hands over a fake, ' +
  'their hold can pay the other trader. When both are happy, the holds just disappear. And trades are free.';
const VOICES = {
  'mark-natural': 'UgBBYS2sOqTuMpoF3BR0', // "Mark - Natural Conversations", the widely used library voice
  'mark-fun': 'fzqS9sNPYJhLlhsfDm0l',
  'mark-dynamic': '3jR9BuQAOPMWUjWpi0ll',
  chris: 'iP95p4xoKVk53GoZ742B',
  charlie: 'IKne3meq5aSn9XLyUdCD',
};
for (const [name, id] of Object.entries(VOICES)) {
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${id}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { ...H, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({
      text: TEXT,
      model_id: 'eleven_multilingual_v2',
      voice_settings: { stability: 0.45, similarity_boost: 0.78, style: 0.05, use_speaker_boost: true, speed: 1.03 },
    }),
  });
  if (!res.ok) {
    console.log(`${name}: HTTP ${res.status} ${(await res.text()).slice(0, 160)}`);
    continue;
  }
  fs.writeFileSync(path.join(out, `trade-${name}.mp3`), Buffer.from(await res.arrayBuffer()));
  console.log(`${name}: written`);
}
