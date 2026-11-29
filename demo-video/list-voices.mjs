// List the ElevenLabs voices on this account (male ones first). Never prints the key.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = fs.readFileSync(path.join(here, '..', '.env'), 'utf8');
const key = (env.match(/^\s*ELEVENLABS_API_KEY\s*=\s*(.+)$/m)?.[1] ?? '').trim().replace(/^['"]|['"]$/g, '');
const res = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': key } });
if (!res.ok) throw new Error(`HTTP ${res.status}`);
const { voices } = await res.json();
const rows = voices
  .map((v) => ({ id: v.voice_id, name: v.name, ...v.labels, preview: v.preview_url }))
  .sort((a, b) => String(a.gender).localeCompare(String(b.gender)));
for (const r of rows) {
  console.log([r.name, r.gender, r.accent, r.age, r.descriptive ?? r.description, r.use_case, r.id].join(' | '));
}
