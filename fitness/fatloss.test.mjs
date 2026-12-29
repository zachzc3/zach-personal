// Run: node --test fitness/fatloss.test.mjs
// The fat loss check with made-up data, on its own and on the real Trends page without its charts.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { openPage, readText } from "../tests/fake-page.mjs";

const at = f => readText(new URL(f, import.meta.url)), html = at("./trends.html");
const scripts = ["../coach/health.js", "./places.js", "./marks.js", "./fatloss.js", "./week.js"].map(at), trends = at("./trends.js").replace("    drawCharts({", "    void ({").replace("FitSync.onStatus", "FitSync.onStatus ??= () => {}; FitSync.onStatus");
const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const ago = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d; }, key = n => dayKey(ago(n)), today = key(0);
const window = {}; vm.runInNewContext(`${at("../coach/health.js")}\n${at("./fatloss.js")}`, { window });
const { check } = window.FatLoss;

// perWeek is the change a week; lift is how much heavier the last 4 weeks are
const kg = perWeek => Object.fromEntries(Array.from({ length: 28 }, (_, i) => [key(i * 2), 70 - perWeek * i * 2 / 7]));
const tape = perWeek => Object.fromEntries([0, 7, 14, 21, 28, 35, 42].map(n => [key(n), { waist: 85 - perWeek * n / 7 }]));
const NAMES = ["Row", "Press", "Curl", "Leg Press"];
const lifts = (change, names = NAMES) => [3, 10, 17, 24, 31, 38, 45, 52].map(n => ({ date: ago(n).toISOString(), exercises: names.map(name => ({ name, usesWeight: true, sets: [{ done: true, isWarmup: true, weight: 900, reps: 1 }, { done: true, weight: n < 28 ? 100 * (1 + change) : 100, reps: 10 }, { done: false, weight: 800, reps: 5 }] })) }));
const run = (w, t, l) => check({ kg: w == null ? {} : kg(w), tape: t == null ? {} : tape(t), sessions: l == null ? [] : lifts(l), today, dayKey });

