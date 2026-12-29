// Run: node --test fitness/sync.test.mjs
// Runs sync.js in pretend browsers against a pretend server. All numbers are made up and nothing uses the network.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const code = readFileSync(new URL("./sync.js", import.meta.url), "utf8");
const copy = x => (x == null ? null : JSON.parse(JSON.stringify(x)));
const DAY = "2026-03-02", ACT = `body/activity/${DAY}`, empty = { kcal: null, active: null, rhr: null };

// The same rules as fit_items: every write gets the next rev
class Server {
  rows = new Map(); rev = 0; writes = 0; before = null; reply = null;
  put(id, value, deleted = false) { const r = { id, value: copy(value), deleted, rev: ++this.rev }; this.rows.set(id, r); return r; }
  client() {
    const server = this;
    const from = table => {
      const q = { tests: [], op: "select" };
      const run = async () => {
        if (table !== "fit_items") return { data: [], error: null };
        const hits = r => q.tests.every(t => t(r));
        if (q.op === "select") return { data: [...server.rows.values()].filter(hits).sort((a, b) => a.rev - b.rev).slice(0, q.max ?? 1000).map(copy), error: null };
        await server.before?.(q); // something else can happen just before a write lands
        const n = server.writes++;
        if (server.refuse?.(n)) return { data: null, error: { message: "refused for the test" } };
        let data;
        if (q.op === "update") data = [...server.rows.values()].filter(hits).map(r => server.put(r.id, q.value.value, q.value.deleted));
        else data = q.value.filter(r => !(q.skip && server.rows.has(r.id))).map(r => server.put(r.id, r.value, r.deleted));
        if (server.lose?.(n)) throw new TypeError("Failed to fetch");
        return { data: data.map(copy), error: null };
      };
      const api = {
        select: () => api, order: () => api, limit: n => (q.max = n, api),
        gt: (k, v) => (q.tests.push(r => r[k] > v), api), lte: (k, v) => (q.tests.push(r => r[k] <= v), api), eq: (k, v) => (q.tests.push(r => k === "user_id" || r[k] === v), api),
        in: (k, l) => (q.tests.push(r => l.includes(r[k])), api), like: (k, v) => (q.tests.push(r => String(r[k]).startsWith(v.replace(/%$/, ""))), api),
        upsert: (value, o) => (Object.assign(q, { op: "insert", value: [value].flat(), skip: o?.ignoreDuplicates }), api), update: value => (Object.assign(q, { op: "update", value }), api),
        then: (a, b) => run().then(a, b)
      };
      return api;
    };
    return { from, auth: { getSession: async () => ({ data: { session: { user: { id: "u1", email: "demo@example.test" } } } }), onAuthStateChange() {}, signOut: async () => {} } };
  }
}

function browser(server, saved = {}, source = code) {
  const store = new Map([["fit.session", "1"], ...Object.entries(saved).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)])]);
  const b = { store, full: () => false };
  const w = {
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => { if (b.full(k, v)) throw new DOMException("full", "QuotaExceededError"); store.set(k, String(v)); }, removeItem: k => store.delete(k), key: i => [...store.keys()][i], get length() { return store.size; } },
    navigator: { onLine: true }, document: { addEventListener() {}, hidden: false }, console: { ...console, warn() {} }, structuredClone, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0,
    StorageEvent: class { constructor(type, o) { Object.assign(this, { type }, o); } }, dispatchEvent() {}, addEventListener() {}, FIT_CONFIG: { url: "http://test.invalid", key: "public" }, supabase: { createClient: () => server.client() }
  };
  w.window = w;
  vm.runInContext(source, vm.createContext(w));
  return Object.assign(b, {
    sync: async () => { await w.FitSync.sync(); return w.FitSync.status; }, api: w.FitSync,
    get: k => copy(JSON.parse(store.get(k) ?? "null")), set: (k, v) => store.set(k, JSON.stringify(v)),
    edit(k, f) { const v = b.get(k) ?? {}; b.set(k, f(v) ?? v); }
  });
}
const body = (more = {}) => ({ app: "coach", body: {}, activity: {}, tape: {}, bp: [], stepGoal: 9000, ...more });
const run30 = { at: null, kind: "Run", min: 30, typed: true };
const addRun = b => b.edit("coach_v1", c => { const d = c.activity[DAY]; c.activity[DAY] = { ...d, cardio: [...(d.cardio || []), run30] }; });
async function agreed(day = { steps: 6000, ...empty }) {
  const server = new Server(), a = browser(server, { coach_v1: body({ activity: { [DAY]: day } }) }), b = browser(server);
  await a.sync(); await b.sync();
  assert.deepEqual(b.get("coach_v1").activity[DAY], day);
  return { server, a, b };
}
const workouts = n => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, date: `2026-01-${String(i % 28 + 1).padStart(2, "0")}T17:00:00.000Z`, exercises: [] })).sort((x, y) => y.date.localeCompare(x.date));
const alive = (server, start) => [...server.rows.values()].filter(r => !r.deleted && r.id.startsWith(start)).length;

