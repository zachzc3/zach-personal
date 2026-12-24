{
const ME = window.MusicEngine;
const $ = id => document.getElementById(id);
const fmt = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const fmtMB = b => b >= 1e9 ? (b / 1e9).toFixed(2) + ' GB' : Math.round(b / 1e6) + ' MB';
const ADJ = ['paper', 'velvet', 'amber', 'quiet', 'misty', 'golden', 'sleepy', 'cozy', 'silver', 'rainy', 'mellow', 'hazy', 'lunar', 'drifting', 'soft', 'dusky', 'warm', 'gentle', 'faded', 'violet'];
const NOUN = ['lantern', 'harbor', 'teacup', 'meadow', 'record', 'window', 'garden', 'library', 'comet', 'tram', 'orchard', 'notebook', 'lagoon', 'sofa', 'attic', 'kite', 'puzzle', 'riddle', 'atlas', 'chalk'];
const STORE = 'music-designer-v1';
const SLIDERS = ['mood', 'tempo', 'energy', 'texture'];

/* ---------- settings ---------- */
function settings() {
  return {
    mode: $('mode').value, mood: $('mood').value / 100, tempo: +$('tempo').value, energy: $('energy').value / 100, texture: $('texture').value / 100,
    seed: $('seed').value.trim() || 'chill',
    trivia: { on: $('tvOn').checked, first: +$('tvFirst').value, question: +$('tvQ').value, answer: +$('tvA').value, qChime: $('tvQc').checked, aChime: $('tvAc').checked, duck: $('tvDuck').value / 100, chimeVol: $('tvVol').value / 100, sync: $('tvSync').checked, count: +$('tvCount').value, countStyle: $('tvStyle').value, reveal: $('tvReveal').checked, read: +$('tvRead').value, readDuck: $('tvReadDuck').value / 100,
      ep: $('epOn').checked, rounds: +$('epRounds').value, perRound: +$('epPer').value, brk: +$('epBreak').value, finalQ: +$('epFinal').value, outro: +$('epOutro').value }
  };
}
const MAX_MIN = 60;
function episodeOf(s) { return s.trivia.on && s.trivia.ep ? ME.episode(ME.normalize(s)) : null; }
function lengthMin() { const ep = episodeOf(settings()); if (ep) return Math.min(MAX_MIN, ep.total / 60); const v = $('len').value; return v === 'custom' ? Math.max(1, Math.min(60, Math.round(+$('customLen').value || 1))) : +v; }
// Round settings travel as one part, e.g. r8-20-5-1-1-45-70-1-5-0-1-7-35-1-3-10-15-40-20 (decimal points become _ because parts split on dots).
const COUNT_STYLES = ['both', 'notes', 'ticks'];
const roundsOf = v => 'r' + [v.first, v.question, v.answer, +v.qChime, +v.aChime, Math.round(v.duck * 100), Math.round(v.chimeVol * 100), +v.sync, v.count, COUNT_STYLES.indexOf(v.countStyle), +v.reveal, v.read, Math.round(v.readDuck * 100), +v.ep, v.rounds, v.perRound, v.brk, v.finalQ, v.outro].join('-').replace(/\./g, '_');
const lengthName = min => Number.isInteger(min) ? `${min} minute${min > 1 ? 's' : ''}` : fmt(Math.round(min * 60));
const recipeOf = s => [s.mode, 'm' + Math.round(s.mood * 100), 't' + s.tempo, 'e' + Math.round(s.energy * 100), 'x' + Math.round(s.texture * 100), ...(s.trivia.on ? [roundsOf(s.trivia)] : []), s.seed].join('.');
function applyRecipe(txt) {
  const p = txt.trim().split('.'); if (p.length < 6 || !ME.MODES[p[0]]) return false;
  const num = (x, c) => x && x[0] === c ? +x.slice(1) : NaN;
  const vals = { mood: num(p[1], 'm'), tempo: num(p[2], 't'), energy: num(p[3], 'e'), texture: num(p[4], 'x') };
  if (Object.values(vals).some(isNaN)) return false;
  setMode(p[0], false);
  for (const k of SLIDERS) $(k).value = vals[k];
  const rounds = p.length > 6 && /^r[\d_]+(-[\d_]+){7}(-(0|3|5|10)-[012]-[01](-[\d_]+-\d+(-[01](-[\d_]+){5})?)?)?$/.test(p[5]) ? p[5].slice(1).split('-').map(x => +x.replace('_', '.')) : null;
  $('tvOn').checked = !!rounds;
  if (rounds) {
    if (rounds.length < 11) rounds.push(0, 0, 0); // codes from before the countdown existed
    if (rounds.length < 13) rounds.push(0, 35); // and from before the voiceover dip
    if (rounds.length < 19) rounds.push(0, 3, 10, 15, 40, 20); // and from before episodes
    rounds[9] = COUNT_STYLES[rounds[9]];
    ['tvFirst', 'tvQ', 'tvA', 'tvQc', 'tvAc', 'tvDuck', 'tvVol', 'tvSync', 'tvCount', 'tvStyle', 'tvReveal', 'tvRead', 'tvReadDuck', 'epOn', 'epRounds', 'epPer', 'epBreak', 'epFinal', 'epOutro'].forEach((id, k) => { const e = $(id); if (e.type === 'checkbox') e.checked = !!rounds[k]; else e.value = rounds[k]; });
  }
  $('seed').value = p.slice(rounds ? 6 : 5).join('.');
  return true;
}
function setMode(m, resetTempo) {
  $('mode').value = m;
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m));
  if (resetTempo) $('tempo').value = ME.MODES[m].tempo;
  $('texture').closest('.row').querySelector('.ends').lastElementChild.textContent = m === 'ambient' ? 'Airy' : 'Dusty';
}
function labels() {
  const s = settings();
  $('moodOut').textContent = s.mood < 0.34 ? 'Mellow' : s.mood > 0.66 ? 'Bright' : 'Balanced';
  $('tempoOut').textContent = s.tempo + ' bpm';
  $('energyOut').textContent = s.energy < 0.3 ? 'Calm' : s.energy > 0.7 ? 'Busy' : 'Steady';
  $('textureOut').textContent = Math.round(s.texture * 100) + '%';
  $('tvDuckOut').textContent = s.trivia.duck >= 0.99 ? 'No dip' : Math.round(s.trivia.duck * 100) + '%';
  $('tvVolOut').textContent = Math.round(s.trivia.chimeVol * 100) + '%';
  $('tvBox').classList.toggle('off', !s.trivia.on);
  $('tvStyle').disabled = s.trivia.count === 0;
  const nt = ME.normalize(s).trivia;
  $('countOut').textContent = s.trivia.count && nt.count < s.trivia.count ? (nt.count ? `Shortened to ${nt.count} second${nt.count > 1 ? 's' : ''} so it fits your question time.` : 'Question time is too short for a countdown.') : '';
  $('tvReadDuckOut').textContent = s.trivia.readDuck >= 0.99 ? 'No dip' : Math.round(s.trivia.readDuck * 100) + '%';
  $('tvReadDuck').closest('.row').classList.toggle('off', !nt.read);
  $('readOut').textContent = !s.trivia.read ? 'Off. Enter how many seconds you spend reading each question aloud.'
    : !nt.read ? 'Too short to dip: it needs at least 1 second of reading and 1.5 seconds after it.'
    : nt.read < s.trivia.read ? `Shortened to ${+nt.read.toFixed(1)} seconds so the music can come back before the answer.`
    : nt.count && nt.read > nt.question - nt.count ? 'Your reading runs into the countdown. Shorten one of them for a cleaner build.'
    : 'The music dips as each question appears, then comes back when you finish reading.';
  const ep = episodeOf(s);
  const fit = s.trivia.on && s.trivia.sync ? ME.fitRounds(ME.normalize(s).tempo, ME.normalize(s).trivia) : null;
  $('syncOut').textContent = fit ? `${fit.rounds > 1 ? `Every ${fit.rounds} questions fill` : 'Each question fills'} ${fit.bars} bar${fit.bars > 1 ? 's' : ''} at ${+fit.bpm.toFixed(1)} bpm (you chose ${s.tempo}). ` + (fit.rounds === 1 ? 'Every question lands on a downbeat.' : 'Every question lands on a beat.') + (ep ? ' New sections start only with a question or a new part of the episode.' : ' New sections start only with a question.') : 'Off: the music runs on its own, separate from your questions.';
  $('epBox').hidden = !s.trivia.ep;
  $('customLen').closest('div').classList.toggle('off', !!ep || $('len').value !== 'custom');
  $('len').closest('div').classList.toggle('off', !!ep); $('len').disabled = !!ep; $('customLen').disabled = !!ep;
  $('epOut').textContent = !ep ? '' : `${ep.cues.length} questions, ${fmt(ep.total)} long. ` + ep.blocks.map(b => `${b.label} ${fmt(b.t)}`).join(' · ')
    + (ep.total > MAX_MIN * 60 ? '. This is over an hour, so the export will stop at 1:00:00. Use fewer questions or rounds, or split it into two exports.' : '. The export length is set for you.');
  if (document.activeElement !== $('recipe')) $('recipe').value = recipeOf(s);
  const min = lengthMin(), sr = +$('rate').value, bytes = sr * 4 * 60 * min + 44;
  $('size').innerHTML = '';
  const b = document.createElement('b'); b.textContent = fmtMB(bytes);
  $('size').append('File size: ', b, ` for ${lengthName(min)} (about ${fmtMB(sr * 4 * 60)} a minute, ${fmtMB(sr * 4 * 3600)} for a full hour).`);
}
function save() { try { const o = {}; document.querySelectorAll('input,select').forEach(e => { if (e.id) o[e.id] = e.type === 'checkbox' ? e.checked : e.value; }); localStorage.setItem(STORE, JSON.stringify(o)); } catch (e) { } }
function load() {
  try {
    const o = JSON.parse(localStorage.getItem(STORE) || 'null'); if (!o) return;
    for (const [k, v] of Object.entries(o)) { const e = $(k); if (!e || k === 'recipe') continue; if (e.type === 'checkbox') e.checked = v; else e.value = v; }
  } catch (e) { }
}

