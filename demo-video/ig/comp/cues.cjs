// Every animation and sound cue in the motion-graphic beats, anchored to the voice-over.
// Shared by the compositor (timeline.json) and the audio mix.
const { A } = require('../shots.cjs');

function cues() {
  const c = {
    hook: {
      header: 0.2,
      img: -1, // the slab is already in the DM on the first frame
      price: A('hook', 'exact', 0),
      ff: A('hook', 'Friends', -0.05),
      vouch: A('hook', 'tons', -0.05),
      sent: A('hook', 'send', 0),
      block: A('hook', 'block', -0.05),
      slam: A('hook', 'you.', 0.22),
    },
    logo: { icon: A('reveal', 'We', -0.2), word: A('reveal', 'NoDitto', -0.1) },
    dm2: { ask: A('deal', 'Already', 0.05), reply: A('deal', 'Instagram?', 0.1) },
    flow: { s1: A('dispute', 'goes', -0.1), s2: A('dispute', 'first,', 0.15), s3: A('dispute', 'money', -0.15) },
    ban: {
      card: A('ban', 'And', -0.05),
      // stamps LAND on their word (the drop starts 0.15 s earlier)
      stamp: A('ban', 'Banned.', 0),
      forgood: A('ban', 'For', 0),
      pack: A('ban', 'We', -0.15),
      // the pack's title is typed while "a police evidence pack" is said
      ptype0: A('ban', 'police', -0.06), ptype1: A('ban', 'pack', 0.18),
      // the rows land on the words that name them: "their ID", then "everything that happened" as a quick cascade
      i1: A('ban', 'ID', -0.05), i2: A('ban', 'everything', -0.02), i3: A('ban', 'everything', 0.25), i4: A('ban', 'everything', 0.52),
      police: A('ban', 'happened,', 0.45),
      // "and they can't just open a new account" (the 3rd "and"; A() matches case-insensitively)
      newacct: A('ban', 'they', -0.3),
      verify: A('ban', 'account', -0.1),
      blocked: A('ban', 'selling', -0.05),
    },
    close: { logo: A('close', 'NoDitto.', -0.05), tag: A('close', 'Buy,', -0.05), url: A('close', 'NoDitto', -0.05, 2) },
  };
  const s = [];
  const add = (name, t, gain) => s.push({ name, t: +t.toFixed(3), gain });
  for (const k of ['price', 'ff', 'vouch']) add('pop', c.hook[k], 0.32);
  add('send', c.hook.sent, 0.4);
  add('glitch', c.hook.block, 0.42);
  add('impact', c.hook.slam - 0.02, 0.55);
  add('swoosh', c.logo.icon - 0.1, 0.32);
  // swaps: one lock tone as both holds are named (the recorder's own lock cues for tr2 did not fire)
  add('lock', A('trade', 'both', -0.1), 0.42);
  add('pop', c.dm2.ask, 0.3);
  add('send', c.dm2.reply, 0.36);
  add('chime', c.flow.s3, 0.32);
  add('riser', c.ban.stamp - 2.2, 0.38);
  add('impact', c.ban.stamp, 0.9);
  add('stamp', c.ban.stamp, 0.75);
  add('stamp', c.ban.forgood, 0.45);
  for (const k of ['i1', 'i2', 'i3', 'i4']) add('thud', c.ban[k], 0.3);
  add('stamp', c.ban.police, 0.55);
  add('glitch', c.ban.blocked, 0.5);
  add('swoosh', c.close.logo - 0.15, 0.32);
  add('chime', c.close.url, 0.3);
  c.sfx = s;
  return c;
}
module.exports = { cues };
