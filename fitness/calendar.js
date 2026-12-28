// Calendar: a month at a time of what the other pages save. The only thing it changes is whether a session was lifting or HIIT.
(() => {
  "use strict";
  const H = window.MacroCoach, $ = id => document.getElementById(id);
  const SHOWN = ["macroscale_v1", "coach_v1", "workout-sessions"];
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const whole = n => Math.round(n).toLocaleString(), one = n => (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, "");
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const asDate = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
  const clock = t => { const m = /^(\d\d):(\d\d)/.exec(t || ""); return m ? new Date(2000, 0, 1, +m[1], +m[2]).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : ""; };
  const span = m => { m = Math.round(m); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`; };
  const mean = list => list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
  const plural = (n, word) => `${whole(n)} ${word}${n === 1 ? "" : "s"}`;

  // Same rule as Today and Coach: a weight typed or cleared in the food log beats the scale's
  function weights(food, coach) {
    const out = {}, copied = food.coachWeights || {};
    for (const [k, b] of Object.entries(coach.body || {})) if (b?.kg > 0) out[k] = b.kg;
    for (const [k, kg] of Object.entries(food.weights || {})) if (kg > 0 && kg !== copied[k]) out[k] = kg;
    for (const [k, kg] of Object.entries(copied)) if (food.weights?.[k] == null && out[k] === kg) delete out[k];
    return out;
  }

  // What the shading means. Each list holds the lowest number of levels 2 to 5.
  const VIEWS = {
    sleep: { get: d => d.sleep?.asleep, show: m => `${one(m / 60)}h`, steps: [300, 360, 420, 480], key: ["Under 5h", "5 to 6h", "6 to 7h", "7 to 8h", "8h or more"], none: "No sleep recorded" },
    steps: { get: d => d.steps, show: n => n >= 9950 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${one(n / 1000)}k` : whole(n), steps: [4000, 8000, 12000, 16000], key: ["Under 4,000", "4,000+", "8,000+", "12,000+", "16,000+"], none: "No steps recorded" },
    cardio: { get: d => d.minutes, show: n => `${whole(n)}m`, steps: [15, 30, 45, 60], key: ["Under 15 min", "15+", "30+", "45+", "60+"], none: "No cardio" }
  };

  let data, today, month, chosen, view = "all";

  function load() {
    const food = read("macroscale_v1") || {}, coach = read("coach_v1") || {}, list = read("workout-sessions");
    const sessions = {};
    for (const s of Array.isArray(list) ? list : []) { const t = new Date(s?.date); if (!isNaN(t)) (sessions[dayKey(t)] ??= []).push(s); }
    data = { food, coach, sessions, acts: coach.activity || {}, kg: weights(food, coach), metric: food.profile?.unitSystem === "metric" };
    today = dayKey(new Date());
  }
  // Garmin files lifting under HIIT, so its sessions count as lifting until switched here
  const minute = t => { const m = /^(\d\d):(\d\d)/.exec(t || ""); return m ? m[1] * 60 + +m[2] : null; };
  function switchKind(day, at, toCardio) {
    let coach;
    try { coach = JSON.parse(localStorage.getItem("coach_v1")); } catch { return; }
    const a = coach?.activity?.[day];
    if (!a) return;
    const cardio = (a.cardio || []).map(c => ({ ...c })), lifts = (a.lifts || []).map(l => ({ ...l }));
    const c = cardio.find(x => x.at === at && x.kind === "HIIT"), l = lifts.findIndex(x => x.at === at), off = (c || lifts[l])?.off;
    if (toCardio && l >= 0) { if (c) delete c.gone; else cardio.push({ at, kind: "HIIT", min: lifts[l].min, off }); lifts.splice(l, 1); }
    else if (!toCardio && c && !c.gone) { c.gone = true; if (l < 0) lifts.push({ at, min: c.min, hiit: true, off }); }
    else return;
    const order = (x, y) => (x.at || "99").localeCompare(y.at || "99");
    coach.activity[day] = { ...a, cardio: cardio.sort(order), lifts: lifts.sort(order) };
    try { localStorage.setItem("coach_v1", JSON.stringify(coach)); } catch { $("said").textContent = "This browser is out of storage space, so nothing was changed."; return; }
    FitSync.changed();
    render();
    $("said").textContent = toCardio ? "Switched to cardio." : "Switched to lifting.";
  }

  function dayOf(k) {
    const a = data.acts[k] || {}, before = data.acts[H.shift(k, -1)] || {};
    const cardio = (Array.isArray(a.cardio) ? a.cardio : []).filter(c => c && !c.gone && c.min > 0), sessions = data.sessions[k] || [];
    return {
      steps: a.steps > 0 ? a.steps : null, kcal: a.kcal, rhr: a.rhr, cardio, sessions,
      // A workout logged in Workouts has the exercises, so it's shown instead of the same one from Garmin or Strong
      lifts: (Array.isArray(a.lifts) ? a.lifts : []).map(l => ({ ...l, hiit: l.hiit || (a.cardio || []).some(c => c.gone && c.kind === "HIIT" && c.at === l.at) })).filter(l => !sessions.some(s => {
        const t = new Date(s.date), from = t.getHours() * 60 + t.getMinutes(), long = s.finishedAt ? Math.min(240, (new Date(s.finishedAt) - t) / 60000) : 60, at = minute(l.at);
        return !l.hiit || at == null || (at < from + long + 30 && at + l.min > from - 30);
      })),
      minutes: cardio.filter(c => c.kind !== "Walk" && !c.unsure).reduce((n, c) => n + c.min, 0) || null,
      unsure: cardio.some(c => c.unsure),
      // The night is saved with the day before it, and shown on the morning it ended
      sleep: before.sleep?.asleep > 0 ? FitPlaces.night(data.coach.places, k, before.sleep) : null, score: before.sleepScore,
      kg: data.kg[k], body: data.coach.body?.[k], tape: data.coach.tape?.[k],
      bp: (Array.isArray(data.coach.bp) ? data.coach.bp : []).filter(r => r.date === k), food: data.food.diary?.[k] || []
    };
  }
  const weight = kg => data.metric ? `${one(kg)} kg` : `${one(kg * H.LB)} lb`;
  const dist = km => km > 0 ? `, ${one(data.metric ? km : km / 1.609344)} ${data.metric ? "km" : "mi"}` : "";
  const level = (v, n) => v.steps.filter(s => n >= s).length + 1;
  const monthOf = k => k.slice(0, 7), addMonth = (m, n) => { const [y, x] = m.split("-").map(Number); return dayKey(new Date(y, x - 1 + n, 1)).slice(0, 7); };
  const monthName = m => asDate(`${m}-01`).toLocaleDateString(undefined, { month: "long", year: "numeric" });

  function firstMonth() {
    const keys = [...Object.keys(data.acts), ...Object.keys(data.kg), ...Object.keys(data.sessions), ...Object.keys(data.food.diary || {})].filter(k => /^\d{4}-\d\d-\d\d$/.test(k) && k <= today).sort();
    return monthOf(keys[0] || today);
  }

  function render() {
    load();
    const first = firstMonth(), last = monthOf(today);
    month = month < first ? first : month > last ? last : month;
    $("cal-title").textContent = monthName(month);
    const months = []; for (let m = last; m >= first; m = addMonth(m, -1)) months.push(m);
    $("jump").innerHTML = months.map(m => `<option value="${m}"${m === month ? " selected" : ""}>${asDate(`${m}-01`).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</option>`).join("");
    $("prev").disabled = month <= first;
    $("next").disabled = month >= last;
    for (const b of $("views").children) b.setAttribute("aria-pressed", b.dataset.view === view);

    const [y, m] = month.split("-").map(Number), count = new Date(y, m, 0).getDate(), blank = new Date(y, m - 1, 1).getDay();
    const days = Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`).map(k => ({ k, d: k <= today ? dayOf(k) : null }));
    const past = days.filter(x => x.d).map(x => x.d), have = get => past.map(get).filter(v => v > 0);
    const lifted = past.filter(d => d.sessions.length || d.lifts.length).length, cardio = have(d => d.minutes).reduce((a, b) => a + b, 0), sleep = mean(have(d => d.sleep?.asleep)), steps = mean(have(d => d.steps));
    $("cal-sum").textContent = [lifted && plural(lifted, "lifting day"), cardio && `${span(cardio)} of cardio`, sleep && `${span(sleep)} of sleep a night`, steps && `${whole(steps)} steps a day`].filter(Boolean).join(", ") || "Nothing recorded this month.";

    const v = VIEWS[view];
    $("cal").innerHTML = days.map(({ k, d }, i) => {
      const at = i ? "" : ` style="grid-column-start:${blank + 1}"`, num = `<b>${i + 1}</b>`;
      if (!d) return `<button type="button" disabled${at}>${num}</button>`;
      const lift = d.sessions.length || d.lifts.length, said = [], marks = [];
      const mark = (on, c, text) => { if (on) { said.push(text); marks.push(`<span class="m ${c === "?" ? "Q" : c}">${c}</span>`); } };
      mark(lift, "L", "lifting"); mark(d.minutes, "C", "cardio"); mark(d.unsure && !lift, "?", "HIIT or lifting"); mark(d.kg, "W", "weigh-in");
      if (d.sleep) said.push(`slept ${span(d.sleep.asleep)}`);
      if (d.steps) said.push(`${whole(d.steps)} steps`);
      const n = v?.get(d), inside = v ? `<span>${n > 0 ? v.show(n) : ""}</span>`
        : `<span class="marks">${marks.join("")}</span>${d.sleep ? `<span>${VIEWS.sleep.show(d.sleep.asleep)}</span>` : ""}${d.steps ? `<span>${VIEWS.steps.show(d.steps)}</span>` : ""}`;
      return `<button type="button" data-day="${k}" class="${v && n > 0 ? `l${level(v, n)}` : ""}${k === today ? " now" : ""}" aria-pressed="${k === chosen}" aria-label="${esc(asDate(k).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }))}: ${esc(said.join(", ") || "nothing recorded")}"${at}>${num}${inside}</button>`;
    }).join("");
    $("cal-key").innerHTML = v ? v.key.map((t, i) => `<span><i class="l${i + 1}"></i>${t}</span>`).join("") + `<span><i></i>${v.none}</span>`
      : `<span><b class="m L">L</b>Lifting</span><span><b class="m C">C</b>Cardio</span>${past.some(d => d.unsure && !d.sessions.length && !d.lifts.length) ? `<span><b class="m Q">?</b>HIIT or lifting</span>` : ""}<span><b class="m W">W</b>Weigh-in</span><span>Then hours slept and steps</span>`;
    $("said").textContent = "";
    drawDay();
  }

  function drawDay() {
    const k = chosen, d = dayOf(k), out = [], put = (title, lines) => { lines = lines.filter(Boolean); if (lines.length) out.push(`<div><h3>${title}</h3>${lines.map(l => `<p>${l}</p>`).join("")}</div>`); };
    const small = t => `<small>${t}</small>`;
    const when = x => { const [at, note] = FitPlaces.time(data.coach.places, k, x?.at, x?.off); return at && clock(at) ? ` ${small(`at ${clock(at)}${note}`)}` : ""; };
    $("one-title").textContent = asDate(k).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
    put("Lifting", [
      ...d.sessions.flatMap(s => {
        const min = s.finishedAt ? Math.round((new Date(s.finishedAt) - new Date(s.date)) / 60000) : 0;
        const ex = (s.exercises || []).map(e => ({ name: e.name, sets: (e.sets || []).filter(x => x.done), weighted: e.usesWeight })).filter(e => e.sets.length);
        return [`<strong>${esc(s.name || "Workout")}</strong>${min > 0 && min < 360 ? ` ${span(min)}` : ""}`, ...ex.map(e => { const top = Math.max(0, ...e.sets.map(x => Number(x.weight) || 0)); return `${esc(e.name)} ${small(`${plural(e.sets.length, "set")}${e.weighted && top ? `, up to ${one(top)} lb` : ""}`)}`; })];
      }),
      ...d.lifts.map(l => `<strong>${span(l.min)}</strong>${when(l)}${l.hiit && l.at ? ` <button type="button" class="link" data-cardio="${esc(l.at)}">It was HIIT</button>` : ""}`)
    ]);
    put("Cardio", d.cardio.map(c => `<strong>${esc(c.unsure ? "HIIT or lifting" : c.kind)}</strong> ${span(c.min)}${dist(c.km)}${when(c)}${c.kind === "HIIT" && c.at ? ` <button type="button" class="link" data-lift="${esc(c.at)}">It was lifting</button>` : ""}`));
    const s = d.sleep;
    put("Sleep the night before", [s && `<strong>${span(s.asleep)}</strong>${s.start && s.end ? ` ${small(`${clock(s.start.slice(11))} to ${clock(s.end.slice(11))}`)}` : ""}`,
      s && (s.deep || s.rem) && small(`Deep ${span(s.deep || 0)}, REM ${span(s.rem || 0)}, awake ${span(s.awake || 0)}`), d.score > 0 && `Sleep score ${whole(d.score)}`]);
    put("Activity", [d.steps && `<strong>${whole(d.steps)}</strong> steps`, d.kcal > 0 && `${whole(d.kcal)} calories burned ${small("Garmin estimate")}`, d.rhr > 0 && `Resting heart rate ${whole(d.rhr)}`]);
    const sum = f => d.food.reduce((n, e) => n + (Number(e[f]) || 0), 0);
    put("Food", d.food.length ? [`<strong>${whole(sum("cal"))}</strong> calories, ${whole(sum("pro"))} g protein`, small(`${whole(sum("carb"))} g carbs, ${whole(sum("fat"))} g fat`), ...d.food.slice(0, 12).map(e => `${esc(e.name)} ${small(`${whole(Number(e.cal) || 0)} cal`)}`), d.food.length > 12 && small(`and ${d.food.length - 12} more`)] : []);
    const at = d.body?.weighed && d.body.weighed.kg === d.kg ? when(d.body.weighed) : "", cm = d.tape?.waist;
    put("Body", [d.kg && `<strong>${weight(d.kg)}</strong>${at}`, d.body?.fat > 0 && `Body fat ${one(d.body.fat)}% ${small("scale estimate")}`, cm > 0 && `Waist ${data.metric ? `${one(cm)} cm` : `${one(cm / H.CM_PER_IN)} in`}`]);
    put("Blood pressure", d.bp.map(r => `<strong>${whole(r.sys)}/${whole(r.dia)}</strong>${r.minutes != null ? when({ at: `${String(Math.floor(r.minutes / 60)).padStart(2, "0")}:${String(r.minutes % 60).padStart(2, "0")}`, off: r.off }) : ""}`));
    $("one").innerHTML = out.join("") || `<p>${k === today ? "Nothing yet today." : "Nothing recorded this day."}</p>`;
  }

  // ==================== MOVING AROUND ====================
  function fromAddress() {
    const m = /^#(\d{4}-\d\d-\d\d)(?:,(\w+))?$/.exec(location.hash), ok = m && dayKey(asDate(m[1])) === m[1] && m[1] <= dayKey(new Date());
    chosen = ok ? m[1] : dayKey(new Date());
    view = VIEWS[m?.[2]] ? m[2] : "all";
    month = monthOf(chosen);
  }
  const keep = () => history.replaceState(null, "", `#${chosen}${view === "all" ? "" : `,${view}`}`);
  function go(to) {
    const first = firstMonth(), last = monthOf(today);
    if (to < first || to > last) return;
    month = to;
    chosen = month === last ? today : `${month}-01`;
    keep(); render();
  }
  $("dow").innerHTML = [0, 1, 2, 3, 4, 5, 6].map(i => `<span>${new Date(2023, 0, 1 + i).toLocaleDateString(undefined, { weekday: "short" })}</span>`).join("");
  $("prev").onclick = () => go(addMonth(month, -1));
  $("next").onclick = () => go(addMonth(month, 1));
  $("jump").onchange = e => go(e.target.value);
  $("views").onclick = e => { const b = e.target.closest("button"); if (b) { view = b.dataset.view; keep(); render(); } };
  $("cal").onclick = e => {
    const b = e.target.closest("[data-day]");
    if (!b) return;
    chosen = b.dataset.day; keep(); render();
    $("cal").querySelector(`[data-day="${chosen}"]`).focus({ preventScroll: true });
    // On a phone the details can start below the screen
    if ($("one-title").getBoundingClientRect().top > innerHeight - 120) $("one-title").scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  $("one").onclick = e => { const b = e.target.closest("button"); if (b) { switchKind(chosen, b.dataset.cardio ?? b.dataset.lift, b.dataset.cardio != null); $("one-title").focus({ preventScroll: true }); } };
  $("cal").onkeydown = e => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], k = e.target.dataset?.day;
    if (!by || !k) return;
    e.preventDefault();
    const to = H.shift(k, by);
    if (to > today || monthOf(to) < firstMonth()) return;
    chosen = to; month = monthOf(to); keep(); render();
    $("cal").querySelector(`[data-day="${to}"]`)?.focus();
  };
  let from = null;
  $("cal").addEventListener("touchstart", e => { from = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  $("cal").addEventListener("touchend", e => {
    if (!from) return;
    const x = e.changedTouches[0].clientX - from[0], y = e.changedTouches[0].clientY - from[1];
    from = null;
    if (Math.abs(x) > 60 && Math.abs(x) > Math.abs(y) * 2) go(addMonth(month, x > 0 ? -1 : 1));
  }, { passive: true });

  window.addEventListener("hashchange", () => { fromAddress(); render(); });
  window.addEventListener("storage", e => { if (!e.key || SHOWN.includes(e.key)) render(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });
  fromAddress();
  render();
})();