/* ---------- timeline preview ---------- */
let score = null;
const secColor = (key, i) => `hsl(${(key * 30 + 330) % 360} 38% ${34 + (i % 2) * 6}%)`;
function drawTimeline() {
  const s = settings(), dur = lengthMin() * 60;
  score = ME.scoreFor(s, dur).comp;
  const tl = $('timeline'), head = $('head');
  tl.replaceChildren(head);
  for (const sec of score.sections) {
    if (sec.t >= dur) break;
    const w = (Math.min(sec.end, dur) - sec.t) / dur * 100;
    const d = document.createElement('div'); d.className = 'sec'; d.style.width = w + '%'; d.style.background = secColor(sec.key, sec.i);
    for (const ph of sec.plan) {
      if (ph.t >= dur) break;
      const p = document.createElement('div'); p.className = 'ph';
      const h = ph.brk ? 30 : 30 + ph.drums * 22 + (ph.mel ? 14 : 0);
      p.style.height = h + '%'; p.style.flex = String(Math.min(ph.end, dur) - ph.t); p.style.background = 'rgba(255,255,255,.13)';
      d.append(p);
    }
    if (w > 7) { const lab = document.createElement('i'); lab.textContent = sec.label || `${sec.keyName} · ${Math.round(sec.bpm)}`; d.append(lab); }
    d.title = `${fmt(sec.t)}  ${sec.label ? sec.label + ', ' : ''}${sec.keyName}, ${Math.round(sec.bpm)} bpm, ${sec.prog}`;
    tl.append(d);
  }
  for (const c of score.cues) {
    for (const [t, cls] of [[c.q, 'tick'], [c.a, 'tick a']]) { if (t >= dur) continue; const k = document.createElement('div'); k.className = cls; k.style.left = (t / dur * 100) + '%'; tl.append(k); }
  }
  const sc = $('scale'); sc.replaceChildren();
  for (let k = 0; k <= 4; k++) { const sp = document.createElement('span'); sp.textContent = fmt(dur * k / 4); sc.append(sp); }
  const n = score.sections.filter(x => x.t < dur).length;
  $('secList').textContent = `${n} section${n > 1 ? 's' : ''} in ${lengthName(lengthMin())}. Each brings its own chords and groove, and ${score.fit ? 'the key drifts slowly between them while the tempo stays locked to your questions' : 'key and tempo drift slowly between them'}. Taller blocks are busier passages; dips are short breaks.`;
  const tv = s.trivia;
  if (tv.on) {
    const cues = score.cues;
    $('cues').textContent = cues.length ? `${cues.length} question${cues.length > 1 ? 's' : ''}. ` + cues.slice(0, 4).map(c => `Q${c.n} ${fmt(c.q)}, answer ${fmt(c.a)}`).join(' · ') + (cues.length > 4 ? ' …' : '') : 'No questions fit in this length.';
  }
}

