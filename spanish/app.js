/* Spanish by topic: app */
{
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[¡!¿?.,…:;"“”]/g, "").replace(/\s+/g, " ").trim();
const store = {
  get(k, d) { try { const v = localStorage.getItem("sbt." + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("sbt." + k, JSON.stringify(v)); } catch (e) {} }
};
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- data ---------- */
const parseWord = (line, pack) => {
  const [emoji, art, es, en, exEs, exEn, note] = line.split("|");
  return { emoji, art: art || "", es, en, exEs: exEs || "", exEn: exEn || "", note: note || "", kind: art === "v" ? "verb" : "word", pack };
};
const parsePhrase = (line, pack) => {
  const [emoji, es, en, note] = line.split("|");
  return { emoji, art: "", es, en, exEs: "", exEn: "", note: note || "", kind: "phrase", pack };
};
let custom = store.get("custom", []);
const buildPacks = () => {
  const built = window.PACKS.map(p => ({ ...p, items: [...p.words.map(w => parseWord(w, p.id)), ...p.phrases.map(w => parsePhrase(w, p.id))] }));
  const mine = custom.map(c => ({ ...c, mine: true, aliases: [norm(c.name)], items: c.items.map(i => ({ ...i, pack: c.id })) }));
  return [...built, ...mine];
};
let packs = buildPacks();
const packById = id => packs.find(p => p.id === id);
const keyOf = it => it.es + "|" + it.en;
const allItems = () => packs.flatMap(p => p.items);

let saved = store.get("saved", []);
let boxes = store.get("box", {});
let due = store.get("due", {});   /* word -> day it should come back; words from before this existed count as due */
let seen = store.get("seen", []);
const isSaved = it => saved.some(s => keyOf(s) === keyOf(it));
const addSeen = it => {
  if (!it || !it.es) return;
  const k = keyOf(it);
  seen = [{ emoji: it.emoji, art: it.art, es: it.es, en: it.en, exEs: it.exEs, exEn: it.exEn, note: it.note, kind: it.kind, pack: it.pack }, ...seen.filter(s => keyOf(s) !== k)].slice(0, 600);
  store.set("seen", seen);
};

/* ---------- state ---------- */
let state = { tab: "learn", pack: "nfl", q: "", hideEn: false, filter: "all", hideLabels: false, sport: "football", verbMode: "both" };

/* ---------- speech out ---------- */
let voice = null;
const pickVoice = () => {
  if (!("speechSynthesis" in window)) return;
  const vs = speechSynthesis.getVoices();
  voice = ["es-MX", "es-US", "es-419"].map(l => vs.find(v => v.lang.replace("_", "-") === l)).find(Boolean)
    || vs.find(v => v.lang.toLowerCase().startsWith("es")) || null;
};
if ("speechSynthesis" in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
const say = (text, slow) => {
  if (!("speechSynthesis" in window)) { toast("Audio isn't available in this browser."); return; }
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = voice ? voice.lang : "es-MX";
    if (voice) u.voice = voice;
    u.rate = slow ? 0.6 : 0.92;
    speechSynthesis.speak(u);
  } catch (e) { toast("Audio didn't play."); }
};
const spoken = it => (it.art && it.art !== "v" && !it.es.startsWith(it.art + " ") ? it.art + " " : "") + it.es;
const sayItem = (it, slow) => say(it.kind === "phrase" ? it.es : spoken(it), slow);

let toastT;
const toast = msg => { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 2600); };

/* ---------- say it back (microphone) ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let micBlocked = false, rec = null;
const micOK = () => !!SR && !micBlocked;
const lev = (a, b) => {
  const m = a.length, n = b.length; if (!m || !n) return Math.max(m, n);
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
};
const sim = (a, b) => { a = norm(a); b = norm(b); const L = Math.max(a.length, b.length); return L ? 1 - lev(a, b) / L : 0; };
const listen = (it, btn) => {
  if (!micOK()) { toast("Say it needs Chrome or Safari, outside the Claude app."); return; }
  const host = btn.closest("[data-i]");
  const box = host ? host.querySelector(".said") : null;
  const targets = it.kind === "phrase" ? [it.es] : [spoken(it), it.es];
  try { rec && rec.abort(); } catch (e) {}
  rec = new SR(); rec.lang = "es-MX"; rec.interimResults = false; rec.maxAlternatives = 4;
  btn.classList.add("live"); btn.textContent = "Listening…";
  if (box) { box.className = "said"; box.textContent = "Say it now…"; }
  let got = false;
  rec.onresult = e => {
    got = true;
    const alts = [...e.results[0]].map(a => a.transcript);
    let best = 0, heard = alts[0] || "";
    alts.forEach(a => targets.forEach(t => { const s = sim(a, t); if (s > best) { best = s; heard = a; } }));
    const pct = Math.round(best * 100);
    if (box) {
      box.className = "said " + (best >= 0.86 ? "good" : best >= 0.65 ? "close" : "miss");
      box.textContent = best >= 0.86 ? `¡Perfecto! ${pct}% match.` : best >= 0.65 ? `Close: ${pct}%. I heard “${heard}”.` : `Try again. I heard “${heard}”.`;
    }
    if (best >= 0.86) bump(it, true);
    addSeen(it);
  };
  rec.onerror = e => {
    if (e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture") {
      micBlocked = true; document.body.classList.add("nomic");
      toast("The mic isn't available here. Say it works when the page is open in Chrome or Safari.");
      if (box) box.textContent = "";
    } else if (box && e.error === "no-speech") box.textContent = "I didn't hear anything. Tap Say it and try again.";
  };
  rec.onend = () => { btn.classList.remove("live"); btn.textContent = "Say it"; if (!got && box && box.textContent === "Say it now…") box.textContent = ""; };
  try { rec.start(); } catch (e) { btn.classList.remove("live"); btn.textContent = "Say it"; }
};
if (!SR) document.body.classList.add("nomic");

/* ---------- cards ---------- */
const gclass = it => it.kind === "phrase" ? "g-p" : it.kind === "verb" ? "g-v" : /^(la|las)$/.test(it.art) ? "g-f" : /^(el|los)$/.test(it.art) ? "g-m" : "g-p";
const artTag = it => it.kind === "verb" ? `<span class="art">verb</span>` : it.art ? `<span class="art">${esc(it.art)}</span>` : "";
let cardList = [];
const reg = it => cardList.push(it) - 1;
const acts = it => `<div class="acts">
      <button data-act="say">Hear</button>
      <button data-act="slow">Slow</button>
      <button data-act="mic" class="mic">Say it</button>
      <button data-act="save" class="${isSaved(it) ? "on" : ""}" aria-pressed="${isSaved(it)}">${isSaved(it) ? "Saved" : "Save"}</button>
    </div><p class="said" aria-live="polite"></p>`;
const card = (it, showPack) => {
  const i = reg(it);
  const p = showPack ? packById(it.pack) : null;
  return `<article class="card ${gclass(it)}" data-i="${i}" data-es="${esc(norm(it.es))}">
    <div class="pic" aria-hidden="true">${esc(it.emoji)}</div>
    <div class="cbody">
      <p class="es">${artTag(it)}<span class="word">${esc(it.es)}</span></p>
      <p class="en">${esc(it.en)}</p>
    </div>
    ${it.exEs ? `<button class="ex" data-act="ex"><span class="exes">${esc(it.exEs)}</span><span class="en exen">${esc(it.exEn)}</span></button>` : ""}
    ${it.note ? `<p class="note">${esc(it.note)}</p>` : ""}
    ${p ? `<p class="from">${esc(p.name)}</p>` : ""}
    ${acts(it)}
  </article>`;
};
const grid = (items, showPack) => {
  const groups = [["word", "Words"], ["verb", "Action words"], ["phrase", "What you'll hear"]];
  const f = state.filter;
  return groups.filter(([k]) => f === "all" || f === k).map(([k, label]) => {
    const list = items.filter(i => i.kind === k);
    return list.length ? `<section class="grp"><h3>${label} <span>${list.length}</span></h3><div class="cards">${list.map(i => card(i, showPack)).join("")}</div></section>` : "";
  }).join("") || `<p class="empty">Nothing in this group yet.</p>`;
};

/* ---------- hero ---------- */
const hero = p => {
  if (p.diagram) return `<div class="scroll diawrap ${state.hideLabels ? "quiz" : ""}">${window.drawDiagram(p.diagram)}</div>
    <div class="herobar"><p class="hint">Tap anything in the picture to hear it and jump to its card.<span class="swipe"> Swipe sideways to see all of it.</span></p><label class="hide"><input type="checkbox" id="hideLabels" ${state.hideLabels ? "checked" : ""}> Quiz me: hide labels</label></div>`;
  const pics = p.items.filter(i => i.kind !== "phrase").slice(0, 10);
  return `<div class="strip">${pics.map(i => `<button class="tile ${gclass(i)}" data-hear="${esc(spoken(i))}" data-es="${esc(i.es)}"><span class="big">${esc(i.emoji)}</span><span>${esc(spoken(i))}</span></button>`).join("")}</div><p class="hint">Tap a picture to hear it and jump to its card.</p>`;
};

/* ---------- search ---------- */
const search = q => {
  const n = norm(q);
  if (!n) return { pack: null, items: [] };
  const pack = packs.find(p => p.aliases.some(a => norm(a) === n) || norm(p.name) === n || norm(p.es) === n);
  const scored = [];
  packs.forEach(p => p.items.forEach(it => {
    const es = norm(it.es), en = norm(it.en);
    let s = 0;
    if (es === n || en === n) s = 5;
    else if (es.startsWith(n) || en.startsWith(n)) s = 3;
    else if (es.split(" ").includes(n) || en.split(/[ ,()]+/).includes(n)) s = 3;
    else if (n.length > 2 && (es.includes(n) || en.includes(n))) s = 2;
    else if (n.length > 3 && (norm(it.exEs).includes(n) || norm(it.exEn).includes(n))) s = 1;
    if (s) scored.push([s, it]);
  }));
  scored.sort((a, b) => b[0] - a[0]);
  const seenK = new Set();
  const items = scored.map(x => x[1]).filter(it => { const k = keyOf(it); if (seenK.has(k)) return false; seenK.add(k); return true; }).slice(0, 40);
  const fuzzyPack = !pack && !items.length ? packs.find(p => p.aliases.some(a => norm(a).includes(n) || n.includes(norm(a)))) : null;
  return { pack: pack || fuzzyPack, exact: !!pack, items };
};

/* ---------- learn ---------- */
const chips = () => packs.map(p => `<button class="chip ${p.id === state.pack && !state.q ? "on" : ""}" data-pack="${esc(p.id)}">${esc(p.name)}${p.mine ? ` <small>yours</small>` : ""}</button>`).join("");
const filters = () => `<div class="filters" role="group" aria-label="Show">${[["all","All"],["word","Words"],["verb","Action words"],["phrase","What you'll hear"]].map(([k,l]) => `<button class="${state.filter===k?"on":""}" data-filter="${k}">${l}</button>`).join("")}
    <label class="hide"><input type="checkbox" id="hideEn" ${state.hideEn ? "checked" : ""}> Hide English</label></div>`;
const renderLearn = () => {
  cardList = [];
  $("#chips").innerHTML = chips();
  const out = $("#learnOut");
  document.body.classList.toggle("hideEn", state.hideEn);
  if (state.q) {
    const r = search(state.q);
    if (r.pack && (r.exact || !r.items.length)) { state.pack = r.pack.id; state.q = ""; $("#q").value = ""; return renderLearn(); }
    const head = `<div class="phead"><div><p class="kicker">Results</p><h2>“${esc(state.q)}”</h2></div><button class="ghost" data-act="clear">Back to ${esc(packById(state.pack)?.name || "topics")}</button></div>`;
    const packLink = r.pack ? `<p class="also">There's a whole topic for this: <button class="link" data-pack="${esc(r.pack.id)}">${esc(r.pack.name)}</button></p>` : "";
    const askNote = askReady ? `<div class="askcta"><p>${r.items.length ? "Want more on this?" : "Nothing built in for that yet."} I can make a picture card set for “${esc(state.q)}” right now.</p><button class="primary" data-act="askTopic">Make a set for “${esc(state.q)}”</button></div>` : (r.items.length ? "" : `<p class="empty">No built-in words for that yet. Try a topic: football, restaurant, office, video games, music.</p>`);
    out.innerHTML = head + packLink + (r.items.length ? filters() + grid(r.items, true) : "") + askNote;
  } else {
    const p = packById(state.pack) || packs[0];
    out.innerHTML = `<div class="phead"><div><p class="kicker">${esc(p.es)}</p><h2>${esc(p.name)}</h2></div><p class="count">${p.items.length} cards${p.mine ? ` · <button class="link" data-act="delPack">remove this set</button>` : ""}</p></div>
      ${hero(p)}${filters()}${grid(p.items, false)}`;
  }
};

/* ---------- game day ---------- */
const gline = it => { const i = reg(it);
  return `<div class="gline" data-i="${i}"><button class="gsay" data-act="say"><span class="ges">${esc(it.es)}</span><span class="en">${esc(it.en)}</span>${it.note ? `<span class="gnote">${esc(it.note)}</span>` : ""}</button>
        <div class="gacts"><button data-act="slow">Slow</button><button data-act="mic" class="mic">Say it</button><button data-act="save" class="${isSaved(it) ? "on" : ""}">${isSaved(it) ? "Saved" : "Save"}</button></div><p class="said" aria-live="polite"></p></div>`; };
const renderGame = () => {
  cardList = []; callGame.leave();
  const G = window.GAMEDAY, sp = G[state.sport] ? state.sport : "football", g = G[sp];
  const sports = Object.entries(G).map(([k, v]) => `<button class="chip ${k === sp ? "on" : ""}" data-sport="${k}">${v.emoji} ${esc(v.name)}</button>`).join("");
  $("#gameOut").innerHTML = `<div class="phead"><div><p class="kicker">Día de partido</p><h2>Game day</h2></div><p class="count">What the Spanish broadcast says, in game order</p></div>
    <div class="chips">${sports}</div>
    ${callGame.banner(sp)}
    <p class="hint">Keep this open during the game. When a moment happens, tap its lines to hear them, then say them back.</p>
    <ol class="timeline">${g.moments.map(m => `<li class="moment"><div class="mhead"><span class="memo" aria-hidden="true">${m.emoji}</span><h3>${esc(m.title)}</h3></div>
      <div class="glines">${m.lines.map(l => { const [es, en, note] = l.split("|"); const it = { emoji: m.emoji, art: "", es, en, exEs: "", exEn: "", note: note || "", kind: "phrase", pack: "nfl" }; return gline(it); }).join("")}</div></li>`).join("")}</ol>`;
};

/* Call the Game lives in callgame.js and borrows the speech, saving and review tools from here */
const callGame = window.CallGame({
  esc, store, norm, lev, reduced, SR, say, toast, addSeen, micOK,
  bump: (it, ok) => bump(it, ok), line: gline, exit: sport => { state.sport = sport; renderGame(); persist(); }, reset: () => { cardList = []; },
  hush: () => { try { rec && rec.abort(); } catch (e) {} if ("speechSynthesis" in window) speechSynthesis.cancel(); }
});

/* ---------- verbs ---------- */
const P = ["yo", "tu", "el", "nos", "ellos"];
const regular = v => {
  const st = v.slice(0, -2), e = v.slice(-2);
  const now = e === "ar" ? ["o","as","a","amos","an"] : e === "er" ? ["o","es","e","emos","en"] : ["o","es","e","imos","en"];
  const past = e === "ar" ? ["é","aste","ó","amos","aron"] : ["í","iste","ió","imos","ieron"];
  return { now: now.map(x => st + x), past: past.map(x => st + x) };
};
const renderVerbs = () => {
  const mode = state.verbMode;
  const persons = window.PERSONS;
  $("#verbOut").innerHTML = `<div class="phead"><div><p class="kicker">Los 20 verbos</p><h2>The 20 verbs you'll use most</h2></div></div>
    <div class="filters" role="group" aria-label="Tense">${[["both","Now and past"],["now","Now"],["past","Past"]].map(([k,l]) => `<button class="${mode===k?"on":""}" data-vmode="${k}">${l}</button>`).join("")}</div>
    <p class="hint">Each color is a person. A <b class="irrkey">gold underline</b> marks a form that breaks the usual pattern, so those are the ones to drill. Tap any form to hear it. Spain also uses vosotros (you all, informal), which Mexico doesn't.</p>
    <div class="vgrid">${window.VERBS.map(V => {
      const r = regular(V.v), now = V.now.split(" "), past = V.past.split(" ");
      const irrN = now.map((f, i) => norm(f) !== norm(r.now[i])), irrP = past.map((f, i) => norm(f) !== norm(r.past[i]));
      const nIrr = [...irrN, ...irrP].filter(Boolean).length;
      const [exEs, exEn] = V.ex.split("|");
      const cell = (f, irr, i) => `<button class="vf ${irr ? "irr" : ""}" data-hear="${esc((i === 2 ? "él" : i === 4 ? "ellos" : persons[i].es) + " " + f)}">${esc(f)}</button>`;
      return `<article class="vcard">
        <div class="vhead"><span class="vemo" aria-hidden="true">${V.emoji}</span><div><button class="vinf" data-hear="${esc(V.v)}">${esc(V.v)}</button><p>${esc(V.en)}</p></div>${nIrr ? `<span class="badge">${nIrr} irregular</span>` : `<span class="badge reg">regular</span>`}</div>
        <table class="vt"><thead><tr><th></th>${mode !== "past" ? "<th>Now</th>" : ""}${mode !== "now" ? "<th>Past</th>" : ""}</tr></thead><tbody>
        ${persons.map((p, i) => `<tr class="p-${P[i]}"><th><span class="pchip">${p.emoji} ${esc(p.es)}</span></th>${mode !== "past" ? `<td>${cell(now[i], irrN[i], i)}</td>` : ""}${mode !== "now" ? `<td>${cell(past[i], irrP[i], i)}</td>` : ""}</tr>`).join("")}
        </tbody></table>
        <button class="ex vex" data-hear="${esc(exEs)}"><span class="exes">${esc(exEs)}</span><span class="exen">${esc(exEn)}</span></button>
      </article>`; }).join("")}</div>`;
};

/* ---------- saved ---------- */
const renderSaved = () => {
  cardList = [];
  const el = $("#savedOut");
  $("#savedCount").textContent = saved.length ? `(${saved.length})` : "";
  if (!saved.length) { el.innerHTML = `<p class="empty big">Tap <b>Save</b> on any card and it lands here.</p>${backup.html()}`; return; }
  el.innerHTML = `<div class="phead"><div><p class="kicker">Mis palabras</p><h2>${saved.length} saved</h2></div>
    <div class="row"><button class="primary" data-act="practiceSaved">Practice these</button><button class="ghost" data-act="copy">Copy list</button></div></div>
    <ul class="slist">${saved.map(it => { const i = reg(it); const b = boxes[keyOf(it)] || 0;
      return `<li class="${gclass(it)}" data-i="${i}"><span class="pic">${esc(it.emoji)}</span><span class="st"><b>${esc(spoken(it))}</b><span>${esc(it.en)}</span></span>
      <span class="lvl" title="How well you know it">${"●".repeat(b)}${"○".repeat(Math.max(0, 4 - b))}</span>
      <button data-act="say">Hear</button><button data-act="unsave" class="ghost">Remove</button></li>`; }).join("")}</ul>
    <p class="hint">Copy the list to move it to Anki or your notes.</p>${backup.html()}`;
};

/* ---------- resources ---------- */
const renderRes = () => {
  $("#resOut").innerHTML = window.RESOURCES.map(s => `<section class="rsec"><h3>${esc(s.title)}</h3><p class="intro">${esc(s.intro)}</p>
    <ul class="rlist">${s.items.map(r => `<li><div><p class="rn">${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.name)}</a>` : esc(r.name)}</p><p>${esc(r.text)}</p></div><span class="tag">${esc(r.tag)}</span></li>`).join("")}</ul></section>`).join("")
    + `<section class="rsec routine"><h3>A game-day routine that fits</h3><ol>
      <li><b>Before kickoff, 5 minutes:</b> open the topic here and tap through the field picture.</li>
      <li><b>During the game:</b> keep the Game day tab on your phone. Tap the lines as the moments happen, and Save the ones you like.</li>
      <li><b>Halftime or after:</b> do Today's 10 to keep your streak.</li>
      <li><b>Once a week:</b> watch one game segment or highlight in Spanish from the list above.</li></ol></section>`;
};

/* ---------- daily review ---------- */
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const dayStr = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const today = () => dayStr(new Date());
const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayStr(d); };
const daily = () => {
  const d = store.get("daily", { day: today(), done: 0, streak: 0, last: "" });
  if (d.day !== today()) { d.day = today(); d.done = 0; }
  if (d.last !== today() && d.last !== yesterday()) d.streak = 0;
  return d;
};
/* Today's 10, in order: reviews that are due (least known first), saved words not reviewed yet,
   other words you've met, new words from your topic, then the soonest upcoming reviews. */
const dailyPool = n => {
  const now = today(), met = new Map();
  [...seen, ...saved].forEach(it => met.set(keyOf(it), it));
  const all = shuffle([...met.values()]), k = keyOf;
  const reviewed = it => k(it) in due || k(it) in boxes;
  const byBox = (a, b) => (boxes[k(a)] || 0) - (boxes[k(b)] || 0);
  const list = [
    ...all.filter(it => reviewed(it) && isDue(it, now)).sort(byBox),
    ...all.filter(it => !reviewed(it) && isSaved(it)),
    ...all.filter(it => !reviewed(it) && !isSaved(it))
  ];
  if (list.length < n) list.push(...(packById(state.pack) || packs[0]).items.filter(it => it.kind !== "phrase" && !met.has(k(it)) && isDue(it, now)));
  if (list.length < n) list.push(...all.filter(it => !isDue(it, now)).sort((a, b) => due[k(a)] < due[k(b)] ? -1 : 1));
  return list.slice(0, n);
};
const streakLabel = () => { const d = daily(); $("#streakTab").textContent = d.streak ? `🔥${d.streak}` : ""; };

/* ---------- practice ---------- */
let quiz = null;
const pool = src => src === "saved" ? saved.slice() : (packById(src)?.items || []).slice();
const renderPracticeSetup = () => {
  if (quiz) return renderQuiz();
  const d = daily(), left = Math.max(0, 10 - d.done);
  const opts = [`<option value="saved">My saved words (${saved.length})</option>`, ...packs.map(p => `<option value="${esc(p.id)}" ${p.id === state.pack ? "selected" : ""}>${esc(p.name)}</option>`)].join("");
  $("#practiceOut").innerHTML = `<section class="daily">
      <div class="dtop"><div><p class="kicker light">Hoy</p><h2>Today's 10</h2><p>${left ? `Ten quick cards from words and phrases you've seen, tapped or saved. Misses come back right away. The better you know one, the longer it waits.` : `Done for today. Come back tomorrow to keep the streak going.`}</p></div>
      <div class="streak"><span class="flame" aria-hidden="true">🔥</span><b>${d.streak}</b><span>day streak</span></div></div>
      <div class="dots" aria-label="${d.done} of 10 done today">${Array.from({ length: 10 }, (_, i) => `<span class="${i < d.done ? "on" : ""}"></span>`).join("")}</div>
      <button class="gold" data-act="daily">${left ? (d.done ? `Finish today's 10 (${left} left)` : "Start today's 10") : "Do 10 more"}</button>
    </section>
    <div class="phead"><div><p class="kicker">Práctica</p><h2>More practice</h2></div></div>
    <div class="setup"><label for="src">Words from</label><select id="src">${opts}</select></div>
    <div class="modes">
      <button class="mode" data-mode="pic"><span class="big">🖼️</span><b>Picture quiz</b><span>See the picture, pick the Spanish.</span></button>
      <button class="mode" data-mode="listen"><span class="big">👂</span><b>Listening quiz</b><span>Hear the Spanish, pick the picture.</span></button>
      <button class="mode" data-mode="flash"><span class="big">🃏</span><b>Flashcards</b><span>Say it out loud, flip, and rate yourself. Words you miss come back sooner.</span></button>
    </div>`;
  if (state.src) { const s = $("#src"); if ([...s.options].some(o => o.value === state.src)) s.value = state.src; }
};
const startQuiz = (mode, src) => {
  let items;
  if (mode === "daily") items = dailyPool(10 - daily().done || 10);
  else {
    items = pool(src);
    if (mode !== "flash") items = items.filter(i => i.kind !== "phrase" || mode === "listen");
    if (items.length < 4) { toast(src === "saved" ? "Save at least 4 words first, or pick a topic." : "This set is too small for a quiz."); return; }
    if (mode === "flash") items.sort((a, b) => (boxes[keyOf(a)] || 0) - (boxes[keyOf(b)] || 0) || Math.random() - 0.5);
    else shuffle(items);
  }
  quiz = { mode, src, items: items.slice(0, 12), i: 0, right: 0, done: 0, answered: false, flipped: false, all: mode === "daily" ? allItems() : pool(src) };
  renderQuiz();
};
const choices = it => {
  const others = shuffle(quiz.all.filter(x => keyOf(x) !== keyOf(it) && x.kind === it.kind)).slice(0, 3);
  const fill = others.length < 3 ? shuffle(quiz.all.filter(x => keyOf(x) !== keyOf(it) && !others.includes(x))).slice(0, 3 - others.length) : [];
  return shuffle([it, ...others, ...fill]);
};
/* counts each card as it's answered, so stopping early keeps your progress */
const creditDaily = () => {
  const d = daily();
  d.done = Math.min(10, d.done + 1);
  if (d.done >= 10 && d.last !== today()) { d.streak = d.last === yesterday() ? d.streak + 1 : 1; d.last = today(); }
  store.set("daily", d); streakLabel();
};
const renderQuiz = () => {
  const q = quiz, el = $("#practiceOut");
  cardList = [];
  if (q.i >= q.items.length) {
    const d = q.mode === "daily" ? daily() : null;
    el.innerHTML = `<div class="qdone"><p class="big">${d ? "🔥" : q.mode === "flash" ? "🃏" : q.right >= q.done * 0.8 ? "🏆" : "💪"}</p>
      <h2>${d ? (d.done >= 10 ? `${d.streak}-day streak` : `${d.done} of 10 today`) : q.mode === "flash" ? `Done: ${q.right} of ${q.done} known` : `${q.right} of ${q.done} right`}</h2>
      ${d ? `<p>${q.right} of ${q.done} known this round.</p>` : ""}
      <div class="row center"><button class="primary" data-act="again">Go again</button><button class="ghost" data-act="endQuiz">Back to practice</button></div></div>`;
    return;
  }
  const it = q.items[q.i];
  const bar = `<div class="qbar"><span style="width:${(q.i / q.items.length) * 100}%"></span></div><p class="qmeta">${q.mode === "daily" ? "Today's 10 · " : ""}${q.i + 1} of ${q.items.length} · ${q.right} right <button class="link" data-act="endQuiz">Stop</button></p>`;
  if (q.mode === "flash" || q.mode === "daily") {
    const i = reg(it);
    el.innerHTML = bar + `<div class="flash ${gclass(it)} ${q.flipped ? "flip" : ""}" data-i="${i}">
      <p class="big">${esc(it.emoji)}</p><p class="qen">${esc(it.en)}</p>
      ${q.flipped ? `<p class="qes">${esc(spoken(it))}</p>${it.exEs ? `<p class="qex">${esc(it.exEs)}</p>` : ""}` : `<p class="hint">Say it in Spanish out loud${micOK() ? " (tap Say it to check yourself)" : ""}, then flip.</p>`}
      <div class="row center"><button class="mic ghost" data-act="mic">Say it</button>${q.flipped ? `<button class="ghost" data-act="say">Hear</button>` : ""}</div><p class="said" aria-live="polite"></p></div>
      <div class="row center">${q.flipped ? `<button class="bad" data-act="fl-again">Again</button><button class="good" data-act="fl-got">Got it</button>` : `<button class="primary" data-act="flip">Flip</button>`}</div>`;
    return;
  }
  if (!q.opts) q.opts = choices(it);
  if (q.mode === "pic") {
    el.innerHTML = bar + `<div class="qcard"><p class="big">${esc(it.emoji)}</p><p class="qen">${esc(it.en)}</p><p class="hint">¿Cómo se dice en español?</p></div>
      <div class="opts">${q.opts.map((o, k) => `<button class="opt ${q.answered ? (keyOf(o) === keyOf(it) ? "right" : q.pick === k ? "wrong" : "") : ""}" data-opt="${k}">${esc(spoken(o))}</button>`).join("")}</div>`;
  } else {
    el.innerHTML = bar + `<div class="qcard"><button class="primary huge" data-act="replay">▶ Play again</button><p class="hint">Listen, then pick what you heard.</p>${q.answered ? `<p class="qes">${esc(spoken(it))}</p>` : ""}</div>
      <div class="opts pics">${q.opts.map((o, k) => `<button class="opt ${q.answered ? (keyOf(o) === keyOf(it) ? "right" : q.pick === k ? "wrong" : "") : ""}" data-opt="${k}"><span class="big">${esc(o.emoji)}</span>${esc(o.en)}</button>`).join("")}</div>`;
    if (!q.answered && !q.played) { q.played = true; setTimeout(() => sayItem(it), 250); }
  }
  if (q.answered) el.insertAdjacentHTML("beforeend", `<div class="row center"><button class="primary" data-act="next">Next</button></div>`);
};
/* Spaced review: a word moves up one level only when it's due, so repeats on the same day don't rush it. */
const WAIT = [0, 1, 3, 7, 21];   /* days until it comes back, by level */
const isDue = (it, now = today()) => !(due[keyOf(it)] > now);
const bump = (it, ok) => {
  const k = keyOf(it);
  if (ok && !isDue(it)) return;
  boxes[k] = ok ? Math.min(4, (boxes[k] || 0) + 1) : 0;
  const d = new Date(); d.setDate(d.getDate() + WAIT[boxes[k]]); due[k] = dayStr(d);
  store.set("box", boxes); store.set("due", due);
};

const backup = window.Backup({ esc, store, toast, today, wait: WAIT });

/* ---------- tabs ---------- */
const tabs = ["learn", "game", "verbs", "practice", "saved", "res"];
const show = t => {
  state.tab = t;
  if (t !== "game") callGame.leave();
  tabs.forEach(x => { $("#v-" + x).hidden = x !== t; const b = $(`[data-tab="${x}"]`); b.classList.toggle("on", x === t); b.setAttribute("aria-selected", x === t); });
  ({ learn: renderLearn, game: renderGame, verbs: renderVerbs, practice: renderPracticeSetup, saved: renderSaved, res: renderRes })[t]();
  persist();
};

/* ---------- Claude (only where this page can ask Claude) ---------- */
let sample = null, askReady = false, explainItem = null;
const askBand = () => { $("#ask").hidden = !askReady; };
const validSet = v => v && Array.isArray(v.words) && v.words.length;
const askTopic = async topic => {
  topic = String(topic || "").trim().slice(0, 80);
  if (!topic || !sample) return;
  const btns = $$("[data-act=askTopic], #askGo"); btns.forEach(b => { b.disabled = true; b.textContent = "Making your set…"; });
  $("#askStatus").textContent = `Making a picture set for “${topic}”. This takes about 20 seconds.`;
  try {
    const prompt = `Build a Spanish vocabulary set for a visual learner. He is an English speaker of Mexican heritage, a "false beginner" who understands some Spanish but can't yet speak it. He wants words for this topic, often while watching it on TV: "${topic}".
Return JSON only, with this shape:
{"name": "short English topic name, 1-4 words", "es": "Spanish name of the topic", "words": [18 items: {"emoji": "one emoji that pictures the word", "art": "el" | "la" | "los" | "las" | "v" (verb) | "" (none), "es": "Spanish word or term WITHOUT the article", "en": "English meaning", "exEs": "a short natural sentence a fan, announcer or person doing this would actually say, in Mexican Spanish", "exEn": "English of that sentence", "note": "Spain or other-region variant, or a usage tip; empty string if none"}], "phrases": [6 items: {"emoji": "...", "es": "a phrase you'd actually hear or say around this topic", "en": "English", "note": ""}]}
Rules: Mexican / Latin American Spanish by default. Include about 4 verbs (art "v"). Be accurate; do not invent words. Use real terms announcers and fans use, including common anglicisms where that's what people really say.`;
    const v = await sample.json(prompt, { modelTier: "default" });
    if (!validSet(v)) throw new Error("bad");
    const id = "c" + Date.now().toString(36);
    const clean = (o, kind) => ({ emoji: String(o.emoji || "🔤").slice(0, 8), art: kind === "phrase" ? "" : String(o.art || "").slice(0, 3), es: String(o.es || "").slice(0, 80), en: String(o.en || "").slice(0, 80), exEs: String(o.exEs || "").slice(0, 160), exEn: String(o.exEn || "").slice(0, 160), note: String(o.note || "").slice(0, 120), kind: kind === "phrase" ? "phrase" : (o.art === "v" ? "verb" : "word") });
    const set = { id, name: String(v.name || topic).slice(0, 40), es: String(v.es || "").slice(0, 40), items: [...v.words.map(o => clean(o, "word")), ...(v.phrases || []).map(o => clean(o, "phrase"))].filter(i => i.es && i.en) };
    custom = [set, ...custom].slice(0, 24); store.set("custom", custom);
    packs = buildPacks(); state.pack = id; state.q = ""; $("#q").value = ""; $("#askIn").value = "";
    $("#askStatus").textContent = `Added “${set.name}” to your topics. It's kept in this browser.`;
    show("learn");
  } catch (e) {
    $("#askStatus").textContent = e && e.code === "not_granted" ? "This page wasn't allowed to ask Claude. The built-in topics still work." : e && e.code === "rate_limited" ? "Too many requests just now. Try again in a minute." : "That didn't work. Try again, or try different words.";
    if (e && e.code === "not_granted") { askReady = false; askBand(); }
  } finally { btns.forEach(b => { b.disabled = false; }); const g = $("#askGo"); if (g) g.textContent = "Make a set"; renderIfLearn(); }
};
const explain = async text => {
  text = String(text || "").trim().slice(0, 200);
  if (!text || !sample) return;
  const out = $("#explainOut"); out.innerHTML = `<p class="hint">Breaking it down…</p>`;
  try {
    const v = await sample.json(`A Spanish learner (English speaker, Mexican heritage, beginner) heard or wants to say this: "${text}". If it's English, translate it into natural Mexican Spanish first. Return JSON only: {"es": "the phrase in Spanish", "en": "natural English meaning", "emoji": "one emoji", "parts": [{"es": "word or short chunk", "en": "meaning"}], "note": "one short tip: slang, region (Mexico vs Spain), or grammar to notice"}`, { modelTier: "default" });
    if (!v || !v.es) throw new Error("bad");
    const it = { emoji: String(v.emoji || "💬").slice(0, 8), art: "", es: String(v.es).slice(0, 200), en: String(v.en || "").slice(0, 200), exEs: "", exEn: "", note: String(v.note || "").slice(0, 200), kind: "phrase", pack: "explain" };
    explainItem = it;
    out.innerHTML = `<div class="cards one">${card(it, false).replace(/data-i="\d+"/, 'data-i="x"')}</div>` + (Array.isArray(v.parts) && v.parts.length ? `<div class="parts">${v.parts.slice(0, 12).map(p => `<button class="part" data-hear="${esc(String(p.es || "").slice(0, 60))}"><b>${esc(String(p.es || "").slice(0, 60))}</b><span>${esc(String(p.en || "").slice(0, 60))}</span></button>`).join("")}</div>` : "");
  } catch (e) {
    out.innerHTML = `<p class="hint">${e && e.code === "rate_limited" ? "Too many requests just now. Try again in a minute." : "That didn't work. Try again."}</p>`;
  }
};
const renderIfLearn = () => { if (state.tab === "learn") renderLearn(); };

