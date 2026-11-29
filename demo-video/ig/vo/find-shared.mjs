// Find a Voice Library voice by id (and, with --add, add it to My Voices so the API can use it).
// Usage: node find-shared.mjs <voice_id> [--add]. Never prints the API key.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = fs.readFileSync(path.join(here, '..', '..', '..', '.env'), 'utf8');
const key = (env.match(/^\s*ELEVENLABS_API_KEY\s*=\s*(.+)$/m)?.[1] ?? '').trim().replace(/^['"]|['"]$/g, '');
const H = { 'xi-api-key': key };
const [id, flag] = process.argv.slice(2);
const res = await fetch(`https://api.elevenlabs.io/v1/shared-voices?page_size=20&search=${encodeURIComponent(id)}`, { headers: H });
if (!res.ok) { console.log(`search HTTP ${res.status} ${(await res.text()).slice(0, 300)}`); process.exit(0); }
const d = await res.json();
const hit = (d.voices || []).find((v) => v.voice_id === id);
console.log(`search returned ${(d.voices || []).length} voices; exact match: ${hit ? 'yes' : 'no'}`);
if (!hit) process.exit(0);
const show = (({ name, voice_id, public_owner_id, category, gender, age, accent, language, locale, descriptive, use_case, description, free_users_allowed, live_moderation_enabled, notice_period, verified_languages, cloned_by_count, usage_character_count_1y }) =>
  ({ name, voice_id, public_owner_id, category, gender, age, accent, language, locale, descriptive, use_case, description, free_users_allowed, live_moderation_enabled, notice_period, cloned_by_count, usage_character_count_1y,
     verified_languages: (verified_languages || []).map((l) => `${l.language}/${l.accent || ''}/${l.model_id || ''}`) }))(hit);
console.log(JSON.stringify(show, null, 1));
if (flag === '--add') {
  const r = await fetch(`https://api.elevenlabs.io/v1/voices/add/${hit.public_owner_id}/${id}`, {
    method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ new_name: `${hit.name} (NoDitto film)` }),
  });
  console.log(`add: HTTP ${r.status} ${(await r.text()).slice(0, 300)}`);
}
