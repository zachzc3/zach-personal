// Trends: the weekly check-in, charts over time, the last 7 days and cardio, read from what the other pages save.
(() => {
  "use strict";
  const H = window.MacroCoach, $ = id => document.getElementById(id);
  const FOOD = "macroscale_v1", BODY = "coach_v1", SHOWN = [FOOD, BODY, "workout-sessions"];
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const whole = n => Math.round(n).toLocaleString(), one = n => (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, "");
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const asDate = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
  const short = k => asDate(k).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const mean = list => list.reduce((a, b) => a + b, 0) / list.length;

  const eaten = (food, day) => (food.diary?.[day] || []).reduce((t, e) => { for (const k in t) t[k] += Number(e[k]) || 0; return t; }, { cal: 0, pro: 0, carb: 0, fat: 0 });

  // Same rule as Coach: a weight typed or cleared in the food log beats the scale file
  function weights(food, coach) {
    const out = {}, copied = food.coachWeights || {};
    for (const [k, b] of Object.entries(coach.body || {})) if (b?.kg > 0) out[k] = b.kg;
    for (const [k, kg] of Object.entries(food.weights || {})) if (kg > 0 && kg !== copied[k]) out[k] = kg;
    for (const [k, kg] of Object.entries(copied)) if (food.weights?.[k] == null && out[k] === kg) delete out[k];
    return out;
  }
  const clock = (h, m) => new Date(2000, 0, 1, h, m ?? 0).toLocaleTimeString(undefined, m != null ? { hour: "numeric", minute: "2-digit" } : { hour: "numeric" });

  // ==================== CARDIO ====================
  // Kept on its day as activity[day].cardio: [{ at, kind, min, km, typed, unsure, gone }]. "gone" stays, so the Shortcut doesn't bring it back.
  let shownCardio = 6;
  const cardioOf = a => Array.isArray(a?.cardio) ? a.cardio.filter(c => c && !c.gone && c.min > 0) : [];
  const counted = a => cardioOf(a).filter(c => c.kind !== "Walk" && !c.unsure).reduce((n, c) => n + c.min, 0);
  const lifted = a => Array.isArray(a?.lifts) && a.lifts.length > 0; // from Garmin or Strong, without exercises
  const mins = m => m < 60 ? `${Math.round(m)}m` : span(m);

  function changeCardio(day, change) {
    let coach;
    try { coach = JSON.parse(localStorage.getItem(BODY)) || { app: "coach" }; } catch { return "Your saved body data can't be read, so nothing was changed."; }
    const old = coach.activity?.[day], list = change(Array.isArray(old?.cardio) ? old.cardio.map(c => ({ ...c })) : []);
    coach.activity = { ...coach.activity, [day]: { steps: null, kcal: null, active: null, rhr: null, ...old, cardio: list } };
    try { localStorage.setItem(BODY, JSON.stringify(coach)); } catch { return "This browser is out of storage space, so nothing was saved."; }
    FitSync.changed();
    render();
    return "";
  }

  function drawCardio(acts, metric, today, places) {
    const all = Object.keys(acts).filter(k => k <= today).sort().reverse().flatMap(day => cardioOf(acts[day]).map(c => ({ ...c, day, at: c.at || "" })).reverse())
      .map((c, i) => ({ ...c, i })), week = [0, 1, 2, 3, 4, 5, 6].map(i => H.shift(today, -i));
    const total = week.reduce((n, k) => n + counted(acts[k]), 0), walks = all.filter(c => c.kind === "Walk" && week.includes(c.day));
    $("cardio-sum").innerHTML = !all.length ? "Nothing yet. Add a session below." : `<strong>${mins(total)}</strong> in the last 7 days${walks.length ? `, plus ${walks.length} walk${walks.length === 1 ? "" : "s"} (${mins(walks.reduce((n, c) => n + c.min, 0))}) that your steps already cover` : ""}. The <a href="https://www.cdc.gov/physical-activity-basics/guidelines/adults.html">CDC suggests</a> 150 minutes of moderate or 75 of hard activity a week.`;
    $("cardio-list").innerHTML = all.slice(0, shownCardio).map(c => {
      const [at, late] = FitPlaces.time(places, c.day, c.at, c.off);
      const name = c.unsure ? "HIIT or lifting" : c.kind, when = `${short(c.day)}${c.day.slice(0, 4) === today.slice(0, 4) ? "" : `, ${c.day.slice(0, 4)}`}${/^\d\d:\d\d$/.test(at) ? ` at ${clock(...at.split(":").map(Number))}${late}` : ""}`;
      const dist = c.km > 0 ? `, ${one(metric ? c.km : c.km / 1.609344)} ${metric ? "km" : "mi"}` : "";
      return `<li><span><strong>${esc(name)}</strong> ${mins(c.min)}${dist}<small>${esc(when)}${c.unsure ? ". Not counted yet" : ""}</small></span>${c.unsure ? `<button type="button" class="link" data-count="${c.i}">Count it</button>` : ""}<button type="button" class="link" data-remove="${c.i}" aria-label="Remove ${esc(name)}, ${esc(when)}">Remove</button></li>`;
    }).join("");
    $("cardio-more").hidden = all.length <= shownCardio;
    $("cardio-more").onclick = () => { shownCardio += 20; render(); };
    $("cardio-list").onclick = e => {
      const b = e.target.closest("button"), c = all[b?.dataset.count ?? b?.dataset.remove];
      if (!c) return;
      const hit = x => (x.at || "") === c.at && x.kind === c.kind && x.min === c.min && !x.gone;
      const say = changeCardio(c.day, list => { const at = list.findIndex(hit); if (at >= 0) { if (b.dataset.count) delete list[at].unsure; else if (list[at].typed) list.splice(at, 1); else list[at].gone = true; } return list; });
      $("cardio-note").textContent = say || (b.dataset.count ? "Counted as cardio." : "Removed.");
    };
    $("c-dist-label").textContent = `${metric ? "Km" : "Miles"} (optional)`;
    $("c-day").max = today;
    if (!$("c-day").value) $("c-day").value = today;
  }
  $("cardio-add").addEventListener("submit", e => {
    e.preventDefault();
    const metric = (read(FOOD) || {}).profile?.unitSystem === "metric", today = dayKey(new Date()), say = t => { $("cardio-note").textContent = t; };
    const min = Number($("c-min").value), dist = $("c-dist").value.trim(), far = Number(dist.replace(",", ".")), day = $("c-day").value || today;
    if (!(min >= 1 && min <= 1440)) return say("Type how many minutes it took. Nothing was saved.");
    if (dist && !(far > 0 && far <= 300)) return say("That distance doesn't look right. Nothing was saved.");
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || day > today) return say("Pick today or an earlier day. Nothing was saved.");
    const item = { at: null, kind: $("c-kind").value, min: Math.round(min), typed: true };
    if (dist) item.km = Math.round((metric ? far : far * 1.609344) * 100) / 100;
    const problem = changeCardio(day, list => [...list, item]);
    if (problem) return say(problem);
    $("c-min").value = $("c-dist").value = "";
    $("c-day").value = today;
    say("Added.");
  });

  // ==================== WEEKLY CHECK-IN ====================
  let weeksBack = 0;
  const FULL_LOG = 800, SLEEP_MIN = 420; // Coach's rule for a fully logged day, and the CDC's 7 hours for adults
  const span = m => `${Math.floor(Math.round(m) / 60)}h ${Math.round(m) % 60}m`;

  function drawCheck({ food, coach, sessions, trained, allWeights, metric, today }) {
    const acts = coach.activity || {}, keys = [...Object.keys(acts), ...Object.keys(allWeights), ...Object.keys(food.diary || {}), ...Object.keys(trained)].filter(k => k < today || k in allWeights && k <= today).sort();
    $("check-section").hidden = !keys.length;
    if (!keys.length) return;
    const lastWeek = Math.max(0, Math.floor((H.daysBetween(keys[0], today) - 1) / 7));
    weeksBack = Math.min(weeksBack, lastWeek);
    const end = H.shift(today, -1 - 7 * weeksBack), days = to => [6, 5, 4, 3, 2, 1, 0].map(i => H.shift(to, -i));
    const now = days(end), then = days(H.shift(end, -7));
    const range = (list, get) => list.map(get).filter(v => v > 0), log = k => { const e = eaten(food, k); return e.cal >= FULL_LOG ? e : null; };
    const unit = metric ? "kg" : "lb", grams = n => `${whole(n)} g`;
    // A night and a weigh-in both belong to the morning after the day they close
    const rows = [
      ["Weight", k => allWeights[H.shift(k, 1)] * (metric ? 1 : H.LB), n => `${one(n)} ${unit}`, "weigh-in"],
      ["Sleep a night", k => acts[k]?.sleep?.asleep, span, "night"],
      ["Steps a day", k => acts[k]?.steps, whole, "day"],
      ["Calories eaten", k => log(k)?.cal, whole, "day"],
      ["Protein", k => log(k)?.pro, grams, "day"],
      ["Calories burned", k => acts[k]?.kcal, whole, "day"],
      ["Resting heart rate", k => acts[k]?.rhr, whole, "day"]
    ].map(([label, get, fmt, word]) => { const a = range(now, get), b = range(then, get); return { label, get, a, b, fmt, word, now: a.length ? mean(a) : null, then: b.length ? mean(b) : null }; });
    // When a number has stopped arriving, the newest one's date says so
    const lag = r => {
      if (weeksBack || r.get(end) > 0 || r.get(H.shift(end, -1)) > 0) return "";
      let k = H.shift(end, -2);
      for (let i = 0; i < 60; i++, k = H.shift(k, -1)) if (r.get(k) > 0) return `<small>Newest: ${short(r.word === "weigh-in" ? H.shift(k, 1) : k)}</small>`;
      return "";
    };
    const cell = (v, n, r) => v == null ? `<td class="none">—</td>` : `<td>${r.fmt(v)}${n < 7 ? `<small>${n} ${r.word}${n === 1 ? "" : "s"}</small>` : ""}</td>`;
    const change = (d, fmt) => fmt(Math.abs(d)) === fmt(0) ? "Same" : `${d > 0 ? "+" : "−"}${fmt(Math.abs(d))}`;
    const did = list => list.filter(k => trained[k] > 0 || lifted(acts[k])), anyLifts = Object.keys(trained).length || Object.values(acts).some(lifted), w = [did(now).length, did(then).length], sets = [now, then].map(l => l.reduce((n, k) => n + (trained[k] || 0), 0));
    const gap = m => Math.round(m) < 60 ? `${Math.round(m)}m` : span(m);
    $("check").innerHTML = rows.filter(r => r.a.length || r.b.length).map(r => `<tr><th scope="row">${r.label}${lag(r)}</th>${cell(r.now, r.a.length, r)}${cell(r.then, r.b.length, r)}${r.a.length > 2 && r.b.length > 2 ? `<td>${change(r.now - r.then, r.fmt === span ? gap : r.fmt)}</td>` : `<td class="none">—</td>`}</tr>`).join("") +
      (anyLifts ? `<tr><th scope="row">Lifting days</th>${w.map((n, i) => `<td>${n}${sets[i] ? `<small>${sets[i]} set${sets[i] === 1 ? "" : "s"}</small>` : ""}</td>`).join("")}<td>${change(w[0] - w[1], whole)}</td></tr>` : "");
    const moved = [now, then].map(l => l.reduce((n, k) => n + counted(acts[k]), 0));
    if (Object.values(acts).some(a => cardioOf(a).length)) $("check").innerHTML += `<tr><th scope="row">Cardio total</th>${moved.map(m => `<td>${mins(m)}</td>`).join("")}<td>${change(moved[0] - moved[1], mins)}</td></tr>`;
    $("check-week").textContent = `${short(now[0])} to ${short(end)}`;
    $("check-prev").disabled = weeksBack >= lastWeek;
    $("check-next").disabled = !weeksBack;
    $("check-prev").onclick = () => { weeksBack++; render(); };
    $("check-next").onclick = () => { weeksBack--; render(); };

    const week = FitWeek.text({ days: now, rows, change: r => change(r.now - r.then, r.fmt === span ? gap : r.fmt), food, coach, sessions, metric, eaten, full: FULL_LOG, dayKey, kg: allWeights, today });
    if ($("copy-text").value !== week) { $("copy-text").value = week; $("copy-note").textContent = ""; }

    // One thing to work on, only for the newest week, and only from numbers that are there
    const [, sl, st, ca, pr] = rows, goal = food.targets?.pro;
    const nudge = sl.a.length > 2 && sl.now < SLEEP_MIN ? `sleep. You averaged ${span(sl.now)} over ${sl.a.length} nights, and the <a href="https://www.cdc.gov/sleep/about/index.html">CDC suggests</a> at least 7 hours for adults.`
      : ca.a.length < 4 ? `logging food. ${ca.a.length ? `${ca.a.length} of 7 days were` : "No days were"} fully logged, so the food averages don't say much yet.`
      : goal > 0 && pr.now < goal * 0.9 ? `protein. You averaged ${grams(pr.now)} against your ${grams(goal)} target.`
      : st.b.length > 2 && st.a.length < 4 ? `getting your numbers in. ${st.a.length ? `Only ${st.a.length} of 7 days have` : "No days have"} steps, so workouts from your phone may be missing too. Open Garmin Connect, then run the Shortcut.`
      : anyLifts && !w[0] && !moved[0] ? "a workout. None were logged this week."
      : st.a.length > 2 && st.b.length > 2 && st.now < st.then * 0.85 ? `steps. You averaged ${whole(st.now)} a day, down from ${whole(st.then)}.` : "";
    $("check-focus").innerHTML = weeksBack ? "" : nudge ? `<strong>One thing to work on:</strong> ${nudge}` : "Nothing stands out this week. Keep doing what you're doing.";
  }

  $("copy-week").onclick = async () => {
    try { await navigator.clipboard.writeText($("copy-text").value); $("copy-note").textContent = `Copied ${$("check-week").textContent}. Now paste it into a chat.`; }
    catch { $("copy-see").open = true; $("copy-text").focus({ preventScroll: true }); $("copy-text").select(); $("copy-note").textContent = "This browser didn't allow copying. The text is selected below, so copy it from there."; }
  };

  // ==================== FAT LOSS CHECK ====================
  function drawFatLoss({ food, coach, sessions, allWeights, metric, today }) {
    const r = FatLoss.check({ kg: allWeights, tape: coach.tape, sessions, today, dayKey }), { weight, waist, lifts } = r;
    $("fatloss-section").hidden = weight.missing === "none" && waist.missing === "none" && lifts.missing === "none";
    if ($("fatloss-section").hidden) return;
    const unit = metric ? "kg" : "lb", size = metric ? "cm" : "in", big = kg => one(metric ? kg : kg * H.LB), long = cm => one(metric ? cm : cm / H.CM_PER_IN);
    const signed = pct => `${pct > 0 ? "+" : pct < 0 ? "−" : ""}${whole(Math.abs(pct))}%`, moved = { down: "Down", up: "Up", steady: "Steady" };
    const lack = (t, word, how) => t.missing === "none" ? ["No data", `No ${word}s in the last 8 weeks. ${how}`]
      : t.missing === "old" ? ["Out of date", `The newest ${word} is from ${short(t.to)}. ${how}`]
      : t.missing === "few" ? ["Not enough yet", `${t.count} ${word}${t.count === 1 ? "" : "s"} in the last 8 weeks. It needs ${t.need}, over at least 4 weeks.`]
      : t.missing === "gaps" ? ["Not enough yet", `Your ${word}s fall in fewer than 4 different weeks. ${how}`]
      : ["Not enough yet", `Your ${word}s only go back to ${short(t.from)}. It needs at least 4 weeks from first to last.`];
    const pace = weight.missing ? 0 : Math.abs(weight.perWeek) * (metric ? 1 : H.LB);
    const rows = [
      ["Weight", ...(weight.missing ? lack(weight, "weigh-in", "Step on the scale most mornings.") : [moved[weight.way], `${weight.way === "steady" ? "No clear change" : `About ${pace.toFixed(pace < 1 ? 2 : 1)} ${unit} a week, or ${Math.abs(weight.pct).toFixed(1)}%`}. Newest: ${big(weight.last)} ${unit} on ${short(weight.to)}.`])],
      ["Waist", ...(waist.missing ? lack(waist, "measurement", 'Measure about once a week and add it on <a href="../coach/">Body</a>.') : [moved[waist.way], `${waist.way === "steady" ? "No clear change" : `About ${long(Math.abs(waist.change))} ${size} ${waist.way === "down" ? "smaller" : "larger"}`} since ${short(waist.from)}. Newest: ${long(waist.last)} ${size} on ${short(waist.to)}.`])],
      ["Lifts", ...(lifts.missing === "none" ? ["No data", "No weighted lifts logged in Workouts in the last 8 weeks."]
        : lifts.missing ? ["Not enough yet", `${lifts.list.length || "No"} lift${lifts.list.length === 1 ? "" : "s"} can be compared so far, and it needs 3. Each one has to be logged at least twice in the last 4 weeks and twice in the 4 before.`]
        : [moved[lifts.way], `The middle change across ${lifts.list.length} lifts is ${signed(lifts.pct)}. ${["up", "steady", "down"].map(k => [lifts.list.filter(l => l.way === k).length, k]).filter(([n]) => n).map(([n, k]) => `${n} ${k}`).join(", ")}.`])]
    ];
    // Protein only comes up when lifts are slipping, and only from days that look fully logged
    let extra = "";
    if (lifts.way === "down" && food.targets?.pro > 0) {
      const logged = Array.from({ length: 28 }, (_, i) => eaten(food, H.shift(today, -1 - i))).filter(e => e.cal >= FULL_LOG);
      if (logged.length >= 10 && mean(logged.map(e => e.pro)) < food.targets.pro * 0.9) extra = ` Your protein averaged ${whole(mean(logged.map(e => e.pro)))} g over ${logged.length} logged days, under your ${whole(food.targets.pro)} g target, so start there.`;
    }
    $("fatloss-say").innerHTML = `<strong>${r.title}.</strong> ${r.text}${extra}`;
    $("fatloss").innerHTML = rows.map(([name, state, why]) => `<tr><th scope="row">${name}</th><td><strong>${state}</strong><small>${why}</small></td></tr>`).join("");
    $("fatloss-more").hidden = !lifts.list.length;
    $("fatloss-lifts").innerHTML = lifts.list.map(l => `<tr><th scope="row">${esc(l.name)}</th><td>${moved[l.way]} (${signed(l.pct)})</td></tr>`).join("");
  }

  // ==================== CHARTS ====================
  const RANGES = { month: 30, "3months": 91, year: 365, all: 0 };
  // The address holds the range, then the month shown under Bedtime and sunrise: #year,2026-08
  const asked = () => location.hash.slice(1).split(",")[0];
  let range = RANGES[asked()] == null ? "year" : asked(), drawn = "";
  const longDate = k => asDate(k).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

  // need: how many days of 7 make a fair average. A weigh-in stands on its own, but one night or one day of steps doesn't.
  const CHARTS = (metric) => [
    { id: "weight", name: "Weight", note: "", need: 1, get: d => Object.entries(d.allWeights).map(([k, kg]) => [k, metric ? kg : kg * H.LB]), fmt: n => `${one(n)} ${metric ? "kg" : "lb"}`, tick: n => one(n) },
    { id: "fat", name: "Body fat", note: "Scale estimate", need: 1, get: d => Object.entries(d.coach.body || {}).map(([k, b]) => [k, b?.fat]), fmt: n => `${one(n)}%`, tick: n => `${one(n)}%` },
    { id: "sleep", name: "Sleep a night", note: "Shown on the day you woke up.", need: 3, get: d => Object.entries(d.acts).map(([k, a]) => [H.shift(k, 1), a?.sleep?.asleep / 60]), fmt: n => span(n * 60), tick: n => `${one(n)}h`, line: [7, "7h, the CDC's minimum"] },
    { id: "score", name: "Sleep score", note: "Garmin's score, out of 100. New ones come from a Garmin file or from typing them in on Today.", need: 3, get: d => Object.entries(d.acts).map(([k, a]) => [H.shift(k, 1), a?.sleepScore]), fmt: whole, tick: whole },
    { id: "steps", name: "Steps a day", note: "", need: 3, zero: true, get: d => Object.entries(d.acts).filter(([k]) => k < d.today).map(([k, a]) => [k, a?.steps]), fmt: whole, tick: whole },
    { id: "rhr", name: "Resting heart rate", note: "Beats a minute", need: 3, get: d => Object.entries(d.acts).map(([k, a]) => [k, a?.rhr]), fmt: whole, tick: whole }
  ];

  function drawCharts(d) {
    const all = CHARTS(d.metric).map(c => {
      const by = Object.fromEntries(c.get(d).filter(([k, v]) => v > 0 && k <= d.today));
      const points = Object.keys(by).sort().map(k => {
        const near = [0, 1, 2, 3, 4, 5, 6].map(i => by[H.shift(k, -i)]).filter(v => v != null);
        return { k, v: by[k], avg: near.length >= c.need ? mean(near) : null };
      });
      return { ...c, points };
    }).filter(c => c.points.length > 1);
    $("charts-section").hidden = !all.length;
    if (!all.length) return;
    const from = RANGES[range] ? H.shift(d.today, 1 - RANGES[range]) : all.map(c => c.points[0].k).sort()[0];
    for (const b of $("ranges").children) b.setAttribute("aria-pressed", b.dataset.range === range);
    const dots = H.daysBetween(from, d.today) <= 100;
    $("charts-key").textContent = `Lines are 7-day averages${dots ? ", and dots are single days" : ""}. A line breaks where more than 2 weeks are missing. Touch a chart to see a day.${FitMarks.list(d.coach).filter(e => e.day >= from && e.day <= d.today).map(e => ` Marked: ${FitMarks.long(e.day)}, ${e.name}.`).join("")}`;
    // Same picture and same numbers means nothing to redraw, so a sync doesn't close a table or drop the day being read
    const width = $("charts").clientWidth, stamp = JSON.stringify([range, width, d.today, all.map(c => c.points.map(p => [p.k, p.v])), FitMarks.list(d.coach)]);
    if (stamp === drawn) return;
    const open = [...$("charts").querySelectorAll("details[open]")].map(x => x.dataset.id);
    drawn = stamp;
    $("charts").innerHTML = all.map(c => `<figure id="f-${c.id}"><figcaption><h3>${c.name}</h3><p class="read" role="status"></p></figcaption><div class="plot" tabindex="0" role="group" aria-label="${c.name} chart. Use the left and right arrow keys to read each day."></div><details data-id="${c.id}"${open.includes(c.id) ? " open" : ""}><summary>Show as a table</summary><table></table></details></figure>`).join("");
    for (const c of all) drawChart(c, from, d.today, dots, d.coach);
  }

  function drawChart(c, from, to, dots, coach) {
    const fig = $(`f-${c.id}`), plot = fig.querySelector(".plot"), say = fig.querySelector(".read"), W = plot.clientWidth, HT = 200, L = 46, R = 10, T = 12, B = 24;
    const pts = c.points.filter(p => p.k >= from), line = pts.filter(p => p.avg != null), note = c.note ? ` <small>${c.note}</small>` : "";
    if (!pts.length) { plot.hidden = fig.querySelector("details").hidden = true; say.innerHTML = `Nothing in this time. The last one was ${longDate(c.points.at(-1).k)}.`; return; }

    const vals = [...line.map(p => p.avg), ...(dots || !line.length ? pts.map(p => p.v) : [])], lo = c.zero ? 0 : Math.min(...vals), hi = Math.max(...vals);
    const rough = Math.max((hi - lo) / 3, ["sleep", "score", "rhr"].includes(c.id) ? 1 : c.zero ? 100 : 0.5), ten = 10 ** Math.floor(Math.log10(rough)), step = [1, 2, 5, 10].map(n => n * ten).find(n => n >= rough * 0.999);
    let min = Math.floor(lo / step + 1e-9) * step, max = Math.ceil(hi / step - 1e-9) * step;
    if (max - min < step) max = min + step;
    const days = Math.max(1, H.daysBetween(from, to)), x = k => L + H.daysBetween(from, k) / days * (W - L - R), y = v => T + (max - v) / (max - min) * (HT - T - B), f = n => n.toFixed(1);

    const ticks = []; for (let v = min; v <= max + step / 2; v += step) ticks.push(v);
    let svg = ticks.map(v => `<line class="g" x1="${L}" x2="${W - R}" y1="${f(y(v))}" y2="${f(y(v))}"/><text x="${L - 7}" y="${f(y(v) + 4)}" text-anchor="end">${c.tick(v)}</text>`).join("");
    const marks = [];
    if (days < 60) for (let k = to; k >= from; k = H.shift(k, -7)) marks.unshift([k, short(k)]);
    else for (let m = asDate(from.slice(0, 8) + "01"); dayKey(m) <= to; m.setMonth(m.getMonth() + 1)) if (dayKey(m) >= from) marks.push([dayKey(m), m.toLocaleDateString(undefined, { month: "short" }), m.getFullYear()]);
    const every = Math.ceil(marks.length / Math.max(2, Math.floor((W - L) / 74))), jan = Math.max(0, marks.findIndex(([k]) => k.slice(5) === "01-01"));
    // The first label and each January carry the year
    let labelled = false;
    marks.forEach(([k, name, year], i) => {
      const at = x(k), t = year && (!labelled || k.slice(5, 7) === "01") ? `${name} ${year}` : name;
      if ((i - jan) % every || at < L + 12 || at > W - R - t.length * 3) return;
      labelled = true;
      svg += `<text x="${f(at)}" y="${HT - 6}" text-anchor="middle">${t}</text>`;
    });
    if (c.line && c.line[0] >= min && c.line[0] <= max) svg += `<line class="ref" x1="${L}" x2="${W - R}" y1="${f(y(c.line[0]))}" y2="${f(y(c.line[0]))}"/>`;
    if (dots) svg += pts.map(p => `<circle class="day" cx="${f(x(p.k))}" cy="${f(y(p.v))}" r="2.5"/>`).join("");
    let path = "", alone = "";
    line.forEach((p, i) => {
      const joined = q => q && Math.abs(H.daysBetween(q.k, p.k)) <= 14;
      path += `${joined(line[i - 1]) ? "L" : "M"}${f(x(p.k))} ${f(y(p.avg))}`;
      if (!joined(line[i - 1]) && !joined(line[i + 1])) alone += `<circle class="end" cx="${f(x(p.k))}" cy="${f(y(p.avg))}" r="4"/>`;
    });
    const end = line.at(-1);
    svg += `<path class="avg" d="${path}"/>${alone}${end ? `<circle class="end" cx="${f(x(end.k))}" cy="${f(y(end.avg))}" r="4.5"/>` : ""}${FitMarks.lines(coach, { at: k => k >= from && k <= to ? x(k) : null, left: L, right: W - R, top: T, bottom: HT - B, paper: "var(--bg)" })}<g class="pick" hidden><line y1="${T}" y2="${HT - B}"/><circle r="5"/></g>`;
    plot.innerHTML = `<svg width="${W}" height="${HT}" viewBox="0 0 ${W} ${HT}" aria-hidden="true">${svg}</svg>`;

    const start = line[0], move = line.length > 1 ? end.avg - start.avg : 0, same = c.fmt(Math.abs(move)) === c.fmt(0);
    const gap = c.id === "sleep" && Math.abs(move) < 1 ? `${Math.round(Math.abs(move) * 60)}m` : c.id === "fat" ? `${one(Math.abs(move))} point${one(Math.abs(move)) === "1" ? "" : "s"}` : c.fmt(Math.abs(move));
    const rest = !line.length ? `<strong>${c.fmt(pts.at(-1).v)}</strong> on ${short(pts.at(-1).k)}. Not enough days for an average.`
      : `<strong>${c.fmt(end.avg)}</strong> as of ${short(end.k)}.${line.length > 1 ? ` ${same ? "Same as" : `${move > 0 ? "Up" : "Down"} ${gap} from`} ${longDate(start.k)}.` : ""}`;
    const tail = c.line ? ` <small>Dashed line: ${c.line[1]}</small>` : "";
    let at = null;
    const show = i => {
      at = i;
      const g = plot.querySelector(".pick"), p = pts[i];
      if (!p) { g.setAttribute("hidden", ""); say.innerHTML = rest + note + tail; return; }
      const v = dots || p.avg == null ? p.v : p.avg;
      g.removeAttribute("hidden");
      g.firstChild.setAttribute("x1", x(p.k)); g.firstChild.setAttribute("x2", x(p.k));
      g.lastChild.setAttribute("cx", x(p.k)); g.lastChild.setAttribute("cy", Math.max(T, Math.min(HT - B, y(v))));
      say.innerHTML = `<strong>${c.fmt(p.v)}</strong> on ${longDate(p.k)}.${p.avg == null ? "" : ` 7-day average ${c.fmt(p.avg)}.`}`;
    };
    const near = e => {
      const px = e.clientX - plot.getBoundingClientRect().left;
      let best = 0; pts.forEach((p, i) => { if (Math.abs(x(p.k) - px) < Math.abs(x(pts[best].k) - px)) best = i; });
      show(best);
    };
    plot.onpointerdown = plot.onpointermove = near;
    plot.onpointerleave = e => { if (e.pointerType === "mouse") show(null); };
    plot.onblur = () => show(null);
    plot.onkeydown = e => {
      const to = { ArrowLeft: (at ?? pts.length) - 1, ArrowRight: (at ?? -1) + 1, Home: 0, End: pts.length - 1 }[e.key];
      if (e.key === "Escape") show(null);
      if (to == null) return;
      e.preventDefault();
      show(Math.max(0, Math.min(pts.length - 1, to)));
    };
    show(null);

    // The table has a row for each day of a short range, and for each month of a long one
    const groups = {};
    for (const p of pts) (groups[dots ? p.k : p.k.slice(0, 7)] ??= []).push(p.v);
    fig.querySelector("table").innerHTML = `<thead><tr><th scope="col">${dots ? "Day" : "Month"}</th><th scope="col">${dots ? c.name : "Average"}</th>${dots ? "" : `<th scope="col">Days</th>`}</tr></thead><tbody>${Object.keys(groups).sort().reverse().map(k => `<tr><th scope="row">${dots ? longDate(k) : asDate(`${k}-01`).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</th><td>${c.fmt(mean(groups[k]))}</td>${dots ? "" : `<td>${groups[k].length}</td>`}</tr>`).join("")}</tbody>`;
  }
  $("ranges").addEventListener("click", e => { const r = e.target.closest("button")?.dataset.range; if (r) { range = r; history.replaceState(null, "", `#${r}${/,\d{4}-\d\d$/.exec(location.hash)?.[0] || ""}`); render(); } });
  window.addEventListener("hashchange", () => { const r = asked(); if (RANGES[r] != null) { range = r; render(); } });
  let wait;
  window.addEventListener("resize", () => { clearTimeout(wait); wait = setTimeout(render, 150); });

  // ==================== MARKED DAYS ====================
  function drawMarks(coach) {
    $("mark-list").innerHTML = FitMarks.list(coach).reverse().map(e => `<li><span><strong>${esc(e.name)}</strong><small>${FitMarks.long(e.day)}</small></span><button type="button" class="link" data-day="${e.day}" data-name="${esc(e.name)}" aria-label="Remove ${esc(e.name)}, ${FitMarks.long(e.day)}">Remove</button></li>`).join("");
  }
  // edit gets the marked days and returns the new ones, or what's wrong as text
  function changeMarks(edit, done) {
    const say = t => { $("mark-note").textContent = t; };
    let coach;
    try { coach = JSON.parse(localStorage.getItem(BODY)) || { app: "coach" }; } catch { say("Your saved body data can't be read, so nothing was changed."); return false; }
    const next = edit(FitMarks.list(coach));
    if (typeof next === "string") { say(next); return false; }
    if (next.length) coach.events = next; else delete coach.events;
    try { localStorage.setItem(BODY, JSON.stringify(coach)); } catch { say("This browser is out of storage space, so nothing was saved."); return false; }
    FitSync.changed();
    render();
    window.dispatchEvent(new Event("marked")); // Bedtime and sunrise draws itself
    say(done);
    return true;
  }
  $("mark-add").addEventListener("submit", e => {
    e.preventDefault();
    const day = $("mark-day").value, name = $("mark-name").value.replace(/\s+/g, " ").trim();
    const ok = changeMarks(list => !FitMarks.real(day) ? "Pick the day first. Nothing was saved." : !name ? "Say what happened. Nothing was saved."
      : name.length > FitMarks.LONG ? `Keep it to ${FitMarks.LONG} characters. Nothing was saved.`
      : list.some(x => x.day === day && x.name === name) ? "That's already marked."
      : list.length >= FitMarks.MOST ? `Up to ${FitMarks.MOST} days can be marked. Remove one first.` : [...list, { day, name }], "Added.");
    if (ok) $("mark-day").value = $("mark-name").value = "";
  });
  $("mark-list").addEventListener("click", e => {
    const { day, name } = e.target.dataset || {};
    if (day) changeMarks(list => list.filter(x => !(x.day === day && x.name === name)), "Removed.");
  });

  // ==================== PAGE ====================
  function render() {
    const food = read(FOOD) || {}, coach = read(BODY) || {}, list = read("workout-sessions"), sessions = Array.isArray(list) ? list : [];
    const today = dayKey(new Date()), metric = food.profile?.unitSystem === "metric", allWeights = weights(food, coach), steps = {};
    for (const [k, a] of Object.entries(coach.activity || {})) if (a?.steps > 0) steps[k] = a.steps;
    const trained = {};
    for (const x of sessions) { const k = dayKey(new Date(x.date)); trained[k] = (trained[k] || 0) + (x.exercises || []).reduce((n, e) => n + (e.sets || []).filter(y => y.done).length, 0); }
    drawCardio(coach.activity || {}, metric, today, coach.places);
    drawCheck({ food, coach, sessions, trained, allWeights, metric, today });
    drawFatLoss({ food, coach, sessions, allWeights, metric, today });
    const cell = v => v ? `<td>${v}</td>` : `<td class="none">—</td>`;
    $("week").innerHTML = [0, 1, 2, 3, 4, 5, 6].map(i => {
      const k = H.shift(today, -i), e = eaten(food, k);
      return `<tr><th scope="row">${i ? asDate(k).toLocaleDateString(undefined, { weekday: "short" }) : "Today"}</th>${cell(e.cal && whole(e.cal))}${cell(e.pro && `${whole(e.pro)} g`)}${cell(steps[k] && whole(steps[k]))}${cell(k in trained ? `${trained[k]} set${trained[k] === 1 ? "" : "s"}` : lifted(coach.activity?.[k]) && "Lifted")}</tr>`;
    }).join("");
    drawMarks(coach);
    drawCharts({ coach, acts: coach.activity || {}, allWeights, metric, today });
    $("nothing").hidden = !$("check-section").hidden || !$("charts-section").hidden;
  }

  window.addEventListener("storage", e => { if (!e.key || SHOWN.includes(e.key)) render(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });
  window.addEventListener("pageshow", render);
  let state;
  render();
  FitSync.onStatus(s => { if (s.state !== state) { state = s.state; render(); } });
})();