test("steps from the phone and a run typed offline both survive", async () => {
  const { server, a, b } = await agreed();
  server.put(ACT, { ...server.rows.get(ACT).value, steps: 9000, quarters: [1, 2] });
  addRun(b);
  await b.sync(); await a.sync();
  for (const day of [server.rows.get(ACT).value, a.get("coach_v1").activity[DAY], b.get("coach_v1").activity[DAY]]) {
    assert.equal(day.steps, 9000);
    assert.deepEqual(day.cardio, [run30]);
    assert.deepEqual(day.quarters, [1, 2]);
  }
});

test("the same thing in the other order", async () => {
  const { server, a, b } = await agreed();
  addRun(b); await b.sync();
  server.put(ACT, { ...server.rows.get(ACT).value, steps: 9000 });
  await a.sync(); await b.sync();
  for (const d of [a, b]) assert.deepEqual([d.get("coach_v1").activity[DAY].steps, d.get("coach_v1").activity[DAY].cardio.length], [9000, 1]);
});

test("the phone writes between this browser's read and its save", async () => {
  const { server, b } = await agreed();
  addRun(b);
  server.before = () => { server.before = null; server.put(ACT, { ...server.rows.get(ACT).value, steps: 9000 }); };
  assert.equal((await b.sync()).state, "ok");
  assert.deepEqual([server.rows.get(ACT).value.steps, server.rows.get(ACT).value.cardio.length], [9000, 1]);
  assert.equal(b.get("coach_v1").activity[DAY].steps, 9000);
});

test("workouts added to the same day on two devices are both kept, and a removed one stays removed", async () => {
  const first = { at: "07:00", kind: "Run", min: 20 }, { server, a, b } = await agreed({ steps: 6000, ...empty, cardio: [first] });
  a.edit("coach_v1", c => { c.activity[DAY].cardio = [{ at: "18:00", kind: "Ride", min: 40 }]; }); // removed the first, added one
  addRun(b);
  await a.sync(); await b.sync(); await a.sync();
  assert.deepEqual(server.rows.get(ACT).value.cardio.map(c => c.kind + c.min).sort(), ["Ride40", "Run30"]);
  assert.deepEqual(a.get("coach_v1").activity, b.get("coach_v1").activity);
});

test("the same field changed twice keeps this device's number and offers the other", async () => {
  const { server, a, b } = await agreed();
  a.edit("coach_v1", c => { c.activity[DAY].steps = 7000; }); b.edit("coach_v1", c => { c.activity[DAY].steps = 8000; });
  await a.sync(); await b.sync();
  assert.equal(server.rows.get(ACT).value.steps, 8000);
  const [clash] = b.api.conflicts();
  assert.deepEqual([clash.kept.steps, clash.other.steps], [8000, 7000]);
  b.api.settle(clash.key, true); await b.sync(); await a.sync();
  assert.equal(a.get("coach_v1").activity[DAY].steps, 7000);
  assert.equal(b.api.conflicts().length, 0);
});

test("null, zero and missing aren't mixed up", async () => {
  const { server, b } = await agreed({ steps: 0, ...empty });
  server.put(ACT, { steps: 0, kcal: 0, active: null, rhr: 55 });
  addRun(b); await b.sync();
  assert.deepEqual(server.rows.get(ACT).value, { steps: 0, kcal: 0, active: null, rhr: 55, cardio: [run30] });
});

