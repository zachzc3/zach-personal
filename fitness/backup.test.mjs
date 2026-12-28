// Run: node --test fitness/backup.test.mjs
// Uses the page's own code with made-up data and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { openPage, readText } from "../tests/fake-page.mjs";

const at = f => readText(new URL(f, import.meta.url)), html = at("./backup.html"), scripts = [at("./sync.js"), at("./backup.js")];
const plain = x => JSON.parse(JSON.stringify(x));
const D = "2026-03-02", workout = (id, extra) => ({ id, date: `${D}T17:00:00.000Z`, exercises: [{ name: "Demo “Press” <b>强</b>", sets: [{ done: true, reps: 10, weight: 50 }] }], ...extra });
const saved = () => ({
  macroscale_v1: { theme: "dark", profile: { unitSystem: "imperial" }, targets: { cal: 2000 }, diary: { [D]: [{ id: "e1", name: "Demo", cal: 100, pro: 5, carb: 1, fat: 2 }] }, weights: { [D]: 70 }, customFoods: [{ id: "c1", name: "Mine" }], recipes: [] },
  coach_v1: { app: "coach", theme: "light", body: { [D]: { kg: 70 } }, activity: { [D]: { steps: 5000, kcal: null } }, tape: { [D]: { waist: 80 } }, bp: [{ date: D, minutes: 5, sys: 118, dia: 76, pulse: null }], sleepGoal: "23:30", futureField: { keep: 1 } },
  "workout-sessions": [workout("w1")], "workout-templates": [{ id: "t1", name: "Day", exerciseIds: ["x1"] }], "exercise-library": [{ id: "x1", name: "Press" }], "active-session": workout("live"),
  profile: { name: "Demo", bodyweight: 150, anthropicKey: "fake-key-for-test" }, "fit.session": "fake-login", fit_base_v1: { user: "u1", h: {} }, "habitTracker.v1": { other: "site" }
});
const page = data => openPage({ html, scripts, saved: data });
const api = p => p.window.FitBackup, store = p => p.window.FitSync.readStore();

test("the file has everything, with no login, key, checkpoint or other site", () => {
  const text = JSON.stringify(api(page(saved())).make(store(page(saved()))).file);
  assert.doesNotMatch(text, /fake-key|fake-login|habitTracker|fit_base|"theme"/);
  assert.deepEqual(Object.keys(JSON.parse(text).data).sort(), ["active-session", "coach_v1", "exercise-library", "macroscale_v1", "profile", "workout-sessions", "workout-templates"]);
});

test("a full round trip gives back the same values", async () => {
  const from = page(saved()), text = JSON.stringify(api(from).make(store(from)).file), to = page({});
  const { next } = api(to).plan(store(to), api(to).check(text).data, "replace");
  await to.window.FitSync.restore(next);
  const again = JSON.parse(JSON.stringify(api(to).make(store(to)).file));
  assert.deepEqual(again.data, JSON.parse(text).data);
  assert.deepEqual(again.data.coach_v1.futureField, { keep: 1 });
});

test("adding keeps what's here, and replacing says what it removes", () => {
  const from = page(saved()), text = JSON.stringify(api(from).make(store(from)).file), now = saved();
  now["workout-sessions"] = [workout("w2")]; now.coach_v1.activity[D].steps = 9000; now.coach_v1.theme = "dark";
  const here = page(now), data = api(here).check(text).data, add = plain(api(here).plan(store(here), data, "add")), swap = plain(api(here).plan(store(here), data, "replace"));
  assert.deepEqual(add.rows.workouts, { add: 1, change: 0, remove: 0 });
  assert.deepEqual(add.next["workout-sessions"].map(w => w.id).sort(), ["w1", "w2"]);
  assert.equal(add.next.coach_v1, undefined, "9,000 steps stay");
  assert.deepEqual(swap.rows.workouts, { add: 1, change: 0, remove: 1 });
  assert.equal(swap.next.coach_v1.activity[D].steps, 5000);
  assert.equal(swap.next.coach_v1.theme, "dark", "this device's own settings stay");
});

test("a saved API key on this device survives a restore", () => {
  const from = page(saved()), file = JSON.parse(JSON.stringify(api(from).make(store(from)).file)); file.data.profile.name = "Other";
  const { next } = api(from).plan(store(from), api(from).check(JSON.stringify(file)).data, "replace");
  assert.deepEqual([next.profile.name, next.profile.anthropicKey], ["Other", "fake-key-for-test"]);
});

test("bad files are refused before anything changes", () => {
  const p = page(saved()), good = () => JSON.parse(JSON.stringify(api(p).make(store(p)).file));
  const bad = { "cut off": () => JSON.stringify(good()).slice(0, 80), "wrong kind": () => '{"a":1}', newer: () => JSON.stringify({ ...good(), version: 2 }) };
  for (const [name, edit] of Object.entries({
    "duplicate id": f => f.data["workout-sessions"].push(workout("w1")), "unsafe id": f => { f.data["exercise-library"][0].id = '"><img src=x>'; }, "sets missing": f => { delete f.data["workout-sessions"][0].exercises[0].sets; },
    "bad date": f => { f.data.coach_v1.activity = { yesterday: { steps: 1 } }; }, "steps as text": f => { f.data.coach_v1.activity[D].steps = "<b>9</b>"; }, "diary not a list": f => { f.data.macroscale_v1.diary[D] = {}; }
  })) bad[name] = () => { const f = good(); edit(f); return JSON.stringify(f); };
  for (const [name, make] of Object.entries(bad)) assert.throws(() => api(p).check(make()), undefined, name);
  assert.doesNotThrow(() => api(p).check(JSON.stringify(good())));
});

test("a part that can't be read here is named, and never restored over", () => {
  const p = page({ ...saved(), coach_v1: '{"app":"co' });
  assert.deepEqual(plain(api(p).make(store(p)).unreadable), ["Body"]);
  const from = page(saved()), text = JSON.stringify(api(from).make(store(from)).file);
  assert.throws(() => api(p).plan(store(p), api(p).check(text).data, "replace"), /can't be read/);
});
