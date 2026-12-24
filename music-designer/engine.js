/* Chill music designer: generative engine.
   Everything here is synthesized with the Web Audio API. No samples, no recordings.
   The same seed and settings always give the same soundtrack. */
(function (root) {
'use strict';

const TAU = Math.PI * 2;
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const KEYS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

function hash(s) {
  let h = 2166136261 >>> 0; s = String(s);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return h >>> 0;
}
class Rng {
  constructor(seed) { this.a = (typeof seed === 'number' ? seed : hash(seed)) >>> 0 || 1; }
  next() {
    let t = this.a = (this.a + 0x6D2B79F5) | 0;
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  r(a, b) { return a + (b - a) * this.next(); }
  i(a, b) { return a + Math.floor(this.next() * (b - a + 1)); }
  pick(a) { return a[Math.floor(this.next() * a.length)]; }
  p(x) { return this.next() < x; }
  w(items) { let s = 0; for (const it of items) s += it[1]; let x = this.next() * s; for (const it of items) { x -= it[1]; if (x <= 0) return it[0]; } return items[items.length - 1][0]; }
}

/* ---------- music theory ---------- */
const Q = {
  maj7: [0, 4, 7, 11], maj9: [0, 4, 7, 11, 14], '69': [0, 4, 7, 9, 14], 'maj7#11': [0, 4, 7, 11, 18],
  m7: [0, 3, 7, 10], m9: [0, 3, 7, 10, 14], m11: [0, 3, 7, 10, 14, 17],
  dom9: [0, 4, 7, 10, 14], '13': [0, 4, 10, 14, 21], sus: [0, 5, 7, 10, 14]
};
const QN = { maj7: 'maj7', maj9: 'maj9', '69': '6/9', 'maj7#11': 'maj7♯11', m7: '7', m9: '9', m11: '11', dom9: '9', '13': '13', sus: 'sus' };
const NUM = { 0: 'I', 2: 'II', 4: 'III', 5: 'IV', 7: 'V', 9: 'VI', 10: '♭VII' };
/* b = brightness 0 (mellow) .. 1 (bright); c = [root above the major tonic, quality]; bars = bars per chord */
const PROGS = [
  { b: 1.0, c: [[0, 'maj9'], [9, 'm9'], [2, 'm9'], [7, 'dom9']] },
  { b: 1.0, c: [[2, 'm9'], [7, '13'], [0, 'maj9'], [0, '69']] },
  { b: 0.9, c: [[0, 'maj9'], [5, 'maj7#11']], bars: 2 },
  { b: 0.8, c: [[5, 'maj9'], [4, 'm7'], [2, 'm9'], [0, 'maj9']] },
  { b: 0.7, c: [[0, 'maj9'], [4, 'dom9'], [9, 'm9'], [7, 'sus']] },
  { b: 0.85, c: [[0, 'maj9'], [10, 'maj9']], bars: 2 },
  { b: 0.6, c: [[5, 'maj9'], [7, 'sus'], [4, 'm7'], [9, 'm9']] },
  { b: 0.45, c: [[9, 'm9'], [5, 'maj9'], [0, 'maj9'], [7, 'sus']] },
  { b: 0.3, c: [[2, 'm9'], [7, 'dom9'], [4, 'm7'], [9, 'm9']] },
  { b: 0.0, c: [[9, 'm9'], [2, 'm9']], bars: 2 },
  { b: 0.05, c: [[9, 'm9'], [5, 'maj9'], [7, '69'], [9, 'm11']] },
  { b: 0.1, c: [[2, 'm9'], [4, 'm7'], [9, 'm9'], [9, 'm11']] },
  { b: 0.2, c: [[9, 'm9'], [2, 'm9'], [7, 'dom9'], [0, 'maj9']] },
  { b: 0.15, c: [[9, 'm11'], [7, '69'], [5, 'maj9'], [4, 'm7']] }
];
function chordLabel(ch) {
  const minor = ch[1][0] === 'm' && ch[1] !== 'maj7' && ch[1] !== 'maj9' && ch[1] !== 'maj7#11';
  let n = NUM[ch[0]] || '?';
  if (minor) n = n.toLowerCase();
  return n + QN[ch[1]];
}
function progLabel(p) { return p.c.map(chordLabel).join('–'); }

function voice(key, ch, center, lo, hi, dropRoot) {
  let pcs = Q[ch[1]].map(i => (key + ch[0] + i) % 12);
  if (dropRoot && pcs.length >= 5) pcs = pcs.slice(1);
  let best = null, bestD = 1e9;
  for (let rot = 0; rot < pcs.length; rot++) {
    const order = pcs.slice(rot).concat(pcs.slice(0, rot));
    for (let base = lo; base < lo + 18; base++) {
      if (base % 12 !== order[0]) continue;
      const notes = [base];
      for (let k = 1; k < order.length; k++) { let n = notes[k - 1] + 1; while (n % 12 !== order[k]) n++; notes.push(n); }
      if (notes[notes.length - 1] > hi) continue;
      const c = notes.reduce((a, b) => a + b, 0) / notes.length;
      const d = Math.abs(c - center) + (notes[notes.length - 1] - notes[0] > 16 ? 5 : 0);
      if (d < bestD) { bestD = d; best = notes; }
    }
  }
  return best || pcs.map(p => lo + ((p - lo) % 12 + 12) % 12);
}
const chordRoot = (key, ch, lo) => { let r = (key + ch[0]) % 12; while (r < lo) r += 12; return r; };
const PENTA = [0, 2, 4, 7, 9], MAJOR = [0, 2, 4, 5, 7, 9, 11];

/* ---------- modes ---------- */
const MODES = {
  lofi: { name: 'Lo-fi', tempo: 78, drift: 5, secMin: 130, secMax: 200, rev: 0.5, tail: 10, cut: [3600, 9500], master: 0.8 },
  ambient: { name: 'Ambient', tempo: 64, drift: 4, secMin: 160, secMax: 240, rev: 0.85, tail: 22, cut: [2800, 8500], master: 1.35 },
  jazz: { name: 'Light jazz', tempo: 108, drift: 7, secMin: 120, secMax: 180, rev: 0.35, tail: 9, cut: [5000, 12000], master: 1.1 }
};

function normalize(s) {
  s = Object.assign({}, s || {});
  if (!MODES[s.mode]) s.mode = 'lofi';
  s.mood = clamp(+s.mood || 0, 0, 1);
  s.energy = clamp(s.energy == null ? 0.5 : +s.energy, 0, 1);
  s.texture = clamp(s.texture == null ? 0.4 : +s.texture, 0, 1);
  s.tempo = clamp(+s.tempo || MODES[s.mode].tempo, 50, 150);
  s.seed = String(s.seed == null ? 'chill' : s.seed);
  const tv = Object.assign({ on: false, first: 8, question: 20, answer: 5, qChime: true, aChime: true, duck: 0.45, chimeVol: 0.7, sync: false, count: 0, countStyle: 'both', reveal: false, read: 0, readDuck: 0.35, ep: false, rounds: 3, perRound: 10, brk: 15, finalQ: 40, outro: 20 }, s.trivia || {});
  tv.first = clamp(+tv.first || 0, 0, 600);
  tv.question = clamp(+tv.question || 1, 1, 600);
  tv.answer = clamp(+tv.answer || 0, 0, 600);
  const some = (x, lo, hi) => +x > 0 ? clamp(+x, lo, hi) : 0; // 0 means leave it out
  tv.ep = !!tv.ep;
  tv.rounds = clamp(Math.round(+tv.rounds) || 1, 1, 20);
  tv.perRound = clamp(Math.round(+tv.perRound) || 1, 1, 50);
  tv.brk = some(tv.brk, 4, 300); tv.finalQ = some(tv.finalQ, 5, 600); tv.outro = clamp(+tv.outro || 0, 4, 120);
  const shortest = tv.ep && tv.finalQ ? Math.min(tv.question, tv.finalQ) : tv.question;
  tv.count = Math.floor(Math.min(clamp(+tv.count || 0, 0, 10), shortest * 0.6)); // leave some calm thinking time
  tv.read = Math.min(clamp(+tv.read || 0, 0, 600), shortest - 1.5); // room to come back up before the answer
  if (tv.read < 1) tv.read = 0;
  tv.readDuck = clamp(+tv.readDuck, 0, 1);
  tv.duck = clamp(+tv.duck, 0, 1);
  tv.chimeVol = clamp(+tv.chimeVol, 0, 1);
  s.trivia = tv;
  return s;
}

/* ---------- round sync ---------- */
/* Fit the tempo so that 1, 2 or 4 rounds fill a whole number of bars. Questions then land on a
   downbeat (1), a half bar (2) or a beat (4). Uses the fewest rounds that stay near the chosen tempo. */
function fitRounds(tempo, tv) {
  const len = tv.question + tv.answer, want = 240 / tempo;
  let near = null;
  for (const rounds of [1, 2, 4]) {
    const span = len * rounds, mid = Math.round(span / want);
    let best = null;
    for (let bars = Math.max(1, mid - 2); bars <= mid + 2; bars++) {
      const bpm = 240 * bars / span, off = Math.abs(bpm / tempo - 1);
      const score = off + (bars % 4 === 0 ? 0 : bars % 2 === 0 ? 0.015 : 0.03); // even counts phrase better
      const c = { rounds, bars, bar: span / bars, bpm, off, score };
      if (off <= 0.06 && (!best || score < best.score)) best = c;
      if (!near || off < near.off) near = c;
    }
    if (best) return best;
  }
  return near;
}
/* Split a run of bars into phrases of 8, letting the last one stretch rather than leaving a stub. */
function phraseBars(n) { const a = []; while (n >= 12) { a.push(8); n -= 8; } if (n > 0) a.push(n); return a; }

/* ---------- episode ---------- */
/* Lay out intro, rounds, breaks, final question and outro in seconds. Each block carries the bar length
   its music uses; intro and breaks count back from the question that follows, the rest run forward. */
function episode(S) {
  const tv = S.trivia, cues = [], blocks = [];
  const fit = fitRounds(S.tempo, tv), last = tv.finalQ ? fitRounds(S.tempo, { question: tv.finalQ, answer: tv.answer }) : null;
  let t = tv.first, n = 0;
  if (t > 0) blocks.push({ kind: 'intro', label: 'Intro', t: 0, end: t, bar: fit.bar });
  const pause = bar => { if (tv.brk) { blocks.push({ kind: 'break', label: 'Break', t, end: t + tv.brk, bar }); t += tv.brk; } };
  for (let r = 1; r <= tv.rounds; r++) {
    if (r > 1) pause(fit.bar);
    const from = t, at = k => from + k * (tv.question + tv.answer);
    for (let k = 0; k < tv.perRound; k++) cues.push({ n: ++n, round: r, k: k + 1, q: at(k), a: at(k) + tv.question, end: at(k + 1) });
    t = at(tv.perRound);
    blocks.push({ kind: 'round', label: 'Round ' + r, t: from, end: t, bar: fit.bar, fit, count: tv.perRound });
  }
  if (last) {
    pause(last.bar);
    cues.push({ n: ++n, final: true, q: t, a: t + tv.finalQ, end: t + tv.finalQ + tv.answer });
    blocks.push({ kind: 'final', label: 'Final question', t, end: cues[n - 1].end, bar: last.bar });
    t = cues[n - 1].end;
  }
  const total = Math.ceil(t + tv.outro - 1e-6);
  blocks.push({ kind: 'outro', label: 'Outro', t, end: total, bar: (last || fit).bar });
  return { cues, blocks, total };
}

/* ---------- composer ---------- */
const LOFI_DRUMS = [
  { n: 'Boom bap', K: 'x.........x.....', S: '....x.......x...', H: 'x.x.x.x.x.x.x.x.' },
  { n: 'Lazy push', K: 'x......x..x.....', S: '....x.......x...', H: 'x.x.x.x.x.x.x.x.' },
  { n: 'Skip kick', K: 'x..x......x..x..', S: '....x.......x...', H: 'x.xxx.x.x.xxx.x.' },
  { n: 'Rolling', K: 'x.....x...x.....', S: '....x.......x..x', H: 'xxx.xxx.xxx.xxx.' },
  { n: 'Half time', K: 'x.........x.....', S: '........x.......', H: 'x.x.x.x.x.x.x.x.' },
  { n: 'Late snare', K: 'x.......x.x.....', S: '.....x......x...', H: 'x.x.x.x.x.x.x.x.' }
];
const LOFI_BASS = [
  [[0, 'r', 2.6], [10, 'r', 1.3]],
  [[0, 'r', 1.6], [7, '5', 0.6], [10, 'r', 1.2]],
  [[0, 'r', 3.6]],
  [[0, 'r', 1.0], [6, '8', 0.5], [8, '5', 1.0], [14, 'a', 0.45]],
  [[0, 'r', 2.0], [12, '5', 0.8], [14, 'a', 0.45]]
];
const KEY_RHYTHMS = [
  [[0, 3.9]],
  [[0, 2.4], [10, 1.4]],
  [[0, 1.2], [6, 0.6], [10, 1.5]],
  [[0, 2.8], [14, 0.5]],
  [[2, 1.4], [10, 1.4]]
];
const COMP = [[[0, 1]], [[6, 0.6]], [[0, 0.7], [6, 0.6]], [[2, 0.5], [10, 0.8]], [[6, 0.5], [14, 0.6]], [[10, 1]], [[0, 0.5], [10, 0.9]], [[4, 0.6], [14, 0.5]]];

class Composer {
  constructor(settings) {
    this.s = normalize(settings);
    this.P = MODES[this.s.mode];
    this.seed = this.s.seed + '|' + this.s.mode;
    this.events = []; this.sections = [];
    this.auto = { filt: [], duck: [], master: [] };
    this.end = 0; this.sec = -1; this.center = 62; this.texT = 0;
    this.cueN = 0; this.cues = [];
    this.key = 0; this.bpmOff = 0;
    const tv = this.s.trivia;
    this.fit = tv.on && tv.sync ? fitRounds(this.s.tempo, tv) : null;
    this.ep = tv.on && tv.ep ? episode(this.s) : null; this.bi = 0; this.used = 0;
    if (this.fit && !this.ep) {
      // Count back from the first question in whole bars; the opening bar may start before 0:00.
      this.lead = Math.ceil(tv.first / this.fit.bar - 1e-6); this.round = 0;
      this.end = this.lead ? tv.first - this.lead * this.fit.bar : tv.first;
    }
    const m = this.s.mood;
    this.cutBase = this.P.cut[0] + (this.P.cut[1] - this.P.cut[0]) * (0.25 + 0.75 * m);
    this.auto.filt.push({ t: 0, v: this.cutBase * 0.45 });
  }
  rng(name, i) { return new Rng(hash(this.seed + '|' + name + '|' + i)); }
  until(T) {
    while (this.end < T) {
      if (this.ep && this.fit && this.bi >= this.ep.blocks.length) { this.end = Infinity; break; } // the episode is over
      const from = this.end, batch = [];
      this.section(batch);
      this.texture(batch, from, this.end);
      this.trivia(batch, from, this.end);
      batch.sort((a, b) => a.t - b.t);
      for (const e of batch) this.events.push(e);
    }
    return this;
  }
  sectionAt(t) { let s = this.sections[0]; for (const x of this.sections) { if (x.t <= t) s = x; else break; } return s; }

  /* Phrase lengths and end time for the next synced section: it always closes where a question starts
     (or, in a very long opening, on a bar line before the first one). */
  syncedPhrases(target) {
    const f = this.fit, tv = this.s.trivia, at = () => tv.first + this.round * (tv.question + tv.answer);
    let left = Math.max(1, Math.round(target / f.bar)), lens = [];
    if (this.lead) {
      const n = this.lead > left * 1.5 ? Math.ceil(left / 8) * 8 : this.lead;
      lens = n % 8 ? [n % 8] : [];
      for (let k = 0; k < Math.floor(n / 8); k++) lens.push(8);
      this.lead -= n; left -= n;
      if (this.lead) return { lens, end: tv.first - this.lead * f.bar };
      if (left < f.bars / 2 && n * f.bar > 60) return { lens, end: at() };
    }
    const units = Math.max(1, Math.round(left / f.bars));
    if (f.bars >= 8) for (let u = 0; u < units; u++) lens.push(...phraseBars(f.bars));
    else { const g = Math.floor(8 / f.bars); for (let u = 0; u < units; u += g) lens.push(Math.min(g, units - u) * f.bars); }
    this.round += units * f.rounds;
    return { lens, end: at() };
  }

  /* Next synced section of an episode: one block, or part of a long round split where a question starts. */
  episodePhrases(target) {
    const B = this.ep.blocks[this.bi], span = B.end - B.t, whole = x => Math.ceil(x / B.bar - 1e-6);
    let lens = [], start = B.t, end = B.end, grid = B.t;
    if (B.kind === 'round') {
      const len = this.s.trivia.question + this.s.trivia.answer, f = B.fit, left = B.count - this.used;
      let n = Math.max(1, Math.round(target / (len * f.rounds))) * f.rounds;
      if (left < n * 1.5) n = left;
      start = grid = B.t + this.used * len; this.used += n;
      if (this.used >= B.count) { this.bi++; this.used = 0; } else end = B.t + this.used * len;
      const units = Math.ceil(n / f.rounds);
      if (f.bars >= 8) for (let u = 0; u < units; u++) lens.push(...phraseBars(f.bars));
      else { const g = Math.floor(8 / f.bars); for (let u = 0; u < units; u += g) lens.push(Math.min(g, units - u) * f.bars); }
      // An uneven last group of short questions can leave spare bars: drop them.
      let spare = lens.reduce((x, y) => x + y, 0) - whole(end - start);
      while (spare > 0) { const cut = Math.min(spare, lens[lens.length - 1]); lens[lens.length - 1] -= cut; spare -= cut; if (!lens[lens.length - 1]) lens.pop(); }
    } else {
      this.bi++;
      const n = B.kind === 'outro' ? Math.max(1, Math.floor(span / B.bar + 1e-6)) : whole(span);
      if (B.kind === 'intro' || B.kind === 'break') {
        grid = B.end - n * B.bar;
        if (n % 8) lens.push(n % 8);
        for (let k = 0; k < Math.floor(n / 8); k++) lens.push(8);
      } else lens = phraseBars(n);
    }
    return { lens, start, end, grid, kind: B.kind, label: B.label };
  }

  /* What the answer reveal asks of the bar at tb: 'V' leans into the answer, 'I' is home just after it.
     at = answer time when it falls inside this bar. */
  cadence(tb, bar) {
    const tv = this.s.trivia, len = tv.question + tv.answer;
    if (!tv.on || !tv.reveal || tv.answer < 1) return null;
    const a0 = tv.first + tv.question, beat = bar / 4, e = 1e-6;
    if (this.ep) {
      const cs = this.ep.cues, i = cs.findIndex(c => c.a >= tb - e), ok = c => c && c.end - c.q >= bar * 3 - e;
      const nx = i < 0 ? null : cs[i], pv = i < 0 ? cs[cs.length - 1] : cs[i - 1];
      if (ok(nx) && nx.a < tb + bar - e) return { tag: 'V', at: nx.a };
      if (ok(pv) && tb - pv.a < Math.min(tv.answer, bar * 2) - e) return { tag: 'I', soon: tb - pv.a < beat };
      return ok(nx) && nx.a < tb + bar + beat * 1.5 ? { tag: 'V' } : null;
    }
    if (len < bar * 3) return null;
    const next = a0 + Math.max(0, Math.ceil((tb - a0 - e) / len)) * len; // first answer at or after this bar line
    if (next < tb + bar - e) return { tag: 'V', at: next };
    const prev = next - len;
    if (prev >= a0 - e && tb - prev < Math.min(tv.answer, bar * 2) - e) return { tag: 'I', soon: tb - prev < beat };
    if (next < tb + bar + beat * 1.5) return { tag: 'V' };
    return null;
  }

  /* Countdown and reveal sounds between t0 and t1, in this section's key. */
  countdown(out, start, t0, t1, key, bar, keys) {
    const tv = this.s.trivia; if (!tv.on || (!tv.count && !tv.reveal)) return;
    const len = tv.question + tv.answer, N = tv.count, from = Math.max(0, start), answers = [];
    if (this.ep) { for (const c of this.ep.cues) if (c.q < t1 && c.end > from) answers.push(c.a); }
    else for (let k = Math.max(0, Math.floor((from - tv.first) / len) - 1); tv.first + k * len < t1; k++) answers.push(tv.first + k * len + tv.question);
    for (const a of answers) {
      const inside = t => t >= from && t < t1;
      for (let n = N; n >= 1; n--) {
        const t = a - n; if (!inside(t)) continue;
        const v = tv.chimeVol * (0.45 + 0.55 * (N - n + 1) / N);
        if (v > 0 && tv.countStyle !== 'notes') out.push({ t, k: 'tick', m: n === 1 ? 88 : 84, v });
        if (v > 0 && tv.countStyle !== 'ticks') { const i = 5 - n; out.push({ t, k: 'rise', m: 72 + key + 12 * Math.floor(i / 5) + PENTA[((i % 5) + 5) % 5], v, d: 0.9 }); }
      }
      if (N && inside(a - N)) [55, 62].forEach((m, j) => out.push({ t: a - N, k: 'swell', m: m + key % 12 - (key > 6 ? 12 : 0), v: 0.6, d: N, pan: j ? 0.3 : -0.3 }));
      if (this.cadence(a, bar) && inside(a)) {
        const toBar = bar - ((a - t0) % bar + bar) % bar, d = toBar < bar / 4 ? toBar + bar : toBar;
        const home = [0, 'maj9'], notes = voice(key, home, 62, 50, 77, true);
        notes.forEach((m, j) => out.push({ t: a + j * 0.03, k: keys, m, v: 0.68, d: Math.max(d, 1.2), pan: (j / (notes.length - 1) - 0.5) * 0.6 }));
        out.push({ t: a, k: 'sub', m: chordRoot(key, home, 36), v: 0.8, d: Math.max(d, 1.2) });
      }
    }
  }

  section(out) {
    const i = ++this.sec, S = this.s, P = this.P, E = S.energy;
    const H = this.rng('harm', i), R = this.rng('rhy', i), M = this.rng('mel', i), X = this.rng('hum', i);
    if (i === 0) { this.key = H.i(0, 11); this.bpmOff = 0; }
    else {
      this.key = (this.key + H.w([[0, 3], [5, 2], [7, 2], [2, 1], [10, 1], [3, 1], [9, 1]])) % 12;
      this.bpmOff = clamp(this.bpmOff + H.r(-3.5, 3.5), -P.drift, P.drift);
    }
    const key = this.key, fit = this.fit, epi = fit && this.ep, bpm = epi ? 240 / epi.blocks[this.bi].bar : fit ? fit.bpm : Math.round((S.tempo + this.bpmOff) * 10) / 10;
    const beat = 60 / bpm, bar = beat * 4, step = beat / 4;
    const target = H.r(P.secMin, P.secMax), synced = epi ? this.episodePhrases(target) : fit ? this.syncedPhrases(target) : null;
    const kind = epi ? synced.kind : '';
    const nPh = fit ? synced.lens.length : clamp(Math.round(target / (bar * 8)), 3, 9);
    const lens = fit ? synced.lens : Array(nPh).fill(8), starts = [];
    let nBars = 0; for (const n of lens) { starts.push(nBars); nBars += n; }
    const progW = PROGS.map((p, k) => [k, 0.12 + Math.pow(1 - Math.abs(p.b - (kind === 'final' ? S.mood * 0.3 : S.mood)), 2.2)]);
    const A = PROGS[H.w(progW)];
    let B = PROGS[H.w(progW)]; if (B === A) B = PROGS[H.w(progW)];
    const t0 = epi ? synced.grid : this.end, start = epi ? synced.start : t0; // t0 = bar grid, start = where it is heard
    const mode = S.mode;
    const swing = mode === 'jazz' ? R.r(0.6, 0.67) : mode === 'lofi' ? R.r(0.54, 0.62) : 0.5;
    const drum = LOFI_DRUMS[R.i(0, LOFI_DRUMS.length - 1)];
    const bassPat = LOFI_BASS[R.i(0, LOFI_BASS.length - 1)];
    const keysType = mode === 'jazz' ? R.w([['piano', 3], ['ep', 2]]) : mode === 'lofi' ? R.w([['ep', 4], ['piano', 2], ['warm', 2]]) : R.w([['piano', 2], ['ep', 1]]);
    const keysStyle = R.w([['hold', 3], ['rhythm', 3], ['arp', 1.2]]);
    const keyRhythm = KEY_RHYTHMS[R.i(0, KEY_RHYTHMS.length - 1)];
    const melType = mode === 'jazz' ? R.w([['vibes', 3], ['flute', 1]]) : mode === 'lofi' ? R.w([['bell', 2], ['kalimba', 2], ['flute', 1.5], ['vibes', 1]]) : R.w([['bell', 2], ['kalimba', 1], ['glass', 2]]);
    const padType = R.w([['pad', 2], ['glass', 1.4]]);
    const bassType = mode === 'jazz' ? 'upright' : R.w([['round', 3], ['sub', 1]]);
    const snareType = R.w([['snare', 3], ['rim', 1.5]]);
    const ghost = 0.04 + 0.14 * E;
    const chordBars = mode === 'ambient' ? 2 : 1;

    // motif
    const scale = mode === 'jazz' ? MAJOR : PENTA;
    const mkMotif = () => {
      const notes = []; let deg = M.i(4, 7), slot = 0;
      const dens = 0.22 + 0.3 * E;
      while (slot < 16) {
        const strong = slot % 4 === 0;
        if (M.p(strong ? dens + 0.2 : dens)) {
          const len = M.w([[1, 3], [2, 3], [3, 1.5], [4, 1]]);
          notes.push({ slot, deg, len });
          deg = clamp(deg + M.w([[1, 3], [-1, 3], [2, 1], [-2, 1], [0, 1], [3, 0.4], [-3, 0.4]]), 2, 13);
          slot += len;
        } else slot += 1;
      }
      if (!notes.length) notes.push({ slot: 0, deg, len: 4 });
      return notes;
    };
    const motifA = mkMotif(), motifB = M.p(0.5) ? mkMotif() : motifA.map(n => ({ slot: n.slot, deg: clamp(n.deg + 2, 2, 14), len: n.len }));
    const degMidi = (deg, base) => base + key + 12 * Math.floor(deg / scale.length) + scale[((deg % scale.length) + scale.length) % scale.length];

    // phrase plan
    let breakP = nPh >= 4 && H.p(0.55) ? H.i(2, nPh - 2) : -1;
    if (breakP >= 0 && (lens[breakP] < 4 || (epi && kind !== 'round'))) breakP = -1;
    const plan = [];
    for (let p = 0; p < nPh; p++) {
      let drums = E < 0.28 ? 1 : 2;
      const pl = { drums, bass: true, mel: false, pad: false, prog: (p % 4 === 2 || (p === nPh - 2 && nPh > 4)) ? B : A, intro: 0, brk: p === breakP };
      if (p === 0) { pl.intro = i === 0 ? 4 : R.pick([2, 2, 4]); pl.mel = false; }
      else pl.mel = M.p(0.2 + 0.6 * E) || (p % 2 === 0 && M.p(0.4));
      pl.pad = mode === 'ambient' ? true : R.p(0.15 + 0.3 * (1 - E));
      if (pl.brk) { pl.drums = mode === 'ambient' ? 0 : R.pick([0, 1]); pl.bass = R.p(0.4); pl.mel = M.p(0.5); }
      if (mode === 'ambient') { pl.drums = E > 0.45 && p > 0 && !pl.brk && (p % 3 !== 0 || E > 0.75) ? 1 : 0; pl.bass = p > 0 && R.p(0.75); }
      if (kind === 'break') { pl.intro = p ? 0 : 1; pl.mel = true; if (mode !== 'ambient') pl.drums = 2; }
      if (kind === 'final') { pl.mel = false; pl.pad = true; }
      if (kind === 'outro') { pl.intro = 0; pl.mel = p < nPh - 1 || nPh === 1; }
      plan.push(pl);
    }

    const T = (tb, st, sw8) => {
      let t = tb + st * step;
      if (sw8) { if (st % 4 === 2) t += (swing - 0.5) * 4 * step; }
      else if (st % 2 === 1) t += (swing - 0.5) * 2 * step;
      return t + X.r(-0.006, 0.006);
    };
    const jz = mode === 'jazz';
    const push = e => out.push(e);
    const filt = this.auto.filt, base = this.cutBase, low = base * 0.4;
    const tEnd = fit ? synced.end : t0 + nBars * bar;
    const brief = epi && tEnd - start < bar * 4;
    if (epi) { if (i > 0) filt.push({ t: start, v: low }); filt.push({ t: brief ? (start + tEnd) / 2 : start + bar * 2, v: base }); }
    else if (i > 0) { filt.push({ t: t0, v: low }); filt.push({ t: t0 + bar * 2, v: base }); }
    else { filt.push({ t: Math.min(bar * 4, 8), v: base }); }

    let prevRootLow = null;
    for (let p = 0; p < nPh; p++) {
      const pl = plan[p], prog = pl.prog, cb = (prog.bars || 1) * chordBars;
      const pt = t0 + starts[p] * bar, len = lens[p];
      const cads = [], chords = [];
      for (let b = 0; b < len; b++) {
        const c = cads[b] = kind === 'outro' && starts[p] + b === nBars - 1 ? { tag: 'I' } : this.cadence(pt + b * bar, bar), was = b ? cads[b - 1] : null;
        chords.push({
          ch: c ? (c.tag === 'V' ? [7, 'sus'] : [0, 'maj9']) : prog.c[Math.floor(b / cb) % prog.c.length],
          start: b % cb === 0 || (c && c.tag) !== (was && was.tag)
        });
      }
      if (pl.brk) { filt.push({ t: pt, v: base }); filt.push({ t: pt + bar, v: low * 1.4 }); filt.push({ t: pt + bar * (len - 1), v: low * 1.4 }); filt.push({ t: pt + bar * len, v: base }); }
      for (let b = 0; b < len; b++) {
        const tb = pt + b * bar, gb = starts[p] + b;
        const ch = chords[b].ch, cad = cads[b], barFrom = out.length;
        const nextCh = fit && b === len - 1 && p < nPh - 1 ? plan[p + 1].prog.c[0] : b < len - 1 ? chords[b + 1].ch : prog.c[Math.floor((b + 1) / cb) % prog.c.length];
        const chordStart = chords[b].start;
        let hold = 1; while (b + hold < len && !chords[b + hold].start) hold++; // bars this chord lasts
        const lastBar = gb === nBars - 1, lastPhrase = p === nPh - 1;
        const dl = (b < pl.intro || lastBar || (lastPhrase && b === len - 2 && R.p(0.35))) ? 0 : pl.drums;
        const bassOn = pl.bass && b >= (pl.intro ? Math.min(pl.intro, 4) : 0) && !lastBar;
        const vel = 0.75 + 0.25 * E;

        /* ---- harmony ---- */
        if (mode === 'ambient') {
          if (chordStart) {
            const notes = voice(key, ch, this.center, 48, 74, false);
            this.center = clamp(notes.reduce((a, c) => a + c, 0) / notes.length * 0.6 + 61 * 0.4, 56, 66);
            const d = Math.min(hold * bar + 1.2, epi ? 18 : 10), att = R.r(1.2, 2.6);
            notes.forEach((m, k) => push({ t: tb + k * 0.03, k: padType, m, v: 0.6, d, a: att, pan: (k / (notes.length - 1 || 1) - 0.5) * 0.7 }));
            if (bassOn) push({ t: tb, k: 'sub', m: chordRoot(key, ch, 36), v: 0.7, d: Math.min(hold * bar, epi ? 17 : 9.5) });
          }
          // sparse keys/bells
          const dens = (0.08 + 0.22 * E) * (pl.intro && b < 2 ? 0.5 : 1);
          for (let q = 0; q < 8; q++) {
            if (!M.p(q % 2 ? dens * 0.6 : dens)) continue;
            const tones = Q[ch[1]].map(x => (key + ch[0] + x) % 12).concat(PENTA.map(x => (key + x) % 12));
            let m = 72 + M.pick(tones); if (M.p(0.35)) m += 12; if (m > 93) m -= 12;
            push({ t: tb + q * 2 * step + X.r(0, 0.03), k: pl.mel && M.p(0.5) ? melType : keysType === 'ep' ? 'ep' : 'bell', m, v: M.r(0.35, 0.6), d: M.r(0.6, 1.6), pan: M.r(-0.5, 0.5), echo: 0.45 });
          }
        } else {
          const notes = voice(key, ch, this.center, jz ? 52 : 50, jz ? 74 : 77, true);
          this.center = clamp(notes.reduce((a, c) => a + c, 0) / notes.length * 0.5 + 62 * 0.5, 57, 67);
          const pan = k => (k / (notes.length - 1 || 1) - 0.5) * 0.6;
          if (jz) {
            const rh = lastBar ? [[0, 3.8]] : COMP[R.i(0, COMP.length - 1)];
            for (const [st, d] of rh) { const t = T(tb, st, true); notes.forEach((m, k) => push({ t: t + k * 0.006, k: keysType, m, v: R.r(0.4, 0.58) * vel, d: d * beat, pan: pan(k) })); }
          } else if (keysStyle === 'arp' && !lastBar && b >= 1) {
            const seq = notes.concat(notes.slice(1, -1).reverse());
            for (let q = 0; q < 8; q++) { const m = seq[q % seq.length]; push({ t: T(tb, q * 2, false), k: keysType, m, v: R.r(0.38, 0.5), d: beat * 0.9, pan: pan(notes.indexOf(m)) }); }
          } else {
            const rh = (keysStyle === 'hold' || lastBar || b < pl.intro) ? [[0, lastBar ? 6 : 3.9]] : keyRhythm;
            for (const [st, d] of rh) {
              const t = T(tb, st, false); const dd = Math.min(d * beat, 7);
              notes.forEach((m, k) => push({ t: t + k * R.r(0.008, 0.02), k: keysType, m, v: R.r(0.45, 0.6) * (st ? 0.85 : 1), d: dd, pan: pan(k) }));
            }
          }
          /* ---- pad ---- */
          if (pl.pad && chordStart && !jz) {
            const pv = voice(key, ch, 60, 52, 72, true);
            pv.forEach((m, k) => push({ t: tb, k: padType, m, v: 0.32, d: Math.min(hold * bar, 8), a: 0.9, pan: (k - 1.5) * 0.25 }));
          }
          /* ---- bass ---- */
          if (bassOn) {
            const r = chordRoot(key, ch, 36), nr = chordRoot(key, nextCh, 36);
            if (jz) {
              const two = dl === 0 || b < pl.intro || pl.brk;
              const tones = Q[ch[1]].map(x => x % 12);
              let prev = prevRootLow == null ? r : prevRootLow;
              const fold = (n) => { while (n - prev > 7) n -= 12; while (prev - n > 7) n += 12; while (n < 31) n += 12; while (n > 52) n -= 12; return n; };
              const line = [fold(r)]; prev = line[0];
              const t3 = r + R.pick(tones.filter(x => x === 3 || x === 4 || x === 7)) ;
              line.push(fold(t3)); prev = line[1];
              line.push(fold(r + R.pick([7, 5, 9, 10, 2]))); prev = line[2];
              line.push(fold(nr + R.pick([-1, 1, -2]))); prev = line[3];
              prevRootLow = line[3];
              if (two) { push({ t: T(tb, 0, true), k: 'upright', m: line[0], v: 0.8, d: beat * 1.8 }); push({ t: T(tb, 8, true), k: 'upright', m: line[2], v: 0.72, d: beat * 1.8 }); }
              else line.forEach((m, q) => push({ t: T(tb, q * 4, true), k: 'upright', m, v: q % 2 ? 0.68 : 0.8, d: beat * 0.92 }));
            } else {
              for (const [st, iv, d] of bassPat) {
                let m = r; if (iv === '5') m = r + 7; else if (iv === '8') m = r + 12; else if (iv === 'a') m = nr + (nr > r ? -1 : 1) * R.pick([1, 2]);
                if (m > 50) m -= 12;
                push({ t: T(tb, st, false), k: bassType, m, v: 0.85, d: d * beat });
              }
            }
          }
        }

        /* ---- drums ---- */
        if (dl > 0) {
          if (mode === 'lofi') {
            const fill = b === len - 1 && R.p(0.5);
            for (let st = 0; st < 16; st++) {
              const t = T(tb, st, false);
              if (drum.K[st] === 'x' && !(fill && st > 12)) push({ t, k: 'kick', v: (st === 0 ? 0.95 : 0.8) * vel });
              if (drum.S[st] === 'x') push({ t, k: dl === 1 ? 'rim' : snareType, v: 0.8 * vel });
              else if ((st % 4 === 3 || st === 6 || st === 14) && R.p(ghost)) push({ t, k: 'snare', v: 0.18 + R.r(0, 0.08), ghost: 1 });
              if (fill && st > 12 && R.p(0.6)) push({ t, k: st === 15 ? 'snare' : 'kick', v: 0.45 });
              const hOn = drum.H[st] === 'x' && (dl === 2 || st % 4 === 0);
              if (hOn && !(st === 14 && b % 4 === 3)) push({ t, k: 'hat', v: (st % 4 === 0 ? 0.5 : st % 2 === 0 ? 0.38 : 0.26) * (0.7 + 0.5 * E) * R.r(0.85, 1.1), pan: 0.18 });
              if (st === 14 && b % 4 === 3 && dl === 2) push({ t, k: 'ohat', v: 0.32, pan: 0.18 });
              if (E > 0.65 && dl === 2 && st % 2 === 1 && R.p(0.5)) push({ t, k: 'shaker', v: 0.16, pan: -0.25 });
            }
          } else if (jz) {
            const RIDE = 'x...x.x.x...x.x.';
            for (let st = 0; st < 16; st++) {
              const t = T(tb, st, true);
              if (RIDE[st] === 'x' && (dl === 2 || st % 4 === 0)) push({ t, k: 'ride', v: (st === 4 || st === 12 ? 0.55 : 0.42) * R.r(0.88, 1.08), pan: 0.3 });
              if ((st === 4 || st === 12) && dl === 2) push({ t, k: 'pedal', v: 0.4, pan: -0.15 });
              if (st % 4 === 0) push({ t, k: 'kick', v: 0.22 + (st === 0 && R.p(0.15) ? 0.3 : 0), soft: 1 });
              if (dl === 2 && st % 4 === 2 && R.p(0.12 + 0.2 * E)) push({ t, k: 'snare', v: 0.16 + R.r(0, 0.12), ghost: 1, brushy: 1 });
              if (dl === 2 && st % 4 === 0) push({ t, k: 'brush', v: 0.38, pan: -0.1 });
            }
          } else { // ambient light percussion
            for (let st = 0; st < 16; st += 2) push({ t: T(tb, st, false), k: 'shaker', v: (st % 4 ? 0.1 : 0.16) * (0.6 + E * 0.6), pan: -0.3 });
            push({ t: tb, k: 'kick', v: 0.45, soft: 1 });
          }
        }

        /* ---- melody ---- */
        if (pl.mel && mode !== 'ambient' && !lastBar) {
          const pb = b % 8, half = Math.floor(pb / 2) % 4, inMotif = pb % 2;
          let mot = half === 2 ? motifB : motifA;
          let notes = mot.filter(n => Math.floor(n.slot / 8) === inMotif);
          if (half === 1 && inMotif === 1) notes = notes.map((n, k) => k === notes.length - 1 ? { slot: n.slot, deg: n.deg + (M.p(0.5) ? 1 : -1), len: n.len } : n);
          if (half === 3 && inMotif === 1) { const last = mot[mot.length - 1]; notes = [{ slot: 8, deg: last.deg, len: 6 }]; }
          const tones = Q[ch[1]].map(x => (key + ch[0] + x) % 12);
          for (const n of notes) {
            let m = degMidi(n.deg, 60);
            const sl = n.slot % 8;
            if (sl % 4 === 0) {
              let best = m, bd = 9;
              for (let dm = -2; dm <= 2; dm++) if (tones.includes(((m + dm) % 12 + 12) % 12) && Math.abs(dm) < bd) { bd = Math.abs(dm); best = m + dm; }
              m = best;
            }
            while (m > 88) m -= 12; while (m < 64) m += 12;
            const st = sl * 2;
            push({ t: T(tb, st, jz), k: melType, m, v: M.r(0.45, 0.62), d: Math.min(n.len * 2 * step, 2.2), pan: M.r(-0.25, 0.25) });
          }
        }

        /* ---- answer reveal: clear the pitched parts so the home chord lands alone ---- */
        if (cad && (cad.at != null || cad.soon)) {
          const bars = out.splice(barFrom), a = cad.at;
          for (const e of bars) {
            if (e.m == null) { out.push(e); continue; }
            if (cad.soon) { if (e.t >= tb + beat * 0.9) out.push(e); continue; } // home chord is still ringing
            if (e.t >= a - 0.05 || a - tb < beat) continue;
            out.push(e.t + e.d > a ? Object.assign(e, { d: Math.max(0.06, a - e.t) }) : e);
          }
        }
      }
    }
    this.countdown(out, start, t0, tEnd, key, bar, keysType);
    if (epi) {
      // Trim the bar grid to the block: a cut opening bar keeps what still rings, nothing spills past the end.
      const early = t0 < start - 0.01 || start === 0, late = t0 + nBars * bar > tEnd + 0.01;
      for (const e of early || late ? out.splice(0) : []) {
        if (early && e.t < start) {
          if (e.t > start - 0.03) e.t = start;
          else if (e.d && e.t + e.d > start + 0.4) { e.d += e.t - start; e.t = start; }
          else continue;
        }
        if (late && e.t >= tEnd - 0.02) continue;
        if (late && e.d && e.t + e.d > tEnd) e.d = tEnd - e.t;
        out.push(e);
      }
    } else if (fit && t0 < 0.01) {
      // Opening bar cut by 0:00: keep what is still ringing, drop the rest.
      const cut = out.splice(0);
      for (const e of cut) {
        if (e.t >= 0) out.push(e);
        else if (e.t > -0.03) out.push(Object.assign(e, { t: 0 }));
        else if (e.d && e.t + e.d > 0.4) out.push(Object.assign(e, { d: e.d + e.t, t: 0 }));
      }
    }
    // section close: filter down into next section
    if (!brief) filt.push({ t: tEnd - bar, v: base }); filt.push({ t: tEnd, v: low });
    this.sections.push({ i, label: epi ? synced.label : '', t: Math.max(0, start), end: tEnd, key, keyName: KEYS[key], bpm, prog: progLabel(A), progB: progLabel(B), drums: mode === 'lofi' ? drum.n : mode === 'jazz' ? 'Brushes and ride' : 'Pads', keys: keysType, mel: melType, plan: plan.map((pl, p) => ({ t: Math.max(0, start, t0 + starts[p] * bar), end: epi && p === nPh - 1 ? tEnd : t0 + (starts[p] + lens[p]) * bar, drums: pl.drums, mel: pl.mel, brk: pl.brk })) });
    this.end = tEnd;
  }

  texture(out, from, to) {
    const S = this.s, amt = S.texture * (S.mode === 'jazz' ? 0.6 : 1);
    if (amt <= 0.001) { this.texT = to; return; }
    while (this.texT < to) {
      const R = this.rng('tex', Math.round(this.texT * 10));
      out.push({ t: this.texT, k: 'tex', buf: S.mode === 'ambient' ? 'air' : 'vinyl', off: R.r(0, 20), rate: R.r(0.96, 1.04), d: 9, v: amt });
      this.texT += 8;
    }
  }

  trivia(out, from, to) {
    const tv = this.s.trivia; if (!tv.on) return;
    const len = tv.question + tv.answer, D = this.auto.duck;
    const reading = tv.read > 0 && tv.readDuck < 0.999, answerDip = tv.answer >= 1 && tv.duck < 0.999;
    const dipInto = t => { if (t > 0.4) D.push({ t: t - 0.4, v: 1 }); D.push({ t, v: tv.readDuck }); };
    while (true) {
      const c = this.ep ? this.ep.cues[this.cueN] : null, nx = this.ep ? this.ep.cues[this.cueN + 1] : null;
      if (this.ep && !c) break;
      const q = c ? c.q : tv.first + this.cueN * len;
      if (q >= to) break;
      const a = c ? c.a : q + tv.question, runsOn = !c || (nx && nx.q - c.end < 0.4), sec = this.sectionAt(q), key = sec ? sec.key : 0;
      const root = 72 + key;
      this.cues.push(c || { n: this.cueN + 1, q, a, end: q + len });
      if (tv.qChime && tv.chimeVol > 0) [0, 7, 12].forEach((iv, k) => out.push({ t: q + k * 0.085, k: 'chime', m: root + iv, v: tv.chimeVol * (k === 2 ? 0.8 : 0.65), d: 1.6 }));
      if (reading) {
        if (this.cueN === 0) dipInto(q);
        D.push({ t: q + tv.read, v: tv.readDuck }); D.push({ t: q + tv.read + 0.8, v: 1 });
      }
      if (tv.answer > 0) {
        if (tv.aChime && tv.chimeVol > 0) [16, 12].forEach((iv, k) => { const sa = this.sectionAt(a); out.push({ t: a + k * 0.12, k: 'chime', m: 72 + (sa ? sa.key : key) + iv, v: tv.chimeVol * 0.45, d: 1.4 }); });
        if (answerDip) {
          const late = tv.reveal && tv.answer >= 2 ? 1 : 0; // let the home chord speak before the dip
          D.push({ t: late ? a + 0.4 : a - 0.3, v: 1 }); D.push({ t: late ? a + 1.2 : a + 0.2, v: tv.duck });
          D.push({ t: a + tv.answer - 0.45, v: tv.duck }); D.push({ t: a + tv.answer, v: reading && runsOn ? tv.readDuck : 1 }); // straight from one dip into the next
        }
      }
      if (reading && !(answerDip && runsOn) && (!c || nx)) dipInto(c ? nx.q : tv.first + (this.cueN + 1) * len);
      this.cueN++;
    }
  }
}

/* ---------- generated buffers (deterministic, cached per sample rate) ---------- */
const BUFCACHE = {};
function makeArrays(sr) {
  if (BUFCACHE[sr]) return BUFCACHE[sr];
  const R = new Rng(12345);
  const noise = new Float32Array(Math.floor(sr * 2));
  for (let k = 0; k < noise.length; k++) noise[k] = R.next() * 2 - 1;
  const vl = Math.floor(sr * 24);
  const vinyl = [new Float32Array(vl), new Float32Array(vl)];
  for (let c = 0; c < 2; c++) {
    const v = vinyl[c]; let lp = 0, lp2 = 0;
    for (let k = 0; k < vl; k++) { const w = R.next() * 2 - 1; lp += (w - lp) * 0.25; lp2 += (lp - lp2) * 0.5; v[k] = lp2 * 0.05; }
    const nCr = Math.floor(24 * 22);
    for (let n = 0; n < nCr; n++) {
      const pos = Math.floor(R.next() * (vl - 400)), big = R.next() < 0.06;
      const amp = (big ? R.r(0.25, 0.5) : R.r(0.03, 0.12)) * (R.next() < 0.5 ? -1 : 1);
      const len = big ? R.i(60, 200) : R.i(8, 40);
      for (let j = 0; j < len; j++) v[pos + j] += amp * Math.exp(-j / (len / 4)) * (R.next() * 0.6 + 0.4);
    }
    // gentle slow wobble so it never feels static
    for (let k = 0; k < vl; k++) v[k] *= 0.85 + 0.15 * Math.sin(TAU * k / sr * 0.21 + c);
  }
  const air = [new Float32Array(vl), new Float32Array(vl)];
  for (let c = 0; c < 2; c++) {
    const a = air[c]; let b = 0, l1 = 0;
    for (let k = 0; k < vl; k++) { const w = R.next() * 2 - 1; b = (b + w * 0.02) * 0.998; l1 += (w - l1) * 0.05; a[k] = b * 1.2 + l1 * 0.08; }
    for (let k = 0; k < vl; k++) a[k] *= 0.7 + 0.3 * Math.sin(TAU * k / sr * (0.07 + c * 0.013));
  }
  const il = Math.floor(sr * 3.4);
  const ir = [new Float32Array(il), new Float32Array(il)];
  for (let c = 0; c < 2; c++) {
    const v = ir[c]; let lp = 0;
    for (let k = 0; k < il; k++) {
      const t = k / sr, w = R.next() * 2 - 1;
      const coef = 0.85 - 0.75 * Math.min(1, t / 2.5);
      lp += (w - lp) * coef;
      v[k] = lp * Math.exp(-t / 0.75) * (t < 0.008 ? t / 0.008 : 1);
    }
    for (let e = 0; e < 8; e++) { const pos = Math.floor(sr * R.r(0.006, 0.07)); v[pos] += R.r(-0.5, 0.5); }
    let en = 0; for (let k = 0; k < il; k++) en += v[k] * v[k];
    const g = 1 / Math.sqrt(en / 1.2); for (let k = 0; k < il; k++) v[k] *= g * 0.5;
  }
  return (BUFCACHE[sr] = { noise, vinyl, air, ir });
}
function getBuffers(ctx) {
  const A = makeArrays(ctx.sampleRate), sr = ctx.sampleRate;
  const mk = chans => { const b = ctx.createBuffer(chans.length, chans[0].length, sr); chans.forEach((c, k) => b.copyToChannel(c, k)); return b; };
  return { noise: mk([A.noise]), vinyl: mk(A.vinyl), air: mk(A.air), ir: mk(A.ir) };
}

/* ---------- instruments ---------- */
/* Each note makes only its own oscillators and envelope; filters, panning and effect
   sends live on shared buses (identical sound, far fewer audio nodes per note). */
function osc(c, type, f) { const o = c.createOscillator(); o.type = type; o.frequency.value = f; return o; }
function gain(c, v) { const g = c.createGain(); g.gain.value = v; return g; }
function filter(c, type, f, q) { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; return b; }
const BUS = {
  ep: { rev: 0.22, chain: c => [filter(c, 'lowpass', 3600, 0.3)] },
  piano: { rev: 0.25 },
  warm: { rev: 0.3, chain: c => [filter(c, 'lowpass', 1600, 0.3)] },
  pad: { rev: 0.55 },
  glass: { rev: 0.6, echo: 0.2 },
  round: { chain: c => [filter(c, 'lowpass', 650, 0.5)] },
  sub: {},
  upright: { rev: 0.08 },
  bell: { rev: 0.4, echo: 0.12 },
  kalimba: { rev: 0.35, echo: 0.1 },
  vibes: { rev: 0.3 },
  flute: { rev: 0.35, echo: 0.08, chain: c => [filter(c, 'lowpass', 1700, 0.3)] },
  kick: { chain: c => [filter(c, 'lowpass', 900, 0.2)] },
  snare: { rev: 0.3, pan: -0.05, chain: c => [filter(c, 'bandpass', 1800, 0.7), filter(c, 'lowpass', 6000, 0.2)] },
  brushsn: { rev: 0.15, pan: -0.05, chain: c => [filter(c, 'bandpass', 3000, 0.7), filter(c, 'lowpass', 6000, 0.2)] },
  sntone: { rev: 0.3, pan: -0.05, chain: c => [filter(c, 'lowpass', 6000, 0.2)] },
  rim: { rev: 0.35, pan: -0.1, chain: c => [filter(c, 'bandpass', 2600, 3)] },
  rimtone: { rev: 0.35, pan: -0.1 },
  hat: { rev: 0.08, pan: 0.18, chain: c => [filter(c, 'highpass', 5200, 0.5), filter(c, 'lowpass', 10000, 0.3)] },
  pedal: { rev: 0.08, pan: -0.15, chain: c => [filter(c, 'highpass', 5200, 0.5), filter(c, 'lowpass', 10000, 0.3)] },
  shaker: { rev: 0.12, pan: -0.25, chain: c => [filter(c, 'bandpass', 5500, 1.2)] },
  brush: { rev: 0.15, pan: -0.1, chain: c => [filter(c, 'bandpass', 2400, 0.6)] },
  ride: { rev: 0.2, pan: 0.3 }
};
function bus(G, key, echoOverride) {
  const id = key + (echoOverride ? ':' + echoOverride : '');
  if (G.buses[id]) return G.buses[id];
  const c = G.ctx, d = BUS[key] || {}, inp = gain(c, 1);
  let n = inp;
  for (const f of (d.chain ? d.chain(c) : [])) { n.connect(f); n = f; }
  if (d.pan) { const p = c.createStereoPanner(); p.pan.value = d.pan; n.connect(p); n = p; }
  n.connect(G.dry);
  if (d.rev) { const s = gain(c, d.rev); n.connect(s); s.connect(G.rev); }
  const ec = echoOverride || d.echo;
  if (ec) { const s = gain(c, ec); n.connect(s); s.connect(G.echo); }
  return (G.buses[id] = inp);
}
function out(G, node, pan, key, echo) {
  let n = node;
  if (pan) { const p = G.ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); node.connect(p); n = p; }
  n.connect(bus(G, key, echo));
}
function adsr(p, t, a, peak, dec, sus, hold, rel) {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + a);
  if (dec > 0) p.setTargetAtTime(peak * sus, t + a, dec / 3);
  p.setTargetAtTime(0, t + Math.max(a + 0.002, hold), rel / 4);
  return t + Math.max(a, hold) + rel * 1.6;
}
function wow(param, absT, t, dur, depth) {
  const n = Math.max(6, Math.ceil(dur * 10)), a = new Float32Array(n);
  for (let k = 0; k < n; k++) { const tt = absT + dur * k / (n - 1); a[k] = depth * (Math.sin(TAU * 0.31 * tt) * 0.75 + Math.sin(TAU * 1.9 * tt + 1.3) * 0.25); }
  param.setValueCurveAtTime(a, t, dur);
}
function noiseSrc(G, t, dur, e) { const s = G.ctx.createBufferSource(); s.buffer = G.bufs.noise; s.start(t, ((e.t * 7.31) % 1.7 + 1.7) % 1.7, dur); return s; }
function perc(G, t, dur, e, key, peak, tc, att) {
  const n = noiseSrc(G, t, dur, e), g = gain(G.ctx, 0);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + (att || 0.001)); g.gain.setTargetAtTime(0, t + (att || 0.001) + 0.001, tc);
  n.connect(g); g.connect(bus(G, key));
}