test("a browser last used before this version loses nothing", async () => {
  const { server, b } = await agreed();
  b.edit("fit_base_v1", base => { delete base.f; });
  server.put(ACT, { ...server.rows.get(ACT).value, steps: 9000, rhr: 55 });
  addRun(b); await b.sync();
  const day = server.rows.get(ACT).value, seen = [day.steps, ...b.api.conflicts().map(c => c.other.steps)];
  assert.ok(seen.includes(9000), "the phone's number is kept or offered");
  assert.deepEqual([day.rhr, day.cardio.length], [55, 1]);
});

test("a food entry edited in two places offers the other version", async () => {
  const server = new Server(), food = cal => ({ diary: { [DAY]: [{ id: "e1", name: "Demo", cal }] }, weights: {} });
  const a = browser(server, { macroscale_v1: food(100) }), b = browser(server);
  await a.sync(); await b.sync(); a.set("macroscale_v1", food(200)); b.set("macroscale_v1", food(300));
  await a.sync(); await b.sync();
  assert.equal(server.rows.get(`food/diary/${DAY}/e1`).value.cal, 300);
  assert.equal(b.api.conflicts()[0].other.cal, 200);
});

test("deleted here but edited elsewhere comes back", async () => {
  const { server, a, b } = await agreed();
  a.edit("coach_v1", c => { c.activity[DAY].steps = 7000; }); b.edit("coach_v1", c => { delete c.activity[DAY]; });
  await a.sync(); await b.sync();
  assert.equal(b.get("coach_v1").activity[DAY].steps, 7000);
  assert.equal(server.rows.get(ACT).deleted, false);
});

// ---------- Removing a lot ----------
for (const n of [2, 20, 21]) test(`removing ${n} of ${n} workouts asks first`, async () => {
  const server = new Server(), b = browser(server, { "workout-sessions": workouts(n) });
  await b.sync(); b.set("workout-sessions", []);
  const s = await b.sync();
  assert.equal(s.state, "held");
  assert.equal(alive(server, "sessions/"), n);
  assert.deepEqual([s.groups[0].name, s.groups[0].count, s.groups[0].from, s.groups[0].to], ["workouts", n, "2026-01-01", `2026-01-${String(n).padStart(2, "0")}`]);
});

test("all 15 tape measurements among hundreds of days asks first", async () => {
  const day = i => new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10), fill = (n, v) => Object.fromEntries(Array.from({ length: n }, (_, i) => [day(i), v(i)]));
  const server = new Server(), b = browser(server, { coach_v1: body({ activity: fill(400, i => ({ steps: 5000 + i, ...empty })), tape: fill(15, i => ({ waist: 80 + i })) }) });
  await b.sync(); b.edit("coach_v1", c => { c.tape = {}; });
  const s = await b.sync();
  assert.deepEqual([s.state, s.groups.length, s.groups[0].name, s.groups[0].count], ["held", 1, "measurements", 15]);
  assert.equal(alive(server, "body/tape/"), 15);
});

test("ordinary deletes and finishing a workout don't ask", async () => {
  const server = new Server(), b = browser(server, { "workout-sessions": workouts(10), "active-session": { id: "live", date: "2026-01-20", exercises: [] } });
  await b.sync(); b.edit("workout-sessions", l => l.slice(3)); b.store.delete("active-session");
  assert.equal((await b.sync()).state, "ok");
  assert.deepEqual([alive(server, "sessions/"), alive(server, "active/")], [7, 0]);
  const one = browser(new Server(), { "workout-sessions": workouts(1) });
  await one.sync(); one.set("workout-sessions", []);
  assert.equal((await one.sync()).state, "ok", "deleting your only workout is one delete");
});

test("exactly 30% of a list isn't held, and just over is", async () => {
  for (const [gone, state] of [[30, "ok"], [31, "held"]]) {
    const b = browser(new Server(), { "workout-sessions": workouts(100) });
    await b.sync(); b.edit("workout-sessions", l => l.slice(gone));
    assert.equal((await b.sync()).state, state, `${gone} of 100`);
  }
});

test("yes removes only what was shown", async () => {
  const server = new Server(), b = browser(server, { "workout-sessions": workouts(20) });
  await b.sync(); b.set("workout-sessions", []); await b.sync();
  server.put("sessions/i/w3", { ...workouts(20).find(w => w.id === "w3"), note: "edited elsewhere" });
  await b.api.answerHeld(true);
  assert.deepEqual(b.get("workout-sessions").map(w => w.id), ["w3"]);
  assert.equal(alive(server, "sessions/"), 1);
});

