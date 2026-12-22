(() => {
  "use strict";

  const H = window.MacroCoach;
  const KEY = "coach_v1";            // this site's data; MacroScale only reads it
  const FOOD_KEY = "macroscale_v1";  // MacroScale's data; this site only reads it
  const KG_TO_LB = H.LB;
  let state = load();
  let food = loadFood();
  let range = 90;

  // ==================== STORAGE ====================
  function clean(saved) {
    return {
      app: "coach",
      body: saved?.body || {},          // { "YYYY-MM-DD": { kg, fat, muscleKg, bmi } }
      activity: saved?.activity || {},  // { "YYYY-MM-DD": { steps, kcal, active, rhr } }
      stepGoal: saved?.stepGoal || 12000,
      sentTargets: saved?.sentTargets || null, // { at, values } picked up by MacroScale
      theme: saved?.theme || null
    };
  }
  function load() {
    try { return clean(JSON.parse(localStorage.getItem(KEY))); } catch { return clean(null); }
  }
  function loadFood() {
    try { return JSON.parse(localStorage.getItem(FOOD_KEY)); } catch { return null; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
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
      btn.addEventListener("click", () => { undo(); save(); render(); showToast("Undone"); });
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
  function sendTargets(values) {
    state.sentTargets = { at: Math.max(Date.now(), (state.sentTargets?.at || 0) + 1), values };
    save();
  }
  function intake(key) {
    const entries = food?.diary?.[key];
    if (!entries?.length) return null;
    return entries.reduce((s, e) => ({ cal: s.cal + (Number(e.cal) || 0), pro: s.pro + (Number(e.pro) || 0) }), { cal: 0, pro: 0 });
  }

  // ==================== PAGE ====================
  function render() {
    const weights = allWeights();
    const a = H.analyze({
      weights, intake, body: state.body, activity: state.activity, stepGoal: state.stepGoal,
      heightCm: food?.profile?.heightCm, today: todayKey()
    });
    const isImp = food?.profile?.unitSystem !== "metric";
    const unit = isImp ? "lb" : "kg";
    const conv = kg => (isImp ? kg * KG_TO_LB : kg);
    const signed = v => `${v >= 0 ? "+" : "−"}${fmt1(Math.abs(v))}`;
    const hasData = Boolean(a.weightEnd || a.activityEnd);

    const parts = [];
    if (a.weightEnd) parts.push(`Weight through ${shortDate(a.weightEnd)} (${days(Object.keys(weights).length)})`);
    if (a.activityEnd) parts.push(`Steps through ${shortDate(a.activityEnd)} (${days(Object.keys(state.activity).length)})`);
    $("data-status").textContent = parts.join(". ") || "Nothing here yet. Add a scale or Garmin file to start.";
    const foodDays = Object.values(food?.diary || {}).filter(d => d?.length).length;
    $("food-status").textContent = food
      ? `MacroScale is connected: ${days(foodDays)} of food logged in this browser.`
      : "MacroScale isn't connected yet. Open it once in this same browser and it will link up.";
    $("btn-remove").classList.toggle("hidden", !Object.keys(state.body).length && !Object.keys(state.activity).length);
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
        `Eaten: ${a.eaten7 != null ? `${fmtInt(a.eaten7)} (${a.loggedDays} of last 7 days logged)` : "not logged this week"}. Burned: ${a.burn7 != null ? `${fmtInt(a.burn7)} (Garmin estimate, week to ${shortDate(a.activityEnd)})` : "no Garmin calories"}`)
    ].join("");

    renderPlan(a);
    const end = [a.weightEnd, a.activityEnd].filter(Boolean).sort().at(-1);
    renderWeight(H.weightSeries(weights, end, range), end, conv, unit);
    renderSteps(H.stepSeries(state.activity, end, range));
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
      sendTargets({ cal: p.cal, pro: p.pro, carb: p.carb, fat: p.fat, fiber: p.fiber });
      render();
      showToast("Sent to MacroScale", hadTargets ? () => sendTargets(before) : () => { state.sentTargets = null; });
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
    const { marks, labels, points, rows, name } = draw({ pad, plotW, y });
    const text = labels.map(([x, label], i) =>
      `<text x="${x}" y="${H - 8}" text-anchor="${i === 0 ? "start" : i === labels.length - 1 ? "end" : "middle"}" font-size="11" fill="var(--text-muted)">${label}</text>`).join("");
    box.innerHTML = `
      <div class="plot">
        <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(name)}">${grid}${marks}${text}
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
        name: `Body weight in ${unit}, ${shortDate(pts[0].key)} to ${shortDate(pts.at(-1).key)}`,
        marks: pts.map(p => `<circle cx="${x(p.x)}" cy="${y(conv(p.kg))}" r="2.5" fill="var(--text-muted)" opacity="0.45" />`).join("") +
          `<path d="${line}" fill="none" stroke="var(--weight)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />`,
        labels: [range - 1, Math.floor(range / 2), 0].map(back => [x(range - 1 - back), shortDate(H.shift(end, -back))]),
        points: pts.map(p => ({ x: x(p.x), text: `${shortDate(p.key)}: ${fmt1(conv(p.kg))} ${unit} (7-day average ${fmt1(conv(p.avg))})` })),
        rows: [["Date", `Weight (${unit})`, "7-day average"], ...pts.map(p => [shortDate(p.key), fmt1(conv(p.kg)), fmt1(conv(p.avg))])]
      };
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

  // ==================== ADDING DATA ====================
  function note(text, bad = false) {
    $("import-note").textContent = text;
    $("import-note").className = `note${bad ? " warn" : ""}`;
  }

  function mergeDay(old, fresh) {
    const known = Object.fromEntries(Object.entries(fresh).filter(([, v]) => v != null));
    return { ...old, ...known };
  }

  // sources: [{ name, read: async () => parsed }]
  async function addData(sources) {
    note("Reading…");
    const before = { body: { ...state.body }, activity: { ...state.activity } };
    const restoreOld = () => Object.assign(state, before);
    const messages = [];
    let failed = false, changed = false;
    for (const source of sources) {
      try {
        const got = await source.read();
        // Today's steps aren't finished yet, so they would drag the averages down
        for (const key of Object.keys(got.activity)) if (key >= todayKey()) { delete got.activity[key]; got.skipped++; }
        const bodyDays = Object.keys(got.body).sort(), stepDays = Object.keys(got.activity).sort();
        if (!bodyDays.length && !stepDays.length) throw new Error("Only today's steps were found, and today isn't finished yet.");
        for (const key of bodyDays) {
          const same = state.body[key]?.kg === got.body[key].kg;
          state.body[key] = same ? mergeDay(state.body[key], got.body[key]) : got.body[key];
        }
        for (const key of stepDays) state.activity[key] = mergeDay(state.activity[key], got.activity[key]);
        changed = true;
        const span = k => (k.length === 1 ? shortDate(k[0]) : `${k.length} days, ${shortDate(k[0])} to ${shortDate(k.at(-1))}`);
        const bits = [];
        if (bodyDays.length) bits.push(`weight for ${span(bodyDays)}`);
        if (stepDays.length) bits.push(`steps for ${span(stepDays)}`);
        messages.push(`Added ${bits.join(" and ")}.${got.skipped ? ` Skipped ${got.skipped} incomplete ${got.skipped === 1 ? "entry" : "entries"}.` : ""}`);
      } catch (err) {
        failed = true;
        const known = err instanceof Error && !(err instanceof TypeError || err instanceof SyntaxError || err instanceof RangeError || err instanceof DOMException);
        messages.push(`${source.name}: ${known ? err.message : "That file is damaged or incomplete."}`);
      }
    }
    if (changed && !save()) {
      restoreOld();
      note("There isn't enough storage in this browser for that data, so nothing was added.", true);
    } else {
      note(messages.join(" "), failed);
      if (changed) showToast("Data added", () => { restoreOld(); $("import-note").classList.add("hidden"); });
    }
    render();
  }

  async function addFiles(files) {
    const sources = [];
    for (const file of files) {
      const backup = /\.json$/i.test(file.name) ? await file.text().then(JSON.parse).catch(() => null) : null;
      if (backup?.app === "coach") {
        const before = state;
        state = { ...clean(backup), theme: state.theme, sentTargets: state.sentTargets };
        if (!save()) { state = before; note("There isn't enough storage in this browser for that backup.", true); return; }
        note("Backup restored.");
        showToast("Backup restored", () => { state = before; });
        render();
      } else sources.push({ name: file.name, read: () => H.readFile(file) });
    }
    if (sources.length) await addData(sources);
  }

  function addText(text) {
    return addData([{ name: "Pasted text", read: async () => {
      const got = H.parseHealthCsv(text);
      if (!got || !(Object.keys(got.body).length + Object.keys(got.activity).length)) {
        throw new Error("I couldn't find a date with steps or weight. The first line should be: Date,Steps,Weight (lb)");
      }
      return got;
    } }]);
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
  $("btn-export").addEventListener("click", () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: "application/json" }));
    link.download = `coach-backup-${todayKey()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
  $("btn-remove").addEventListener("click", () => {
    const before = { body: state.body, activity: state.activity };
    state.body = {};
    state.activity = {};
    save();
    $("import-note").classList.add("hidden");
    render();
    showToast("Scale and Garmin data removed", () => Object.assign(state, before));
  });
  $("step-goal").addEventListener("change", e => {
    const goal = Math.round(parseFloat(e.target.value));
    if (goal >= 1000 && goal <= 60000) { state.stepGoal = goal; save(); }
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
    state.theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    save();
    applyTheme();
  });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);

  // Pick up changes made in MacroScale, or in another Coach tab
  function refresh() { state = load(); food = loadFood(); applyTheme(); render(); }
  window.addEventListener("storage", e => { if (!e.key || e.key === KEY || e.key === FOOD_KEY) refresh(); });
  window.addEventListener("pageshow", e => { if (e.persisted) refresh(); });
  let lastWidth = innerWidth;
  window.addEventListener("resize", () => { if (innerWidth !== lastWidth) { lastWidth = innerWidth; render(); } });

  applyTheme();
  render();
})();
