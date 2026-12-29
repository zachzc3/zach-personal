// One private backup file for food, body and workouts, and a restore that shows what will change first.
window.FitBackup = (() => {
  "use strict";
  const S = window.FitSync, isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
  const DAY = /^\d{4}-\d\d-\d\d$/, SAFE_ID = /^[^<>"'&\s]{1,120}$/, num = v => v == null || Number.isFinite(v);
  const NAMES = { macroscale_v1: "Food", coach_v1: "Body", vitamins_v1: "Vitamins", "workout-sessions": "Workouts", "workout-templates": "Templates", "exercise-library": "Exercises", "active-session": "Workout in progress", profile: "Workouts settings" };
  // Settings that belong to one device, and the API key, never go in the file
  const shared = (key, data) => isObj(data) && S.STORES[key].local ? Object.fromEntries(Object.entries(data).filter(([k]) => k === "app" || !S.STORES[key].local.includes(k))) : data;

  // store has no entry for a key that can't be read
  function make(store) {
    const data = {};
    for (const key of S.KEYS) if (store[key] != null) data[key] = shared(key, store[key]);
    return { file: { app: "fitness", version: 1, exportedAt: new Date().toISOString(), data }, unreadable: S.KEYS.filter(k => !(k in store)).map(k => NAMES[k]) };
  }

  // Says what is wrong with one part of a file, or nothing if it's fine
  function wrong(key, d) {
    const days = (o, ok) => o === undefined || isObj(o) && Object.entries(o).every(([k, v]) => DAY.test(k) && ok(v));
    const ids = l => { const seen = new Set(); return Array.isArray(l) && l.every(x => { const id = String(x?.id ?? ""); if (!isObj(x) || !SAFE_ID.test(id) || seen.has(id)) return false; seen.add(id); return true; }); };
    const workout = w => typeof w.date === "string" && !isNaN(new Date(w.date)) && Array.isArray(w.exercises) && w.exercises.every(e => isObj(e) && typeof e.name === "string" && Array.isArray(e.sets) && e.sets.every(isObj));
    if (key === "macroscale_v1") return isObj(d) && days(d.diary, l => Array.isArray(l) && l.every(e => isObj(e) && ["cal", "pro", "carb", "fat"].every(k => num(e[k])))) && days(d.weights, num) && days(d.coachWeights, num) && ["customFoods", "recipes"].every(k => d[k] === undefined || Array.isArray(d[k]) && d[k].every(isObj));
    if (key === "coach_v1") return isObj(d) && ["body", "activity", "tape"].every(k => days(d[k], v => isObj(v) && ["kg", "steps", "kcal", "rhr", "waist"].every(f => num(v[f])))) && (d.bp === undefined || Array.isArray(d.bp) && d.bp.every(r => isObj(r) && DAY.test(r.date) && Number.isFinite(r.sys) && Number.isFinite(r.dia)));
    if (key === "vitamins_v1") return isObj(d) && ids(d.list ?? []) && (d.list ?? []).every(x => typeof x.name === "string" && (x.from === undefined || DAY.test(x.from))) && (d.taken === undefined || isObj(d.taken) && Object.entries(d.taken).every(([k, v]) => /^\d{4}-\d\d-\d\d_[\w-]+$/.test(k) && (v === 0 || v === 1)));
    if (key === "workout-sessions") return ids(d) && d.every(workout);
    if (key === "workout-templates") return ids(d) && d.every(t => typeof t.name === "string" && Array.isArray(t.exerciseIds));
    if (key === "exercise-library") return ids(d) && d.every(e => typeof e.name === "string");
    if (key === "active-session") return isObj(d) && SAFE_ID.test(String(d.id ?? "")) && workout(d);
    return isObj(d);
  }
  // Returns the file's data, or throws with a sentence for the page
  function check(text) {
    let f;
    try { f = JSON.parse(text); } catch { throw new Error("That file is damaged or incomplete, so nothing was changed."); }
    if (f?.app === "coach" || Array.isArray(f?.library) || isObj(f?.diary) || isObj(f?.data?.diary)) throw new Error("That looks like a backup from the Food, Body or Workouts page. Restore it there.");
    if (f?.app !== "fitness" || !isObj(f.data)) throw new Error("That isn't a Fitness backup.");
    if (f.version !== 1) throw new Error("That backup comes from a newer version. Refresh this page and try again.");
    const data = {};
    for (const key of S.KEYS) if (f.data[key] != null) {
      if (!wrong(key, f.data[key])) throw new Error(`The ${NAMES[key]} part of that file doesn't look right, so nothing was changed.`);
      data[key] = shared(key, f.data[key]);
    }
    if (!Object.keys(data).length) throw new Error("That backup is empty.");
    return { data, at: f.exportedAt };
  }

  // What would be saved, and how many of each kind that adds, changes and removes
  function plan(store, data, mode) {
    const next = {}, rows = {};
    for (const key of Object.keys(data)) {
      if (!(key in store)) throw new Error(`Your saved ${NAMES[key]} data can't be read. Download it from its own page before restoring.`);
      const now = S.split(key, store[key]), file = S.split(key, data[key]), local = S.STORES[key].local || [];
      if (mode === "add") {
        const add = [...file].filter(([id]) => !now.has(id)).map(([id, value]) => ({ id, value, deleted: false }));
        next[key] = add.length ? S.apply(key, structuredClone(store[key]), add) : store[key];
      } else {
        const own = isObj(store[key]) ? Object.fromEntries(Object.entries(store[key]).filter(([k]) => local.includes(k))) : {};
        next[key] = isObj(data[key]) ? { ...data[key], ...own } : data[key];
      }
      const after = S.split(key, next[key]), row = id => id.endsWith("/order") ? null : (rows[S.KIND_NAMES[S.kindOf(id)] || `${NAMES[key]} settings`.replace("settings settings", "settings").replace("Workout in progress settings", "Workout in progress")] ??= { add: 0, change: 0, remove: 0 });
      for (const [id, v] of after) { const r = row(id); if (!r) continue; if (!now.has(id)) r.add++; else if (S.hash(v) !== S.hash(now.get(id))) r.change++; }
      for (const id of now.keys()) { const r = row(id); if (r && !after.has(id)) r.remove++; }
      if (S.hash(next[key]) === S.hash(store[key])) delete next[key];
    }
    return { next, rows };
  }
  return { make, check, plan };
})();

(() => {
  "use strict";
  const $ = id => document.getElementById(id), S = window.FitSync, B = window.FitBackup;
  const big = n => n.toLocaleString(), when = t => new Date(t).toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  let picked = null, mode = "add", ready = null;

  function counts() {
    const n = {}, store = S.readStore();
    for (const key of S.KEYS) if (store[key] != null) for (const id of S.split(key, store[key]).keys()) { const k = S.KIND_NAMES[S.kindOf(id)]; if (k && k !== "copied weights") n[k] = (n[k] || 0) + 1; }
    const list = Object.entries(n).map(([k, v]) => `${big(v)} ${v === 1 ? (/^(days of|weights on)/.test(k) ? k.replace("days", "day").replace("weights", "weight") : k.replace(/ies$/, "y").replace(/s$/, "")) : k}`);
    $("have").textContent = list.length ? `On this device: ${list.join(", ")}.` : "There's nothing saved on this device yet.";
    const at = S.lastRestore;
    $("undo-row").hidden = !at;
    $("undo-text").textContent = at ? `Last restore: ${when(at)}. Undoing it puts back what was here before, so anything added since is lost.` : "";
  }

  $("save").addEventListener("click", () => {
    const { file, unreadable } = B.make(S.readStore());
    if (!Object.keys(file.data).length) { $("save-note").textContent = "There's nothing to back up yet."; return; }
    const a = document.createElement("a"), d = new Date();
    a.href = URL.createObjectURL(new Blob([JSON.stringify(file)], { type: "application/json" }));
    a.download = `fitness-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    // The same checks a restore uses, so a file that couldn't go back in is never called fine
    let odd = "";
    try { B.check(JSON.stringify(file)); } catch (e) { odd = e.message.replace("that file", "it").replace(", so nothing was changed", ""); }
    $("save-note").textContent = odd ? `Downloaded, but it can't be restored as it is. ${odd}` : unreadable.length ? `Downloaded, but these couldn't be read and aren't in it: ${unreadable.join(", ")}.` : "Downloaded. Keep it somewhere private, such as Files or iCloud Drive.";
  });

  function preview() {
    $("restore-note").textContent = "";
    try { ready = B.plan(S.readStore(), picked.data, mode); } catch (e) { $("preview").hidden = true; $("file-note").textContent = e.message; return; }
    for (const b of document.querySelectorAll("[data-mode]")) b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
    $("mode-note").textContent = mode === "add" ? "Keeps everything here and adds only what isn't." : "Makes this device match the file. Anything newer than the file is removed, and synced devices follow. If a lot would be removed, you'll be asked again before that happens.";
    $("rows").replaceChildren(...Object.entries(ready.rows).filter(([, r]) => r.add || r.change || r.remove).map(([name, r]) => {
      const tr = document.createElement("tr"), th = document.createElement("th");
      th.scope = "row"; th.textContent = name[0].toUpperCase() + name.slice(1); tr.append(th);
      for (const n of [r.add, r.change, r.remove]) { const td = document.createElement("td"); td.textContent = n ? big(n) : "—"; tr.append(td); }
      return tr;
    }));
    const any = Object.keys(ready.next).length > 0;
    $("preview").querySelector("table").hidden = !any;
    $("go").disabled = !any;
    $("go").textContent = any ? "Restore" : "Nothing to restore";
    $("preview").hidden = false;
  }
  $("file").addEventListener("change", async e => {
    const f = e.target.files[0];
    $("preview").hidden = true; picked = null;
    if (!f) return;
    try { picked = B.check(await f.text()); } catch (err) { $("file-note").textContent = err.message; return; }
    $("file-note").textContent = `Backup from ${picked.at && !isNaN(new Date(picked.at)) ? when(picked.at) : "an unknown date"}.`;
    preview();
  });
  for (const b of document.querySelectorAll("[data-mode]")) b.addEventListener("click", () => { mode = b.dataset.mode; preview(); });

  $("go").addEventListener("click", async () => {
    const shown = JSON.stringify(ready.rows);
    preview(); // a sync may have changed something since it was shown
    if (JSON.stringify(ready.rows) !== shown) { $("restore-note").textContent = "Your data changed while this was open. Check the numbers again, then restore."; return; }
    if (Object.values(ready.rows).some(r => r.remove || r.change) && !confirm("Restore this backup? You can undo it on this page.")) return;
    $("go").disabled = true;
    try { await S.restore(ready.next); $("restore-note").textContent = "Restored."; $("preview").hidden = true; $("file").value = ""; $("file-note").textContent = ""; }
    catch (e) { $("restore-note").textContent = e.message; $("go").disabled = false; }
    counts();
  });
  $("undo").addEventListener("click", async () => {
    if (!confirm("Put back what was here before the last restore?")) return;
    try { await S.undoRestore(); $("restore-note").textContent = "Undone. Everything is back as it was."; } catch (e) { $("restore-note").textContent = e.name === "QuotaExceededError" ? "This browser is out of storage space." : e.message; }
    counts();
  });
  window.addEventListener("storage", counts);
  window.addEventListener("pageshow", counts);
  counts();
})();
