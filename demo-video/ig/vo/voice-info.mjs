// What is this voice, and which models is it built for? Usage: node voice-info.mjs <voice_id>
// Never prints the API key.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = fs.readFileSync(path.join(here, '..', '..', '..', '.env'), 'utf8');
const key = (env.match(/^\s*ELEVENLABS_API_KEY\s*=\s*(.+)$/m)?.[1] ?? '').trim().replace(/^['"]|['"]$/g, '');
const id = process.argv[2];
const res = await fetch(`https://api.elevenlabs.io/v1/voices/${id}`, { headers: { 'xi-api-key': key } });
if (!res.ok) { console.log(`HTTP ${res.status} ${(await res.text()).slice(0, 400)}`); process.exit(0); }
const v = await res.json();
const pick = {
  name: v.name, category: v.category, labels: v.labels, description: v.description,
  high_quality_base_model_ids: v.high_quality_base_model_ids,
  verified_languages: (v.verified_languages || []).map((l) => `${l.language}/${l.accent || ''}/${l.model_id || ''}`),
  fine_tuning: v.fine_tuning && { state: v.fine_tuning.state, is_allowed: v.fine_tuning.is_allowed_to_fine_tune },
  sharing: v.sharing && { status: v.sharing.status, category: v.sharing.category, free_users_allowed: v.sharing.free_users_allowed, notice: v.sharing.notice_period },
  settings: v.settings, is_owner: v.is_owner, available_for_tiers: v.available_for_tiers,
};
console.log(JSON.stringify(pick, null, 1));