/* ---------- live playback ---------- */
const player = new ME.Player();
let raf = 0;
function readout() {
  if (!player.playing || !player.comp) return;
  const t = player.now(), sec = player.comp.sectionAt(Math.max(0, t));
  $('clock').textContent = fmt(t);
  if (sec) { $('nowKey').textContent = `${sec.keyName} major · ${Math.round(sec.bpm)} bpm`; $('nowInfo').textContent = `${sec.label ? sec.label + ' · ' : ''}${sec.prog} · ${sec.drums.toLowerCase()} · ${sec.keys === 'ep' ? 'electric piano' : sec.keys === 'warm' ? 'warm organ' : 'soft piano'}, ${sec.mel}`; }
  const dur = lengthMin() * 60, head = $('head');
  if (player.comp.ep && t >= player.comp.ep.total) { stop(); return; }
  if (t < dur) { head.style.display = 'block'; head.style.left = (t / dur * 100) + '%'; } else head.style.display = 'none';
}
async function play(from) {
  try {
    await player.start(settings(), from || 0);
    $('play').textContent = 'Restart'; $('stop').disabled = false;
    $('playHint').textContent = 'Slider changes restart the music from where you are.';
    loop();
  } catch (e) { $('playHint').textContent = 'Your browser blocked audio playback. Try clicking Play again.'; }
}
function stop() {
  player.stop(); cancelAnimationFrame(raf);
  $('play').textContent = 'Play'; $('stop').disabled = true; $('head').style.display = 'none';
  $('nowKey').textContent = 'Stopped'; $('nowInfo').textContent = 'Press play to hear this seed';
  idle();
}
const cv = $('viz'), g2 = cv.getContext('2d');
function size() { const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1; cv.width = Math.max(1, r.width * d); cv.height = Math.max(1, r.height * d); }
const ro = new ResizeObserver(() => { size(); if (!player.playing) idle(); }); ro.observe(cv);
function colors() { const st = getComputedStyle(document.documentElement); return { acc: st.getPropertyValue('--acc').trim() || '#ffad7a', acc2: st.getPropertyValue('--acc2').trim() || '#8fd6c8' }; }
function idle() {
  const W = cv.width, H = cv.height, c = colors();
  g2.clearRect(0, 0, W, H);
  if (!score) return;
  const dur = lengthMin() * 60, n = 64;
  for (let k = 0; k < n; k++) {
    const t = dur * (k + 0.5) / n, sec = score.sectionAt(t);
    const ph = sec ? sec.plan.find(p => t >= p.t && t < p.end) : null;
    const h = (0.12 + (ph ? (ph.brk ? 0.05 : ph.drums * 0.12 + (ph.mel ? 0.08 : 0)) : 0) + 0.04 * Math.sin(k * 1.7)) * H;
    g2.fillStyle = k % 2 ? c.acc : c.acc2; g2.globalAlpha = 0.35;
    const bw = W / n;
    g2.fillRect(k * bw + bw * 0.2, H - h, bw * 0.6, h);
  }
  g2.globalAlpha = 1;
}
function loop() {
  cancelAnimationFrame(raf);
  const an = player.analyser; if (!an) return;
  const data = new Uint8Array(an.frequencyBinCount), wave = new Uint8Array(an.fftSize), c = colors();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = 0;
  const frame = ts => {
    if (!player.playing) return;
    raf = requestAnimationFrame(frame);
    if (reduce && ts - last < 500) { readout(); return; }
    last = ts;
    readout();
    const W = cv.width, H = cv.height; g2.clearRect(0, 0, W, H);
    an.getByteFrequencyData(data);
    const n = 64, bw = W / n;
    for (let k = 0; k < n; k++) {
      const lo = Math.floor(Math.pow(k / n, 2) * 380) + 1, hi = Math.floor(Math.pow((k + 1) / n, 2) * 380) + 2;
      let m = 0; for (let j = lo; j < hi; j++) m = Math.max(m, data[j]);
      const h = (m / 255) * H * 0.72;
      g2.fillStyle = c.acc; g2.globalAlpha = 0.25 + 0.6 * m / 255;
      g2.fillRect(k * bw + bw * 0.18, H - h, bw * 0.64, h);
    }
    g2.globalAlpha = 0.9; an.getByteTimeDomainData(wave);
    g2.strokeStyle = c.acc2; g2.lineWidth = 2 * (devicePixelRatio || 1); g2.beginPath();
    for (let k = 0; k < wave.length; k += 8) { const x = k / wave.length * W, y = H * 0.42 + (wave[k] - 128) / 128 * H * 0.22; k ? g2.lineTo(x, y) : g2.moveTo(x, y); }
    g2.stroke(); g2.globalAlpha = 1;
  };
  raf = requestAnimationFrame(frame);
}

