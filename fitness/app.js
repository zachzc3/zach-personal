// Today: food against target, the newest body numbers and steps by hour, read from what the other pages save.
(() => {
  "use strict";
  const H = window.MacroCoach, $ = id => document.getElementById(id);
  const FOOD = "macroscale_v1", BODY = "coach_v1", WORKOUTS = "/SETLOG/Workout_Tracker.html", SHOWN = [FOOD, BODY, "active-session", "profile", "workout-sessions", "workout-templates"];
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
      const tip = esc(`${p.label}: ${Math.round(p.share * 100)}% of target`);
      return [at, 720 - at - w].map((x, side) => `<a href="#macro-${i}" tabindex="-1" aria-label="${tip}"><title>${tip}</title><clipPath id="c${i}${side}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7"/></clipPath>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="var(--bg)" stroke="var(--${p.color})" stroke-width="2.5"/>
        <rect class="fill" x="${x}" y="${y + h - fill}" width="${w}" height="${fill}" fill="var(--${p.color})" clip-path="url(#c${i}${side})"/></a>`).join("");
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

  const span = m => `${Math.floor(Math.round(m) / 60)}h ${Math.round(m) % 60}m`;

  // ==================== NOTHING NEW FROM THE PHONE ====================
  // Yesterday's steps come with the next run of the Shortcut, so it only speaks up once two full days are missing.
  // It waits for a sync first, because an old copy on this device would look the same.
  const HIDE = "fitness_stale_hidden";
  let synced = false;
  function drawStale(acts, today) {
    const sent = Object.keys(acts).filter(k => k < today && acts[k]?.steps > 0).sort(), last = sent.at(-1);
    const show = synced && last && sent.some(k => acts[k].phone || acts[k].quarters) && last < H.shift(today, -2) && localStorage.getItem(HIDE) !== last;
    $("stale").hidden = !show;
    if (!show) return;
    $("stale-text").innerHTML = `<strong>No new steps since ${esc(short(last))}.</strong> Open Garmin Connect and let it sync, then run Send to Fitness.`;
    $("stale-hide").onclick = () => { try { localStorage.setItem(HIDE, last); } catch {} $("stale").hidden = true; };
  }

  function render() {
    const food = read(FOOD) || {}, coach = read(BODY) || {}, active = read("active-session");
    const today = dayKey(new Date()), metric = food.profile?.unitSystem === "metric";
    const goal = { ...window.FitTargets, ...food.targets }, ate = eaten(food, today), logged = food.diary?.[today]?.length;

    // The name comes from the Workouts settings. Without one, the date is the heading.
    const name = String(read("profile")?.name || "").trim(), date = new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
    $("day").textContent = name ? `Hi, ${name}` : date;
    $("date").textContent = name ? date : "";
    $("date").hidden = !name;
    const left = Math.round(goal.cal - ate.cal);
    $("headline").textContent = !logged
      ? `${food.targets ? "Today's targets" : "Default targets"} · ${whole(goal.cal)} calories and ${whole(goal.pro)} g protein`
      : `${whole(Math.abs(left))} calories ${left < 0 ? "over target" : "left"} · ${Math.round(goal.pro - ate.pro) > 0 ? whole(goal.pro - ate.pro) + " g protein left" : "Protein target reached ✓"}`;
    const parts = PLATES.map(([k, label, color]) => ({ label, color, share: goal?.[k] > 0 ? ate[k] / goal[k] : 0 }));
    drawBar(parts);
    $("food").innerHTML = PLATES.map(([k, label, color, unit], i) => {
      const remaining = Math.round(goal[k] - ate[k]);
      return `<div id="macro-${i}" style="--c: var(--${color})"><dt>${label}</dt>
        <dd>${whole(ate[k])}${unit}<small>of ${whole(goal[k])}${unit}</small>
        <small>${remaining ? whole(Math.abs(remaining)) + unit + (remaining > 0 ? " left" : " over") : "Target met ✓"}</small></dd></div>`;
    }).join("");
    // A planned workout that isn't done yet starts from here in one tap
    const plan = FitPlan.week(read("workout-templates"), read("workout-sessions")), due = !active && plan?.today.tpl && !plan.today.done ? plan.today.tpl : null;
    $("plan").hidden = !plan;
    $("plan").textContent = plan ? FitPlan.say(plan) : "";
    $("workout-btn").textContent = active ? "Continue workout" : due ? `Start ${due.name}` : "Start a workout";
    $("workout-btn").href = WORKOUTS + (due ? `#start=${encodeURIComponent(due.id)}` : "");

    const stats = [], choiceList = [];
    const hidden = new Set(read("fitness-hidden-metrics") || []);
    function stat(label, value, note, extra) {
      const key = label.split(",")[0];
      const id = key.startsWith("Asleep") ? "bedtime" : key;
      choiceList.push([id, key]);
      if (hidden.has(id)) return;
      const [field, chart] = ({
        Weight: ["weight", "weight"], Waist: ["waist"], "Blood pressure": ["sys"],
        Sleep: ["score", "sleep"], "Sleep score": ["score", "score"],
        "Steps a day": [null, "steps"], "Body fat": [null, "fat"],
        "Resting heart rate": [null, "rhr"]
      })[key] || [];
      const link = field ? "#" + field : key === "Steps" ? "../coach/" : key.startsWith("Asleep") ? "trends.html#goal" : "trends.html" + (chart ? "#f-" + chart : "");
      const historyLink = field && value !== "—" ? `<a class="history" href="${chart ? "trends.html#f-" + chart : "../coach/"}">History</a>` : "";
      stats.push(`<div><dt><a href="${link}">${label}</a></dt><dd>${value}<small>${esc(note)}</small>${extra ? `<small>${esc(extra)}</small>` : ""}${historyLink}</dd></div>`);
    }
    const move = (r, fmt) => { if (r.before == null) return `As of ${short(r.last)}`; const d = r.now - r.before; return `${fmt(Math.abs(d)) === fmt(0) ? "Same as" : `${d > 0 ? "Up" : "Down"} ${fmt(Math.abs(d))} from`} 4 weeks earlier. ${short(r.last)}`; };
    const allWeights = weights(food, coach), w = weekly(allWeights, today), kg = n => one(metric ? n : n * H.LB), unit = metric ? "kg" : "lb";
    // The time belongs to one weight, so it's left out if that day's weight was changed afterwards
    const seen = w && coach.body?.[w.last]?.weighed, [seenAt, seenNote] = FitPlaces.time(coach.places, w?.last, seen?.at, seen?.off), timed = /^\d\d:\d\d$/.test(seen?.at) && Math.abs(seen.kg - allWeights[w.last]) < 0.06;
    w ? stat("Weight, 7-day average", `${kg(w.now)} ${unit}`, move(w, kg), `Last: ${kg(allWeights[w.last])} ${unit}, ${w.last === today ? "today" : short(w.last)}${timed ? ` at ${clock(+seenAt.slice(0, 2), +seenAt.slice(3))}${seenNote}` : ""}`) : stat("Weight", "—", "Add it above");
    const steps = {};
    for (const [k, a] of Object.entries(coach.activity || {})) if (a?.steps > 0) steps[k] = a.steps;
    const s = weekly(steps, H.shift(today, -1));
    s ? stat("Steps a day, 7-day average", whole(s.now), move(s, whole)) : stat("Steps", "—", "From Garmin or your Shortcut");
    drawHours(coach.activity || {});
    drawStale(coach.activity || {}, today);
    const bp = (coach.bp || []).filter(r => r.date <= today), lastBp = bp.at(-1);
    if (lastBp) {
      const wk = bp.filter(r => r.date > H.shift(lastBp.date, -7));
      const pulses = wk.map(r => r.pulse).filter(v => v > 0);
      stat("Blood pressure, 7-day average", `${whole(mean(wk.map(r => r.sys)))}/${whole(mean(wk.map(r => r.dia)))}`, `${wk.length} reading${wk.length === 1 ? "" : "s"}. ${short(lastBp.date)}`, pulses.length ? `Pulse ${whole(mean(pulses))} bpm` : "");
    } else stat("Blood pressure", "—", "Add it above");
    const waistDay = Object.keys(coach.tape || {}).filter(k => k <= today && coach.tape[k].waist > 0).sort().at(-1);
    waistDay ? stat("Waist", metric ? `${one(coach.tape[waistDay].waist)} cm` : `${one(coach.tape[waistDay].waist / H.CM_PER_IN)} in`, `Measured ${short(waistDay)}`) : stat("Waist", "—", "Add it above");
    // A night is saved with the day before it, next to that day's steps
    const days = Object.entries(coach.activity || {}).filter(([k]) => k < today), pick7 = get => Object.fromEntries(days.map(([k, a]) => [k, get(a || {})]).filter(([, v]) => v > 0));
    const nights = pick7(a => a.sleep?.asleep), scores = pick7(a => a.sleepScore), sl = weekly(nights, today), sc = weekly(scores, today);
    const night = k => k === H.shift(today, -1) ? "Last night" : `Night of ${short(k)}`, at = t => clock(+t.slice(11, 13), +t.slice(14, 16));
    if (sl) {
      const n = FitPlaces.night(coach.places, H.shift(sl.last, 1), coach.activity[sl.last].sleep), score = scores[sl.last];
      stat("Sleep, 7-day average", span(sl.now), `${night(sl.last)}: ${span(n.asleep)}, ${at(n.start)} to ${at(n.end)}`,
        [n.deep + n.rem > 0 && `Deep ${span(n.deep)}, REM ${span(n.rem)}`, score && `Score ${score}`].filter(Boolean).join(". "));
    } else if (!sc) stat("Sleep", "—", "From your Shortcut");
    if (sc && (!sl || sc.last !== sl.last)) stat("Sleep score, 7-day average", whole(sc.now), `${night(sc.last)}: ${scores[sc.last]}`);
    const by = FitSleep.goal(coach);
    if (by != null) {
      const all = FitSleep.nights(coach), wk = FitSleep.kept(all, by, today, 7), last = all[today], late = last ? last.from - by : 0, tm = m => clock(Math.floor(((m + 1440) % 1440) / 60), (m + 1440) % 60);
      stat(`Asleep by ${tm(by)}`, wk.of ? `${wk.met} of ${wk.of}` : "—", wk.of ? "Nights recorded in the last 7 days" : "No sleep recorded in the last 7 days",
        last && `Last night: ${tm(last.from)}, ${late > 0 ? `${late < 60 ? `${late}m` : span(late)} late` : "made it"}`);
    }
    $("goal-link").textContent = by != null ? "Change your bedtime goal" : "Set a bedtime goal";
    const heart = weekly(pick7(a => a.rhr), today), burn = weekly(pick7(a => a.kcal), today);
    if (heart) stat("Resting heart rate, 7-day average", whole(heart.now), move(heart, whole));
    if (burn) stat("Calories burned a day, 7-day average", whole(burn.now), `Garmin estimate. ${short(burn.last)}`);
    const fat = weekly(Object.fromEntries(Object.entries(coach.body || {}).filter(([, b]) => b?.fat > 0).map(([k, b]) => [k, b.fat])), today);
    if (fat) stat("Body fat, 7-day average", `${one(fat.now)}%`, `Scale estimate. ${short(fat.last)}`);
    $("stats").innerHTML = stats.join("");
    const optionKeys = choiceList.map(([id, key]) => `${id}:${key}`).join("|");
    if ($("choices").dataset.options !== optionKeys) {
      $("choices").innerHTML = choiceList.map(([id, key]) => `<label><input type="checkbox" value="${esc(id)}"> ${esc(key)}</label>`).join("");
      $("choices").dataset.options = optionKeys;
    }
    for (const input of $("choices").querySelectorAll("input")) input.checked = !hidden.has(input.value);
    $("weight-label").textContent = `Weight (${metric ? "kg" : "lb"})`;
    $("waist-label").textContent = `Waist (${metric ? "cm" : "in"})`;

    const severe = lastBp && lastBp.date > H.shift(today, -7) && (lastBp.sys > 180 || lastBp.dia > 120);
    $("alert").hidden = !severe;
    $("alert").textContent = severe ? `Your last reading was ${lastBp.sys}/${lastBp.dia}, which is above 180/120. Wait at least one minute and measure again. If it's still that high, call your doctor. Call 911 if you also have chest pain, shortness of breath, back pain, numbness, weakness, a change in vision or trouble speaking.` : "";
  }

  $("choices").addEventListener("change", e => {
    const hidden = new Set(read("fitness-hidden-metrics") || []);
    const { value, checked } = e.target;
    if (checked) hidden.delete(value);
    else hidden.add(value);
    localStorage.setItem("fitness-hidden-metrics", JSON.stringify([...hidden]));
    render();
  });

  $("add").addEventListener("submit", e => {
    e.preventDefault();
    const today = dayKey(new Date()), food = read(FOOD) || {}, metric = food.profile?.unitSystem === "metric";
    const say = t => { $("add-note").textContent = t; };
    if (["sys", "dia", "pulse", "waist"].some(id => $(id).value.trim())) $("add-more").open = true;
    const q = new URLSearchParams();
    for (const id of ["weight", "waist", "sys", "dia", "pulse"]) {
      const v = $(id).value.trim();
      if (!v) continue;
      if (/^0+(?:\.0+)?(?:\s*[a-z/]+)?$/i.test(v)) return say(`Check ${id === "sys" ? "BP top" : id === "dia" ? "BP bottom" : id}: enter a number above 0. Nothing was saved.`);
      q.set(id, v + (/^[\d.,]+$/.test(v) && metric ? { weight: "kg", waist: "cm" }[id] || "" : ""));
    }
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

  // A card for a number that's tucked away opens its part of the form first, so the link has somewhere to go
  const reveal = id => { if (["sys", "dia", "pulse", "waist"].includes(id)) $("add-more").open = true; };
  // A number that can't be saved must be in sight, or Save would seem to do nothing
  $("add").addEventListener("invalid", e => reveal(e.target.id), true);
  $("stats").addEventListener("click", e => reveal(e.target.closest?.("a")?.hash?.slice(1)));
  reveal(location.hash.slice(1));

  window.addEventListener("storage", e => { if (!e.key || SHOWN.includes(e.key)) render(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });
  window.addEventListener("pageshow", render);
  let state;
  render();
  FitSync.onStatus(s => { if (s.state === "ok") synced = true; else if (s.state === "signedout" || s.state === "off") synced = false;
    if (s.state !== state) { state = s.state; render(); } });
})();
