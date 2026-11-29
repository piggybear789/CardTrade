// The edit, as data. Every time is anchored to a word of the voice-over
// (src/data/timeline.json, copied from vo/), so a re-timed voice moves the picture with it.
// UI beats show still captures (capture/<fmt>/*.png, copied to public/stills/<fmt>/).
import timeline from './data/timeline.json';

export type Fmt = 'desk' | 'phone';
export type Word = { p: string; w: string; t0: number; t1: number };
export const TL = timeline as { duration: number; words: Word[] };
export const FPS = 30;
// End on the close's ring-out: 2.4 s after the last word.
export const DURATION = TL.duration;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9'-]/g, '');
/** Time of the nth occurrence of `word` in paragraph `pid`, plus `off`. */
export function A(pid: string, word: string, off = 0, nth = 1): number {
  const exact = TL.words.filter((w) => w.p === pid && w.w.toLowerCase() === word.toLowerCase());
  const ws = exact.length >= nth ? exact : TL.words.filter((w) => w.p === pid && norm(w.w) === norm(word));
  if (ws.length < nth) throw new Error(`anchor ${pid}:${word}#${nth} not found`);
  return +(ws[nth - 1].t0 + off).toFixed(3);
}

// ------------------------------------------------------------------ UI beats
export type Ring = { box: string; at: number; label: string; until?: number; place?: 'above' | 'below' };
export type Beat = {
  img: string;          // capture name
  at: number;           // when it is on screen (crossfade starts here)
  tap?: { box: string; at: number }; // cursor / finger taps this box, then the next beat follows
  rings?: Ring[];
};
export type UiShot = { kind: 'ui'; id: string; from: number; to: number; chapter: string; strip?: string; beats: Beat[]; url: string };
export type MgShot = { kind: 'mg'; id: string; mg: string; from: number; to: number; chapter?: string };
export type Shot = UiShot | MgShot;