/* ---------- export ---------- */
let result = null, cancelled = false, downloads = null, inClaude = !!(window.claude && window.claude.use);
if (inClaude) window.claude.use('downloads').then(d => { downloads = d; }).catch(() => { });
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
async function zipBlob(wav, name, onProg) {
  let crc = 0xFFFFFFFF; const step = 16 * 1024 * 1024;
  for (let o = 0; o < wav.size; o += step) {
    const u = new Uint8Array(await wav.slice(o, o + step).arrayBuffer());
    for (let k = 0; k < u.length; k++) crc = CRC[(crc ^ u[k]) & 255] ^ (crc >>> 8);
    onProg && onProg(Math.min(1, (o + step) / wav.size));
    await new Promise(r => setTimeout(r, 0));
  }
  crc = (crc ^ 0xFFFFFFFF) >>> 0;
  const nm = new TextEncoder().encode(name), d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const lh = new DataView(new ArrayBuffer(30));
  [[0, 0x04034b50, 4], [4, 20, 2], [6, 0, 2], [8, 0, 2], [10, time, 2], [12, date, 2], [14, crc, 4], [18, wav.size, 4], [22, wav.size, 4], [26, nm.length, 2], [28, 0, 2]].forEach(([o, v, n]) => n === 4 ? lh.setUint32(o, v, true) : lh.setUint16(o, v, true));
  const ch = new DataView(new ArrayBuffer(46));
  [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0, 2], [10, 0, 2], [12, time, 2], [14, date, 2], [16, crc, 4], [20, wav.size, 4], [24, wav.size, 4], [28, nm.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, 0, 4]].forEach(([o, v, n]) => n === 4 ? ch.setUint32(o, v, true) : ch.setUint16(o, v, true));
  const cdOff = 30 + nm.length + wav.size, cdSize = 46 + nm.length;
  const eo = new DataView(new ArrayBuffer(22));
  [[0, 0x06054b50, 4], [4, 0, 2], [6, 0, 2], [8, 1, 2], [10, 1, 2], [12, cdSize, 4], [16, cdOff, 4], [20, 0, 2]].forEach(([o, v, n]) => n === 4 ? eo.setUint32(o, v, true) : eo.setUint16(o, v, true));
  return new Blob([lh, nm, wav, ch, nm, eo]);
}
async function renderWav() {
  if (result && result.url) URL.revokeObjectURL(result.url);
  result = null; cancelled = false;
  const s = settings(), min = lengthMin(), dur = min * 60, sr = +$('rate').value;
  $('render').disabled = true; $('cancel').disabled = false; $('save').disabled = true; $('preview').hidden = true;
  const t0 = performance.now();
  try {
    const r = await ME.render(s, dur, {
      sampleRate: sr, parallel: (navigator.hardwareConcurrency || 4) >= 8 ? 3 : 2, cancelled: () => cancelled,
      onProgress: (f, done) => {
        $('prog').style.width = (f * 100).toFixed(1) + '%';
        const el = (performance.now() - t0) / 1000, eta = f > 0.02 ? el / f - el : 0;
        $('renderMsg').textContent = `Rendered ${fmt(done)} of ${fmt(dur)}` + (eta ? `, about ${fmt(eta)} left` : '') + '.';
      }
    });
    const wav = new Blob([r.header, ...r.pieces], { type: 'audio/wav' });
    const base = `chill-${s.mode}-${s.seed.replace(/[^a-z0-9-]+/gi, '-')}-${Number.isInteger(min) ? min + 'min' : fmt(dur).replace(/:/g, 'm') + 's'}`;
    const took = (performance.now() - t0) / 1000;
    const loud = 20 * Math.log10(r.stats.rms || 1e-9), pk = 20 * Math.log10(r.stats.peak || 1e-9);
    result = { wav, base, url: URL.createObjectURL(wav), cues: r.cues };
    $('preview').src = result.url; $('preview').hidden = false;
    $('renderMsg').textContent = `Done in ${fmt(took)}. ${fmtMB(wav.size)} WAV, average level ${loud.toFixed(1)} dB, peak ${pk.toFixed(1)} dB, nothing clipped.`;
    $('save').disabled = false;
  } catch (e) {
    $('renderMsg').textContent = e.message === 'cancelled' ? 'Render cancelled.' : 'The render stopped: ' + (e.message || e) + '. A shorter length may help on this device.';
    $('prog').style.width = '0';
  }
  $('render').disabled = false; $('cancel').disabled = true;
}
async function saveFile() {
  if (!result) return;
  const btn = $('save');
  if (!inClaude) {
    const a = document.createElement('a'); a.href = result.url; a.download = result.base + '.wav'; document.body.append(a); a.click(); a.remove();
    return;
  }
  if (!downloads) { $('renderMsg').textContent = 'Saving isn\'t available in this view. Open the page on claude.ai in a desktop browser to save the file; you can still play it above.'; return; }
  btn.disabled = true;
  try {
    if (!result.zip) { $('renderMsg').textContent = 'Packing the WAV into a .zip…'; result.zip = await zipBlob(result.wav, result.base + '.wav', f => { $('prog').style.width = (f * 100).toFixed(0) + '%'; }); }
    $('renderMsg').textContent = 'Confirm the save in the dialog.';
    await downloads.save({ filename: result.base + '.zip', data: result.zip });
    $('renderMsg').textContent = `Saved ${result.base}.zip. Unzip it to get the .wav for After Effects.`;
  } catch (e) {
    const code = e && e.code;
    $('renderMsg').textContent = code === 'declined' ? 'Save cancelled. Press Save file to try again.' : code === 'host_unavailable' ? 'This app can\'t save files. Open the page in a browser on a computer to save it.' : 'The save didn\'t go through' + (code ? ` (${code})` : '') + '. Press Save file to try again.';
  }
  btn.disabled = false;
}

