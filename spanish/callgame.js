/* Spanish by topic: Call the Game.
   A play happens, you call it out loud in Spanish before the clock runs out.
   Lines come from gameday.js, so every call is one you can study on the Game day tab. */
{
/* Ball positions are yards from the home goal line (0) to the visitors' goal line (100).
   say: every accepted line, best one first. alt: other ways speech recognition may write it. */
const TD = { say: ["¡Touchdooown!", "¡Anotación!", "¡Está en la zona de anotación!"], alt: ["touch down"] };
const FIRST = { say: ["Primero y diez."], alt: ["1 y 10", "primero y 10", "1ro y 10", "primera y diez", "primera y 10"] };
const DRIVES = { football: [
  { id: "open", name: "Opening drive", emoji: "🏟️", blurb: "Kickoff to your first score. Start here.", plays: [
    { sit: "Pregame", see: "The lights come up and the crowd is on its feet. Open the show.", say: ["¡Bienvenidos al estadio!"], at: 50, to: 50, score: "0–0" },
    { sit: "Coin toss", see: "The Irish win the toss and want the ball.", say: ["Ganaron el volado y van a recibir."], at: 50, to: 50 },
    { sit: "Kickoff", see: "The kicker raises his hand. Everyone is lined up.", say: ["Todo listo para la patada inicial."], at: 50, to: 50 },
    { sit: "1st & 10 · own 25", see: "Touchback. The Irish start fresh at the 25.", ...FIRST, at: 25, to: 25 },
    { sit: "1st & 10 · own 25", see: "The huddle breaks and the offense walks up.", say: ["Se rompe la reunión y van a la línea."], at: 25, to: 25 },
    { sit: "1st & 10 · own 25", see: "Here's the snap to the quarterback.", say: ["Recibe el centro el quarterback."], at: 25, to: 25 },
    { sit: "3rd & 2 · own 33", see: "Two runs pick up 8 yards. They need just 2 more.", say: ["Tercera y corta."], alt: ["3 y corta", "3ra y corta", "tercera y corto"], at: 25, to: 33 },
    { sit: "3rd & 2 · own 33", see: "He bursts through the middle and he's all alone!", say: ["¡Nadie lo alcanza!"], at: 33, to: 90, big: 1 },
    { sit: "Goal line", see: "The 10, the 5… he's in!", ...TD, at: 90, to: 100, big: 1, score: "6–0" },
    { sit: "Extra point", see: "The kick is up, and it splits the uprights.", say: ["Y el punto extra es bueno."], at: 97, to: 100, score: "7–0" } ] },
  { id: "drama", name: "Flags and replays", emoji: "🚩", blurb: "Tied late, and nothing is simple.", plays: [
    { sit: "4th quarter · tied", see: "You can see the players' breath out there.", say: ["Hace frío en el campo esta noche."], at: 50, to: 50, score: "20–20" },
    { sit: "Visitors' ball · midfield", see: "He's hit, and the ball pops out! The Irish jump on it.", say: ["¡Balón suelto!"], at: 50, to: 48, big: 1 },
    { sit: "Under review", see: "The referee jogs over to the monitor.", say: ["Van a revisar la jugada."], at: 48, to: 48 },
    { sit: "Under review", see: "The ball was out. Nothing changes: Irish ball.", say: ["Se sostiene la decisión en el campo."], at: 48, to: 48 },
    { sit: "1st & 10 · own 48", see: "The Irish offense takes over with a fresh set of downs.", ...FIRST, at: 48, to: 48 },
    { sit: "1st & 10 · own 48", see: "The pass is tipped… and the other team grabs it!", say: ["¡Intercepción!"], at: 48, to: 70, big: 1 },
    { sit: "Hold on…", see: "Yellow on the grass, back at the line.", say: ["Hay pañuelo en el campo."], at: 70, to: 70 },
    { sit: "Penalty", see: "A defender jumped early. The interception is wiped out.", say: ["Castigo a la defensiva, fuera de lugar."], at: 70, to: 53 },
    { sit: "Opponent 47", see: "Trick play! The receiver throws it deep, and it's caught at the 12!", say: ["¡Qué jugada!", "¡Qué atrapada!"], at: 53, to: 88, big: 1 },
    { sit: "Last seconds", see: "He dives for the corner as the clock hits zero… he's in!", ...TD, at: 88, to: 100, big: 1, score: "26–20" } ] },
  { id: "twomin", name: "Two-minute drill", emoji: "⏱️", blurb: "Down four, 75 yards to go.", plays: [
    { sit: "4th quarter · 2:00", see: "The clock shows 2:00 and the Irish have the ball.", say: ["Quedan dos minutos."], alt: ["quedan 2 minutos"], at: 25, to: 25, score: "20–24" },
    { sit: "1st & 10 · own 25", see: "First play of the drive, a fresh set of downs.", ...FIRST, at: 25, to: 25 },
    { sit: "2nd & 12 · own 23", see: "The run is stuffed for a loss of 2.", say: ["Segunda y largo."], alt: ["2 y largo", "2da y largo", "segunda y larga"], at: 25, to: 23 },
    { sit: "2nd & 12 · own 23", see: "He goes up with one hand… and pulls it down!", say: ["¡Qué atrapada!", "¡Qué jugada!"], at: 23, to: 55, big: 1 },
    { sit: "1st & 10 · opponent 45", see: "Whistles. Something yellow is on the grass.", say: ["Hay pañuelo en el campo."], at: 55, to: 55 },
    { sit: "Penalty", see: "The defense jumped early. Five free yards.", say: ["Castigo a la defensiva, fuera de lugar."], at: 55, to: 60 },
    { sit: "1st & 5 · opponent 40", see: "Ten seconds left and no timeouts.", say: ["Se les acaba el tiempo."], at: 60, to: 60 },
    { sit: "1st & 5 · opponent 40", see: "He catches it, breaks a tackle, and turns up the sideline!", say: ["¡Se escapa por la banda!", "¡Nadie lo alcanza!"], at: 60, to: 85, big: 1 },
    { sit: "0:00", see: "He crosses the goal line with no time left!", ...TD, at: 85, to: 100, big: 1, score: "26–24" },
    { sit: "Final", see: "The Irish steal it at the very end. Give them the ending.", say: ["¡Lo ganan en la última jugada!", "¡Se acabó!", "Gran victoria para los irlandeses."], at: 100, to: 100, big: 1 } ] }
] };
const LEVELS = [
  { name: "Rookie", text: "Spanish on screen", mult: 1, extra: 4 },
  { name: "Pro", text: "First letters only", mult: 1.5, extra: 2.5 },
  { name: "Legend", text: "English only", mult: 2, extra: 1.5 }
];
const RANKS = [[0, "Novato", "Rookie"], [1000, "Reportero de banda", "Sideline reporter"], [3000, "Comentarista", "Color commentator"], [7000, "Narrador", "Play-by-play announcer"], [15000, "La Voz del Estadio", "The Voice of the Stadium"]];

window.CallGame = api => {
  const { esc, store, norm, lev, reduced } = api;
  let career = { pts: 0, games: 0, best: {}, level: 0, sound: true, quiet: false, ...store.get("call", {}) };
  const keep = () => store.set("call", career);
  const rankAt = pts => RANKS.filter(r => pts >= r[0]).length - 1;
  let g = null, run = 0, timers = [], rec = null, ac = null;
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const $ = s => document.querySelector("#gameOut " + s);

  /* ---------- matching ---------- */
  const flat = s => norm(s).replace(/(.)\1+/g, "$1");           /* "touchdooown" = "touchdown" */
  const score1 = (heard, target) => {                            /* best match anywhere in what was heard */
    const t = flat(target), h = flat(heard).split(" "), n = t.split(" ").length;
    let best = 0;
    for (let len = Math.max(1, n - 1); len <= n + 1; len++)
      for (let i = 0; i === 0 || i + len <= h.length; i++) {
        const w = h.slice(i, i + len).join(" ");
        best = Math.max(best, 1 - lev(w, t) / Math.max(w.length, t.length));
      }
    return best;
  };
  const match = (heard, play) => {
    let out = { s: 0, line: play.say[0], heard };
    play.say.forEach(line => { const s = score1(heard, line); if (s > out.s) out = { s, line, heard }; });
    (play.alt || []).forEach(a => { const s = score1(heard, a); if (s > out.s) out = { s, line: play.say[0], heard }; });
    return out;
  };

  /* ---------- crowd ---------- */
  const unlock = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== "running") ac.resume(); } catch (e) {} };
  const crowd = (loud, secs) => {
    if (!career.sound || !ac) return;
    try {
      const n = Math.floor(ac.sampleRate * secs), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(), t = ac.currentTime;
      src.buffer = buf; f.type = "bandpass"; f.Q.value = 0.7;
      f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(1100, t + 0.4); f.frequency.linearRampToValueAtTime(600, t + secs);
      v.gain.setValueAtTime(0.001, t); v.gain.linearRampToValueAtTime(loud, t + 0.25); v.gain.exponentialRampToValueAtTime(0.001, t + secs);
      src.connect(f).connect(v).connect(ac.destination); src.start();
    } catch (e) {}
  };

  /* ---------- drawing ---------- */
  const X = y => 24 + y * 3.52;
  const field = at => `<svg class="cfield" viewBox="0 0 400 104" aria-hidden="true"><rect width="400" height="104" class="cg"/><rect width="24" height="104" class="ce"/><rect x="376" width="24" height="104" class="ce"/>
    ${Array.from({ length: 11 }, (_, i) => `<line x1="${X(i * 10)}" x2="${X(i * 10)}" y1="0" y2="104"/>${i && i < 10 ? `<text x="${X(i * 10)}" y="97">${i <= 5 ? i * 10 : 100 - i * 10}</text>` : ""}`).join("")}
    <g class="cball" style="transform:translateX(${X(at)}px)"><ellipse cy="48" rx="11" ry="7"/><path d="M-5 48H5M-2 45.5v5M2 45.5v5"/></g></svg>`;
  const item = line => {
    for (const m of window.GAMEDAY.football.moments) for (const l of m.lines) {
      const [es, en, note] = l.split("|");
      if (es === line) return { emoji: m.emoji, art: "", es, en, exEs: "", exEn: "", note: note || "", kind: "phrase", pack: "nfl" };
    }
    return { emoji: "🎙️", art: "", es: line, en: "", exEs: "", exEn: "", note: "", kind: "phrase", pack: "nfl" };
  };
  const play = () => g.drive.plays[g.i];
  const hint = line => g.level === 0 ? line : g.level === 1 ? line.replace(/\p{L}+/gu, w => w.length < 3 ? w : w[0] + "…") : "";
  const paint = (html, focus) => { document.querySelector("#gameOut").innerHTML = `<div class="call">${html}</div>`; if (focus) $(focus)?.focus({ preventScroll: true }); };

  const banner = () => {
    const r = rankAt(career.pts);
    return `<section class="callcta"><div><p class="kicker light">Nuevo</p><h3>🎙️ Call the Game</h3><p>A play happens. You call it out loud in Spanish before the clock runs out.</p>${career.games ? `<p><b>${esc(RANKS[r][1])}</b> · ${career.pts.toLocaleString()} points</p>` : ""}</div><button class="gold" data-call="menu">Take the mic</button></section>`;
  };
  const menu = () => {
    stop(); g = null;
    const r = rankAt(career.pts), next = RANKS[r + 1];
    const mic = api.micOK();
    paint(`<div class="phead"><div><p class="kicker">Tú narras</p><h2>Call the Game</h2></div><button class="ghost" data-call="exit">Back to phrases</button></div>
      <div class="crank"><p><b>${esc(RANKS[r][1])}</b> <span>${esc(RANKS[r][2])}</span></p><div class="cbar"><span style="width:${next ? (career.pts - RANKS[r][0]) / (next[0] - RANKS[r][0]) * 100 : 100}%"></span></div><p class="hint">${career.pts.toLocaleString()} points${next ? ` · ${(next[0] - career.pts).toLocaleString()} to ${esc(next[1])}` : " · top rank"}</p></div>
      <h3>How much help?</h3>
      <div class="clevels" role="group" aria-label="How much help">${LEVELS.map((l, i) => `<button class="${i === career.level ? "on" : ""}" aria-pressed="${i === career.level}" data-call="level" data-v="${i}"><b>${l.name}</b><span>${l.text}</span><span>${l.mult}× points</span></button>`).join("")}</div>
      <label class="ccheck"><input type="checkbox" id="callQuiet" ${career.quiet || !mic ? "checked" : ""} ${mic ? "" : "disabled"}> Play without the mic (you grade yourself)</label>
      <p class="hint">${mic ? "The mic check uses your browser's speech recognition, which may send your voice to the browser's maker, such as Google or Apple." : "The mic isn't available in this browser. It works in Chrome and Safari."}</p>
      <h3>Pick a drive</h3>
      <div class="cdrives">${DRIVES.football.map(d => `<button class="mode" data-call="start" data-v="${d.id}"><span class="big">${d.emoji}</span><b>${esc(d.name)}</b><span>${esc(d.blurb)} ${d.plays.length} calls.${career.best[d.id] ? ` Best: ${career.best[d.id].toLocaleString()}.` : ""}</span></button>`).join("")}</div>`);
  };
  const board = () => `<div class="cboard"><span>Irish–Visitors <b>${g.score}</b></span><span>Call ${g.i + 1} of ${g.drive.plays.length}</span><span><b>${g.pts.toLocaleString()}</b> pts</span></div>`;
  const tools = () => `<div class="row center"><button class="link ctap" data-call="sound">Crowd sound: ${career.sound ? "on" : "off"}</button><button class="link ctap" data-call="menu">Quit</button></div>`;
  const cue = (p, at) => `${board()}<div class="cstage">${field(at)}</div><p class="csit">${esc(p.sit)}</p><p class="csee">${esc(p.see)}</p>`;
  const target = p => { const it = item(p.say[0]), h = hint(it.es); return `<div class="ctarget"><p class="cen">“${esc(it.en)}”</p>${h ? `<p class="ces">${esc(h)}</p>` : ""}${p.say.length > 1 && g.level ? `<p class="hint">More than one call works here.</p>` : ""}</div>`; };

  const ready = () => {
    stop(); g.phase = "ready"; g.half = !!g.retry;
    const p = play();
    if (p.score && p.at === p.to) g.score = p.score;
    paint(`${cue(p, p.at)}${target(p)}<div class="row center">${g.level === 0 ? `<button class="ghost" data-call="hear">Hear it first</button>` : ""}<button class="primary huge" data-call="snap">${g.retry ? "Run it back" : g.i ? "Next snap" : "Start calling"}</button></div>${tools()}`, "[data-call=snap]");
  };

  /* ---------- one live call ---------- */
  const snap = () => {
    stop(); unlock(); api.hush();
    const me = run, p = play(), self = g.self;
    const secs = 3 + p.say[0].split(" ").length * 0.6 + LEVELS[g.level].extra;
    const anim = p.at === p.to || reduced() ? 300 : 1300;
    g.phase = "live"; g.best = { s: 0, line: p.say[0], heard: "" }; g.speed = 1;  /* calling it before the clock starts earns the full bonus */
    if (p.score) g.score = p.score;
    paint(`${cue(p, p.at)}${target(p)}<div class="cclock"><span></span></div><p class="clive" role="status">${self ? "Get ready…" : "Turning on the mic…"}</p><p class="cheard"></p>
      <div class="row center">${self ? `<button class="primary huge" data-call="said">I said it</button>` : `<button class="ghost" data-call="nomic">Mic not working?</button>`}</div>${tools()}`);
    const ball = $(".cball");
    if (reduced()) ball.style.transition = "none";
    void ball.getBoundingClientRect(); ball.style.transform = `translateX(${X(p.to)}px)`;
    let moved = false, open = self, going = false, end = 0, tick;
    const go = () => {
      if (me !== run || going || !moved || !open) return;
      going = true; end = performance.now() + secs * 1000;
      $(".clive").textContent = "🎙️ Call it!"; $(".call").classList.add("live");
      tick = setInterval(() => {
        const left = end - performance.now();
        if (me !== run) return clearInterval(tick);
        g.speed = Math.max(0, left / (secs * 1000));
        $(".cclock span").style.width = g.speed * 100 + "%";
        if (left > 0) return;
        clearInterval(tick);
        if (self) return check();
        $(".clive").textContent = "Checking your call…";
        try { rec && rec.stop(); } catch (e) {}
        later(() => me === run && finish(), 1500);              /* let a last-second call land */
      }, 80);
      timers.push(tick);
    };
    later(() => { moved = true; go(); }, anim);
    if (self) return;
    let quick = 0;
    const toSelf = msg => { if (me !== run) return; g.self = true; api.toast(msg); ready(); };
    const hearMe = () => {
      const born = performance.now();
      const r = rec = new api.SR();
      r.lang = "es-MX"; r.interimResults = true; r.maxAlternatives = 4; r.continuous = false;
      r.onstart = () => { if (me === run) { open = true; go(); } };
      r.onresult = e => {
        if (me !== run) return;
        for (let i = e.resultIndex; i < e.results.length; i++) for (const a of e.results[i]) {
          const m = match(a.transcript, p); if (m.s > g.best.s || !g.best.heard) g.best = m;
        }
        $(".cheard").textContent = "“" + e.results[e.results.length - 1][0].transcript + "”";
        if (g.best.s >= 0.8) finish();
      };
      r.onerror = e => {
        if (me !== run) return;
        if (["not-allowed", "service-not-allowed", "audio-capture"].includes(e.error)) toSelf("The mic is blocked, so you'll grade yourself this drive.");
        else if (["network", "language-not-supported"].includes(e.error)) toSelf("Speech check isn't working here, so you'll grade yourself this drive.");
      };
      r.onend = () => {                                            /* browsers stop after a pause; keep listening until the clock ends */
        if (me !== run || (going && performance.now() >= end)) return;
        quick = performance.now() - born < 600 ? quick + 1 : 0;
        if (quick > 3) return toSelf("The mic keeps cutting out, so you'll grade yourself this drive.");
        later(() => me === run && hearMe(), 150);
      };
      try { r.start(); } catch (e) { toSelf("The mic didn't start, so you'll grade yourself this drive."); }
    };
    hearMe();
  };

  /* ---------- results ---------- */
  const check = () => {                                            /* no mic: show the line, grade yourself */
    stop(); g.phase = "check"; const p = play();
    paint(`${cue(p, p.to)}<div class="ctarget"><p class="hint">The call was</p>${p.say.map(l => `<p class="ces">${esc(l)}</p>`).join("")}</div>
      <div class="row center"><button class="bad" data-call="grade" data-v="0">Missed it</button><button class="good" data-call="grade" data-v="1">Nailed it</button></div>${tools()}`, "[data-v='1']");
    api.say(p.say[0]);
  };
  const finish = () => {
    stop(); g.phase = "result";
    const p = play(), b = g.best, tier = b.s >= 0.8 ? 2 : b.s >= 0.6 ? 1 : 0, mult = LEVELS[g.level].mult;
    const got = Math.round((tier === 2 ? (g.half ? 50 : g.self ? 100 : 100 + 50 * g.speed) : tier ? (g.half ? 25 : 50) : 0) * mult);
    const old = g.log[g.i]?.got || 0;                              /* a retry can only raise a call's points */
    g.pts += Math.max(0, got - old);
    const it = item(b.line);
    if (!g.log[g.i] || got > old) g.log[g.i] = { got: Math.max(got, old), tier: Math.max(tier, g.log[g.i]?.tier || 0), line: b.line };
    if (!g.half) g.hot = tier === 2 ? g.hot + 1 : 0;
    api.addSeen(it); if (tier === 2) api.bump(it, true);
    const head = tier === 2 ? (p.big ? "¡NARRADOR!" : ["¡Perfecto!", "¡Eso!", "¡Así se narra!"][g.i % 3]) : tier ? "¡Casi!" : "Se te fue";
    const sub = tier === 2 ? (g.hot > 2 ? `${g.hot} in a row. The crowd loves you.` : "The crowd goes wild.") : tier ? "Close. Listen once, then run it back." : b.heard ? "That wasn't the call. Listen, then run it back." : g.self ? "Listen, then run it back." : "I didn't hear a call in time.";
    const last = g.i === g.drive.plays.length - 1;
    paint(`${cue(p, p.to)}<div class="cres t${tier}" role="status"><h3>${head}</h3><p>${esc(sub)}</p><p class="ces">${esc(it.es)}</p><p class="cen">${esc(it.en)}</p>${it.note ? `<p class="hint">${esc(it.note)}</p>` : ""}${b.heard ? `<p class="hint">I heard “${esc(b.heard)}”</p>` : ""}<p class="cpts">+${Math.max(0, got - old)}</p></div>
      <div class="row center"><button class="ghost" data-call="hearline">Hear it</button>${tier < 2 ? `<button class="ghost" data-call="retry">Run it back</button>` : ""}<button class="primary" data-call="next">${last ? "Final score" : "Next play"}</button></div>${tools()}`, tier < 2 ? "[data-call=retry]" : "[data-call=next]");
    if (tier === 2) crowd(p.big ? 0.5 : 0.28, p.big ? 3.2 : 1.8);
    else if (!g.self) api.say(it.es);
  };
  const done = () => {
    stop(); g.phase = "done"; api.reset();
    const was = rankAt(career.pts), best = career.best[g.drive.id] || 0, nailed = g.log.filter(l => l.tier === 2).length, n = g.drive.plays.length;
    career.pts += g.pts; career.games++; career.best[g.drive.id] = Math.max(best, g.pts); keep();
    const now = rankAt(career.pts), work = [...new Set(g.log.filter(l => l.tier < 2).map(l => l.line))].map(item);
    if (nailed >= n * 0.7) crowd(0.5, 3.5);
    paint(`<div class="qdone"><p class="big">${now > was ? "🎖️" : nailed >= n * 0.7 ? "🏆" : "🎙️"}</p><h2>${g.pts.toLocaleString()} points</h2><p>${nailed} of ${n} calls nailed.${best && g.pts > best ? " New best for this drive." : ""}</p>
      <p>${now > was ? `Promoted to <b>${esc(RANKS[now][1])}</b> (${esc(RANKS[now][2])})!` : `Rank: <b>${esc(RANKS[now][1])}</b>${RANKS[now + 1] ? ` · ${(RANKS[now + 1][0] - career.pts).toLocaleString()} points to ${esc(RANKS[now + 1][1])}` : ""}`}</p>
      <div class="row center"><button class="primary" data-call="start" data-v="${g.drive.id}">Call it again</button><button class="ghost" data-call="menu">Pick another drive</button></div></div>
      ${work.length ? `<h3>Practice these before the next one</h3><div class="glines">${work.map(api.line).join("")}</div>` : ""}`, "[data-call=start]");
  };

  const stop = () => { run++; timers.forEach(t => { clearTimeout(t); clearInterval(t); }); timers = []; if (rec) { try { rec.abort(); } catch (e) {} rec = null; } };
  const top = () => { const el = document.querySelector("#v-game"); if (el.getBoundingClientRect().top < 0 || g) el.scrollIntoView({ block: "start", behavior: "auto" }); };
  document.addEventListener("click", e => {
    const t = e.target.closest("[data-call]"); if (!t) return;
    const a = t.dataset.call, v = t.dataset.v;
    if (a === "menu") { api.hush(); menu(); top(); }
    else if (a === "exit") { leave(); api.exit(); }
    else if (a === "level") { career.level = +v; keep(); menu(); $(`[data-call=level][data-v="${v}"]`)?.focus({ preventScroll: true }); }
    else if (a === "start") { const drive = DRIVES.football.find(d => d.id === v); g = { drive, i: 0, pts: 0, hot: 0, log: [], level: career.level, self: career.quiet || !api.micOK(), score: drive.plays[0].score, retry: false }; ready(); top(); }
    else if (a === "sound") { career.sound = !career.sound; keep(); t.textContent = `Crowd sound: ${career.sound ? "on" : "off"}`; }
    else if (!g) return;
    else if (a === "hear") api.say(play().say[0]);
    else if (a === "hearline") api.say(g.best.line);
    else if (a === "snap") snap();
    else if (a === "said") check();
    else if (a === "nomic") { g.self = true; ready(); }
    else if (a === "grade") { g.best = { s: +v, line: play().say[0], heard: "" }; api.hush(); finish(); }
    else if (a === "retry") { g.retry = true; api.hush(); ready(); }
    else if (a === "next") { g.retry = false; api.hush(); g.i++; g.i < g.drive.plays.length ? ready() : done(); }
  });
  document.addEventListener("change", e => { if (e.target.id === "callQuiet") { career.quiet = e.target.checked; keep(); } });
  document.addEventListener("visibilitychange", () => { if (document.hidden && g?.phase === "live") ready(); });
  const leave = () => { stop(); g = null; };
  return { banner, leave };
};
}