const INST = {
  ep(G, e, t) {
    const c = G.ctx, f = mtof(e.m), v = e.v;
    const car = osc(c, 'sine', f), mod = osc(c, 'sine', f), mg = gain(c, 0);
    mg.gain.setValueAtTime(f * 1.9 * v, t); mg.gain.setTargetAtTime(f * 0.25, t, 0.3);
    mod.connect(mg); mg.connect(car.frequency);
    const g = gain(c, 0); const end = adsr(g.gain, t, 0.005, 0.24 * v, 1.6, 0.4, e.d, 0.5);
    car.connect(g);
    if (G.wow) { wow(car.detune, e.t, t, end - t, G.wow); wow(mod.detune, e.t, t, end - t, G.wow); }
    out(G, g, e.pan, 'ep', e.echo);
    car.start(t); mod.start(t); car.stop(end); mod.stop(end);
  },
  piano(G, e, t) {
    const c = G.ctx, f = mtof(e.m), v = e.v;
    const o = osc(c, 'triangle', f), o2 = osc(c, 'sine', f * 2), g2 = gain(c, 0);
    g2.gain.setValueAtTime(0.35, t); g2.gain.setTargetAtTime(0, t, 0.15); o2.connect(g2);
    const lp = filter(c, 'lowpass', 0, 0.2);
    lp.frequency.setValueAtTime(1200 + 3000 * v, t); lp.frequency.setTargetAtTime(700, t, 0.5);
    o.connect(lp); g2.connect(lp);
    const g = gain(c, 0); const decay = 2.6 - (e.m - 48) * 0.03;
    const end = adsr(g.gain, t, 0.004, 0.28 * v, decay, 0.0, e.d, 0.35);
    lp.connect(g);
    if (G.wow) wow(o.detune, e.t, t, end - t, G.wow * 0.6);
    out(G, g, e.pan, 'piano', e.echo);
    o.start(t); o2.start(t); o.stop(end); o2.stop(Math.min(end, t + 0.8));
  },
  warm(G, e, t) {
    const c = G.ctx, f = mtof(e.m), v = e.v;
    const a = osc(c, 'sine', f), b = osc(c, 'sine', f * 1.004), h = osc(c, 'sine', f * 2), hg = gain(c, 0.25), g = gain(c, 0);
    a.connect(g); b.connect(g); h.connect(hg); hg.connect(g);
    const end = adsr(g.gain, t, 0.04, 0.15 * v, 1.2, 0.7, e.d, 0.6);
    if (G.wow) wow(a.detune, e.t, t, end - t, G.wow);
    out(G, g, e.pan, 'warm');
    [a, b, h].forEach(o => { o.start(t); o.stop(end); });
  },
  pad(G, e, t) {
    const c = G.ctx, f = mtof(e.m);
    const lp = filter(c, 'lowpass', 0, 0.4), g = gain(c, 0);
    lp.frequency.setValueAtTime(350, t); lp.frequency.linearRampToValueAtTime(1100 + 500 * e.v, t + (e.a || 1.5) * 1.5);
    const os = [-8, 0, 7].map(d => { const o = osc(c, 'sawtooth', f); o.detune.value = d; o.connect(lp); return o; });
    lp.connect(g);
    const end = adsr(g.gain, t, e.a || 1.5, 0.07 * e.v, 0, 1, e.d, 2.4);
    out(G, g, e.pan, 'pad');
    os.forEach(o => { o.start(t); o.stop(end); });
  },
  glass(G, e, t) {
    const c = G.ctx, f = mtof(e.m);
    const a = osc(c, 'sine', f), b = osc(c, 'triangle', f * 2.002), bg = gain(c, 0.12), g = gain(c, 0);
    a.connect(g); b.connect(bg); bg.connect(g);
    const end = adsr(g.gain, t, e.a || 0.02, 0.18 * e.v, e.a ? 0 : 1.5, e.a ? 1 : 0.2, e.d, e.a ? 2.4 : 1.2);
    out(G, g, e.pan, 'glass', e.echo);
    [a, b].forEach(o => { o.start(t); o.stop(end); });
  },
  round(G, e, t) {
    const c = G.ctx, f = mtof(e.m);
    const a = osc(c, 'sine', f), b = osc(c, 'triangle', f), bg = gain(c, 0.35), g = gain(c, 0);
    a.connect(g); b.connect(bg); bg.connect(g);
    const end = adsr(g.gain, t, 0.008, 0.15 * e.v, 0.5, 0.65, e.d, 0.12);
    out(G, g, 0, 'round');
    [a, b].forEach(o => { o.start(t); o.stop(end); });
  },
  sub(G, e, t) {
    const c = G.ctx, f = mtof(e.m), a = osc(c, 'sine', f), g = gain(c, 0);
    a.connect(g);
    const end = adsr(g.gain, t, 0.03, 0.17 * e.v, 0.8, 0.75, e.d, 0.4);
    out(G, g, 0, 'sub');
    a.start(t); a.stop(end);
  },
  upright(G, e, t) {
    const c = G.ctx, f = mtof(e.m);
    const a = osc(c, 'triangle', f), s = osc(c, 'sine', f), sg = gain(c, 0.6), lp = filter(c, 'lowpass', 0, 1.2), g = gain(c, 0);
    lp.frequency.setValueAtTime(1400, t); lp.frequency.setTargetAtTime(380, t, 0.06);
    a.connect(lp); s.connect(sg); sg.connect(lp); lp.connect(g);
    const end = adsr(g.gain, t, 0.006, 0.17 * e.v, 0.5, 0.35, e.d, 0.09);
    out(G, g, 0, 'upright');
    [a, s].forEach(o => { o.start(t); o.stop(end); });
  },
  bell(G, e, t) {
    const c = G.ctx, f = mtof(e.m);
    const car = osc(c, 'sine', f), mod = osc(c, 'sine', f * 3.5), mg = gain(c, 0);
    mg.gain.setValueAtTime(f * 2.2 * e.v, t); mg.gain.setTargetAtTime(0, t, 0.35);
    mod.connect(mg); mg.connect(car.frequency);
    const g = gain(c, 0); const end = adsr(g.gain, t, 0.003, 0.2 * e.v, 2.2, 0, Math.max(e.d, 0.5), 0.8);
    car.connect(g);
    out(G, g, e.pan, 'bell', e.echo);
    car.start(t); mod.start(t); car.stop(end); mod.stop(Math.min(end, t + 1.6));
  },
  kalimba(G, e, t) {
    const c = G.ctx, f = mtof(e.m);
    const a = osc(c, 'sine', f), h = osc(c, 'sine', f * 5.4), hg = gain(c, 0);
    hg.gain.setValueAtTime(0.4, t); hg.gain.setTargetAtTime(0, t, 0.025);
    h.connect(hg);
    const g = gain(c, 0); a.connect(g); hg.connect(g);
    const end = adsr(g.gain, t, 0.002, 0.25 * e.v, 1.1, 0, Math.max(e.d, 0.4), 0.4);
    out(G, g, e.pan, 'kalimba', e.echo);
    a.start(t); h.start(t); a.stop(end); h.stop(Math.min(end, t + 0.25));
  },
  vibes(G, e, t) {
    const c = G.ctx, f = mtof(e.m);
    const a = osc(c, 'sine', f), h = osc(c, 'sine', f * 4), hg = gain(c, 0);
    hg.gain.setValueAtTime(0.25, t); hg.gain.setTargetAtTime(0, t, 0.08); h.connect(hg);
    const trem = gain(c, 1), lfo = osc(c, 'sine', 5.2), lg = gain(c, 0.28);
    lfo.connect(lg); lg.connect(trem.gain);
    const g = gain(c, 0); a.connect(trem); hg.connect(trem); trem.connect(g);
    const end = adsr(g.gain, t, 0.003, 0.22 * e.v, 2.0, 0.1, Math.max(e.d, 0.6), 0.6);
    out(G, g, e.pan, 'vibes', e.echo);
    [a, lfo].forEach(o => { o.start(t); o.stop(end); }); h.start(t); h.stop(Math.min(end, t + 0.6));
  },
  flute(G, e, t) {
    const c = G.ctx, f = mtof(e.m);
    const a = osc(c, 'triangle', f);
    const vib = osc(c, 'sine', 4.8), vg = gain(c, 0);
    vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.006, t + 0.35);
    vib.connect(vg); vg.connect(a.frequency);
    const g = gain(c, 0); a.connect(g);
    const end = adsr(g.gain, t, 0.07, 0.16 * e.v, 0.4, 0.8, e.d, 0.25);
    const n = noiseSrc(G, t, end - t, e), bp = filter(c, 'bandpass', f * 2, 2), ng = gain(c, 0);
    ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(0.03 * e.v, t + 0.05); ng.gain.setTargetAtTime(0.006, t + 0.05, 0.1); ng.gain.setTargetAtTime(0, t + e.d, 0.05);
    n.connect(bp); bp.connect(ng); ng.connect(g);
    out(G, g, e.pan, 'flute', e.echo);
    [a, vib].forEach(o => { o.start(t); o.stop(end); });
  },
  kick(G, e, t) {
    const c = G.ctx, o = osc(c, 'sine', 0), g = gain(c, 0);
    o.frequency.setValueAtTime(e.soft ? 90 : 125, t); o.frequency.exponentialRampToValueAtTime(e.soft ? 45 : 47, t + 0.11);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.4 * e.v, t + 0.004); g.gain.setTargetAtTime(0, t + 0.02, e.soft ? 0.09 : 0.13);
    o.connect(g); g.connect(bus(G, 'kick'));
    o.start(t); o.stop(t + 0.75);
  },
  snare(G, e, t) {
    perc(G, t, e.ghost ? 0.12 : 0.28, e, e.brushy ? 'brushsn' : 'snare', 0.5 * e.v, e.ghost ? 0.025 : 0.06, 0.002);
    if (!e.ghost) {
      const c = G.ctx, o = osc(c, 'triangle', 185), og = gain(c, 0);
      og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.36 * e.v, t + 0.002); og.gain.setTargetAtTime(0, t + 0.004, 0.035);
      o.connect(og); og.connect(bus(G, 'sntone')); o.start(t); o.stop(t + 0.25);
    }
  },
  rim(G, e, t) {
    perc(G, t, 0.08, e, 'rim', 0.35 * e.v, 0.012, 0.001);
    const c = G.ctx, o = osc(c, 'sine', 1650), og = gain(c, 0);
    og.gain.setValueAtTime(0.12 * e.v, t); og.gain.setTargetAtTime(0, t + 0.001, 0.01);
    o.connect(og); og.connect(bus(G, 'rimtone')); o.start(t); o.stop(t + 0.1);
  },
  hat(G, e, t) { perc(G, t, 0.07, e, 'hat', 0.5 * e.v, 0.022 / 1.6); },
  ohat(G, e, t) { perc(G, t, 0.4, e, 'hat', 0.5 * e.v, 0.11 / 1.6); },
  pedal(G, e, t) { perc(G, t, 0.05, e, 'pedal', 0.5 * e.v, 0.012 / 1.6); },
  shaker(G, e, t) { perc(G, t, 0.12, e, 'shaker', 0.3 * e.v, 0.022, 0.014); },
  brush(G, e, t) { perc(G, t, 0.4, e, 'brush', 0.14 * e.v, 0.06, 0.07); },
  ride(G, e, t) {
    const c = G.ctx, m = gain(c, 0);
    if (!G.metal) {
      const mix = gain(c, 1), bp = filter(c, 'bandpass', 7800, 0.6), hp = filter(c, 'highpass', 4500, 0.3);
      [205.3, 304.4, 369.6, 522.7, 540, 800].forEach(f => { const o = osc(c, 'square', f * 1.48); o.connect(mix); o.start(0); });
      mix.connect(bp); bp.connect(hp); G.metal = hp;
    }
    G.metal.connect(m);
    m.gain.setValueAtTime(0, t); m.gain.linearRampToValueAtTime(0.13 * e.v, t + 0.002); m.gain.setTargetAtTime(0.035 * e.v, t + 0.004, 0.05); m.gain.setTargetAtTime(0, t + 0.08, 0.3);
    m.connect(bus(G, 'ride'));
  },
  chime(G, e, t) {
    const c = G.ctx, f = mtof(e.m);
    const car = osc(c, 'sine', f), mod = osc(c, 'sine', f * 2), mg = gain(c, 0);
    mg.gain.setValueAtTime(f * 1.2, t); mg.gain.setTargetAtTime(0, t, 0.25);
    mod.connect(mg); mg.connect(car.frequency);
    const sh = osc(c, 'sine', f * 3.01), sg = gain(c, 0.08); sh.connect(sg);
    const g = gain(c, 0); car.connect(g); sg.connect(g);
    const end = adsr(g.gain, t, 0.004, 0.16 * e.v, 1.8, 0, e.d, 1.0);
    g.connect(G.chime);
    [car, mod, sh].forEach(o => { o.start(t); o.stop(end); });
  },
  tick(G, e, t) {
    const c = G.ctx, f = mtof(e.m), o = osc(c, 'sine', f), g = gain(c, 0);
    o.frequency.setValueAtTime(f * 1.25, t); o.frequency.setTargetAtTime(f, t, 0.006);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.21 * e.v, t + 0.002); g.gain.setTargetAtTime(0, t + 0.003, 0.022);
    o.connect(g); g.connect(G.chime); o.start(t); o.stop(t + 0.25);
  },
  rise(G, e, t) {
    const c = G.ctx, f = mtof(e.m), a = osc(c, 'sine', f), h = osc(c, 'sine', f * 2), hg = gain(c, 0.18), g = gain(c, 0);
    a.connect(g); h.connect(hg); hg.connect(g);
    const end = adsr(g.gain, t, 0.012, 0.17 * e.v, 1.1, 0, e.d, 0.5);
    g.connect(G.chime); [a, h].forEach(o => { o.start(t); o.stop(end); });
  },
  swell(G, e, t) {
    const c = G.ctx, f = mtof(e.m), g = gain(c, 0), end = t + e.d + 0.6;
    const os = [-5, 5].map(d => { const o = osc(c, 'triangle', f); o.detune.value = d; o.connect(g); return o; });
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.025 * e.v, t + e.d * 0.6); g.gain.linearRampToValueAtTime(0.075 * e.v, t + e.d); g.gain.setTargetAtTime(0, t + e.d, 0.1);
    out(G, g, e.pan, 'pad'); os.forEach(o => { o.start(t); o.stop(end); });
  },
  tex(G, e, t) {
    const c = G.ctx, s = c.createBufferSource();
    s.buffer = G.bufs[e.buf]; s.loop = true; s.playbackRate.value = e.rate;
    const g = gain(c, 0), lvl = (e.buf === 'air' ? 0.33 : 0.8) * e.v;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lvl, t + 1); g.gain.setValueAtTime(lvl, t + e.d - 1); g.gain.linearRampToValueAtTime(0, t + e.d);
    s.connect(g); g.connect(G.dry);
    s.start(t, e.off); s.stop(t + e.d);
  }
};

