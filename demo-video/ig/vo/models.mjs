// Text-to-speech models this account can use. Never prints the API key.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = fs.readFileSync(path.join(here, '..', '..', '..', '.env'), 'utf8');
const key = (env.match(/^\s*ELEVENLABS_API_KEY\s*=\s*(.+)$/m)?.[1] ?? '').trim().replace(/^['"]|['"]$/g, '');
const res = await fetch('https://api.elevenlabs.io/v1/models', { headers: { 'xi-api-key': key } });
if (!res.ok) { console.log(`HTTP ${res.status} ${(await res.text()).slice(0, 300)}`); process.exit(0); }
for (const m of await res.json()) {
  if (!m.can_do_text_to_speech) continue;
  console.log(`${m.model_id.padEnd(28)} ${String(m.name).padEnd(26)} cost x${m.model_rates?.character_cost_multiplier ?? '?'}  max ${m.max_characters_request_subscribed_user ?? '?'}  style:${m.can_use_style ? 'y' : 'n'} speed:${m.can_use_speaker_boost ? 'boost' : '-'}  ${String(m.description || '').slice(0, 110)}`);
}