export function shots(fmt: Fmt): Shot[] {
  const P = fmt === 'phone';
  const list: Shot[] = [
    { kind: 'mg', id: 'hook', mg: 'hook', from: 0, to: A('reveal', "That's", -0.5) },
    { kind: 'mg', id: 'logo', mg: 'logo', from: A('reveal', "That's", -0.5), to: A('reveal', 'A', -0.25) },
    {
      kind: 'ui', id: 'reveal', from: A('reveal', 'A', -0.25), to: A('sell', 'Before', -0.3), chapter: 'The marketplace', strip: 'Anyone browsing', url: 'noditto.app',
      beats: [{ img: 'catalog', at: A('reveal', 'A', -0.25), rings: [{ box: 'held', at: A('reveal', 'protected', -0.15), label: 'Payment held until you accept the card' }] }],
    },
    { kind: 'mg', id: 'idcheck', mg: 'idcheck', from: A('sell', 'Before', -0.3), to: A('buy', 'When', -0.3), chapter: 'Selling' },
    {
      kind: 'ui', id: 'buy', from: A('buy', 'When', -0.3), to: A('meet', 'Meeting', -0.35), chapter: 'Buying', url: 'noditto.app/sales',
      beats: [
        { img: 'listing', at: A('buy', 'When', -0.3), tap: { box: 'buy', at: A('buy', 'buys,', 0.15) } },
        { img: 'paid', at: A('buy', 'the', -0.05), rings: [{ box: 'held', at: A('buy', 'held', -0.1), label: 'Held by NoDitto, not the seller' }] },
        { img: 'shipped', at: A('buy', 'The', -0.2, 2), rings: [{ box: 'shipped', at: A('buy', 'tracking.', -0.2), label: 'Tracked, so you both see it' }] },
        { img: 'inspect', at: A('buy', 'You', -0.25), rings: [{ box: 'inspect', at: A('buy', 'week', -0.1), label: '7 days to check it' }] },
        { img: 'seller_paid', at: A('buy', 'they', -0.2), rings: [{ box: 'receive', at: A('buy', 'paid', -0.1), label: 'Paid once you accept, or the 7 days run out' }] },
      ],
    },
    {
      kind: 'ui', id: 'meet', from: A('meet', 'Meeting', -0.35), to: A('trade', 'Something', -0.35), chapter: 'Meeting up', strip: 'Buyer', url: 'noditto.app/sales',
      beats: [{ img: 'meet', at: A('meet', 'Meeting', -0.35), rings: [
        { box: 'place', at: A('meet', 'instead?', -0.1), until: A('meet', 'and', -0.3), label: 'Meet in person, paid through NoDitto' },
        { box: P ? 'inspect' : 'window', at: A('meet', 'day', -0.25), label: '24 hours to check it' },
      ] }],
    },
    {
      kind: 'ui', id: 'trade', from: A('trade', 'Something', -0.35), to: A('deal', 'Already', -0.35), chapter: 'Trades', strip: 'Both traders', url: 'noditto.app/trades',
      beats: [
        { img: 'trade', at: A('trade', 'Something', -0.35), rings: [{ box: 'verified', at: A('trade', 'both', -0.1), label: 'Both traders ID-verified' }] },
        { img: 'trade_holds', at: A('trade', 'Before', -0.3), rings: [
          { box: 'holds', at: A('trade', 'both', -0.1, 2), until: A('trade', 'like', -0.2), label: 'A hold on both cards' },
          { box: 'onhold', at: A('trade', 'like', -0.1), until: A('trade', 'The', -0.3), label: 'Like a hotel at check-in: a hold, not a charge' },
          { box: 'window', at: A('trade', 'inspection', -0.2), label: 'Held through the inspection window' },
        ] },
        { img: 'trade_fraud', at: A('trade', 'If', -0.3), rings: [{ box: 'fraud', at: A('trade', 'rob', -0.1), label: 'Robbed or handed a fake? Their hold can cover you' }] },
      ],
    },
    { kind: 'mg', id: 'dm', mg: 'dm', from: A('deal', 'Already', -0.35), to: A('deal', 'Make', -0.3), chapter: 'Private deals' },
    {
      kind: 'ui', id: 'deal', from: A('deal', 'Make', -0.3), to: A('refs', 'And', -0.35), chapter: 'Private deals', strip: 'Seller', url: 'noditto.app/deals',
      // One idea per screen, each held ~2.5 s: vo/pad.py opens a pause after every clause here.
      beats: [
        { img: 'deal_terms', at: A('deal', 'Make', -0.3), rings: [{ box: 'price', at: A('deal', 'price,', -0.3), label: 'Set your price' }], tap: { box: 'getlink', at: A('deal', 'send', -0.1) } },
        { img: 'deal_link', at: A('deal', 'send', 0.25), rings: [{ box: 'link', at: A('deal', 'link.', -0.2), label: 'Your link, ready to send' }] },
        { img: 'deal_buyer', at: A('deal', 'They', -0.35), rings: [{ box: 'protect', at: A('deal', 'same', -0.1), label: 'Same protection as any sale' }] },
        P
          ? { img: 'deal_link', at: A('deal', 'and', -0.35, 2), rings: [{ box: 'link', at: A('deal', 'never', -0.2), label: 'Never listed. Only your buyer sees it.' }] }
          : { img: 'deal_private', at: A('deal', 'and', -0.35, 2), rings: [{ box: 'private', at: A('deal', 'never', -0.2), label: 'Never listed. Only your buyer sees it.' }] },
      ],
    },
    {
      kind: 'ui', id: 'refs', from: A('refs', 'And', -0.35), to: A('dispute', 'If', -0.3), chapter: 'References', strip: 'Anyone', url: 'noditto.app/references',
      beats: [
        { img: 'refs_search', at: A('refs', 'And', -0.35), tap: { box: 'option', at: A('refs', 'anyone,', 0.2) } },
        { img: 'refs_page', at: A('refs', 'you', 0.1, 2), rings: [{ box: 'refs', at: A('refs', 'verified', -0.2), label: 'Written by ID-verified collectors' }] },
      ],
    },
    {
      kind: 'ui', id: 'dispute', from: A('dispute', 'If', -0.3), to: A('dispute', 'it', -0.25), chapter: 'If it goes wrong', strip: 'Buyer', url: 'noditto.app/sales',
      beats: [
        { img: 'report', at: A('dispute', 'If', -0.3), tap: { box: 'raise', at: A('dispute', 'paid', 0) } },
        { img: 'disputed', at: A('dispute', 'for,', -0.1), rings: [{ box: 'dispute', at: A('dispute', 'for,', 0.05), label: 'Payment stays held' }] },
      ],
    },
    { kind: 'mg', id: 'flow', mg: 'flow', from: A('dispute', 'it', -0.25), to: A('ban', 'We', -0.35), chapter: 'If it goes wrong' },
    { kind: 'mg', id: 'ban', mg: 'ban', from: A('ban', 'We', -0.35), to: A('close', 'Buy,', -0.45), chapter: 'If it goes wrong' },
    { kind: 'mg', id: 'close', mg: 'close', from: A('close', 'Buy,', -0.45), to: DURATION },
  ];
  return list;
}