/* ---------- graph ---------- */
const KNEE = 0.62;
function soft(x) { const a = Math.abs(x); if (a <= KNEE) return x; const y = KNEE + (1 - KNEE) * Math.tanh((a - KNEE) / (1 - KNEE)); return x < 0 ? -y : y; }
function valueAt(pts, t) {
  if (!pts.length) return 1;
  if (t <= pts[0].t) return pts[0].v;
  for (let k = 1; k < pts.length; k++) if (pts[k].t >= t) { const a = pts[k - 1], b = pts[k]; return b.t === a.t ? b.v : a.v + (b.v - a.v) * (t - a.t) / (b.t - a.t); }
  return pts[pts.length - 1].v;
}
/* Write the absolute-time automation points into a context window [from, to]. */
function applyAuto(param, pts, off, from, to, dflt) {
  if (!pts || !pts.length) { param.value = dflt; return; }
  param.setValueAtTime(valueAt(pts, from), Math.max(0, from + off));
  let last = from;
  for (const p of pts) {
    if (p.t <= last) continue;
    if (p.t > to) { param.linearRampToValueAtTime(valueAt(pts, to), to + off); return; }
    param.linearRampToValueAtTime(p.v, p.t + off); last = p.t;
  }
}
function buildGraph(ctx, S, comp, off, from, to) {
  const P = MODES[S.mode];
  const G = { ctx, buses: {}, bufs: getBuffers(ctx), wow: S.mode === 'lofi' ? 7 : S.mode === 'jazz' ? 2 : 3 };
  G.dry = gain(ctx, 1); G.rev = gain(ctx, 1); G.echo = gain(ctx, 1); G.chime = gain(ctx, 1);
  const pre = ctx.createDelay(0.2); pre.delayTime.value = 0.02;
  const conv = ctx.createConvolver(); conv.normalize = false; conv.buffer = G.bufs.ir;
  const rr = gain(ctx, P.rev);
  G.rev.connect(pre); pre.connect(conv); conv.connect(rr);
  const ed = ctx.createDelay(2); ed.delayTime.value = 0.46;
  const efb = gain(ctx, 0.36), elp = filter(ctx, 'lowpass', 2300, 0.3), er = gain(ctx, 0.55);
  G.echo.connect(ed); ed.connect(elp); elp.connect(efb); efb.connect(ed); elp.connect(er);
  const sum = gain(ctx, 1); G.dry.connect(sum); rr.connect(sum); er.connect(sum);
  const hp = filter(ctx, 'highpass', 32, 0.5), lp = filter(ctx, 'lowpass', 8000, 0.45);
  sum.connect(hp); hp.connect(lp);
  const duck = gain(ctx, 1); lp.connect(duck);
  const master = gain(ctx, 1); duck.connect(master);
  // chimes skip the music dip; two soft echoes give them space without a second reverb
  G.chime.connect(master);
  const clp = filter(ctx, 'lowpass', 3500, 0.3); G.chime.connect(clp);
  [[0.11, 0.3], [0.27, 0.18], [0.46, 0.1]].forEach(([d, g]) => { const dl = ctx.createDelay(1); dl.delayTime.value = d; const gg = gain(ctx, g); clp.connect(dl); dl.connect(gg); gg.connect(master); });
  const fin = gain(ctx, P.master); master.connect(fin);
  applyAuto(lp.frequency, comp.auto.filt, off, from, to, 8000);
  applyAuto(duck.gain, comp.auto.duck, off, from, to, 1);
  applyAuto(master.gain, comp.auto.master, off, from, to, 1);
  G.out = fin; G.lp = lp; G.duckNode = duck; G.masterNode = master;
  return G;
}
function play(G, e, off) { const f = INST[e.k]; if (f) f(G, e, e.t + off); }

