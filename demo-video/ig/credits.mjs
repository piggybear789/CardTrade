// Print ElevenLabs credit use for this period. Never prints the key.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const env = fs.readFileSync(path.join(here, '..', '..', '.env'), 'utf8');
const key = (env.match(/^\s*ELEVENLABS_API_KEY\s*=\s*(.+)$/m)?.[1] ?? '').trim().replace(/^['"]|['"]$/g, '');
const r = await fetch('https://api.elevenlabs.io/v1/user/subscription', { headers: { 'xi-api-key': key } });
const s = await r.json();
console.log(`tier ${s.tier}: ${s.character_count} of ${s.character_limit} credits used; resets ${new Date(s.next_character_count_reset_unix * 1000).toISOString().slice(0, 10)}`);
