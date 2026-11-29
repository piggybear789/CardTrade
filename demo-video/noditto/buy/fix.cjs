// No camera zoom: turn off click/typing zoom and drop every `focus` action.
const fs = require('fs');
const f = __dirname + '/scenes.json';
const j = JSON.parse(fs.readFileSync(f, 'utf8'));
j.camera = { click_zoom: 1.0, type_zoom: 1.0, max_zoom: 1.0 };
let dropped = 0;
for (const s of j.scenes) {
  if (!s.actions) continue;
  s.actions = s.actions.flatMap((a) => {
    if (!('focus' in a)) return [a];
    dropped += 1;
    return a.for ? [{ pause: a.for }] : []; // keep the hold, lose the zoom
  });
}
fs.writeFileSync(f, JSON.stringify(j, null, 1));
console.log(`camera zoom off, ${dropped} focus actions replaced by pauses`);
