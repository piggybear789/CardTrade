// New ambient bed for the v6 film (ElevenLabs music). Writes ambient<n>.mp3; existing
// files are kept. Never prints the API key. Usage: node make-ambient.mjs <seconds> [from] [to]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = fs.readFileSync(path.join(here, '..', '..', '..', '.env'), 'utf8');
const key = (env.match(/^\s*ELEVENLABS_API_KEY\s*=\s*(.+)$/m)?.[1] ?? '').trim().replace(/^['"]|['"]$/g, '');
const [secs = '150', a = '1', b = '2'] = process.argv.slice(2);
const PROMPTS = {
  3: 'Instrumental upbeat electronic track for an energetic startup launch video under a voice-over, 118 bpm. Punchy tight drums with a driving kick and crisp hi-hats, '
    + 'pulsing synth bass, bright plucky synth chords, confident and exciting like a modern tech brand reel. Tense and dark for the first 25 seconds with a ticking pulse, '
    + 'then a big energetic drop that keeps driving, with a heavier, darker section around 120 seconds and an uplifting finish. Mix sits under speech, no lead melody, no vocals, no choir.',
  4: 'Instrumental hype hip-hop and trap influenced beat for a bold product launch reel with a narrator, 95 bpm half-time feel. Hard 808 bass, snappy snares, rolling hi-hats, '
    + 'dark cinematic synth stabs and a subtle piano loop, swagger and attitude, high energy but leaves room for the voice. Builds tension at the start, hits hard around 28 seconds, '
    + 'darker and heavier around 120 seconds, triumphant ending. No vocals, no vocal chops, no choir.',
  1: 'Instrumental ambient electronic bed for a calm, premium product video with a voice-over. Warm evolving synth pads, soft felt piano motifs, '
    + 'gentle sub bass, a light brushed pulse around 90 bpm, airy and spacious, steady low energy that never competes with speech. '
    + 'Slightly tense and dark for the first 25 seconds, then it opens up warm and hopeful and stays even throughout. '
    + 'Clean modern production, no big drops, no builds, no vocals, no choir, no lead melody. A soft natural ending.',
  2: 'Instrumental downtempo ambient for a startup explainer under a narrator. Glassy plucked synth arpeggio, deep warm pad, soft kick on '
    + 'every beat at 95 bpm, subtle vinyl-free texture, minimal and confident, like a modern fintech brand film. Low and even in energy, '
    + 'with a little more lift in the second half. No vocals, no choir, no lead melody, no drops. Ends on a held chord.',
};
for (let n = Number(a); n <= Number(b); n++) {
  const f = path.join(here, `ambient${n}.mp3`);
  if (fs.existsSync(f)) { console.log(`ambient${n}: kept`); continue; }
  const res = await fetch('https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128', {
    method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' },
    body: JSON.stringify({ prompt: PROMPTS[n], music_length_ms: Number(secs) * 1000, model_id: 'music_v1', force_instrumental: true }),
  });
  if (!res.ok) { console.log(`ambient${n}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`); continue; }
  fs.writeFileSync(f, Buffer.from(await res.arrayBuffer()));
  console.log(`ambient${n}: ${(fs.statSync(f).size / 1024).toFixed(0)} KB`);
}