/* ---------- events ---------- */
const itemFrom = el => { const c = el.closest("[data-i]"); return !c ? null : c.dataset.i === "x" ? explainItem : cardList[+c.dataset.i]; };
const findItem = es => allItems().find(i => norm(i.es) === norm(es));
const jumpTo = es => {
  const c = document.querySelector(`.card[data-es="${CSS.escape(norm(es))}"]`);
  if (c) { c.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "center" }); c.classList.remove("flash-hl"); void c.offsetWidth; c.classList.add("flash-hl"); }
};
document.addEventListener("click", e => {
  const lbl = e.target.closest(".lbl, .obj");
  if (lbl) {
    const es = lbl.dataset.es, it = findItem(es);
    const wrap = lbl.closest(".diawrap");
    const quizOn = wrap && wrap.classList.contains("quiz");
    if (quizOn) $$(".lbl").forEach(x => { if (x.dataset.es === es) x.classList.add("show"); });
    say(it ? spoken(it) : es); if (it) addSeen(it);
    if (!quizOn) jumpTo(es);
    return;
  }
  const t = e.target.closest("button");
  if (!t) return;
  if (t.dataset.tab) return show(t.dataset.tab);
  if (t.dataset.pack) { state.pack = t.dataset.pack; state.q = ""; $("#q").value = ""; if (state.tab !== "learn") show("learn"); else renderLearn(); persist(); $("#learnOut").scrollIntoView({ block: "start", behavior: "auto" }); return; }
  if (t.dataset.sport) { state.sport = t.dataset.sport; renderGame(); persist(); return; }
  if (t.dataset.vmode) { state.verbMode = t.dataset.vmode; renderVerbs(); persist(); return; }
  if (t.dataset.filter) { state.filter = t.dataset.filter; renderLearn(); persist(); return; }
  if (t.dataset.hear) { say(t.dataset.hear); if (t.dataset.es) { jumpTo(t.dataset.es); addSeen(findItem(t.dataset.es)); } return; }
  if (t.dataset.mode) { state.src = $("#src").value; startQuiz(t.dataset.mode, state.src); return; }
  if (t.dataset.opt != null && quiz && !quiz.answered) {
    const it = quiz.items[quiz.i], o = quiz.opts[+t.dataset.opt], ok = keyOf(o) === keyOf(it);
    quiz.answered = true; quiz.pick = +t.dataset.opt; quiz.done++; if (ok) quiz.right++; bump(it, ok); addSeen(it);
    sayItem(it); renderQuiz(); return;
  }
  const a = t.dataset.act; if (!a) return;
  const it = itemFrom(t);
  if (a === "say" && it) { sayItem(it); addSeen(it); }
  else if (a === "slow" && it) { sayItem(it, true); addSeen(it); }
  else if (a === "mic" && it) listen(it, t);
  else if (a === "ex" && it) say(it.exEs);
  else if (a === "save" && it) {
    if (isSaved(it)) saved = saved.filter(s => keyOf(s) !== keyOf(it)); else { saved = [{ ...it }, ...saved]; addSeen(it); }
    store.set("saved", saved); const on = isSaved(it); t.classList.toggle("on", on); t.textContent = on ? "Saved" : "Save"; t.setAttribute("aria-pressed", on);
    $("#savedCount").textContent = saved.length ? `(${saved.length})` : "";
  }
  else if (a === "unsave" && it) { saved = saved.filter(s => keyOf(s) !== keyOf(it)); store.set("saved", saved); renderSaved(); }
  else if (a === "copy") {
    const txt = saved.map(s => `${spoken(s)}\t${s.en}${s.exEs ? "\t" + s.exEs : ""}`).join("\n");
    navigator.clipboard?.writeText(txt).then(() => toast("Copied. Paste into Anki or your notes."), () => toast("Couldn't copy here."));
  }
  else if (a === "practiceSaved") { state.src = "saved"; show("practice"); startQuiz("pic", "saved"); }
  else if (a === "daily") startQuiz("daily");
  else if (a === "clear") { state.q = ""; $("#q").value = ""; renderLearn(); persist(); }
  else if (a === "askTopic") askTopic(state.q);
  else if (a === "delPack") { custom = custom.filter(c => c.id !== state.pack); store.set("custom", custom); packs = buildPacks(); state.pack = "nfl"; renderLearn(); persist(); }
  else if (a === "flip") { quiz.flipped = true; sayItem(quiz.items[quiz.i]); renderQuiz(); }
  else if (a === "fl-again" || a === "fl-got") { const ok = a === "fl-got"; const cur = quiz.items[quiz.i]; bump(cur, ok); addSeen(cur); if (quiz.mode === "daily") creditDaily(); quiz.done++; if (ok) quiz.right++; quiz.i++; quiz.flipped = false; renderQuiz(); }
  else if (a === "next") { quiz.i++; quiz.answered = false; quiz.opts = null; quiz.played = false; renderQuiz(); }
  else if (a === "replay") sayItem(quiz.items[quiz.i]);
  else if (a === "again") startQuiz(quiz.mode, quiz.src);
  else if (a === "endQuiz") { quiz = null; renderPracticeSetup(); }
});
document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches(".lbl")) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent("click", { bubbles: true })); } });
document.addEventListener("change", e => {
  if (e.target.id === "hideEn") { state.hideEn = e.target.checked; document.body.classList.toggle("hideEn", state.hideEn); persist(); }
  if (e.target.id === "hideLabels") { state.hideLabels = e.target.checked; const w = $(".diawrap"); if (w) { w.classList.toggle("quiz", state.hideLabels); $$(".lbl.show").forEach(x => x.classList.remove("show")); } persist(); }
  if (e.target.id === "src") state.src = e.target.value;
  if (e.target.name === "askMode") { const ex = e.target.value === "explain"; $("#askIn").placeholder = ex ? "Paste or type a phrase you heard, like “se la llevó”" : "Any topic, like golf, Formula 1, the gym, a wedding"; $("#askGo").textContent = ex ? "Break it down" : "Make a set"; $("#explainOut").innerHTML = ""; }
});
document.addEventListener("click", e => { const en = e.target.closest("body.hideEn .card .en"); if (en) en.classList.toggle("peek"); }, true);
let qt;
$("#q").addEventListener("input", e => { clearTimeout(qt); qt = setTimeout(() => { state.q = e.target.value.trim(); if (state.tab !== "learn") show("learn"); else renderLearn(); persist(); }, 180); });
$("#qform").addEventListener("submit", e => { e.preventDefault(); state.q = $("#q").value.trim(); if (state.tab !== "learn") show("learn"); else renderLearn(); persist(); });
$("#askForm").addEventListener("submit", e => { e.preventDefault(); const mode = $$("[name=askMode]").find(r => r.checked)?.value; const v = $("#askIn").value; if (mode === "explain") explain(v); else askTopic(v); });