// ------------------------------------------------------------------ motion-graphic cues
export const CUES = {
  hook: (() => {
    const dm = A('hook', 'photos.', 0.75); // in the 1.5 s pause opened by vo/pad.py
    const gone = A('hook', 'disappear.', 0);
    return {
      scale: A('hook', 'worth', -0.1), more: A('hook', 'more', -0.05), gold: A('hook', 'gold.', 0),
      era: A('hook', 'And', 0), thieves: A('hook', 'thieves.', -0.05),
      profile: A('hook', 'small', -0.25), vouches: A('hook', 'vouches.', -0.25), photos: A('hook', 'Random', -0.1),
      dm, m1: dm + 0.35, m2: dm + 1.0, m3: dm + 1.65,
      gone, nothing: gone + 0.55,
    };
  })(),
  logo: { icon: A('reveal', "That's", -0.4), word: A('reveal', 'NoDitto.', -0.2) },
  idcheck: {
    id: A('sell', 'ID', -0.1), stripe: A('sell', 'Stripe', -0.1), minute: A('sell', 'minute:', -0.25),
    photo: A('sell', 'photo', -0.1), selfie: A('sell', 'selfie', -0.1), match: A('sell', 'match', -0.05),
    impostor: A('sell', 'Impostors', -0.15), refused: A('sell', 'through,', -0.1), banned: A('sell', 'anyone', -0.1, 2),
  },
  dm: { ask: A('deal', 'Already', 0.1), reply: A('deal', 'Instagram?', 0.15) },
  flow: { s1: A('dispute', 'goes', -0.1), s2: A('dispute', 'first,', 0.1), s3: A('dispute', 'money', -0.15) },
  ban: {
    card: A('ban', 'We', -0.1), stamp: A('ban', 'banned.', 0), forgood: A('ban', 'For', 0),
    pack: A('ban', 'On', -0.15), ptype0: A('ban', 'police', -0.06), ptype1: A('ban', 'pack', 0.2),
    i1: A('ban', 'ID', -0.05), i2: A('ban', 'everything', -0.02), i3: A('ban', 'everything', 0.25), i4: A('ban', 'everything', 0.52),
    police: A('ban', 'happened.', 0.35), newacct: A('ban', 'they', -0.3), verify: A('ban', 'account', -0.15), blocked: A('ban', 'start', -0.05),
  },
  close: { logo: A('close', 'Buy,', -0.3), tag: A('close', 'Buy,', 0), tag2: A('close', 'without', -0.05), url: A('close', 'NoDitto', -0.05) },
};

// ------------------------------------------------------------------ captions
export type Caption = { t0: number; t1: number; words: { w: string; t0: number }[] };
const SMALL = new Set(['a', 'an', 'the', 'to', 'of', 'with', 'and', 'or', 'in', 'on', 'at', 'for', 'your', 'their', 'is', 'it', 'they', 'you', 'can', 'that', 'what', 'not', 'just', 'once', 'when', 'before', 'if', 'so', 'we', "it's", 'new', 'other', 'per', 'than', 'has', 'have']);
export function captions(maxChars: number): Caption[] {
  const len = (ws: Word[]) => ws.map((w) => w.w).join(' ').length;
  const balance = (ws: Word[]): Word[][] => {
    if (len(ws) <= maxChars) return [ws];
    const n = ws.length, best = new Array(n + 1).fill(Infinity), prev = new Array(n + 1).fill(-1);
    best[0] = 0;
    for (let j = 1; j <= n; j++) for (let i = 0; i < j; i++) {
      const L = len(ws.slice(i, j));
      if (L > maxChars && j - i > 1) continue;
      const last = ws[j - 1].w.toLowerCase().replace(/[^a-z']/g, '');
      const cost = best[i] + (maxChars - L) ** 2 + (j < n && SMALL.has(last) ? 600 : 0) + 300;
      if (cost < best[j]) { best[j] = cost; prev[j] = i; }
    }
    const out: Word[][] = []; let j = n;
    while (j > 0) { out.unshift(ws.slice(prev[j], j)); j = prev[j]; }
    return out;
  };
  const chunks: Word[][] = [];
  let sent: Word[] = [];
  TL.words.forEach((w, i) => {
    sent.push(w);
    const nx = TL.words[i + 1];
    if (/[.?!:]$/.test(w.w) || !nx || nx.p !== w.p) {
      // clauses at commas, short neighbours merged, then balanced
      const cl: Word[][] = []; let c: Word[] = [];
      for (const x of sent) { c.push(x); if (/[,;]$/.test(x.w)) { cl.push(c); c = []; } }
      if (c.length) cl.push(c);
      const merged: Word[][] = [];
      for (const k of cl) {
        const pv = merged[merged.length - 1];
        if (pv && len([...pv, ...k]) <= maxChars && (len(pv) < maxChars * 0.55 || len(k) < maxChars * 0.4)) merged[merged.length - 1] = [...pv, ...k];
        else merged.push(k);
      }
      for (const m of merged) chunks.push(...balance(m));
      sent = [];
    }
  });
  const caps = chunks.map((ws) => ({ t0: ws[0].t0 - 0.06, t1: 0, words: ws.map((w) => ({ w: w.w, t0: w.t0 })), end: ws[ws.length - 1].t1 }));
  caps.forEach((c, i) => { c.t1 = Math.min(i + 1 < caps.length ? caps[i + 1].t0 : DURATION, c.end + 0.5); });
  return caps;
}
