// Run: node --test fitness/week.test.mjs
// The real Trends page, without its charts, with made-up data and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { openPage, readText } from "../tests/fake-page.mjs";

const at = f => readText(new URL(f, import.meta.url)), html = at("./trends.html");
const scripts = ["../coach/health.js", "./places.js", "./marks.js", "./fatloss.js", "./week.js"].map(at), trends = at("./trends.js").replace("    drawCharts({", "    void ({").replace("FitSync.onStatus", "FitSync.onStatus ??= () => {}; FitSync.onStatus");
const key = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const noon = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d.toISOString(); };
const press = (weight, reps) => ({ name: "Demo\nPress", usesWeight: true, sets: [{ done: true, isWarmup: true, weight: 999, reps: 1 }, { done: true, weight, reps }, { done: true, weight, reps: reps - 2 }, { done: false, weight: 500, reps: 5 }] });
const meal = (cal, pro) => [{ cal, pro, carb: 1, fat: 1 }];
function saved(unitSystem = "imperial") {
  const activity = {}, body = {}, diary = {};
  for (let i = 1; i <= 14; i++) { activity[key(i)] = { steps: i <= 7 ? 8000 : 6000, sleep: { asleep: 420 } }; diary[key(i)] = meal(2000, 150); body[key(i - 1)] = { kg: 70 }; }
  diary[key(2)] = meal(300, 10); delete diary[key(3)];
  activity[key(4)].cardio = [{ kind: "Run", min: 30, km: 4.828032 }, { kind: "Ride", min: 50, gone: true }];
  activity[key(5)].lifts = [{ at: "17:00", min: 45 }];
  return { macroscale_v1: { profile: { unitSystem, name: "Secretname" }, targets: { cal: 2100, pro: 140 }, diary }, coach_v1: { body, activity, stepGoal: 9000, tape: { [key(3)]: { waist: 81.28 } }, bp: [{ date: key(2), sys: 118, dia: 76 }], places: { home: { n: "Secretville", tz: "America/New_York" }, stays: [] } },
    profile: { name: "Secretname", anthropicKey: "fake-key" }, "workout-sessions": [{ id: "b", date: noon(2), exercises: [press(55, 10)] }, { id: "a", date: noon(9), exercises: [press(50, 12)] }] };
}
async function open(data) {
  const page = openPage({ html, scripts, saved: data });
  const { default: vm } = await import("node:vm");
  vm.runInContext(trends, page.window); await page.settle();
  return page;
}
const text = page => page.$("copy-text").value;

test("the week has the right numbers", async () => {
  const t = text(await open(saved()));
  for (const want of ["2,100 calories, 140 g protein, 9,000 steps", "Steps a day: 8,000, was 6,000, change +2,000", "Calories eaten: 2,000 (5 days), was 2,000", "300 calories, 10 g protein (looks only partly logged)", "no food logged", "154.3 lb the next morning",
    "Demo Press: 2 sets, best 55 lb x 10 (time before: 50 lb x 12)", "lifted 45 min, exercises not recorded", "Run, 30 min, 3 mi", "118/76, average of 1 reading", "Waist: 32 in"]) assert.ok(t.includes(want), `${want}\n${t}`);
  assert.equal(t.split("\n").filter(l => /^- \w{3}, \w{3} \d+: .*(calories|no food)/.test(l)).length, 7);
});
test("nothing private or removed is in it", async () => {
  assert.doesNotMatch(text(await open(saved())), /Secret|fake-key|New_York|Ride|999|500|undefined|NaN|null/);
});
test("metric units, and empty parts say so", async () => {
  const s = saved("metric"); s["workout-sessions"] = []; s.coach_v1.activity = { [key(1)]: { steps: 4000 } }; s.coach_v1.bp = []; s.coach_v1.tape = {};
  const t = text(await open(s));
  assert.ok(t.includes("70 kg the next morning")); assert.equal(t.match(/None recorded/g).length, 2);
  assert.doesNotMatch(t, /Blood pressure|Waist|undefined|NaN/);
});
test("it follows the week being shown, and copying works or falls back", async () => {
  const page = await open(saved()); let copied = "";
  page.window.navigator.clipboard.writeText = async t => { copied = t; };
  page.$("check-prev").onclick(); assert.ok(text(page).includes("Steps a day: 6,000, was no data"));
  await page.$("copy-week").onclick(); assert.equal(copied, text(page)); assert.match(page.$("copy-note").textContent, /^Copied/);
  page.window.navigator.clipboard.writeText = async () => { throw new Error("no"); };
  await page.$("copy-week").onclick(); assert.equal(page.$("copy-see").open, true); assert.match(page.$("copy-note").textContent, /selected below/);
});
