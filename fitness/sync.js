// Keeps food, body and workout data the same on every device you sign in on.
//
// Each browser keeps its own full copy in localStorage, so everything works with no signal. This file
// splits that copy into small items (one food entry, one weigh-in, one workout), and trades only the
// items that changed. "Base" is what this browser and the server last agreed on. Comparing with it
// shows which side changed something, so two devices can add things without erasing each other.
window.FitSync = (() => {
  "use strict";
  const BASE_KEY = "fit_base_v1", COPY_KEY = "fit_before_first_sync";
  const LIB = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.58.0/dist/umd/supabase.js";
  const LIB_HASH = "sha384-KX6Y/AMIv9qA8TLCDul2JatZWeyrJVgj3Xu/0r30Nr05xO8md1+wHAgtdsRV9LoE";
  const PAGE = 1000, CHUNK = 400, RECENT = 300;

  // What each saved key holds. Settings that belong to one device ("local") never leave it.
  // A group with none of its "content" yet is a fresh copy: its default settings aren't sent.
  const STORES = {
    macroscale_v1: {
      name: "food", group: "food", content: ["diary", "weights", "customFoods", "recipes"],
      dayLists: ["diary"], maps: ["weights", "coachWeights"], lists: ["customFoods", "recipes"],
      local: ["theme", "welcomeDismissed", "lastBackupAt", "lastBackupHash", "backupSnoozeUntil"]
    },
    coach_v1: {
      name: "body", group: "body", content: ["body", "activity", "tape", "bp"],
      maps: ["body", "activity", "tape"], readings: ["bp"],
      local: ["app", "theme", "lastBackupAt", "lastBackupHash", "backupSnoozeUntil"]
    },
    "workout-sessions": { name: "sessions", group: "workout", root: "list", content: true, newestFirst: true },
    "workout-templates": { name: "templates", group: "workout", root: "list", content: true, order: true },
    "exercise-library": { name: "library", group: "workout", root: "list", order: true },
    "active-session": { name: "active", group: "workout", root: "doc", content: true },
    // The optional Claude API key for the AI Trainer is a secret, so it stays on the device it was typed on
    profile: { name: "profile", group: "workout", root: "doc", local: ["anthropicKey"] }
  };
  const KEYS = Object.keys(STORES);
  const keyOf = Object.fromEntries(KEYS.map(k => [STORES[k].name, k]));

  // ==================== ITEMS ====================
  const enc = encodeURIComponent, dec = decodeURIComponent;
  // The database may reorder an object's fields, so compare them in a fixed order
  function stable(v) {
    if (Array.isArray(v)) return `[${v.map(x => stable(x === undefined ? null : x)).join(",")}]`;
    if (v && typeof v === "object") return `{${Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ":" + stable(v[k])).join(",")}}`;
    return JSON.stringify(v);
  }
  function hash(v) {
    const s = stable(v);
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (b >>> 0).toString(36) + (a >>> 0).toString(36);
  }
  const pick = (o, keep) => Object.fromEntries(Object.entries(o).filter(([k]) => keep(k)));
  const readingId = r => [r.date, r.minutes ?? "x", r.sys, r.dia].join("_");
  const idOf = item => String(item.id ?? "h" + hash(item));

  // Saved data -> Map of item id -> value
  function split(key, data) {
    const s = STORES[key], out = new Map();
    const put = (path, v) => { if (v !== undefined) out.set([s.name, ...path].map(enc).join("/"), v); };
    if (data == null) return out;
    if (s.root === "doc") { put(["it"], s.local ? pick(data, k => !s.local.includes(k)) : data); return out; }
    if (s.root === "list") {
      if (!Array.isArray(data)) return out;
      for (const item of data) put(["i", idOf(item)], item);
      if (s.order && data.length) put(["order"], data.map(idOf));
      return out;
    }
    for (const [field, v] of Object.entries(data)) {
      if (s.local.includes(field)) continue;
      if (s.dayLists?.includes(field)) for (const [day, list] of Object.entries(v || {})) for (const e of list || []) put([field, day, idOf(e)], e);
      else if (s.maps?.includes(field)) for (const [k, x] of Object.entries(v || {})) put([field, k], x);
      else if (s.lists?.includes(field)) for (const e of v || []) put([field, idOf(e)], e);
      else if (s.readings?.includes(field)) for (const r of v || []) put([field, readingId(r)], r);
      else put([field], v);
    }
    return out;
  }

  // Applies changes [{ id, value, deleted }] to saved data and returns the new data
  function apply(key, data, changes) {
    const s = STORES[key];
    const setIn = (list, id, value, gone, ident) => {
      const at = list.findIndex(x => ident(x) === id);
      if (gone) { if (at >= 0) list.splice(at, 1); }
      else if (at >= 0) list[at] = value;
      else list.push(value);
    };
    let order = null;
    if (s.root === "doc") {
      const c = changes.at(-1), next = c.deleted ? null : c.value;
      return next && s.local ? { ...pick(next, k => !s.local.includes(k)), ...pick(data || {}, k => s.local.includes(k)) } : next;
    }
    let out = data ?? (s.root === "list" ? [] : {});
    for (const { id, value, deleted } of changes) {
      const [, field, a, b] = id.split("/").map(dec);
      if (s.root === "list") {
        if (field === "order") order = deleted ? null : value;
        else setIn(out, a, value, deleted, idOf);
      } else if (s.dayLists?.includes(field)) {
        out[field] ??= {};
        setIn(out[field][a] ??= [], b, value, deleted, idOf);
        if (!out[field][a].length) delete out[field][a];
      } else if (s.maps?.includes(field)) {
        out[field] ??= {};
        if (deleted) delete out[field][a]; else out[field][a] = value;
      } else if (s.lists?.includes(field)) setIn(out[field] ??= [], a, value, deleted, idOf);
      else if (s.readings?.includes(field)) {
        setIn(out[field] ??= [], a, value, deleted, readingId);
        out[field].sort((x, y) => x.date.localeCompare(y.date) || (x.minutes ?? 0) - (y.minutes ?? 0));
      } else if (deleted) delete out[field];
      else out[field] = value;
    }
    if (order) { const at = new Map(order.map((id, i) => [id, i])); out.sort((x, y) => (at.get(idOf(x)) ?? 1e9) - (at.get(idOf(y)) ?? 1e9)); }
    if (s.newestFirst) out.sort((x, y) => String(y.date).localeCompare(String(x.date)));
    return out;
  }

  // ==================== MERGE ====================
  // Compares this browser, the base and the server's news. Changes nothing itself.
  // store: { key: data }, base: { h: { id: hash } }, rows: [{ id, value, deleted }]
  function merge(store, base, rows) {
    const h = { ...base.h }, local = new Map(), changes = {};
    for (const key of KEYS) if (key in store) for (const [id, v] of split(key, store[key])) local.set(id, hash(v));
    const take = row => (changes[keyOf[row.id.split("/")[0]]] ??= []).push(row);
    for (const row of rows) {
      const key = keyOf[row.id.split("/")[0]];
      if (!key || !(key in store)) continue; // from a newer version, or unreadable here
      const mine = local.get(row.id), was = h[row.id], theirs = row.deleted ? undefined : hash(row.value);
      const changedHere = mine !== was;
      if (mine === theirs) { if (theirs === undefined) delete h[row.id]; else h[row.id] = theirs; continue; }
      // Changed here since the last sync, and not a first meeting: keep mine and send it below.
      // But something deleted here and edited elsewhere comes back, so an edit is never lost.
      if (changedHere && was !== undefined && mine !== undefined) { if (theirs === undefined) delete h[row.id]; else h[row.id] = theirs; continue; }
      if (mine === undefined && was !== undefined && theirs === was) continue;
      take(row);
      if (theirs === undefined) { delete h[row.id]; local.delete(row.id); } else { h[row.id] = theirs; local.set(row.id, theirs); }
    }
    const next = { ...store };
    for (const [key, list] of Object.entries(changes)) next[key] = apply(key, structuredClone(store[key]), list);
    // Work out what to send from the result
    const send = [], items = {};
    const hasContent = {};
    for (const key of KEYS) {
      if (!(key in next)) continue;
      const s = STORES[key];
      items[key] = split(key, next[key]);
      for (const id of items[key].keys()) {
        if (s.content === true || s.content?.includes(dec(id.split("/")[1]))) hasContent[s.group] = true;
        if (h[id] !== undefined) hasContent[s.group] = true;
      }
    }
    const gone = {};
    for (const key of KEYS) {
      if (!(key in next)) continue;
      if (hasContent[STORES[key].group]) for (const [id, v] of items[key]) { const x = hash(v); if (h[id] !== x) send.push({ id, value: v, deleted: false, h: x }); }
    }
    for (const id of Object.keys(h)) {
      const key = keyOf[id.split("/")[0]];
      if (!key || !(key in next) || items[key].has(id)) continue;
      (gone[key] ??= []).push(id);
    }
    // Something wiped a lot at once. That may be a mistake, so ask before removing it everywhere.
    const held = [];
    for (const [key, ids] of Object.entries(gone)) {
      const total = Object.keys(h).filter(id => keyOf[id.split("/")[0]] === key).length;
      if (!base.allowRemoval && ids.length > 20 && ids.length > total * 0.3) held.push(...ids);
      else for (const id of ids) send.push({ id, value: null, deleted: true });
    }
    return { next, changed: Object.keys(changes), h, send, held };
  }

  // ==================== THIS BROWSER ====================
  const listeners = new Set();
  let status = { state: "off", email: "", at: null, message: "", held: 0 };
  const cfg = () => {
    const c = window.FIT_CONFIG || {};
    if (c.url && c.key) return c;
    // Someone who already linked SETLOG on this browser has the same details saved
    try { const o = JSON.parse(localStorage.getItem("wt-sb-config")); if (o?.url && o?.anonKey) return { url: o.url, key: o.anonKey }; } catch { /* none */ }
    return null;
  };
  function tell(patch) { status = { ...status, ...patch }; listeners.forEach(f => f(status)); }
  function readBase(user) {
    let b = null;
    try { b = JSON.parse(localStorage.getItem(BASE_KEY)); } catch { /* start again */ }
    if (b && b.user !== user) throw new Error("This browser holds another account's fitness data. Sign in with that account instead.");
    return b || { user, cursor: 0, recent: [], h: {} };
  }
  const writeBase = b => localStorage.setItem(BASE_KEY, JSON.stringify(b));
  // Unreadable data is left out, so a damaged copy is never sent or treated as "all deleted"
  function readStore() {
    const out = {};
    for (const key of KEYS) {
      const raw = localStorage.getItem(key);
      try { out[key] = raw == null ? null : JSON.parse(raw); } catch { /* skip it */ }
    }
    return out;
  }
  function writeStore(next, keys) {
    for (const key of keys) {
      if (next[key] == null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(next[key]));
    }
    // The open page doesn't hear about its own browser's saves, so tell it to reload its copy
    for (const key of keys) window.dispatchEvent(new StorageEvent("storage", { key, newValue: localStorage.getItem(key) }));
  }

  // ==================== SERVER ====================
  let db = null, user = null, loading = null;
  function loadLibrary() {
    return loading ??= new Promise((resolve, reject) => {
      if (window.supabase?.createClient) return resolve();
      const s = document.createElement("script");
      s.src = LIB; s.integrity = LIB_HASH; s.crossOrigin = "anonymous";
      s.onload = resolve;
      s.onerror = () => { loading = null; reject(new TypeError("Failed to fetch")); };
      document.head.append(s);
    });
  }
  async function connect() {
    if (db) return;
    const c = cfg();
    await loadLibrary();
    db ??= window.supabase.createClient(c.url, c.key, { auth: { storageKey: "fit.session", detectSessionInUrl: false } });
    const { data } = await db.auth.getSession();
    user = data.session?.user ?? null;
    db.auth.onAuthStateChange((event, session) => {
      user = session?.user ?? null;
      if (event === "SIGNED_OUT") tell({ state: "signedout", email: "" });
    });
  }
  const ok = ({ data, error }) => { if (error) throw error; return data; };

  async function pull(base) {
    const rows = [], recent = new Set(base.recent);
    let from = Math.max(0, base.cursor - RECENT), top = base.cursor;
    for (;;) {
      const page = ok(await db.from("fit_items").select("id,value,deleted,rev").gt("rev", from).order("rev").limit(PAGE));
      for (const r of page) { if (!recent.has(r.rev)) rows.push(r); top = Math.max(top, r.rev); recent.add(r.rev); }
      if (!page.length) break;
      from = page.at(-1).rev;
      if (page.length < PAGE) break;
    }
    return { rows, top, recent };
  }

  // SETLOG's earlier cloud sync kept each list as one saved text. Bring it over once, and leave the old copy alone.
  async function oldSetlogRows() {
    const { data, error } = await db.from("kv_store").select("key,value").in("key", KEYS.filter(k => STORES[k].group === "workout"));
    if (error) {
      if (/PGRST205|42P01/.test(error.code || "")) return []; // never used
      throw error;
    }
    const rows = [];
    for (const { key, value } of data) {
      try { for (const [id, v] of split(key, typeof value === "string" ? JSON.parse(value) : value)) rows.push({ id, value: v, deleted: false, old: true }); }
      catch { throw new Error("Your older SETLOG cloud copy couldn't be read, so syncing stopped before changing anything."); }
    }
    return rows;
  }

  async function round() {
    let base = readBase(user.id);
    // Data that vanished without being deleted (Safari can clear it) should come back, not be erased everywhere
    for (const key of KEYS) {
      if (STORES[key].root === "doc" || localStorage.getItem(key) != null) continue;
      const ids = Object.keys(base.h).filter(id => keyOf[id.split("/")[0]] === key);
      if (ids.length) { ids.forEach(id => delete base.h[id]); base.cursor = 0; base.recent = []; }
    }
    const first = !base.cursor && !Object.keys(base.h).length;
    const news = await pull(base);
    let rows = news.rows;
    if (first && !rows.some(r => /^(sessions|library|templates)\//.test(r.id))) rows = rows.concat(await oldSetlogRows());

    // From here to writeBase nothing waits, so a save on the page can't slip in between
    if (first && !localStorage.getItem(COPY_KEY)) {
      const copy = Object.fromEntries(KEYS.map(k => [k, localStorage.getItem(k)]).filter(([, v]) => v != null));
      if (Object.keys(copy).length) try { localStorage.setItem(COPY_KEY, JSON.stringify({ at: new Date().toISOString(), copy })); } catch { /* no room: the merge below still keeps every entry */ }
    }
    const m = merge(readStore(), base, rows);
    // Items from the old SETLOG copy aren't on the new table yet, so they still need sending
    const old = rows.filter(r => r.old && m.h[r.id] === hash(r.value));
    for (const r of old) { m.send.push({ id: r.id, value: r.value, deleted: false, h: m.h[r.id] }); delete m.h[r.id]; }
    writeStore(m.next, m.changed);
    base = { user: user.id, cursor: news.top, recent: [...news.recent].filter(r => r > news.top - RECENT), h: m.h };
    writeBase(base);

    for (let i = 0; i < m.send.length; i += CHUNK) {
      const part = m.send.slice(i, i + CHUNK);
      const saved = ok(await db.from("fit_items").upsert(
        part.map(({ id, value, deleted }) => ({ user_id: user.id, id, value, deleted })), { onConflict: "user_id,id" }).select("id,rev"));
      for (const p of part) if (p.deleted) delete base.h[p.id]; else base.h[p.id] = p.h;
      base.recent.push(...saved.map(s => s.rev));
      writeBase(base);
    }
    return m.held.length;
  }

  let running = null, again = false, timer = null;
  async function sync() {
    if (running) { again = true; return running; }
    if (!cfg()) return;
    running = (async () => {
      try {
        // A signed-out visitor never contacts the server
        if (!db && !localStorage.getItem("fit.session")) { tell({ state: "signedout" }); return; }
        await connect();
        if (!user) { tell({ state: "signedout", email: "" }); return; }
        if (status.state !== "ok") tell({ state: "busy", email: user.email });
        const held = navigator.locks ? await navigator.locks.request("fit-sync", round) : await round();
        tell({ state: held ? "held" : "ok", held, email: user.email, at: Date.now(), message: "" });
      } catch (e) {
        const offline = !navigator.onLine || /fetch|network|load failed/i.test(e.message || "");
        tell({ state: offline ? "offline" : "error", message: offline ? "" : e.name === "QuotaExceededError" ? "This browser is out of storage space." : e.message || "Something went wrong." });
        if (!offline) console.warn("Fitness sync:", e);
      }
    })();
    await running;
    running = null; // cleared here, because the part above can finish before "running" is even set
    if (again) { again = false; return sync(); }
  }

  // Pages call this after saving
  function changed() { if (cfg()) { clearTimeout(timer); timer = setTimeout(sync, 1200); } }

  async function signIn(email, password) {
    await connect();
    const data = ok(await db.auth.signInWithPassword({ email, password }));
    user = data.user;
    await sync();
  }
  async function signOut() { if (db) await db.auth.signOut({ scope: "local" }); user = null; tell({ state: "signedout", email: "" }); }

  // Answers to "a lot was removed here"
  async function answerHeld(removeEverywhere) {
    const base = readBase(user.id);
    if (removeEverywhere) base.allowRemoval = true;
    else {
      const store = readStore(), here = new Set(KEYS.flatMap(k => (k in store ? [...split(k, store[k]).keys()] : [])));
      for (const id of Object.keys(base.h)) if (!here.has(id)) delete base.h[id];
      base.cursor = 0; base.recent = [];
    }
    writeBase(base);
    await sync();
  }

  function start() {
    if (!cfg()) return;
    sync();
    document.addEventListener("visibilitychange", () => { if (document.hidden) { if (timer) { clearTimeout(timer); timer = null; sync(); } } else sync(); });
    window.addEventListener("online", sync);
    setInterval(() => { if (!document.hidden) sync(); }, 30000);
  }

  return { start, sync, changed, signIn, signOut, answerHeld, COPY_KEY,
    get status() { return status; }, get ready() { return !!cfg(); },
    onStatus(f) { listeners.add(f); f(status); return () => listeners.delete(f); },
    _test: { split, apply, merge, hash, KEYS } };
})();
