// Today: one screen of food, body and workouts, read from what the other three pages save.
(() => {
  "use strict";
  const H = window.MacroCoach, $ = id => document.getElementById(id);
  const FOOD = "macroscale_v1", BODY = "coach_v1", SHOWN = [FOOD, BODY, "workout-sessions", "active-session", "profile"];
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
  // Average of the 7 days up to the newest reading, and the same thing 28 days earlier
  function weekly(byDay, end) {
    const last = Object.keys(byDay).filter(k => k <= end).sort().at(-1);
    if (!last) return null;
    const avg = to => { const v = Object.keys(byDay).filter(k => k <= to && k > H.shift(to, -7)).map(k => byDay[k]); return v.length ? mean(v) : null; };
    return { last, now: avg(last), before: avg(H.shift(last, -28)) };
  }

  const PLATES = [["cal", "Calories", "red", ""], ["pro", "Protein", "blue", " g"], ["carb", "Carbs", "yellow", " g"], ["fat", "Fat", "green", " g"]];

  // Each pair of plates fills from the bottom as the day's target is reached
  function drawBar(parts) {
    const size = [196, 172, 146, 118], w = 34, gap = 6;
    const plates = parts.map((p, i) => {
      const h = size[i], y = 110 - h / 2, fill = h * Math.min(1, p.share), at = 250 - i * (w + gap) - w;
      return [at, 720 - at - w].map((x, side) => `<clipPath id="c${i}${side}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7"/></clipPath>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="var(--bg)" stroke="var(--${p.color})" stroke-width="2.5"/>
        <rect x="${x}" y="${y + h - fill}" width="${w}" height="${fill}" fill="var(--${p.color})" clip-path="url(#c${i}${side})"/>`).join("");
    }).join("");
    $("bar").innerHTML = `<title id="bar-label">${parts.map(p => `${p.label} ${Math.round(p.share * 100)}% of target`).join(", ")}</title>
      <rect x="12" y="102" width="696" height="16" rx="6" fill="var(--steel)"/><rect x="256" y="104" width="208" height="12" fill="var(--steel)"/>
      <rect x="250" y="88" width="12" height="44" rx="3" fill="var(--ink)"/><rect x="458" y="88" width="12" height="44" rx="3" fill="var(--ink)"/>${plates}`;
  }

  // ==================== STEPS THROUGH THE DAY ====================
  const clock = (h, m) => new Date(2000, 0, 1, h, m ?? 0).toLocaleTimeString(undefined, m != null ? { hour: "numeric", minute: "2-digit" } : { hour: "numeric" });
  let shownDay = null, hours = [], picked = null; // no day chosen means the newest one

  function drawHours(activity) {
    const days = Object.keys(activity).filter(k => activity[k]?.quarters?.length === 96).sort();
    $("hours-section").hidden = !days.length;
    if (!days.length) return;
    if (!days.includes(shownDay)) shownDay = null;
    const day = shownDay || days.at(-1), at = days.indexOf(day);
    hours = Array.from({ length: 24 }, (_, h) => activity[day].quarters.slice(h * 4, h * 4 + 4).reduce((a, b) => a + (Number(b) || 0), 0));
    const top = Math.max(...hours, 1), size = 10 ** Math.floor(Math.log10(top)), max = [1, 2, 5, 10].map(n => n * size).find(n => n >= top);
    $("hours-day").textContent = asDate(day).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
    $("hours-prev").disabled = at === 0;
    $("hours-next").disabled = at === days.length - 1;
    $("hours-prev").onclick = () => { shownDay = days[at - 1]; picked = null; drawHours(activity); };
    $("hours-next").onclick = () => { shownDay = at + 1 === days.length - 1 ? null : days[at + 1]; picked = null; drawHours(activity); };
    $("hours").innerHTML = `<span class="grid" style="bottom:100%">${whole(max)}</span><span class="grid" style="bottom:50%">${whole(max / 2)}</span>` +
      hours.map(n => `<i style="height:${n / max * 100}%"></i>`).join("");
    $("hours-table").innerHTML = hours.map((n, h) => n ? `<tr><th scope="row">${clock(h)} to ${clock((h + 1) % 24)}</th><td>${whole(n)}</td></tr>` : "").join("");
    pick(picked);
  }
  function pick(h) {
    picked = h;
    const busiest = hours.indexOf(Math.max(...hours)), i = h ?? busiest;
    [...$("hours").querySelectorAll("i")].forEach((bar, n) => bar.classList.toggle("on", n === h));
    $("hours-note").textContent = `${h == null ? `${whole(hours.reduce((a, b) => a + b, 0))} steps. Busiest hour: ` : ""}${clock(i)} to ${clock((i + 1) % 24)}, ${whole(hours[i])} steps`;
  }
  for (const type of ["pointerdown", "pointermove"]) $("hours").addEventListener(type, e => {
    const box = $("hours").getBoundingClientRect();
    pick(Math.min(23, Math.max(0, Math.floor((e.clientX - box.left) / box.width * 24))));
  });
  $("hours").addEventListener("pointerleave", e => { if (e.pointerType === "mouse") pick(null); });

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

  function drawCardio(acts, metric, today) {
    const all = Object.keys(acts).filter(k => k <= today).sort().reverse().flatMap(day => cardioOf(acts[day]).map(c => ({ ...c, day, at: c.at || "" })).reverse())
      .map((c, i) => ({ ...c, i })), week = [0, 1, 2, 3, 4, 5, 6].map(i => H.shift(today, -i));
    const total = week.reduce((n, k) => n + counted(acts[k]), 0), walks = all.filter(c => c.kind === "Walk" && week.includes(c.day));
    $("cardio-sum").innerHTML = !all.length ? "Nothing yet. Add a session below." : `<strong>${mins(total)}</strong> in the last 7 days${walks.length ? `, plus ${walks.length} walk${walks.length === 1 ? "" : "s"} (${mins(walks.reduce((n, c) => n + c.min, 0))}) that your steps already cover` : ""}. The <a href="https://www.cdc.gov/physical-activity-basics/guidelines/adults.html">CDC suggests</a> 150 minutes of moderate or 75 of hard activity a week.`;
    $("cardio-list").innerHTML = all.slice(0, shownCardio).map(c => {
      const name = c.unsure ? "HIIT or lifting" : c.kind, when = `${short(c.day)}${c.day.slice(0, 4) === today.slice(0, 4) ? "" : `, ${c.day.slice(0, 4)}`}${/^\d\d:\d\d$/.test(c.at) ? ` at ${clock(...c.at.split(":").map(Number))}` : ""}`;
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

  function drawCheck({ food, coach, trained, allWeights, metric, today }) {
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
    ].map(([label, get, fmt, word]) => { const a = range(now, get), b = range(then, get); return { label, a, b, fmt, word, now: a.length ? mean(a) : null, then: b.length ? mean(b) : null }; });
    const cell = (v, n, r) => v == null ? `<td class="none">—</td>` : `<td>${r.fmt(v)}${n < 7 ? `<small>${n} ${r.word}${n === 1 ? "" : "s"}</small>` : ""}</td>`;
    const change = (d, fmt) => fmt(Math.abs(d)) === fmt(0) ? "Same" : `${d > 0 ? "+" : "−"}${fmt(Math.abs(d))}`;
    const did = list => list.filter(k => trained[k] > 0 || lifted(acts[k])), anyLifts = Object.keys(trained).length || Object.values(acts).some(lifted), w = [did(now).length, did(then).length], sets = [now, then].map(l => l.reduce((n, k) => n + (trained[k] || 0), 0));
    const gap = m => Math.round(m) < 60 ? `${Math.round(m)}m` : span(m);
    $("check").innerHTML = rows.filter(r => r.a.length || r.b.length).map(r => `<tr><th scope="row">${r.label}</th>${cell(r.now, r.a.length, r)}${cell(r.then, r.b.length, r)}${r.a.length > 2 && r.b.length > 2 ? `<td>${change(r.now - r.then, r.fmt === span ? gap : r.fmt)}</td>` : `<td class="none">—</td>`}</tr>`).join("") +
      (anyLifts ? `<tr><th scope="row">Lifting days</th>${w.map((n, i) => `<td>${n}${sets[i] ? `<small>${sets[i]} set${sets[i] === 1 ? "" : "s"}</small>` : ""}</td>`).join("")}<td>${change(w[0] - w[1], whole)}</td></tr>` : "");
    const moved = [now, then].map(l => l.reduce((n, k) => n + counted(acts[k]), 0));
    if (Object.values(acts).some(a => cardioOf(a).length)) $("check").innerHTML += `<tr><th scope="row">Cardio total</th>${moved.map(m => `<td>${mins(m)}</td>`).join("")}<td>${change(moved[0] - moved[1], mins)}</td></tr>`;
    $("check-week").textContent = `${short(now[0])} to ${short(end)}`;
    $("check-prev").disabled = weeksBack >= lastWeek;
    $("check-next").disabled = !weeksBack;
    $("check-prev").onclick = () => { weeksBack++; render(); };
    $("check-next").onclick = () => { weeksBack--; render(); };

    // One thing to work on, only for the newest week, and only from numbers that are there
    const [, sl, st, ca, pr] = rows, goal = food.targets?.pro;
    const nudge = sl.a.length > 2 && sl.now < SLEEP_MIN ? `sleep. You averaged ${span(sl.now)} over ${sl.a.length} nights, and the <a href="https://www.cdc.gov/sleep/about/index.html">CDC suggests</a> at least 7 hours for adults.`
      : ca.a.length < 4 ? `logging food. ${ca.a.length ? `${ca.a.length} of 7 days were` : "No days were"} fully logged, so the food averages don't say much yet.`
      : goal > 0 && pr.now < goal * 0.9 ? `protein. You averaged ${grams(pr.now)} against your ${grams(goal)} target.`
      : anyLifts && !w[0] && !moved[0] ? "a workout. None were logged this week."
      : st.a.length > 2 && st.b.length > 2 && st.now < st.then * 0.85 ? `steps. You averaged ${whole(st.now)} a day, down from ${whole(st.then)}.` : "";
    $("check-focus").innerHTML = weeksBack ? "" : nudge ? `<strong>One thing to work on:</strong> ${nudge}` : "Nothing stands out this week. Keep doing what you're doing.";
  }

  function render() {
    const food = read(FOOD) || {}, coach = read(BODY) || {}, sessions = read("workout-sessions") || [], active = read("active-session");
    const today = dayKey(new Date()), metric = food.profile?.unitSystem === "metric";
    const goal = food.targets, ate = eaten(food, today), logged = food.diary?.[today]?.length;

    // The name comes from the Workouts settings. Without one, the date is the heading.
    const name = String(read("profile")?.name || "").trim(), date = new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
    $("day").textContent = name ? `Hi, ${name}` : date;
    $("date").textContent = name ? date : "";
    $("date").hidden = !name;
    const left = goal ? goal.cal - ate.cal : 0;
    $("headline").textContent = !goal ? (FitSync.status.state === "signedout" ? "Sign in at the top to bring in your numbers, or start by logging some food." : "Log some food to start your day.")
      : !logged ? `Nothing logged yet today. Your target is ${whole(goal.cal)} calories and ${whole(goal.pro)} g of protein.`
      : `${left >= 0 ? `${whole(left)} calories left` : `${whole(-left)} calories over target`}${goal.pro > ate.pro ? `, with ${whole(goal.pro - ate.pro)} g of protein to go.` : ". Protein target reached."}`;
    const parts = PLATES.map(([k, label, color]) => ({ label, color, share: goal?.[k] > 0 ? ate[k] / goal[k] : 0 }));
    drawBar(parts);
    $("food").innerHTML = PLATES.map(([k, label, color, unit]) => `<div><dt style="--c: var(--${color})">${label}</dt><dd>${whole(ate[k])}${unit}<small>${goal ? `of ${whole(goal[k])}${unit}` : "No target yet"}</small></dd></div>`).join("");
    $("workout-btn").textContent = active ? "Continue workout" : "Start a workout";

    const stats = [], stat = (label, value, note, extra) => stats.push(`<div><dt>${label}</dt><dd>${value}<small>${esc(note)}</small>${extra ? `<small>${esc(extra)}</small>` : ""}</dd></div>`);
    const move = (r, fmt) => { if (r.before == null) return `As of ${short(r.last)}`; const d = r.now - r.before; return `${fmt(Math.abs(d)) === fmt(0) ? "Same as" : `${d > 0 ? "Up" : "Down"} ${fmt(Math.abs(d))} from`} 4 weeks earlier. ${short(r.last)}`; };
    const allWeights = weights(food, coach), w = weekly(allWeights, today), kg = n => one(metric ? n : n * H.LB), unit = metric ? "kg" : "lb";
    // The time belongs to one weight, so it's left out if that day's weight was changed afterwards
    const seen = w && coach.body?.[w.last]?.weighed, timed = /^\d\d:\d\d$/.test(seen?.at) && Math.abs(seen.kg - allWeights[w.last]) < 0.06;
    w ? stat("Weight, 7-day average", `${kg(w.now)} ${unit}`, move(w, kg), `Last: ${kg(allWeights[w.last])} ${unit}, ${w.last === today ? "today" : short(w.last)}${timed ? ` at ${clock(+seen.at.slice(0, 2), +seen.at.slice(3))}` : ""}`) : stat("Weight", "—", "Add it below");
    const steps = {};
    for (const [k, a] of Object.entries(coach.activity || {})) if (a?.steps > 0) steps[k] = a.steps;
    const s = weekly(steps, H.shift(today, -1));
    s ? stat("Steps a day, 7-day average", whole(s.now), move(s, whole)) : stat("Steps", "—", "From Garmin or your Shortcut");
    drawHours(coach.activity || {});
    const bp = (coach.bp || []).filter(r => r.date <= today), lastBp = bp.at(-1);
    if (lastBp) {
      const wk = bp.filter(r => r.date > H.shift(lastBp.date, -7));
      stat("Blood pressure, 7-day average", `${whole(mean(wk.map(r => r.sys)))}/${whole(mean(wk.map(r => r.dia)))}`, `${wk.length} reading${wk.length === 1 ? "" : "s"}. ${short(lastBp.date)}`);
    } else stat("Blood pressure", "—", "Add it below");
    const waistDay = Object.keys(coach.tape || {}).filter(k => k <= today && coach.tape[k].waist > 0).sort().at(-1);
    waistDay ? stat("Waist", metric ? `${one(coach.tape[waistDay].waist)} cm` : `${one(coach.tape[waistDay].waist / H.CM_PER_IN)} in`, `Measured ${short(waistDay)}`) : stat("Waist", "—", "Add it below");
    // A night is saved with the day before it, next to that day's steps
    const days = Object.entries(coach.activity || {}).filter(([k]) => k < today), pick7 = get => Object.fromEntries(days.map(([k, a]) => [k, get(a || {})]).filter(([, v]) => v > 0));
    const nights = pick7(a => a.sleep?.asleep), scores = pick7(a => a.sleepScore), sl = weekly(nights, today), sc = weekly(scores, today);
    const night = k => k === H.shift(today, -1) ? "Last night" : `Night of ${short(k)}`, at = t => clock(+t.slice(11, 13), +t.slice(14, 16));
    if (sl) {
      const n = coach.activity[sl.last].sleep, score = scores[sl.last];
      stat("Sleep, 7-day average", span(sl.now), `${night(sl.last)}: ${span(n.asleep)}, ${at(n.start)} to ${at(n.end)}`,
        [n.deep + n.rem > 0 && `Deep ${span(n.deep)}, REM ${span(n.rem)}`, score && `Score ${score}`].filter(Boolean).join(". "));
    } else if (!sc) stat("Sleep", "—", "From your Shortcut");
    if (sc && (!sl || sc.last !== sl.last)) stat("Sleep score, 7-day average", whole(sc.now), `${night(sc.last)}: ${scores[sc.last]}`);
    const heart = weekly(pick7(a => a.rhr), today), burn = weekly(pick7(a => a.kcal), today);
    if (heart) stat("Resting heart rate, 7-day average", whole(heart.now), move(heart, whole));
    if (burn) stat("Calories burned a day, 7-day average", whole(burn.now), `Garmin estimate. ${short(burn.last)}`);
    const fat = weekly(Object.fromEntries(Object.entries(coach.body || {}).filter(([, b]) => b?.fat > 0).map(([k, b]) => [k, b.fat])), today);
    if (fat) stat("Body fat, 7-day average", `${one(fat.now)}%`, `Scale estimate. ${short(fat.last)}`);
    $("stats").innerHTML = stats.join("");
    $("weight-label").textContent = `Weight (${metric ? "kg" : "lb"})`;
    $("waist-label").textContent = `Waist (${metric ? "cm" : "in"})`;

    const severe = lastBp && lastBp.date > H.shift(today, -7) && (lastBp.sys > 180 || lastBp.dia > 120);
    $("alert").hidden = !severe;
    $("alert").textContent = severe ? `Your last reading was ${lastBp.sys}/${lastBp.dia}, which is above 180/120. Wait at least one minute and measure again. If it's still that high, call your doctor. Call 911 if you also have chest pain, shortness of breath, back pain, numbness, weakness, a change in vision or trouble speaking.` : "";

    const trained = {};
    for (const x of sessions) { const k = dayKey(new Date(x.date)); trained[k] = (trained[k] || 0) + (x.exercises || []).reduce((n, e) => n + (e.sets || []).filter(y => y.done).length, 0); }
    drawCardio(coach.activity || {}, metric, today);
    drawCheck({ food, coach, trained, allWeights, metric, today });
    const cell = v => v ? `<td>${v}</td>` : `<td class="none">—</td>`;
    $("week").innerHTML = [0, 1, 2, 3, 4, 5, 6].map(i => {
      const k = H.shift(today, -i), e = eaten(food, k);
      return `<tr><th scope="row">${i ? asDate(k).toLocaleDateString(undefined, { weekday: "short" }) : "Today"}</th>${cell(e.cal && whole(e.cal))}${cell(e.pro && `${whole(e.pro)} g`)}${cell(steps[k] && whole(steps[k]))}${cell(k in trained ? `${trained[k]} set${trained[k] === 1 ? "" : "s"}` : lifted(coach.activity?.[k]) && "Lifted")}</tr>`;
    }).join("");
  }

  $("add").addEventListener("submit", e => {
    e.preventDefault();
    const today = dayKey(new Date()), food = read(FOOD) || {}, metric = food.profile?.unitSystem === "metric";
    const say = t => { $("add-note").textContent = t; };
    const q = new URLSearchParams();
    for (const id of ["weight", "waist", "sys", "dia", "pulse"]) { const v = $(id).value.trim(); if (v) q.set(id, v + (/^[\d.,]+$/.test(v) && metric ? { weight: "kg", waist: "cm" }[id] || "" : "")); }
    const typedScore = $("score").value.trim(), score = /^\d{1,3}$/.test(typedScore) ? Number(typedScore) : NaN;
    if (typedScore && !(score >= 1 && score <= 100)) return say("Sleep score wasn't saved: it should be 1 to 100. Nothing was saved.");
    if (![...q].length && !typedScore) return say("Fill in at least one number.");
    let coach;
    try { coach = JSON.parse(localStorage.getItem(BODY)) || { app: "coach" }; } catch { return say("Your saved body data can't be read, so nothing was changed."); }
    const w = weekly(weights(food, coach), today), { got, problems } = H.parseLink("#add?" + q, today, w?.now);
    const typed = food.weights?.[today];
    if (got.body[today] && typed > 0 && typed !== food.coachWeights?.[today]) problems.push("Today's weight was typed on the Food page, so change it there."), delete got.body[today];
    if (!problems.length && !H.countOf(got) && [...q].length) problems.push("Pulse is saved with a blood pressure reading. Add both numbers.");
    if (problems.length) return say(problems.map(p => p.replace("was left out because", "wasn't saved:").replace("Check that the Shortcut sends pounds.", "Check the number.")).join(" ") + " Nothing was saved.");
    if (got.body[today]) coach.body = { ...coach.body, [today]: { ...coach.body?.[today], kg: got.body[today].kg } };
    if (got.tape[today]) coach.tape = { ...coach.tape, [today]: { ...coach.tape?.[today], ...got.tape[today] } };
    if (got.bp.length) { const n = new Date(); coach.bp = H.mergeBp(coach.bp || [], got.bp.map(r => ({ ...r, minutes: n.getHours() * 60 + n.getMinutes() }))); }
    if (typedScore) { const y = H.shift(today, -1); coach.activity = { ...coach.activity, [y]: { steps: null, kcal: null, active: null, rhr: null, ...coach.activity?.[y], sleepScore: score } }; }
    try { localStorage.setItem(BODY, JSON.stringify(coach)); } catch { return say("This browser is out of storage space, so nothing was saved."); }
    e.target.reset();
    say("Saved.");
    FitSync.changed();
    render();
  });

  window.addEventListener("storage", e => { if (!e.key || SHOWN.includes(e.key)) render(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });
  window.addEventListener("pageshow", render);
  let state;
  render();
  FitSync.onStatus(s => { if (s.state !== state) { state = s.state; render(); } });
})();