test("each mix of weight, waist and lifts gets the right answer", () => {
  for (const [w, t, l, title] of [
    [-0.3, -0.4, 0, "On track"], [-0.3, -0.4, 0.1, "On track"], [-1.2, -0.4, 0, "Working, but fast"], [-0.3, null, 0, "Good signs so far"], [-1.2, null, 0, "Good signs, but fast"],
    [-0.3, 0, 0, "Mixed signs"], [-0.3, 0.4, 0, "Mixed signs"], [-0.3, -0.4, -0.1, "Watch your muscle"], [-0.3, null, -0.1, "Watch your muscle"],
    [-0.3, -0.4, null, "Losing fat, muscle unknown"], [-0.3, null, null, "Losing weight"], [0, -0.4, 0.1, "Possibly losing fat"], [0, -0.4, -0.1, "Mixed signs"],
    [0, 0, 0, "Holding steady"], [0, null, null, "Holding steady"], [0.3, 0.4, 0, "Gaining weight"], [0.3, null, 0.1, "Gaining weight"], [null, -0.4, 0.1, "Not enough yet"]
  ]) { const r = run(w, t, l); assert.equal(r.title, title, JSON.stringify([w, t, l])); assert.doesNotMatch(r.text, /undefined|NaN|null/); }
});
test("the numbers are right", () => {
  const r = run(-0.35, -0.5, 0.1);
  assert.ok(Math.abs(r.weight.perWeek + 0.35) < 1e-9); assert.ok(Math.abs(r.waist.change + 3) < 1e-9); assert.ok(Math.abs(r.lifts.pct - 10) < 1e-9);
});
test("too little, too old or too short says what is missing", () => {
  const few = o => check({ kg: {}, tape: {}, sessions: [], today, dayKey, ...o });
  assert.equal(few({}).weight.missing, "none");
  assert.equal(few({ kg: Object.fromEntries([20, 22, 24, 26, 28, 30, 40, 50].map(n => [key(n), 70])) }).weight.missing, "old");
  assert.equal(few({ kg: Object.fromEntries([1, 40].map(n => [key(n), 70])) }).weight.missing, "few");
  assert.equal(few({ kg: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => [key(n), 70])) }).weight.missing, "short");
  assert.equal(few({ kg: Object.fromEntries([60, 70, 80].map(n => [key(n), 70])) }).weight.missing, "none");
  assert.equal(few({ kg: Object.fromEntries([1, 2, 3, 4, 36, 37, 38, 39].map(n => [key(n), 70])) }).weight.missing, "gaps");
  assert.equal(few({ sessions: lifts(0, ["Row", "Press"]) }).lifts.missing, "few");
  assert.equal(few({ sessions: lifts(0, ["Assisted Dip"]) }).lifts.missing, "none");
  assert.equal(few({ sessions: [null, { date: "bad" }, { date: ago(1).toISOString(), exercises: [null, { name: "Row", usesWeight: true, sets: [{ done: true, weight: "x", reps: null }] }] }] }).lifts.missing, "none");
});
test("ordinary ups and downs are rarely called a change, and real ones are found", () => {
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, noise = sd => sd * Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
  const N = 400;
  // Weight wanders for days at a time (water and salt), so each weigh-in keeps half of the last one's error. few: only 4 waist measurements.
  const count = (perWeek, waistWeek, few) => {
    const n = { weight: 0, waist: 0, lifts: 0 };
    for (let i = 0; i < N; i++) {
      let drift = 0; const days = few ? [0, 13, 27, 40] : [0, 7, 14, 21, 28, 35, 42];
      const r = check({ today, dayKey, kg: Object.fromEntries(Object.entries(kg(perWeek)).map(([k, v]) => [k, v + (drift = drift * 0.5 + noise(0.45))])), tape: Object.fromEntries(days.map(d => [key(d), { waist: 85 - waistWeek * d / 7 + noise(0.7) }])),
        sessions: lifts(0).map(s => ({ ...s, exercises: s.exercises.map(e => ({ ...e, sets: [{ done: true, weight: 100, reps: Math.round(10 + noise(1)) }] })) })) });
      for (const k in n) n[k] += r[k].way !== "steady";
    }
    return n;
  };
  const none = count(0, 0), few = count(0, 0, true), real = count(-0.3, -0.5);
  console.log(`called a change out of ${N}. nothing changing: ${JSON.stringify(none)}, with 4 waist measurements: ${few.waist}, really losing: weight ${real.weight}, waist ${real.waist}`);
  for (const n of [none.weight, none.waist, none.lifts, few.waist]) assert.ok(n < N * 0.05);
  assert.ok(real.weight > N * 0.9 && real.waist > N * 0.8);
});
async function open(saved) { const page = openPage({ html, scripts, saved }); vm.runInContext(trends, page.window); await page.settle(); return page; }
const body = w => Object.fromEntries(Object.entries(kg(w)).map(([k, v]) => [k, { kg: v }]));
test("the page shows it, with names made safe", async () => {
  const page = await open({ macroscale_v1: { targets: { pro: 150 }, diary: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [key(i + 1), [{ cal: 2000, pro: 100 }]])) }, coach_v1: { body: body(-0.3), tape: tape(-0.5), activity: {} }, "workout-sessions": lifts(-0.1, ["<img src=x>", "Row", "Press"]) });
  assert.equal(page.$("fatloss-section").hidden, false);
  assert.match(page.$("fatloss-say").innerHTML, /Watch your muscle.*averaged 100 g over 20 logged days, under your 150 g target/);
  assert.match(page.$("fatloss").innerHTML, /About 0\.66 lb a week, or 0\.4%.*About 1\.2 in smaller/s);
  assert.doesNotMatch(page.$("fatloss-lifts").innerHTML, /<img/); assert.match(page.$("fatloss-lifts").innerHTML, /Down \(−10%\)/);
});
test("the page hides it with no data and asks for what is missing", async () => {
  assert.equal((await open({})).$("fatloss-section").hidden, true);
  const page = await open({ coach_v1: { body: { [key(1)]: { kg: 70 } } } });
  assert.match(page.$("fatloss").innerHTML, /1 weigh-in in the last 8 weeks\. It needs 8.*Measure about once a week.*No weighted lifts/s);
});