test("no brings them back and keeps newer edits", async () => {
  const server = new Server(), b = browser(server, { "workout-sessions": workouts(20) });
  await b.sync(); b.set("workout-sessions", [{ id: "new", date: "2026-02-01T10:00:00.000Z", exercises: [] }]);
  assert.equal((await b.sync()).state, "held");
  await b.api.answerHeld(false);
  assert.equal(b.get("workout-sessions").length, 21);
  assert.equal(alive(server, "sessions/"), 21);
  assert.equal(b.api.status.state, "ok");
});

test("cleared, missing or unreadable data never deletes anything online", async () => {
  for (const wipe of [b => { for (const k of [...b.store.keys()]) if (k !== "fit.session") b.store.delete(k); }, b => b.store.delete("workout-sessions"), b => b.store.set("workout-sessions", '[{"id":')]) {
    const server = new Server(), b = browser(server, { "workout-sessions": workouts(20), coach_v1: body({ activity: { [DAY]: { steps: 1, ...empty } } }) });
    await b.sync(); wipe(b); await b.sync();
    assert.equal(alive(server, "sessions/"), 20);
    if (b.store.get("workout-sessions") !== '[{"id":') assert.equal(b.get("workout-sessions").length, 20);
  }
});

// ---------- Things going wrong ----------
test("a batch that fails is sent again, without repeats", async () => {
  const server = new Server(), b = browser(server, { "workout-sessions": workouts(401) });
  server.refuse = n => n === 1;
  assert.equal((await b.sync()).state, "error");
  assert.equal(alive(server, "sessions/"), 400);
  assert.equal((await b.sync()).state, "ok");
  assert.equal(alive(server, "sessions/"), 401);
  const rev = server.rev; await b.sync(); assert.equal(server.rev, rev, "nothing left to send");
});

test("a lost reply settles by itself", async () => {
  const { server, a, b } = await agreed();
  addRun(b); server.lose = n => (server.lose = null, true);
  await b.sync(); await b.sync(); await a.sync();
  assert.equal(server.rows.get(ACT).value.cardio.length, 1);
  assert.deepEqual(a.get("coach_v1").activity, b.get("coach_v1").activity);
  assert.equal(b.api.conflicts().length, 0);
});

test("running out of storage never loses the phone's numbers or claims success", async () => {
  for (const key of ["fit_base_v1", "coach_v1"]) {
    const { server, b } = await agreed();
    addRun(b); server.put(ACT, { ...server.rows.get(ACT).value, steps: 9000 });
    b.full = k => k === key;
    assert.equal((await b.sync()).state, "error");
    b.full = () => false;
    assert.equal((await b.sync()).state, "ok");
    assert.deepEqual([server.rows.get(ACT).value.steps, server.rows.get(ACT).value.cardio.length], [9000, 1], key);
  }
});

test("no room for the first safety copy stops before changing anything", async () => {
  const server = new Server(); server.put(ACT, { steps: 5, ...empty });
  const mine = body({ activity: { [DAY]: { steps: 9, ...empty } } }), b = browser(server, { coach_v1: mine });
  b.full = k => k === "fit_before_first_sync";
  assert.equal((await b.sync()).state, "error");
  assert.deepEqual(b.get("coach_v1"), mine);
});

// ---------- Restoring everything ----------
test("a restore keeps a copy, and can be undone", async () => {
  const b = browser(new Server(), { coach_v1: body({ stepGoal: 5000 }) });
  await b.api.restore({ coach_v1: body({ stepGoal: 7000 }), "workout-sessions": workouts(2) });
  assert.deepEqual([b.get("coach_v1").stepGoal, b.get("workout-sessions").length], [7000, 2]);
  await b.api.undoRestore();
  assert.deepEqual([b.get("coach_v1").stepGoal, b.store.has("workout-sessions")], [5000, false]);
});