/* ---------- keep place across reloads ---------- */
const persist = () => { store.set("last", { tab: state.tab, pack: state.pack, filter: state.filter, hideEn: state.hideEn, hideLabels: state.hideLabels, src: state.src, sport: state.sport, verbMode: state.verbMode }); };
const start = data => {
  const last = { ...store.get("last", {}), ...(data || {}) };
  if (last.pack && packById(last.pack)) state.pack = last.pack;
  ["filter", "src", "sport", "verbMode"].forEach(k => { if (last[k]) state[k] = last[k]; });
  state.hideEn = !!last.hideEn; state.hideLabels = !!last.hideLabels;
  if (last.q) { state.q = last.q; $("#q").value = last.q; }
  streakLabel();
  show(tabs.includes(last.tab) ? last.tab : "learn");
  window.claude?.hot?.snapshot?.(() => ({ tab: state.tab, pack: state.pack, filter: state.filter, hideEn: state.hideEn, hideLabels: state.hideLabels, q: state.q, src: state.src, sport: state.sport, verbMode: state.verbMode }));
};
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});

/* Claude features light up only where the page can ask Claude */
(async () => {
  try { if (window.claude?.use) { sample = await window.claude.use("sample"); askReady = !!sample; askBand(); renderIfLearn(); } } catch (e) { askReady = false; }
})();
}
