// Keeps food, body and workout data the same on every device you sign in on.
//
// Each browser keeps its own full copy in localStorage, so everything works with no signal. This file
// splits that copy into small items (one food entry, one weigh-in, one workout), and trades only the
// items that changed. "Base" is what this browser and the server last agreed on. Comparing with it
// shows which side changed something, so two devices can add things without erasing each other.
// A day of body data holds numbers from several places, so it is compared field by field. When the same field
// changed in two places, this browser's version stays and the other is kept in "clashes" for the user to choose.
window.FitSync = (() => {
  "use strict";
  const BASE_KEY = "fit_base_v1", COPY_KEY = "fit_before_first_sync", CLASH_KEY = "fit_conflicts_v1", RESTORE_KEY = "fit_restore_v1";
  const LIB = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.58.0/dist/umd/supabase.js";
  const LIB_HASH = "sha384-KX6Y/AMIv9qA8TLCDul2JatZWeyrJVgj3Xu/0r30Nr05xO8md1+wHAgtdsRV9LoE";
  const PAGE = 1000, CHUNK = 400, RECENT = 300, ONE_BY_ONE = 40, MAX_CLASHES = 100;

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
    vitamins_v1: { name: "vitamins", group: "vitamins", content: ["list", "taken"], maps: ["taken"], lists: ["list"], local: ["app"] },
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

  // ==================== ONE DAY, FIELD BY FIELD ====================
  const BY_FIELD = /^body\/(activity|body|tape)\//, LISTS = ["cardio", "lifts"];
  const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
  const short = v => hash(v).slice(0, 8);
  // Each entry of a list, numbered when two are the same
  function entries(list) {
    const seen = {};
    return new Map((Array.isArray(list) ? list : []).map(x => { const h = short(x), n = seen[h] = (seen[h] || 0) + 1; return [n > 1 ? `${h}.${n}` : h, x]; }));
  }
  const mark = (k, v) => v === undefined ? undefined : LISTS.includes(k) && Array.isArray(v) ? [...entries(v).keys()].join(" ") : short(v);
  const marks = v => isObj(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, mark(k, x)])) : undefined;

  // was: the marks both sides last agreed on, or undefined when that isn't known
  function mergeList(mine, theirs, was) {
    const a = entries(mine), b = entries(theirs), old = new Set(was ? was.split(" ") : []);
    const keep = [...a].filter(([h]) => b.has(h) || !old.has(h)).map(([, x]) => x);
    const spot = x => x?.at ? `${x.at} ${x.kind ?? ""}` : null, taken = new Map(keep.map(x => [spot(x), x]));
    for (const [h, x] of b) {
      if (a.has(h) || old.has(h)) continue;
      const same = spot(x) && taken.get(spot(x));
      if (!same) keep.push(x);
      else if (x.gone) same.gone = true; // removed there, so it isn't brought back
    }
    return keep.sort((x, y) => String(x?.at || "99").localeCompare(String(y?.at || "99")));
  }
  function mergeDay(mine, theirs, was, theirsWins) {
    const value = {}, kept = {}, other = {};
    for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
      const a = mine[k], b = theirs[k], ha = mark(k, a), hb = mark(k, b);
      let v;
      if (ha === hb) v = a;
      else if (was && ha === was[k]) v = b;
      else if (was && hb === was[k]) v = a;
      else if (LISTS.includes(k)) v = mergeList(structuredClone(a ?? []), structuredClone(b ?? []), was?.[k]);
      else if (a == null || b == null) v = a ?? b;
      else { v = theirsWins ? b : a; kept[k] = v; other[k] = theirsWins ? a : b; }
      if (v !== undefined) value[k] = v;
    }
    return { value, clash: Object.keys(other).length ? { kept, other } : null };
  }

  // ==================== MERGE ====================
  // Compares this browser, the base and the server's news. Changes nothing itself.
  // store: { key: data }, base: { h: { id: hash }, f: { id: marks } }, rows: [{ id, value, deleted }]
  function merge(store, base, rows) {
    const h = { ...base.h }, f = { ...base.f }, local = new Map(), values = new Map(), changes = {}, clashes = [];
    for (const key of KEYS) if (key in store) for (const [id, v] of split(key, store[key])) {
      const x = hash(v);
      local.set(id, x); values.set(id, v);
      // A base from before days were compared by field: nothing changed here, so this is what was agreed
      if (!f[id] && h[id] === x && BY_FIELD.test(id)) f[id] = marks(v);
    }
    const agree = (id, x, v) => { if (x === undefined) { delete h[id]; delete f[id]; } else { h[id] = x; if (BY_FIELD.test(id)) f[id] = marks(v); } };
    const take = row => (changes[keyOf[row.id.split("/")[0]]] ??= []).push(row);
    for (const row of rows) {
      const key = keyOf[row.id.split("/")[0]];
      if (!key || !(key in store)) continue; // from a newer version, or unreadable here
      const mine = local.get(row.id), was = h[row.id], theirs = row.deleted ? undefined : hash(row.value);
      const changedHere = mine !== was;
      if (mine === theirs) { agree(row.id, theirs, row.value); continue; }
      if (BY_FIELD.test(row.id) && changedHere && mine !== undefined && theirs !== undefined && theirs !== was && isObj(row.value) && isObj(values.get(row.id))) {
        const m = mergeDay(values.get(row.id), row.value, was === undefined ? undefined : f[row.id], was === undefined), x = hash(m.value);
        if (m.clash) clashes.push({ id: row.id, ...m.clash });
        agree(row.id, theirs, row.value);
        if (x !== mine) { take({ id: row.id, value: m.value, deleted: false }); local.set(row.id, x); }
        continue;
      }
      // Changed here since the last sync, and not a first meeting: keep mine and send it below.
      // But something deleted here and edited elsewhere comes back, so an edit is never lost.
      if (changedHere && was !== undefined && mine !== undefined) {
        const own = values.get(row.id);
        if (theirs !== undefined && theirs !== was && !/\/order$|^profile\//.test(row.id) && !(row.id === "active/it" && own?.id === row.value?.id)) clashes.push({ id: row.id, kept: own, other: row.value });
        agree(row.id, theirs, row.value);
        continue;
      }
      if (mine === undefined && was !== undefined && theirs === was) continue;
      take(row);
      agree(row.id, theirs, row.value);
      if (theirs === undefined) local.delete(row.id); else local.set(row.id, theirs);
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
    // So does losing the whole of one kind, such as every workout or every tape measurement.
    const held = [], known = {}, count = (o, k) => { o[k] = (o[k] || 0) + 1; };
    for (const id of Object.keys(h)) if (!isOrder(id)) { count(known, id.split("/")[0]); count(known, kindOf(id)); }
    for (const [key, ids] of Object.entries(gone)) {
      const lost = ids.filter(id => !isOrder(id)), by = {}, hold = new Set();
      for (const id of lost) count(by, kindOf(id));
      if (lost.length > 20 && lost.length > known[STORES[key].name] * 0.3) lost.forEach(id => hold.add(kindOf(id)));
      for (const [kind, n] of Object.entries(by)) if (kind.includes("/") && n > 1 && n === known[kind] && (n > 4 || ![...items[key].keys()].some(id => kindOf(id) === kind))) hold.add(kind);
      for (const id of ids) {
        // The user said yes to exactly these versions. Anything changed since is asked about again.
        if ((isOrder(id) ? hold.size : hold.has(kindOf(id))) && base.allowRemoval?.[id] !== h[id]) held.push(id);
        else send.push({ id, value: null, deleted: true });
      }
    }
    return { next, changed: Object.keys(changes), h, f, send, held, clashes };
  }
  const isOrder = id => id.endsWith("/order");
  // What sort of thing an item is: "sessions/i", "body/tape", "food/diary". A single setting is its own kind, with no slash.
  const kindOf = id => { const p = id.split("/"); return p.length > 2 ? `${p[0]}/${p[1]}` : p.join(" "); };
  const KIND_NAMES = { "sessions/i": "workouts", "templates/i": "templates", "library/i": "exercises", "food/diary": "food entries", "food/weights": "weights on the Food page", "food/coachWeights": "copied weights",
    "food/customFoods": "your own foods", "food/recipes": "recipes", "body/body": "weigh-ins", "body/activity": "days of steps, sleep and activity", "body/tape": "measurements", "body/bp": "blood pressure readings", "vitamins/list": "vitamins", "vitamins/taken": "vitamin ticks" };

  // ==================== THIS BROWSER ====================
  const listeners = new Set();
  let status = { state: "off", email: "", at: null, message: "", held: 0, groups: [], clashes: 0 };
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
  const readList = key => { try { const l = JSON.parse(localStorage.getItem(key)); return Array.isArray(l) ? l : []; } catch { return []; } };
  const conflicts = () => readList(CLASH_KEY);
  // Saved before anything is overwritten. If there's no room for it, the sync stops instead.
  function noteClashes(found) {
    const old = conflicts(), keyFor = c => hash([c.id, c.other]), have = new Set(old.map(c => c.key));
    const fresh = found.map(c => ({ key: keyFor(c), at: new Date().toISOString(), ...c })).filter(c => !have.has(c.key));
    if (fresh.length) localStorage.setItem(CLASH_KEY, JSON.stringify([...old, ...fresh].slice(-MAX_CLASHES)));
  }
  // The user picked a version. useOther puts the other one in place of what's here now.
  function settle(clashKey, useOther) {
    const list = conflicts(), c = list.find(x => x.key === clashKey);
    if (!c) return;
    if (useOther) {
      const key = keyOf[c.id.split("/")[0]], store = readStore();
      if (!(key in store)) throw new Error("The saved data on this device can't be read, so nothing was changed.");
      const now = split(key, store[key]).get(c.id), value = BY_FIELD.test(c.id) ? { ...now, ...c.other } : c.other;
      writeStore({ [key]: apply(key, store[key], [{ id: c.id, value, deleted: false }]) }, [key]);
    }
    localStorage.setItem(CLASH_KEY, JSON.stringify(list.filter(x => x.key !== clashKey)));
    tell({ clashes: list.length - 1 });
    changed();
  }

  function writeStore(next, keys) {
    for (const key of keys) {
      if (next[key] == null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(next[key]));
    }
    // The open page doesn't hear about its own browser's saves, so tell it to reload its copy
    for (const key of keys) window.dispatchEvent(new StorageEvent("storage", { key, newValue: localStorage.getItem(key) }));
  }

  // ==================== RESTORING EVERYTHING ====================
  // What was here is copied first. "working" means a restore was cut off, so the next page to open puts it back.
  const readRestore = () => { try { const c = JSON.parse(localStorage.getItem(RESTORE_KEY)); return c && isObj(c.raw) ? c : null; } catch { return null; } };
  const locked = job => navigator.locks ? navigator.locks.request("fit-sync", job) : Promise.resolve().then(job);
  function putBack(raw) {
    const keys = Object.keys(raw).filter(k => KEYS.includes(k));
    for (const k of keys) localStorage.removeItem(k); // makes the room the old copy needs
    for (const k of keys) if (raw[k] != null) localStorage.setItem(k, raw[k]);
    for (const k of keys) window.dispatchEvent(new StorageEvent("storage", { key: k, newValue: raw[k] }));
  }
  function finishRestore() {
    const c = readRestore();
    if (c?.state !== "working") return;
    putBack(c.raw);
    localStorage.removeItem(RESTORE_KEY);
  }
  // next: { key: data } for the keys to replace. Nothing syncs until it's done.
  const restore = next => locked(() => {
    finishRestore();
    const keys = Object.keys(next).filter(k => KEYS.includes(k)), raw = Object.fromEntries(keys.map(k => [k, localStorage.getItem(k)])), copy = { state: "working", at: new Date().toISOString(), raw };
    try {
      localStorage.setItem(RESTORE_KEY, JSON.stringify(copy));
      if (hash(readRestore()) !== hash(copy)) throw new Error("copy");
    } catch { throw new Error("There isn't room in this browser for a safety copy, so nothing was changed."); }
    try { writeStore(next, keys); }
    catch (e) {
      console.warn("Restore:", e);
      putBack(raw); localStorage.removeItem(RESTORE_KEY);
      throw new Error("The restore didn't fit in this browser, so everything was put back.");
    }
    localStorage.setItem(RESTORE_KEY, JSON.stringify({ ...copy, state: "done" }));
    changed();
  });
  const undoRestore = () => locked(() => {
    const c = readRestore();
    if (!c) throw new Error("There's no restore to undo on this device.");
    putBack(c.raw);
    localStorage.removeItem(RESTORE_KEY);
    changed();
  });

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

  // Saves items without undoing a change that reached the server after this browser last read it.
  // Returns true if one had changed, so the round runs again with the new version.
  async function upload(items, base, top) {
    let missed = false;
    const table = () => db.from("fit_items"), row = ({ id, value, deleted }) => ({ user_id: user.id, id, value, deleted });
    const done = (part, saved) => {
      const revs = new Map(saved.map(s => [s.id, s.rev]));
      for (const p of part) {
        if (!revs.has(p.id)) continue;
        if (p.deleted) { delete base.h[p.id]; delete base.f[p.id]; if (base.allowRemoval) delete base.allowRemoval[p.id]; }
        else { base.h[p.id] = p.h; if (BY_FIELD.test(p.id)) base.f[p.id] = marks(p.value); }
        base.recent.push(revs.get(p.id));
      }
      writeBase(base);
      return part.filter(p => !revs.has(p.id));
    };
    const fresh = items.filter(p => !p.deleted && base.h[p.id] === undefined), known = items.filter(p => p.deleted || base.h[p.id] !== undefined);
    for (let i = 0; i < fresh.length; i += CHUNK) {
      const part = fresh.slice(i, i + CHUNK);
      // New ones are only added. One that turns out to be there already goes through the check below.
      known.push(...done(part, ok(await table().upsert(part.map(row), { onConflict: "user_id,id", ignoreDuplicates: true }).select("id,rev"))));
    }
    if (known.length <= ONE_BY_ONE) {
      for (let i = 0; i < known.length; i += 8) {
        const part = known.slice(i, i + 8);
        const saved = await Promise.all(part.map(async p => ok(await table().update({ value: p.value, deleted: p.deleted }).eq("id", p.id).lte("rev", top).select("id,rev"))));
        if (done(part, saved.flat()).length) missed = true;
      }
      return missed;
    }
    // A big change, such as a new file: look for news just before each batch, because one request an item would take minutes
    for (let i = 0; i < known.length; i += CHUNK) {
      const own = new Set(base.recent), news = new Set(ok(await table().select("id,rev").gt("rev", top).order("rev").limit(PAGE)).filter(r => !own.has(r.rev)).map(r => r.id));
      const part = known.slice(i, i + CHUNK).filter(p => !news.has(p.id));
      if (part.length < Math.min(CHUNK, known.length - i)) missed = true;
      if (part.length) done(part, ok(await table().upsert(part.map(row), { onConflict: "user_id,id" }).select("id,rev")));
    }
    return missed;
  }

  async function round() {
    for (let i = 0; i < 4; i++) {
      const { held, missed } = await once();
      if (!missed) return held;
    }
    throw new Error("Another device kept saving at the same time. This will try again soon.");
  }
  async function once() {
    finishRestore();
    let base = readBase(user.id);
    // Data that vanished without being deleted (Safari can clear it) should come back, not be erased everywhere
    for (const key of KEYS) {
      if (STORES[key].root === "doc" || localStorage.getItem(key) != null) continue;
      const ids = Object.keys(base.h).filter(id => keyOf[id.split("/")[0]] === key);
      if (ids.length) { ids.forEach(id => { delete base.h[id]; if (base.f) delete base.f[id]; }); base.cursor = 0; base.recent = []; }
    }
    const first = !base.cursor && !Object.keys(base.h).length;
    // An older version of this page skips items it doesn't know, but still counts them as seen. So the first sync after
    // something new is added reads everything again.
    if (base.stores !== KEYS.length) { base.cursor = 0; base.recent = []; }
    const news = await pull(base);
    let rows = news.rows;
    if (first && !rows.some(r => /^(sessions|library|templates)\//.test(r.id))) rows = rows.concat(await oldSetlogRows());

    // From here to writeBase nothing waits, so a save on the page can't slip in between
    if (first && !localStorage.getItem(COPY_KEY)) {
      const copy = Object.fromEntries(KEYS.map(k => [k, localStorage.getItem(k)]).filter(([, v]) => v != null));
      if (Object.keys(copy).length) try { localStorage.setItem(COPY_KEY, JSON.stringify({ at: new Date().toISOString(), copy })); } catch { throw new Error("There isn't room in this browser for a safety copy, so nothing was synced."); }
    }
    const m = merge(readStore(), base, rows);
    // Items from the old SETLOG copy aren't on the new table yet, so they still need sending
    const old = rows.filter(r => r.old && m.h[r.id] === hash(r.value));
    for (const r of old) { m.send.push({ id: r.id, value: r.value, deleted: false, h: m.h[r.id] }); delete m.h[r.id]; }
    noteClashes(m.clashes);
    writeStore(m.next, m.changed);
    base = { user: user.id, stores: KEYS.length, cursor: news.top, recent: [...news.recent].filter(r => r > news.top - RECENT), h: m.h, f: m.f, ...(base.allowRemoval && m.send.some(p => p.deleted) ? { allowRemoval: base.allowRemoval } : {}) };
    writeBase(base);

    const missed = await upload(m.send, base, news.top);
    return { missed, held: m.held.map(id => [id, m.h[id]]) };
  }

  // What is waiting for a yes or no, by kind, with the days it covers
  let waiting = [];
  async function describe(held) {
    const by = {};
    for (const [id] of held) if (!isOrder(id)) (by[kindOf(id)] ??= []).push(id);
    const dates = {};
    // A workout's date is inside it, so ask the server. Without an answer the dates are left out.
    if (by["sessions/i"]) try { for (const r of ok(await db.from("fit_items").select("id,value").like("id", "sessions/i/%").limit(PAGE))) dates[r.id] = String(r.value?.date || "").slice(0, 10); } catch { /* the count is enough */ }
    return Object.entries(by).map(([kind, ids]) => {
      const days = ids.map(id => dates[id] || /\d{4}-\d\d-\d\d/.exec(id)?.[0]).filter(Boolean).sort();
      return { name: KIND_NAMES[kind] || "settings", count: ids.length, from: days[0] || null, to: days.at(-1) || null };
    }).sort((x, y) => y.count - x.count);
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
        const held = await locked(round), groups = held.length ? await describe(held) : [];
        waiting = held;
        tell({ state: held.length ? "held" : "ok", held: held.length, groups, clashes: conflicts().length, email: user.email, at: Date.now(), message: "" });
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
    if (removeEverywhere) base.allowRemoval = Object.fromEntries(waiting); // only what was shown, in the version that was shown
    else {
      const store = readStore(), here = new Set(KEYS.flatMap(k => (k in store ? [...split(k, store[k]).keys()] : [])));
      for (const id of Object.keys(base.h)) if (!here.has(id)) { delete base.h[id]; if (base.f) delete base.f[id]; }
      base.cursor = 0; base.recent = [];
    }
    writeBase(base);
    await sync();
  }

  function start() {
    locked(finishRestore).catch(e => console.warn("Restore:", e));
    if (!cfg()) return;
    sync();
    document.addEventListener("visibilitychange", () => { if (document.hidden) { if (timer) { clearTimeout(timer); timer = null; sync(); } } else sync(); });
    window.addEventListener("online", sync);
    setInterval(() => { if (!document.hidden) sync(); }, 30000);
  }

  return { start, sync, changed, signIn, signOut, answerHeld, conflicts, settle, restore, undoRestore, readStore, split, apply, hash, COPY_KEY, KEYS, STORES, kindOf, KIND_NAMES,
    get lastRestore() { const c = readRestore(); return c?.state === "done" ? c.at : null; },
    get status() { return status; }, get ready() { return !!cfg(); },
    onStatus(f) { listeners.add(f); f(status); return () => listeners.delete(f); },
    _test: { split, apply, merge, mergeDay, hash, KEYS } };
})();