test("a restore that fails or is cut off puts everything back", async () => {
  const start = { coach_v1: body({ stepGoal: 5000, tape: { [DAY]: { waist: 80 } } }), "workout-sessions": workouts(3) }, next = { coach_v1: body({ stepGoal: 7000 }), "workout-sessions": workouts(1) };
  let b = browser(new Server(), start), hits = 0;
  b.full = k => k === "workout-sessions" && !hits++;
  await assert.rejects(b.api.restore(next));
  assert.deepEqual([b.get("coach_v1"), b.get("workout-sessions")], [start.coach_v1, start["workout-sessions"]]);

  b = browser(new Server(), start); // no room for the copy
  b.full = k => k === "fit_restore_v1";
  await assert.rejects(b.api.restore(next), /room/);
  assert.deepEqual(b.get("coach_v1"), start.coach_v1);

  const server = new Server(); // the page closed halfway through
  b = browser(server, { ...start, coach_v1: next.coach_v1, fit_restore_v1: { state: "working", at: "x", raw: { coach_v1: JSON.stringify(start.coach_v1), "workout-sessions": JSON.stringify(start["workout-sessions"]) } } });
  await b.sync();
  assert.deepEqual(b.get("coach_v1"), start.coach_v1);
  assert.equal(server.rows.get("body/stepGoal").value, 5000, "the half-finished copy is never sent");
});

const vits = (taken = {}) => ({ list: [{ id: "d1", name: "Demo D", from: DAY }, { id: "c1", name: "Demo C", from: DAY }], taken });
const tick = (b, id, n) => b.edit("vitamins_v1", v => { (v.taken ??= {})[`${DAY}_${id}`] = n; });
test("vitamins ticked on two devices are both kept, and unticking travels without questions", async () => {
  const server = new Server(), a = browser(server, { vitamins_v1: vits() }), b = browser(server);
  await a.sync(); await b.sync();
  tick(a, "d1", 1); tick(b, "c1", 1); await a.sync(); await b.sync(); await a.sync();
  for (const x of [a, b]) assert.deepEqual(x.get("vitamins_v1").taken, { [`${DAY}_d1`]: 1, [`${DAY}_c1`]: 1 });
  tick(a, "d1", 0); tick(a, "c1", 0); await a.sync();
  const s = await b.sync();
  assert.deepEqual(b.get("vitamins_v1").taken, { [`${DAY}_d1`]: 0, [`${DAY}_c1`]: 0 });
  assert.equal(s.state, "ok"); assert.equal(s.clashes, 0); assert.equal(b.get("vitamins_v1").list.length, 2);
});
test("a device on the older page catches up on vitamins once it updates, and nothing else changes", async () => {
  const older = code.replace(/ +vitamins_v1: \{[^\n]*\n/, "").replace(/ +if \(base\.stores [^\n]*\n/, "").replace("stores: KEYS.length, ", "");
  assert.ok(!older.includes("vitamins_v1:") && !older.includes("base.stores"));
  const { server, a, b } = await agreed(), old = browser(server, Object.fromEntries(b.store), older);
  a.set("vitamins_v1", vits({ [`${DAY}_d1`]: 1 })); await a.sync();
  for (let i = 0; i < 400; i++) server.put(`food/weights/x${i}`, 70); // enough that the ticks are far behind
  await old.sync();
  assert.equal(old.get("vitamins_v1"), null);
  assert.deepEqual(old.get("coach_v1").activity, a.get("coach_v1").activity);
  const writes = server.writes, now = browser(server, Object.fromEntries(old.store));
  assert.equal((await now.sync()).state, "ok");
  assert.deepEqual(now.get("vitamins_v1").taken, { [`${DAY}_d1`]: 1 });
  assert.deepEqual(now.get("coach_v1"), old.get("coach_v1"));
  assert.equal(server.writes, writes);
});
test("the full read happens once, not on every sync", async () => {
  const { server, a } = await agreed();
  for (let i = 0; i < 400; i++) server.put(`food/weights/y${i}`, 70);
  await a.sync();
  let base = JSON.parse(a.store.get("fit_base_v1")); const cursor = base.cursor;
  // A mark only a full read would clear away: a row far behind that changed without a new number
  server.rows.get(ACT).value.steps = 1;
  await a.sync(); assert.equal(a.get("coach_v1").activity[DAY].steps, 6000);
  delete base.stores; a.set("fit_base_v1", base);
  await a.sync(); assert.equal(a.get("coach_v1").activity[DAY].steps, 1);
  assert.equal(JSON.parse(a.store.get("fit_base_v1")).cursor, cursor);
});