/* ---------- offline render to WAV (chunked overlap-add) ---------- */
function scoreFor(settings, duration) {
  const S = normalize(settings), comp = new Composer(S).until(duration + 1);
  const fadeIn = comp.fit ? clamp(S.trivia.first, 0.01, 1.2) : 1.2; // never fade over question 1's chime
  comp.auto.master = [{ t: 0, v: 0 }, { t: fadeIn, v: 1 }, { t: Math.max(1.3, duration - (comp.ep && duration >= comp.ep.total ? Math.min(6, S.trivia.outro * 0.5) : 6)), v: 1 }, { t: duration, v: 0 }];
  comp.cues = comp.cues.filter(c => c.q < duration - 4);
  return { S, comp };
}
async function render(settings, duration, opts) {
  opts = opts || {};
  const sr = opts.sampleRate || 48000, CH = 2;
  const OAC = opts.OfflineAudioContext || root.OfflineAudioContext || root.webkitOfflineAudioContext;
  const { S, comp } = scoreFor(settings, duration);
  const P = MODES[S.mode], tail = P.tail, chunk = opts.chunk || 60;
  const total = Math.round(duration * sr);
  const evs = comp.events.filter(e => e.t < duration - 2.5 && (e.k !== 'chime' || e.t < duration - 4) && (!opts.filter || opts.filter(e)));
  let carry = null, written = 0, peak = 0, sumSq = 0, clipped = 0;
  const parts = []; let blobAcc = null;
  const stats = { peak: 0, rms: 0, clipped: 0 };
  const n = Math.ceil(duration / chunk), tailS = Math.round(tail * sr);
  const lower = x => { let lo = 0, hi = evs.length; while (lo < hi) { const m = (lo + hi) >> 1; if (evs[m].t < x) lo = m + 1; else hi = m; } return lo; };
  const geom = k => { const t0 = k * chunk, len = Math.min(chunk, duration - t0); return { t0, len, lenS: Math.min(Math.round((t0 + len) * sr), total) - Math.round(t0 * sr) }; };
  // Chunks are independent (their tails are added afterwards), so a few render at once on separate audio threads.
  const start = k => {
    const { t0, len, lenS } = geom(k);
    const ctx = new OAC(CH, lenS + tailS, sr), off = -t0;
    const G = buildGraph(ctx, S, comp, off, t0, t0 + len + tail);
    G.out.connect(ctx.destination);
    for (let j = lower(t0), e2 = lower(t0 + len); j < e2; j++) play(G, evs[j], off);
    return ctx.startRendering();
  };
  const par = Math.max(1, opts.parallel || 3), pending = [];
  for (let k = 0; k < Math.min(par, n); k++) pending.push(start(k));
  for (let k = 0; k < n; k++) {
    if (opts.cancelled && opts.cancelled()) throw new Error('cancelled');
    const buf = await pending.shift();
    if (k + par < n) pending.push(start(k + par));
    const { t0, len, lenS } = geom(k);
    const L = buf.getChannelData(0), R = buf.getChannelData(1);
    if (carry) { const m = Math.min(carry[0].length, L.length); for (let s = 0; s < m; s++) { L[s] += carry[0][s]; R[s] += carry[1][s]; } }
    carry = [L.slice(lenS), R.slice(lenS)];
    const pcm = new Int16Array(lenS * CH);
    for (let s = 0; s < lenS; s++) {
      const a = L[s], b = R[s];
      const pa = Math.abs(a), pb = Math.abs(b); if (pa > peak) peak = pa; if (pb > peak) peak = pb;
      sumSq += a * a + b * b;
      if (pa > 1 || pb > 1) clipped++;
      pcm[s * 2] = Math.max(-32767, Math.min(32767, Math.round(soft(a) * 32767)));
      pcm[s * 2 + 1] = Math.max(-32767, Math.min(32767, Math.round(soft(b) * 32767)));
    }
    written += lenS;
    parts.push(pcm);
    if (typeof Blob !== 'undefined' && parts.length >= 5 && !opts.keepArrays) { blobAcc = new Blob(blobAcc ? [blobAcc, ...parts] : parts); parts.length = 0; }
    if (opts.onProgress) opts.onProgress((k + 1) / n, t0 + len);
    await new Promise(r => setTimeout(r, 0));
  }
  stats.peak = peak; stats.rms = Math.sqrt(sumSq / (written * 2)); stats.clipped = clipped;
  const header = wavHeader(written, sr, CH);
  let pieces = blobAcc ? [blobAcc, ...parts] : parts;
  return { header, pieces, sampleRate: sr, frames: written, stats, cues: comp.cues, sections: comp.sections };
}
function wavHeader(frames, sr, ch) {
  const dataBytes = frames * ch * 2, b = new ArrayBuffer(44), v = new DataView(b);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + dataBytes, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, sr, true);
  v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, dataBytes, true);
  return new Uint8Array(b);
}

