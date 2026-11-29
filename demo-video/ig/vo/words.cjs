const tl = require('./timeline.json');
for (const p of tl.paragraphs) {
  const ws = tl.words.filter((w) => w.p === p.id).map((w) => `${w.w}@${w.t0.toFixed(2)}`);
  console.log(`${p.id} [${p.t0.toFixed(2)}-${p.t1.toFixed(2)}]: ${ws.join(' ')}`);
}
console.log('duration', tl.duration);
