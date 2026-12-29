(() => {
  "use strict";

  const H = window.MacroCoach;
  const KEY = "coach_v1";            // this site's data; MacroScale only reads it
  const FOOD_KEY = "macroscale_v1";  // MacroScale's data; this site only reads it
  const KG_TO_LB = H.LB;
  let state, food; // both read in Storage, below
  let range = 90;
  let part = "waist"; // which measurement the tape chart shows

  // ==================== STORAGE ====================
  const isRecord = v => v !== null && typeof v === "object" && !Array.isArray(v);
  const record = v => (isRecord(v) ? v : {});
  let unreadable = null; // the saved text, when it can't be read. Nothing is saved over it.

  // The fields this version knows, checked
  function clean(saved) {
    return {
      app: "coach",
      body: record(saved?.body),          // { "YYYY-MM-DD": { kg, fat, muscleKg, bmi } }
      activity: record(saved?.activity),  // { "YYYY-MM-DD": { steps, kcal, active, rhr } }
      tape: record(saved?.tape),          // { "YYYY-MM-DD": { waist, hips, chest, arm, thigh, neck } } in cm
      bp: Array.isArray(saved?.bp) ? saved.bp : [], // [ { date, minutes, sys, dia, pulse } ]
      stepGoal: Number(saved?.stepGoal) > 0 ? saved.stepGoal : 12000,
      ...(saved?.places ? { places: saved.places } : {}), // { home, stays } from Trends in the Fitness app
      ...(saved?.sleepGoal ? { sleepGoal: saved.sleepGoal } : {}), // "HH:MM", the bedtime goal from Trends
      sentTargets: saved?.sentTargets || null, // { at, values } picked up by MacroScale
      theme: saved?.theme || null,
      lastBackupAt: saved?.lastBackupAt || null,     // ms timestamp of the last download
      lastBackupHash: saved?.lastBackupHash || null, // what the data looked like then
      backupSnoozeUntil: saved?.backupSnoozeUntil || 0
    };
  }
  const KNOWN = new Set([...Object.keys(clean(null)), "places", "sleepGoal"]);
  // Anything a newer version added, which is kept as it is
  const newerFields = saved => Object.fromEntries(Object.entries(record(saved)).filter(([key]) => !KNOWN.has(key)));

  function load() {
    let raw = null;
    unreadable = null;
    try {
      raw = localStorage.getItem(KEY);
      if (raw === null) return clean(null);
      const saved = JSON.parse(raw);
      if (isRecord(saved)) return { ...newerFields(saved), ...clean(saved) };
    } catch { /* handled below */ }
    unreadable = raw ?? "";
    return clean(null);
  }
  function loadFood() {
    try { return JSON.parse(localStorage.getItem(FOOD_KEY)); } catch { return null; }
  }
  state = load();
  food = loadFood();
  function save() {
    if (unreadable !== null) return false;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { return false; }
    try { window.FitSync?.changed(); } catch { /* the data is saved, and syncs next time */ }
    return true;
  }
  const saveProblem = () => (unreadable !== null
    ? "Your saved health data can't be read, so nothing was changed."
    : "There isn't enough storage in this browser, so nothing was changed.");
  // Makes a change only if it can be saved. Otherwise everything stays as it was.
  function commit(edit) {
    const before = state;
    state = structuredClone(state);
    edit();
    if (save()) return true;
    state = before;
    return false;
  }

  // ==================== HELPERS ====================
  const $ = id => document.getElementById(id);
  const r0 = n => Math.round(Number(n) || 0);
  const fmtInt = n => r0(n).toLocaleString();
  const fmt1 = n => (Math.round((Number(n) || 0) * 10) / 10).toFixed(1).replace(/\.0$/, "");
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const parseDateKey = key => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d); };
  const todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  function shortDate(key) {
    const dt = parseDateKey(key);
    const sameYear = dt.getFullYear() === new Date().getFullYear();
    return dt.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
  }

  const days = n => `${n} day${n === 1 ? "" : "s"}`;

  let toastTimer;
  function showToast(text, undo) {
    const el = $("toast");
    el.textContent = text;
    if (undo) {
      const btn = document.createElement("button");
      btn.textContent = "Undo";
      btn.addEventListener("click", () => {
        const ok = commit(undo);
        render();
        if (ok) showToast("Undone"); else showToast(saveProblem(), undo); // Undo stays there to try again
      });
      el.append(btn);
    }
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), undo ? 7000 : 2600);
  }

  // ==================== SHARED WITH MACROSCALE ====================
  // A weight typed into MacroScale wins over the scale file. Ones it copied from here don't count as typed.
  function allWeights() {
    const out = {};
    for (const [key, b] of Object.entries(state.body)) out[key] = b.kg;
    const copied = food?.coachWeights || {};
    for (const [key, kg] of Object.entries(food?.weights || {})) {
      if (kg !== copied[key]) out[key] = kg;
    }
    // One that was cleared in MacroScale is treated as a bad reading
    for (const [key, kg] of Object.entries(copied)) {
      if (food.weights?.[key] == null && out[key] === kg) delete out[key];
    }
    return out;
  }
  // The target MacroScale has, or the one waiting for it to be opened
  function targets() {
    const sent = state.sentTargets;
    const waiting = sent && sent.at > (food?.coachTargetsAt || 0);
    if (!food?.targets && !waiting) return null;
    return { ...(food?.targets || {}), ...(waiting ? sent.values : {}) };
  }
  function setSentTargets(values) {
    state.sentTargets = { at: Math.max(Date.now(), (state.sentTargets?.at || 0) + 1), values };
  }
  function intake(key) {
    const entries = food?.diary?.[key];
    if (!entries?.length) return null;
    return entries.reduce((s, e) => ({ cal: s.cal + (Number(e.cal) || 0), pro: s.pro + (Number(e.pro) || 0) }), { cal: 0, pro: 0 });
  }

  // ==================== BACKUP REMINDER ====================
  const DAY_MS = 24 * 60 * 60 * 1000;
  function dataHash() {
    const text = JSON.stringify([state.body, state.activity, state.tape, state.bp]);
    let h = 5381;
    for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
    return `${text.length}-${h}`;
  }
  // Same timing as MacroScale: after 3 days of data, then weekly, and only if something changed
  function renderBackup() {
    const now = Date.now(), at = state.lastBackupAt;
    const age = at ? Math.floor((now - at) / DAY_MS) : null;
    const changed = dataHash() !== state.lastBackupHash;
    const dataDays = new Set([...Object.keys(state.body), ...Object.keys(state.activity), ...Object.keys(state.tape), ...state.bp.map(r => r.date)]).size;
    const due = dataDays > 0 && (age == null ? dataDays >= 3 : age >= 7);
    $("backup-banner").classList.toggle("hidden", !(due && changed && now >= state.backupSnoozeUntil));
    $("backup-text").textContent = age == null
      ? `You have ${days(dataDays)} of health data, ${localStorage.getItem("fit_base_v1") ? "linked to your fitness login" : "and it exists only in this browser"}.`
      : `Your last Coach backup was ${days(age)} ago, and your data has changed since.`;
    $("last-backup").textContent = at
      ? `Last backup: ${new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}${changed ? " (changes since then)" : " (up to date)"}`
      : "Last backup: never";
  }
  function download(name, text, type) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([text], { type }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  function downloadUnreadable() {
    download(`coach-unreadable-${todayKey()}.txt`, unreadable, "text/plain");
    showToast("Unreadable data downloaded");
  }
  function downloadBackup() {
    if (unreadable !== null) return downloadUnreadable(); // there is nothing else to back up
    const done = { lastBackupAt: Date.now(), lastBackupHash: dataHash(), backupSnoozeUntil: 0 };
    const noted = commit(() => Object.assign(state, done));
    download(`coach-backup-${todayKey()}.json`, JSON.stringify({ ...state, ...done }), "application/json");
    renderBackup();
    showToast(noted ? "Backup file downloaded" : "Backup file downloaded, but this browser is full, so the reminder will stay.");
  }

  // ==================== PAGE ====================
  function render() {
    $("unreadable").classList.toggle("hidden", unreadable === null);
    const weights = allWeights();
    const a = H.analyze({
      weights, intake, body: state.body, activity: state.activity, stepGoal: state.stepGoal,
      heightCm: food?.profile?.heightCm, today: todayKey()
    });
    const isImp = food?.profile?.unitSystem !== "metric";
    const unit = isImp ? "lb" : "kg";
    const conv = kg => (isImp ? kg * KG_TO_LB : kg);
    const signed = v => `${v >= 0 ? "+" : "−"}${fmt1(Math.abs(v))}`;
    const size = cm => (isImp ? cm / H.CM_PER_IN : cm);
    const sizeUnit = isImp ? "in" : "cm";
    const tapeEnd = Object.keys(state.tape).filter(k => k <= todayKey()).sort().at(-1) || null;
    const bp = H.bpSummary(state.bp, todayKey());
    const hasData = Boolean(a.weightEnd || a.activityEnd || tapeEnd || bp);

    const parts = [];
    if (a.weightEnd) parts.push(`Weight through ${shortDate(a.weightEnd)} (${days(Object.keys(weights).length)})`);
    if (a.activityEnd) parts.push(`Steps through ${shortDate(a.activityEnd)} (${days(Object.keys(state.activity).length)})`);
    if (tapeEnd) parts.push(`Measurements through ${shortDate(tapeEnd)} (${days(Object.keys(state.tape).length)})`);
    if (bp) parts.push(`Blood pressure through ${shortDate(bp.last.date)} (${state.bp.length} reading${state.bp.length === 1 ? "" : "s"})`);
    $("data-status").textContent = parts.join(". ") || "Nothing here yet. Add a file or type in a reading to start.";
    const foodDays = Object.values(food?.diary || {}).filter(d => d?.length).length;
    $("food-status").textContent = food
      ? `MacroScale is connected: ${days(foodDays)} of food logged in this browser.`
      : "MacroScale isn't connected yet. Open it once in this same browser and it will link up.";
    $("btn-remove").classList.toggle("hidden", !H.countOf(state));
    renderEntry(size, sizeUnit);
    renderUnsure();
    renderBackup();
    $("report").classList.toggle("hidden", !hasData);
    document.querySelector("main").classList.toggle("empty-state", !hasData);
    $("step-goal").value = state.stepGoal;
    if (!hasData) return;

    $("tips").innerHTML = a.tips.map(([title, why]) => `<li><strong>${esc(title)}</strong><span class="muted small">${esc(why)}</span></li>`).join("");

    let rate = "Needs 6 weigh-ins over 2 weeks for a trend";
    if (a.kgPerWeek != null) {
      rate = Math.abs(a.pctPerWeek) < 0.1 ? "Holding steady" : `${signed(conv(a.kgPerWeek))} ${unit} a week over 4 weeks`;
    }
    let fatSub = "Not in your data";
    if (a.fat != null) {
      fatSub = a.fatBefore != null ? `${signed(a.fat - a.fatBefore)} points in about 3 months` : "Scale estimate";
      if (a.muscleKg != null) fatSub += `. Muscle ${fmt1(conv(a.muscleKg))} ${unit}`;
      fatSub += `. As of ${shortDate(a.bodyEnd)}`;
    }
    // Only subtract the two when they cover about the same days
    const comparable = a.burn7 != null && a.eaten7 != null && a.loggedDays >= 5 && a.activityAge <= 3;
    const gap = comparable ? a.eaten7 - a.burn7 : null;
    const stat = (label, value, sub) => `<div class="stat"><div class="muted small">${label}</div><div class="value">${value}</div><div class="muted small">${sub}</div></div>`;
    $("stats").innerHTML = [
      stat("Weight, 7-day average", a.kg != null ? `${fmt1(conv(a.kg))} ${unit}` : "—", a.kg != null ? `${rate}. As of ${shortDate(a.weightEnd)}` : "No weigh-ins yet"),
      stat("Body fat, scale estimate", a.fat != null ? `${fmt1(a.fat)}%` : "—", fatSub),
      stat("Steps a day", a.steps7 != null ? fmtInt(a.steps7) : "—", a.steps7 != null ? `4-week average ${fmtInt(a.steps28)}. As of ${shortDate(a.activityEnd)}` : "Add a Garmin file"),
      stat("Eaten minus burned", gap != null ? `${gap < 0 ? "−" : "+"}${fmtInt(Math.abs(gap))} cal` : "—",
        `Eaten: ${a.eaten7 != null ? `${fmtInt(a.eaten7)} (${a.loggedDays} of last 7 days logged)` : "not logged this week"}. Burned: ${a.burn7 != null ? `${fmtInt(a.burn7)} (Garmin estimate, week to ${shortDate(a.activityEnd)})` : "no Garmin calories"}`),
      waistStat(stat, size, sizeUnit, signed),
      stat("Blood pressure, 7-day average", bp ? `${bp.sys}/${bp.dia}` : "—",
        bp ? `${bp.category}. ${bp.count} reading${bp.count === 1 ? "" : "s"}${bp.pulse != null ? `, pulse ${fmtInt(bp.pulse)}` : ""}. As of ${shortDate(bp.last.date)}` : "No readings yet")
    ].join("");
    $("bp-alert").classList.toggle("hidden", !bp?.severe);
    if (bp?.severe) $("bp-alert-reading").textContent = `Your last reading was ${bp.last.sys}/${bp.last.dia} on ${shortDate(bp.last.date)}.`;

    renderPlan(a);
    const end = [a.weightEnd, a.activityEnd, tapeEnd, bp?.last.date].filter(Boolean).sort().at(-1);
    renderWeight(H.weightSeries(weights, end, range), end, conv, unit);
    renderSteps(H.stepSeries(state.activity, end, range));
    renderTape(end, size, sizeUnit);
    renderBp(end);
  }

  function waistStat(stat, size, unit, signed) {
    const t = H.tapeTrend(state.tape, "waist", todayKey());
    if (!t) return stat("Waist", "—", "No measurements yet");
    const change = t.change == null ? "Measure again in 2 weeks or more to see a change"
      : Math.abs(size(t.change)) < 0.05 ? `No change since ${shortDate(t.since)}` : `${signed(size(t.change))} ${unit} since ${shortDate(t.since)}`;
    return stat("Waist", `${fmt1(size(t.cm))} ${unit}`, `${change}. As of ${shortDate(t.end)}`);
  }

  // ==================== TARGET & CHARTS ====================
  function renderPlan(a) {
    const box = document.getElementById("plan");
    if (!a.plan) {
      box.innerHTML = `<p class="muted small">I need a recent weight, plus either 14 days of Garmin calories or 4 weeks of food logs with weigh-ins, to suggest a target.</p>`;
      return;
    }
    const p = a.plan;
    const hadTargets = Boolean(targets());
    const t = targets() || {};
    const burn = a.maintenance.source === "log"
      ? `Your own logs and weight change suggest you burn about ${fmtInt(a.maintenance.kcal)} calories a day.`
      : `Garmin estimates you burn about ${fmtInt(a.maintenance.kcal)} calories a day. Watches can be off by a few hundred, so this switches to your own results after 20 full days of food logs in 4 weeks, with regular weigh-ins.`;
    const why = p.lose
      ? "The target is about 10% below that, for slow fat loss."
      : "Your BMI is under 20, so the target holds your weight instead of cutting.";
    const oldest = a.maintenance.source === "log" ? a.weightAge : Math.max(a.weightAge, a.activityAge);
    const stale = oldest > 14
      ? `<p class="stale small">This uses data that is ${oldest} days old. Treat it as a starting point until you add newer data.</p>` : "";
    const applied = ["cal", "pro", "carb", "fat", "fiber"].every(k => r0(t[k]) === p[k]);
    box.innerHTML = `
      ${stale}
      <div class="target"><strong>${fmtInt(p.cal)}</strong> calories <span class="muted">and</span> <strong>${p.pro} g</strong> protein</div>
      <p class="muted small">${burn} ${why} Protein is 0.85 g per pound of body weight, a common guide for keeping muscle.</p>
      <p class="small">${hadTargets ? `Your MacroScale target: ${fmtInt(t.cal)} calories, ${fmtInt(t.pro)} g protein.` : "MacroScale hasn't been used in this browser yet. It will pick this up when you open it."}</p>
      <button class="btn primary" id="btn-apply" ${applied ? "disabled" : ""}>${applied ? "MacroScale is using this" : `Send to MacroScale: ${fmtInt(p.cal)} cal, ${p.pro}P / ${p.carb}C / ${p.fat}F`}</button>`;
    document.getElementById("btn-apply").addEventListener("click", () => {
      const before = { cal: t.cal, pro: t.pro, carb: t.carb, fat: t.fat, fiber: t.fiber };
      const ok = commit(() => setSentTargets({ cal: p.cal, pro: p.pro, carb: p.carb, fat: p.fat, fiber: p.fiber }));
      render();
      if (ok) showToast("Sent to MacroScale", hadTargets ? () => setSentTargets(before) : () => { state.sentTargets = null; });
      else showToast(saveProblem());
    });
  }

  // Shared frame for both Coach charts: gridlines, date labels, tooltip and a table
  function chartFrame(box, lo, hi, fmt, draw) {
    const W = Math.max(260, box.clientWidth || 520), H = 220;
    const pad = { l: 46, r: 14, t: 16, b: 28 };
    const plotW = W - pad.l - pad.r, plotH = H - pad.t - pad.b;
    const y = v => pad.t + plotH - ((v - lo) / (hi - lo)) * plotH;
    const grid = [0, 0.5, 1].map(f => {
      const v = lo + (hi - lo) * f;
      return `<line x1="${pad.l}" y1="${y(v)}" x2="${W - pad.r}" y2="${y(v)}" stroke="var(--border)" />
        <text x="${pad.l - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="var(--text-muted)">${fmt(v)}</text>`;
    }).join("");
    const { marks, labels, points, rows, name, at } = draw({ pad, plotW, y });
    const marked = window.FitMarks?.lines(state, { at, left: pad.l, right: W - pad.r, top: pad.t, bottom: pad.t + plotH, paper: "var(--panel)" }) || "";
    const text = labels.map(([x, label], i) =>
      `<text x="${x}" y="${H - 8}" text-anchor="${i === 0 ? "start" : i === labels.length - 1 ? "end" : "middle"}" font-size="11" fill="var(--text-muted)">${label}</text>`).join("");
    box.innerHTML = `
      <div class="plot">
        <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(name)}">${grid}${marks}${marked}${text}
          <line class="cross" y1="${pad.t}" y2="${pad.t + plotH}" stroke="var(--text-muted)" visibility="hidden" /></svg>
        <div class="tip hidden"></div>
      </div>
      <details class="table"><summary>Show as a table</summary><div><table>
        <thead><tr>${rows[0].map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead>
        <tbody>${rows.slice(1).reverse().map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody>
      </table></div></details>`;
    const plot = box.querySelector(".plot"), tip = box.querySelector(".tip"), cross = box.querySelector(".cross");
    const show = e => {
      const rect = plot.getBoundingClientRect();
      const at = ((e.clientX - rect.left) / rect.width) * W;
      const near = points.reduce((best, p) => (Math.abs(p.x - at) < Math.abs(best.x - at) ? p : best));
      tip.textContent = near.text;
      tip.classList.remove("hidden");
      const px = (near.x / W) * rect.width;
      tip.style.left = `${Math.min(Math.max(px - tip.offsetWidth / 2, 0), rect.width - tip.offsetWidth)}px`;
      cross.setAttribute("x1", near.x);
      cross.setAttribute("x2", near.x);
      cross.setAttribute("visibility", "visible");
    };
    plot.addEventListener("pointermove", show);
    plot.addEventListener("pointerdown", show);
    plot.addEventListener("pointerleave", e => {
      if (e.pointerType === "touch") return; // keep the reading up after a tap
      tip.classList.add("hidden");
      cross.setAttribute("visibility", "hidden");
    });
  }

  function chartEmpty(box, text) {
    box.innerHTML = `<div class="muted small empty">${text}</div>`;
  }

  function renderWeight(pts, end, conv, unit) {
    const box = document.getElementById("chart-weight");
    if (!pts.length) return chartEmpty(box, "No weigh-ins in this range.");
    const vals = pts.flatMap(p => [conv(p.kg), conv(p.avg)]);
    const lo = Math.floor(Math.min(...vals) - 1), hi = Math.ceil(Math.max(...vals) + 1);
    chartFrame(box, lo, hi, fmt1, ({ pad, plotW, y }) => {
      const x = i => pad.l + (i / (range - 1)) * plotW;
      // Leave a gap in the line where there were no weigh-ins for over two weeks
      const line = pts.map((p, i) => `${i && p.x - pts[i - 1].x <= 14 ? "L" : "M"}${x(p.x)} ${y(conv(p.avg))}`).join("");
      return {
        at: key => { const i = range - 1 - H.daysBetween(key, end); return i >= 0 && i < range ? x(i) : null; },
        name: `Body weight in ${unit}, ${shortDate(pts[0].key)} to ${shortDate(pts.at(-1).key)}`,
        marks: pts.map(p => `<circle cx="${x(p.x)}" cy="${y(conv(p.kg))}" r="2.5" fill="var(--text-muted)" opacity="0.45" />`).join("") +
          `<path d="${line}" fill="none" stroke="var(--weight)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />`,
        labels: [range - 1, Math.floor(range / 2), 0].map(back => [x(range - 1 - back), shortDate(H.shift(end, -back))]),
        points: pts.map(p => ({ x: x(p.x), text: `${shortDate(p.key)}: ${fmt1(conv(p.kg))} ${unit} (7-day average ${fmt1(conv(p.avg))})` })),
        rows: [["Date", `Weight (${unit})`, "7-day average"], ...pts.map(p => [shortDate(p.key), fmt1(conv(p.kg)), fmt1(conv(p.avg))])]
      };
    });
  }

  // One or two lines over real dates, for tape measurements and blood pressure
  function lineChart(box, { end, rows, lines, unit, fmt, name, tip, table, spread }) {
    const first = H.shift(end, 1 - range);
    const at = key => H.daysBetween(first, key);
    const vals = rows.flatMap(r => lines.map(l => l.get(r)));
    const lo = Math.floor((Math.min(...vals) - spread) / spread) * spread, hi = Math.ceil((Math.max(...vals) + spread) / spread) * spread;
    chartFrame(box, lo, hi, fmt, ({ pad, plotW, y }) => {
      const x = key => pad.l + (at(key) / (range - 1)) * plotW;
      const dots = rows.length <= 45;
      return {
        at: key => (key >= first && key <= end ? x(key) : null),
        name: `${name}${unit ? ` in ${unit}` : ""}, ${shortDate(rows[0].key)} to ${shortDate(rows.at(-1).key)}`,
        marks: lines.map(l => {
          const path = rows.map((r, i) => `${i ? "L" : "M"}${x(r.key)} ${y(l.get(r))}`).join("");
          return `<path d="${path}" fill="none" stroke="${l.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />` +
            (dots ? rows.map(r => `<circle cx="${x(r.key)}" cy="${y(l.get(r))}" r="4" fill="${l.color}" stroke="var(--panel)" stroke-width="2" />`).join("") : "");
        }).join(""),
        labels: [range - 1, Math.floor(range / 2), 0].map(back => [pad.l + ((range - 1 - back) / (range - 1)) * plotW, shortDate(H.shift(end, -back))]),
        points: rows.map(r => ({ x: x(r.key), text: tip(r) })),
        rows: table
      };
    });
  }

  function renderTape(end, size, unit) {
    const box = $("chart-tape");
    const from = H.shift(end, 1 - range);
    const label = H.PARTS[part][0];
    const rows = Object.keys(state.tape).filter(k => k >= from && k <= end && state.tape[k][part] != null).sort().map(key => ({ key, v: size(state.tape[key][part]) }));
    if (!rows.length) return chartEmpty(box, `No ${label.toLowerCase()} measurements in this range.`);
    lineChart(box, {
      end, rows, unit, spread: 1, fmt: fmt1, name: label, lines: [{ get: r => r.v, color: "var(--weight)" }],
      tip: r => `${shortDate(r.key)}: ${fmt1(r.v)} ${unit}`,
      table: [["Date", `${label} (${unit})`], ...rows.map(r => [shortDate(r.key), fmt1(r.v)])]
    });
  }

  function renderBp(end) {
    const box = $("chart-bp");
    const from = H.shift(end, 1 - range), byDay = new Map();
    for (const r of state.bp) if (r.date >= from && r.date <= end) byDay.set(r.date, [...(byDay.get(r.date) || []), r]);
    if (!byDay.size) return chartEmpty(box, "No blood pressure readings in this range.");
    const avg = (list, k) => list.reduce((s, r) => s + r[k], 0) / list.length;
    const rows = [...byDay].sort(([a], [b]) => a.localeCompare(b)).map(([key, list]) => ({ key, n: list.length, sys: avg(list, "sys"), dia: avg(list, "dia") }));
    lineChart(box, {
      end, rows, spread: 10, fmt: fmtInt, name: "Blood pressure, daily average",
      lines: [{ get: r => r.sys, color: "var(--steps)" }, { get: r => r.dia, color: "var(--weight)" }],
      tip: r => `${shortDate(r.key)}: ${fmtInt(r.sys)}/${fmtInt(r.dia)}${r.n > 1 ? ` (${r.n} readings)` : ""}`,
      table: [["Date", "Top number", "Bottom number", "Readings"], ...rows.map(r => [shortDate(r.key), fmtInt(r.sys), fmtInt(r.dia), String(r.n)])]
    });
  }

  function renderSteps(bars) {
    const box = document.getElementById("chart-steps");
    const weekly = range > 28;
    document.getElementById("steps-note").textContent = `${weekly ? "Weekly average" : "Daily"}. Dashed line = goal`;
    const have = bars.filter(b => b.value != null);
    if (!have.length) return chartEmpty(box, "No steps in this range.");
    const hi = Math.ceil(Math.max(...have.map(b => b.value), state.stepGoal) / 2000) * 2000;
    chartFrame(box, 0, hi, fmtInt, ({ pad, plotW, y }) => {
      const slot = plotW / bars.length, w = Math.max(2, slot - 2);
      const mid = i => pad.l + slot * (i + 0.5);
      const base = y(0);
      const when = b => (weekly ? `${shortDate(b.first)} – ${shortDate(b.last)}` : shortDate(b.last));
      return {
        // Within a week's bar, the line sits at its own day
        at: key => { const i = bars.findIndex(b => key >= b.first && key <= b.last); return i < 0 ? null : pad.l + slot * (i + (H.daysBetween(bars[i].first, key) + 0.5) / (weekly ? 7 : 1)); },
        name: `${weekly ? "Weekly average" : "Daily"} steps`,
        marks: bars.map((b, i) => {
          if (b.value == null) return "";
          const top = y(b.value), r = Math.min(4, w / 2, base - top), x = mid(i) - w / 2;
          return `<path d="M${x} ${base}V${top + r}Q${x} ${top} ${x + r} ${top}H${x + w - r}Q${x + w} ${top} ${x + w} ${top + r}V${base}Z" fill="var(--steps)" />`;
        }).join("") + `<line x1="${pad.l}" y1="${y(state.stepGoal)}" x2="${pad.l + plotW}" y2="${y(state.stepGoal)}" stroke="var(--text-secondary)" stroke-width="1.5" stroke-dasharray="4 4" />`,
        labels: [0, Math.floor(bars.length / 2), bars.length - 1].map((i, n) => [n === 0 ? pad.l : n === 2 ? pad.l + plotW : mid(i), shortDate(bars[i].last)]),
        points: have.map(b => ({ x: mid(bars.indexOf(b)), text: `${when(b)}: ${fmtInt(b.value)} steps${weekly ? ` a day${b.days < 7 ? ` (${b.days} days of data)` : ""}` : ""}` })),
        rows: [[weekly ? "Week" : "Date", weekly ? "Steps a day" : "Steps"], ...have.map(b => [when(b), fmtInt(b.value)])]
      };
    });
  }

  // ==================== TYPING IT IN ====================
  const clock = m => (m == null ? "" : new Date(2000, 0, 1, 0, m).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }));

  function renderEntry(size, unit) {
    document.querySelectorAll("[data-size-unit]").forEach(el => { el.textContent = unit; });
    const items = [
      ...Object.entries(state.tape).map(([key, t]) => ({
        key, minutes: -1, attr: `data-del-tape="${key}"`,
        text: Object.entries(H.PARTS).filter(([id]) => t[id] != null).map(([id, [label]]) => `${label} ${fmt1(size(t[id]))} ${unit}`).join(", ")
      })),
      ...state.bp.map((r, i) => ({
        key: r.date, minutes: r.minutes ?? 0, attr: `data-del-bp="${i}"`,
        text: `${r.sys}/${r.dia}${r.pulse != null ? `, pulse ${fmtInt(r.pulse)}` : ""}${r.minutes != null ? ` at ${clock(r.minutes)}` : ""}`
      }))
    ].sort((a, b) => b.key.localeCompare(a.key) || b.minutes - a.minutes).slice(0, 12);
    $("recent").classList.toggle("hidden", !items.length);
    $("recent-list").innerHTML = items.map(i => `<li><span><strong>${esc(shortDate(i.key))}</strong> ${esc(i.text)}</span>
      <button type="button" class="btn" ${i.attr} aria-label="Delete ${esc(shortDate(i.key))} ${esc(i.text)}">Delete</button></li>`).join("");
  }

  function setEntryDates() {
    const now = new Date();
    for (const id of ["tape-date", "bp-date"]) { $(id).value = todayKey(); $(id).max = todayKey(); }
    $("bp-time").value = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  }

  function change(label, edit) {
    const before = { tape: state.tape, bp: state.bp, activity: state.activity };
    if (!commit(edit)) { render(); showToast(saveProblem()); return false; }
    render();
    showToast(label, () => Object.assign(state, before));
    return true;
  }

  $("steps-check").addEventListener("click", e => {
    const one = e.target.dataset?.garmin;
    if (one) useGarmin(unsure.filter(u => u.key === one));
    else if (e.target.id === "btn-steps-twice") useGarmin(unsure.filter(u => isDouble(u) && state.activity[u.key]?.steps === u.saved));
  });

  function addTape(e) {
    e.preventDefault();
    const err = $("tape-error"), key = $("tape-date").value;
    const isImp = food?.profile?.unitSystem !== "metric";
    const got = {};
    err.textContent = "";
    for (const input of document.querySelectorAll("[data-part]")) {
      if (!input.value.trim()) continue;
      const cm = Number(input.value) * (isImp ? H.CM_PER_IN : 1);
      if (!H.validCm(cm)) { err.textContent = `Check the ${H.PARTS[input.dataset.part][0].toLowerCase()} number.`; input.focus(); return; }
      got[input.dataset.part] = cm;
    }
    if (!key || key > todayKey()) { err.textContent = "Pick a date that isn't in the future."; return; }
    if (!Object.keys(got).length) { err.textContent = "Fill in at least one measurement."; return; }
    if (change("Measurements saved", () => { state.tape[key] = { ...state.tape[key], ...got }; })) { e.target.reset(); setEntryDates(); }
  }

  function addBp(e) {
    e.preventDefault();
    const err = $("bp-error"), date = $("bp-date").value, time = $("bp-time").value;
    const sys = Math.round(Number($("bp-sys").value)), dia = Math.round(Number($("bp-dia").value));
    const pulse = $("bp-pulse").value ? Math.round(Number($("bp-pulse").value)) : null;
    err.textContent = "";
    if (!date || date > todayKey()) { err.textContent = "Pick a date that isn't in the future."; return; }
    if (!H.validBp(sys, dia)) { err.textContent = "Check both numbers. The top one should be the larger."; return; }
    if (pulse != null && !(pulse >= 25 && pulse <= 250)) { err.textContent = "Check the pulse number."; return; }
    const minutes = time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) : null;
    if (change("Reading saved", () => { state.bp = H.mergeBp(state.bp, [{ date, minutes, sys, dia, pulse }]); })) { e.target.reset(); setEntryDates(); }
  }

  // ==================== ADDING DATA ====================
  function note(text, bad = false) {
    $("import-note").textContent = text;
    $("import-note").className = `note${bad ? " warn" : ""}`;
  }

  function mergeDay(old, fresh) {
    const known = Object.fromEntries(Object.entries(fresh).filter(([, v]) => v != null));
    return { ...old, ...known };
  }
  // Old history only fills gaps. Anything already saved stays as it is.
  function fillDay(old, past) {
    const day = mergeDay(past, old || {});
    if (old?.kcal != null && !old.phone) delete day.phone; // calories from a Garmin file stay marked as Garmin's
    return day;
  }

  // A Garmin file is the best source for a day, with two exceptions: a night that's already saved stays, and so do steps
  // when Garmin counted far fewer. The watch may not have been worn all day, or Apple Health may have counted twice, and
  // the numbers can't say which, so those days are listed for a choice.
  let unsure = []; // [{ key, saved, garmin }]
  function garminDay(old, file, key) {
    const fresh = { ...file };
    if (old?.sleep) delete fresh.sleep;
    if (old?.sleepScore) delete fresh.sleepScore;
    if (fresh.steps != null && fresh.steps < old?.steps * 0.7) {
      unsure = [...unsure.filter(u => u.key !== key), { key, saved: old.steps, garmin: fresh.steps }];
      fresh.steps = null;
    }
    const day = mergeDay({ steps: null, kcal: null, active: null, rhr: null, ...old }, fresh);
    if (fresh.kcal != null) delete day.phone;
    return day;
  }

  // Days whose saved steps were kept. One drops off the list once it's settled, and comes back if that's undone.
  const isDouble = u => Math.abs(u.saved / u.garmin - 2) < 0.05;
  function renderUnsure() {
    const list = unsure.filter(u => state.activity[u.key]?.steps === u.saved).sort((a, b) => b.key.localeCompare(a.key)), twice = list.filter(isDouble);
    $("steps-check").classList.toggle("hidden", !list.length);
    if (!list.length) return;
    $("steps-check-text").textContent = `Garmin counted far fewer steps on ${list.length === 1 ? "1 day" : `${list.length} days`}, so the saved numbers were kept. The watch may not have been worn all day.${twice.length ? ` On ${twice.length === 1 ? "1 day" : `${twice.length} days`} the saved number is double Garmin's, which usually means Apple Health counted twice.` : ""}`;
    $("btn-steps-twice").classList.toggle("hidden", twice.length < 2);
    $("btn-steps-twice").textContent = `Use Garmin's for the ${twice.length} doubled days`;
    $("steps-check-rows").innerHTML = list.map(u => `<tr><th scope="row">${shortDate(u.key)}</th><td>${fmtInt(u.saved)}</td><td>${fmtInt(u.garmin)}${isDouble(u) ? " (half)" : ""}</td><td><button type="button" class="btn" data-garmin="${u.key}" aria-label="Use Garmin's steps for ${shortDate(u.key)}">Use</button></td></tr>`).join("");
  }
  // The hourly steps go too, because they add up to the old number
  function useGarmin(list) {
    change(list.length === 1 ? "Garmin's steps used" : `Garmin's steps used for ${list.length} days`, () => {
      const activity = { ...state.activity };
      for (const u of list) { const { quarters, ...day } = activity[u.key]; activity[u.key] = { ...day, steps: u.garmin }; }
      state.activity = activity;
    });
  }

  // sources: [{ name, read: async () => parsed }]
  async function addData(sources) {
    note("Reading…");
    const before = { body: { ...state.body }, activity: { ...state.activity }, tape: { ...state.tape }, bp: structuredClone(state.bp) };
    const restoreOld = () => Object.assign(state, before);
    const messages = [];
    let failed = false, changed = false;
    for (const source of sources) {
      try {
        const got = await source.read();
        // Today's steps aren't finished yet, so they would drag the averages down
        for (const key of Object.keys(got.activity)) if (key >= todayKey()) { delete got.activity[key]; got.skipped++; }
        const bodyDays = Object.keys(got.body).sort(), stepDays = Object.keys(got.activity).sort();
        const tapeDays = Object.keys(got.tape || {}).sort(), bpDays = [...new Set((got.bp || []).map(r => r.date))].sort();
        if (!H.countOf(got)) throw new Error("Only today's steps were found, and today isn't finished yet.");
        for (const key of bodyDays) {
          // Allow for rounding, so a Shortcut weight keeps the body fat from the scale file
          const same = Math.abs(state.body[key]?.kg - got.body[key].kg) < 0.06;
          if (got.fill) { if (same || !state.body[key]) state.body[key] = fillDay(state.body[key], got.body[key]); }
          else state.body[key] = same ? mergeDay(state.body[key], got.body[key]) : got.body[key];
        }
        for (const key of stepDays) state.activity[key] = got.fill ? fillDay(state.activity[key], got.activity[key]) : garminDay(state.activity[key], got.activity[key], key);
        for (const key of tapeDays) state.tape[key] = got.fill ? { ...got.tape[key], ...state.tape[key] } : { ...state.tape[key], ...got.tape[key] };
        if (bpDays.length) state.bp = H.mergeBp(state.bp, got.bp);
        changed = true;
        const span = k => (k.length === 1 ? shortDate(k[0]) : `${k.length} days, ${shortDate(k[0])} to ${shortDate(k.at(-1))}`);
        const bits = [];
        if (bodyDays.length) bits.push(`weight for ${span(bodyDays)}`);
        const kept = new Set(got.fill ? [] : unsure.filter(u => state.activity[u.key]?.steps === u.saved).map(u => u.key)), walked = stepDays.filter(k => got.activity[k].steps != null && !kept.has(k)), slept = stepDays.filter(k => got.activity[k].sleep);
        if (walked.length) bits.push(`steps for ${span(walked)}`);
        if (slept.length) bits.push(`sleep for ${slept.length === 1 ? "1 night" : `${slept.length} nights`}`);
        const moved = stepDays.filter(k => got.activity[k].cardio);
        if (moved.length) bits.push(`cardio and walks for ${span(moved)}`);
        const lifted = stepDays.filter(k => got.activity[k].lifts);
        if (lifted.length) bits.push(`lifting for ${span(lifted)}`);
        if (got.fill && stepDays.some(k => got.activity[k].rhr != null)) bits.push("resting heart rate");
        if (got.fill && stepDays.some(k => got.activity[k].kcal != null)) bits.push("calories burned");
        if (!bits.length && stepDays.length) bits.push(`calories and heart rate for ${span(stepDays)}`);
        if (tapeDays.length) bits.push(`measurements for ${span(tapeDays)}`);
        if (bpDays.length) bits.push(`blood pressure for ${span(bpDays)}`);
        messages.push(`Added ${bits.join(", ")}.${got.fill ? " Days you already had were kept." : ""}${got.skipped ? ` Skipped ${got.skipped} incomplete ${got.skipped === 1 ? "entry" : "entries"}.` : ""}`);
      } catch (err) {
        failed = true;
        const known = err instanceof Error && !(err instanceof TypeError || err instanceof SyntaxError || err instanceof RangeError || err instanceof DOMException);
        messages.push(`${source.name}: ${known ? err.message : "That file is damaged or incomplete."}`);
      }
    }
    if (changed && !save()) {
      restoreOld();
      note(saveProblem(), true);
    } else {
      note(messages.join(" "), failed);
      if (changed) showToast("Data added", () => { restoreOld(); unsure = []; $("import-note").classList.add("hidden"); $("link-note").classList.add("hidden"); });
    }
    render();
  }

  async function addFiles(files) {
    const sources = [];
    for (const file of files) {
      const backup = /\.json$/i.test(file.name) ? await file.text().then(JSON.parse).catch(() => null) : null;
      if (backup?.app === "coach") {
        const before = state, lost = unreadable, skipped = Object.keys(newerFields(backup));
        if (lost !== null) {
          if (!confirm("Replace the health data that can't be read with this backup? Download the unreadable data first if you might want it.")) return;
          unreadable = null;
        }
        // Only fields this version can check come from the file. Newer ones already here stay.
        state = { ...newerFields(state), ...clean(backup), theme: state.theme, sentTargets: state.sentTargets };
        if (!save()) { state = before; unreadable = lost; note(saveProblem(), true); return; }
        note(`Backup restored.${skipped.length ? ` ${skipped.length} part${skipped.length === 1 ? "" : "s"} of the file came from a newer version and ${skipped.length === 1 ? "was" : "were"} left out.` : ""}`);
        showToast("Backup restored", lost === null ? () => { state = before; } : undefined);
        render();
      } else sources.push({ name: file.name, read: () => H.readFile(file, mb => note(`Reading… ${mb.toLocaleString()} MB so far. Keep this page open.`)) });
    }
    if (sources.length) await addData(sources);
  }

  function addText(text) {
    return addData([{ name: "Pasted text", read: async () => {
      const got = H.parseHealthCsv(text);
      if (!got || !H.countOf(got)) {
        throw new Error("I couldn't find a date with any numbers I know. The first line should be headings, such as Date,Steps,Weight (lb).");
      }
      return got;
    } }]);
  }

  // The daily Shortcut opens Coach with the numbers after #add in the address
  async function addFromLink() {
    if (!/^#add\b/.test(location.hash)) return;
    const hash = location.hash;
    history.replaceState(null, "", location.pathname + location.search); // so a refresh doesn't add them again
    state = load();
    food = loadFood();
    const today = todayKey(), lastDay = Object.keys(state.body).filter(k => k <= today).sort().at(-1);
    const { got, problems } = H.parseLink(hash, today, state.body[lastDay]?.kg);
    let text = "The Shortcut didn't send any numbers. Check that your phone was unlocked and that Shortcuts can read Health.", bad = true;
    if (H.countOf(got)) {
      await addData([{ name: "Shortcut", read: async () => got }]);
      text = $("import-note").textContent;
      bad = $("import-note").classList.contains("warn");
      $("import-note").classList.add("hidden");
    } else if (problems.length) text = "Nothing was added.";
    $("link-text").textContent = [text, ...problems].join(" ");
    $("link-note").className = `note${bad || problems.length ? " warn" : ""}`;
    scrollTo(0, 0);
  }

  function applyTheme() {
    const dark = state.theme ? state.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    $("btn-theme").textContent = dark ? "Light" : "Dark";
  }

  // ==================== EVENTS ====================
  $("files").addEventListener("change", async e => {
    const files = [...e.target.files];
    if (files.length) await addFiles(files);
    e.target.value = "";
  });
  $("btn-paste").addEventListener("click", async () => {
    let text = "";
    try { text = await navigator.clipboard.readText(); } catch { /* not allowed: use the box instead */ }
    if (text.trim()) return addText(text);
    $("paste-box").classList.remove("hidden");
    $("paste-text").focus();
  });
  $("btn-paste-add").addEventListener("click", () => addText($("paste-text").value));
  $("btn-copy-template").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("template").textContent); showToast("Copied"); }
    catch { showToast("Couldn't copy. Select the text instead."); }
  });
  $("btn-export").addEventListener("click", downloadBackup);
  $("btn-unreadable").addEventListener("click", downloadUnreadable);
  $("btn-backup-now").addEventListener("click", downloadBackup);
  $("btn-backup-later").addEventListener("click", () => {
    if (!commit(() => { state.backupSnoozeUntil = Date.now() + 3 * DAY_MS; })) showToast(saveProblem());
    renderBackup();
  });
  $("btn-remove").addEventListener("click", () => {
    const before = { body: state.body, activity: state.activity, tape: state.tape, bp: state.bp };
    const ok = commit(() => Object.assign(state, { body: {}, activity: {}, tape: {}, bp: [] }));
    if (ok) $("import-note").classList.add("hidden");
    render();
    if (ok) showToast("Health data removed", () => Object.assign(state, before)); else showToast(saveProblem());
  });
  $("form-tape").addEventListener("submit", addTape);
  $("form-bp").addEventListener("submit", addBp);
  $("part").innerHTML = Object.entries(H.PARTS).map(([id, [label]]) => `<option value="${id}">${label}</option>`).join("");
  $("part").addEventListener("change", e => { part = e.target.value; render(); });
  $("recent-list").addEventListener("click", e => {
    const tape = e.target.closest("[data-del-tape]"), bp = e.target.closest("[data-del-bp]");
    if (tape) change("Measurements deleted", () => { delete state.tape[tape.dataset.delTape]; });
    if (bp) change("Reading deleted", () => { state.bp.splice(Number(bp.dataset.delBp), 1); });
  });
  $("step-goal").addEventListener("change", e => {
    const goal = Math.round(parseFloat(e.target.value));
    if (goal >= 1000 && goal <= 60000 && !commit(() => { state.stepGoal = goal; })) showToast(saveProblem());
    render();
  });
  $("range").addEventListener("click", e => {
    const btn = e.target.closest("button");
    if (!btn) return;
    range = Number(btn.dataset.days);
    document.querySelectorAll("#range button").forEach(b => b.setAttribute("aria-pressed", String(b === btn)));
    render();
  });
  $("btn-theme").addEventListener("click", () => {
    const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    if (!commit(() => { state.theme = theme; })) showToast(saveProblem());
    applyTheme();
  });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);

  // Pick up changes made in MacroScale, or in another Coach tab
  function refresh() { state = load(); food = loadFood(); applyTheme(); render(); }
  window.addEventListener("storage", e => { if (!e.key || e.key === KEY || e.key === FOOD_KEY) refresh(); });
  // A phone can put a tab to sleep so it misses that message
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  window.addEventListener("hashchange", addFromLink);
  window.addEventListener("pageshow", e => { if (e.persisted) refresh(); });
  let lastWidth = innerWidth;
  window.addEventListener("resize", () => { if (innerWidth !== lastWidth) { lastWidth = innerWidth; render(); } });

  applyTheme();
  setEntryDates();
  render();
  addFromLink();
})();