/* ---------- live playback ---------- */
class Player {
  constructor() { this.ctx = null; this.playing = false; }
  async start(settings, from) {
    this.stop();
    const S = normalize(settings);
    const AC = root.AudioContext || root.webkitAudioContext;
    const ctx = this.ctx = new AC({ latencyHint: 'playback' });
    if (ctx.state === 'suspended') await ctx.resume();
    const comp = this.comp = new Composer(S).until((from || 0) + 30);
    comp.auto.master = [{ t: from || 0, v: 0 }, { t: (from || 0) + 0.8, v: 1 }];
    if (comp.ep) { const z = comp.ep.total, f = z - Math.min(6, S.trivia.outro * 0.5); if (f > (from || 0) + 0.8) comp.auto.master.push({ t: f, v: 1 }, { t: z, v: 0 }); }
    this.S = S; this.from = from || 0;
    this.off = ctx.currentTime + 0.15 - this.from;
    this.G = buildGraph(ctx, S, comp, this.off, this.from, comp.end);
    this.autoAt = comp.end;
    const shaper = ctx.createWaveShaper(); const curve = new Float32Array(2049);
    for (let k = 0; k < curve.length; k++) curve[k] = soft((k / 1024 - 1) * 1.6) / 1;
    shaper.curve = curve;
    const pre = gain(ctx, 1 / 1.6), post = gain(ctx, 1);
    this.analyser = ctx.createAnalyser(); this.analyser.fftSize = 2048; this.analyser.smoothingTimeConstant = 0.8;
    this.G.out.connect(pre); pre.connect(shaper); shaper.connect(post); post.connect(this.analyser); this.analyser.connect(ctx.destination);
    this.ei = 0; while (this.ei < comp.events.length && comp.events[this.ei].t < this.from) this.ei++;
    this.playing = true;
    this.timer = setInterval(() => this.tick(), 120);
    this.tick();
  }
  now() { return this.ctx ? this.ctx.currentTime - this.off : 0; }
  tick() {
    if (!this.playing) return;
    const now = this.now(), horizon = now + 1.2, comp = this.comp;
    if (comp.end < horizon + 20) {
      const oldEnd = comp.end; comp.until(horizon + 40);
      // extend automation for the newly composed stretch
      const ext = (param, pts) => { let last = oldEnd; for (const p of pts) { if (p.t <= last) continue; param.linearRampToValueAtTime(p.v, p.t + this.off); last = p.t; } };
      ext(this.G.lp.frequency, comp.auto.filt); ext(this.G.duckNode.gain, comp.auto.duck);
    }
    const evs = comp.events;
    while (this.ei < evs.length && evs[this.ei].t < horizon) {
      const e = evs[this.ei++];
      if (e.t + this.off >= this.ctx.currentTime) play(this.G, e, this.off);
    }
  }
  stop() {
    this.playing = false; clearInterval(this.timer);
    if (this.ctx) { const c = this.ctx; this.ctx = null; try { c.close(); } catch (e) { } }
  }
}

const API = { Composer, Rng, hash, normalize, MODES, KEYS, render, scoreFor, fitRounds, episode, Player, wavHeader, soft, buildGraph, play, PROGS, progLabel };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MusicEngine = API;
})(typeof window !== 'undefined' ? window : globalThis);
