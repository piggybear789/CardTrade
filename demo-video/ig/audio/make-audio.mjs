// ElevenLabs music (a composition plan timed to the edit) and sound effects for the
// Instagram films. Existing files are kept; delete one to regenerate it. Never prints the key.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = fs.readFileSync(path.join(here, '..', '..', '..', '.env'), 'utf8');
const key = (env.match(/^\s*ELEVENLABS_API_KEY\s*=\s*(.+)$/m)?.[1] ?? '').trim().replace(/^['"]|['"]$/g, '');
const H = { 'xi-api-key': key, 'content-type': 'application/json' };

const SFX = {
  impact: ['Massive cinematic impact hit, deep sub bass boom with a short metallic slam and a quick tail, trailer style', 2.0],
  stamp: ['Heavy rubber stamp slammed down hard on a wooden desk, punchy and close, no room echo', 0.8],
  thud: ['Soft thick paper card dropped onto a stack of documents, gentle muted thud, close', 0.5],
  riser: ['Tense cinematic riser, swelling filtered noise and synth building for two seconds, ends abruptly', 2.2],
  glitch: ['Short digital error glitch, low buzzy stutter, quiet and dark', 0.7],
  pop: ['Very soft modern chat message pop, subtle and muted, tiny', 0.5],
  send: ['Soft quick swoosh of a message being sent, light and airy', 0.5],
  chime: ['Warm soft positive two-note chime, gentle, modern interface', 0.8],
  swoosh: ['Clean subtle transition swoosh, smooth air movement, short, modern product video', 0.7],
};

// Sections follow the edit (vo/timeline.json): hook, reveal and buying, swaps and deals,
// break, the ban, outro.
const PLAN = {
  positive_global_styles: ['instrumental', 'modern electronic', 'clean production', 'confident', 'startup launch video', 'warm synths', 'tight drums'],
  negative_global_styles: ['vocals', 'singing', 'lyrics', 'choir', 'lo-fi hiss', 'distortion', 'cheesy'],
  sections: [
    { section_name: 'Uneasy intro', positive_local_styles: ['sparse', 'dark pulsing synth bass', 'ticking hi-hat', 'tension', 'low and quiet', 'minor key'], negative_local_styles: ['drums kit', 'melody'], duration_ms: 12600, lines: [] },
    { section_name: 'Reveal and groove', positive_local_styles: ['bright release', 'optimistic', 'steady mid-tempo groove 100 bpm', 'plucky synth', 'soft kick and clap', 'major key', 'sits under a voice-over'], negative_local_styles: ['busy', 'loud lead'], duration_ms: 34700, lines: [] },
    { section_name: 'Second groove', positive_local_styles: ['same groove', 'added warm bass line', 'gentle build', 'sits under a voice-over'], negative_local_styles: ['loud lead'], duration_ms: 19900, lines: [] },
    { section_name: 'Break', positive_local_styles: ['drums drop out', 'filtered pads', 'rising tension', 'suspense'], negative_local_styles: ['kick'], duration_ms: 5500, lines: [] },
    { section_name: 'Hard-hitting', positive_local_styles: ['heavy half-time drums', 'deep bass', 'determined', 'dark and powerful', 'minor key'], negative_local_styles: ['happy'], duration_ms: 11000, lines: [] },
    { section_name: 'Uplifting outro', positive_local_styles: ['big uplifting resolve', 'full and warm', 'major key', 'triumphant but tasteful', 'clean ending'], negative_local_styles: ['abrupt'], duration_ms: 11300, lines: [] },
  ],
};

async function save(file, res) {
  if (!res.ok) { console.log(`${file}: HTTP ${res.status} ${(await res.text()).slice(0, 400)}`); return; }
  fs.writeFileSync(path.join(here, file), Buffer.from(await res.arrayBuffer()));
  console.log(`${file}: ${(fs.statSync(path.join(here, file)).size / 1024).toFixed(0)} KB`);
}
const exists = (f) => fs.existsSync(path.join(here, f));

for (const [name, [text, sec]] of Object.entries(SFX)) {
  if (exists(`${name}.mp3`)) continue;
  await save(`${name}.mp3`, await fetch('https://api.elevenlabs.io/v1/sound-generation', { method: 'POST', headers: H, body: JSON.stringify({ text, duration_seconds: sec, prompt_influence: 0.6 }) }));
}
for (const v of [1, 2]) {
  const f = `music${v}.mp3`;
  if (exists(f)) continue;
  await save(f, await fetch('https://api.elevenlabs.io/v1/music?output_format=mp3_44100_192', { method: 'POST', headers: H, body: JSON.stringify({ composition_plan: PLAN, model_id: 'music_v1' }) }));
}

const PROMPT =
  'Instrumental music for a 97 second startup launch video, modern clean electronic production, 118 bpm. ' +
  'Structure: 0 to 13 seconds: quiet, tense and uneasy, just a dark pulsing synth bass and a ticking hi-hat. ' +
  'At 13 seconds a confident, optimistic groove kicks in with warm plucky synths, soft kick and clap, sitting under a voice-over. ' +
  'It keeps building gently until 67 seconds. From 67 to 72 seconds the drums drop out for a short tense breakdown with filtered pads and a riser. ' +
  'At 72.5 seconds a hard-hitting, determined, darker section with heavy half-time drums and deep bass. ' +
  'At 84 seconds a big uplifting final chorus that resolves, ending on one clean final chord at 95 seconds with a short natural ring out. ' +
  'No fade out. No vocals, no choir, no lyrics.';
for (const v of [3, 4]) {
  const f = `music${v}.mp3`;
  if (exists(f)) continue;
  await save(f, await fetch('https://api.elevenlabs.io/v1/music?output_format=mp3_44100_192', { method: 'POST', headers: H, body: JSON.stringify({ prompt: PROMPT, music_length_ms: 97000, model_id: 'music_v1', force_instrumental: true }) }));
}