/* ---------- wiring ---------- */
let tmr = 0, restartTmr = 0;
function changed(fromPlayer) {
  labels(); save();
  clearTimeout(tmr); tmr = setTimeout(() => { drawTimeline(); if (!player.playing) idle(); }, 120);
  if (result) { $('save').disabled = true; $('renderMsg').textContent = 'Settings changed. Render again to export this version.'; $('preview').hidden = true; result = null; }
  if (player.playing) { clearTimeout(restartTmr); restartTmr = setTimeout(() => play(player.now()), 350); }
}
document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { setMode(b.dataset.mode, true); changed(); }));
document.addEventListener('input', e => { if (e.target.id === 'recipe') return; if (e.target.id === 'mode') setMode($('mode').value, false); changed(); });
document.addEventListener('change', e => { if (e.target.tagName === 'SELECT') changed(); });
$('recipe').addEventListener('change', () => { if (applyRecipe($('recipe').value)) changed(); else $('recipe').value = recipeOf(settings()); });
$('newSeed').addEventListener('click', () => { const r = () => Math.floor(Math.random() * 1e6); $('seed').value = `${ADJ[r() % ADJ.length]}-${NOUN[r() % NOUN.length]}-${r() % 90 + 10}`; changed(); });
$('copyRecipe').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('recipe').value); $('copyRecipe').textContent = 'Copied'; } catch (e) { $('recipe').select(); $('copyRecipe').textContent = 'Select and copy'; } setTimeout(() => $('copyRecipe').textContent = 'Copy', 1600); });
$('copyCues').addEventListener('click', async () => {
  const line = c => `Q${c.n}\t${fmt(c.q)}\tanswer\t${fmt(c.a)}`, cs = score ? score.cues : [];
  // Episodes also list where each part starts, in time order.
  const txt = (score && score.ep
    ? score.ep.blocks.flatMap(b => [`${b.label}\t${fmt(b.t)}`, ...cs.filter(c => c.q >= b.t && c.q < b.end).map(line)]).concat(`End\t${fmt(score.ep.total)}`)
    : cs.map(line)).join('\n');
  try { await navigator.clipboard.writeText(txt); $('copyCues').textContent = 'Copied'; } catch (e) { $('copyCues').textContent = 'Copy blocked'; }
  setTimeout(() => $('copyCues').textContent = 'Copy cue times', 1600);
});
$('play').addEventListener('click', () => play(player.playing ? 0 : 0));
$('stop').addEventListener('click', stop);
$('timeline').addEventListener('click', e => { const r = $('timeline').getBoundingClientRect(); play((e.clientX - r.left) / r.width * lengthMin() * 60); });
$('render').addEventListener('click', renderWav);
$('cancel').addEventListener('click', () => { cancelled = true; });
$('save').addEventListener('click', saveFile);
$('save').textContent = inClaude ? 'Save file (.zip)' : 'Save .wav';
if (!inClaude && /\/zach-personal\//.test(location.pathname)) { const bk = document.createElement('a'); bk.href = '../'; bk.textContent = '← Zach Personal'; bk.style.color = 'var(--acc)'; document.querySelector('header').prepend(bk); }

load();
setMode($('mode').value || 'lofi', false);
labels(); drawTimeline(); size(); idle();
}
