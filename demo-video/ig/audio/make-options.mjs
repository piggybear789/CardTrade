import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const env = fs.readFileSync(path.join(here, '..', '..', '..', '.env'), 'utf8');
const key = (env.match(/^\s*ELEVENLABS_API_KEY\s*=\s*(.+)$/m)?.[1] ?? '').trim().replace(/^['"]|['"]$/g, '');
const P = {
  opt_a_cinematic: 'Instrumental cinematic hybrid trailer score for a bold product launch film with narration. Tense driving string ostinato and a pulsing low piano note, deep taiko-style percussion and modern synth bass, epic and serious, high stakes. Builds steadily, a big hit around 28 seconds, stays driving and heroic, a darker heavier section around 120 seconds, triumphant final chord. No vocals, no choir.',
  opt_b_indie: 'Instrumental feel-good indie electronic track for a confident startup launch video, 112 bpm. Bright clean electric guitar riff, punchy live-feel drums with claps, warm bass, playful and optimistic like an Apple or Stripe product ad. Starts sparse and moody, kicks in fully around 28 seconds, steady energy throughout, ends on a clean final hit. No vocals.',
  opt_c_phonk: 'Instrumental modern hype beat for an Instagram reel aimed at young collectors, 140 bpm half-time, hard 808 slides, crisp trap drums, dark synth bells, aggressive and catchy with swagger. Tense intro, the beat drops hard around 28 seconds, stays high energy, ends abruptly on a final hit. No vocals, no vocal chops.',
};
for (const [n, prompt] of Object.entries(P)) {
  const f = path.join(here, `${n}.mp3`);
  if (fs.existsSync(f)) { console.log(n, 'kept'); continue; }
  const r = await fetch('https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128', { method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify({ prompt, music_length_ms: 150000, model_id: 'music_v1', force_instrumental: true }) });
  if (!r.ok) { console.log(n, r.status, (await r.text()).slice(0, 200)); continue; }
  fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); console.log(n, 'ok');
}
