// Run: node --test fitness/sleep.test.mjs
// Made-up nights only.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

process.env.TZ = "America/New_York"; // clocks change, so a night can start and end on different offsets
const w = { console, Intl, Date, Math }; w.window = w; vm.createContext(w);
for (const f of ["../coach/health.js", "./places.js", "./sleep.js"]) vm.runInContext(readFileSync(new URL(f, import.meta.url), "utf8"), w);
const { MacroCoach: H, FitSleep: S, FitPlaces: P } = w, home = P.CITIES.find(c => c.n === "Boston"), today = "2026-12-20";

test("a night when the clocks change keeps the right bedtime", () => {
  const ms = t => Date.parse(t);
  // Clocks went back at 2 AM on November 1, 2026: asleep 11:30 PM (UTC-4), up at 6:30 AM (UTC-5)
  const got = H.parseGarminSleep([{ calendarDate: "2026-11-01", sleepStartTimestampGMT: "2026-11-01T03:30:00.0", sleepEndTimestampGMT: "2026-11-01T11:30:00.0", deepSleepSeconds: 3600, lightSleepSeconds: 18000, remSleepSeconds: 5400 }]);
  const saved = got.activity["2026-10-31"].sleep;
  const there = P.night({ home, stays: [] }, "2026-11-01", saved);
  assert.deepEqual([there.start, there.end], ["2026-10-31T23:30", "2026-11-01T06:30"]);
  const west = P.night({ home: P.CITIES.find(c => c.n === "Denver"), stays: [] }, "2026-11-01", saved);
  assert.deepEqual([west.start, west.end], ["2026-10-31T21:30", "2026-11-01T04:30"]);
});
test("a night saved before this reads the same as it did", () => {
  const n = P.night({ home, stays: [] }, "2026-07-10", { start: "2026-07-09T21:00", end: "2026-07-10T04:00", asleep: 400, off: -420 });
  assert.deepEqual([n.start, n.end], ["2026-07-10T00:00", "2026-07-10T07:00"]);
});

// Deterministic random numbers
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, normal = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
function year({ effect = 0, onlyHalf = false, weekly = 25 }) {
  const activity = {}, stretch = {};
  for (let i = 1; i <= 360; i++) {
    const k = H.shift(today, -i), week = Math.floor(i / 7), busy = stretch[week] ??= rnd() < 0.5 ? 0.85 : 0.15, mood = stretch[`m${week}`] ??= normal() * weekly;
    const lift = rnd() < busy, asleep = Math.round(420 + mood + normal() * 40 + (lift && (!onlyHalf || i < 180) ? effect : 0)), at = m => new Date(Date.parse(`${H.shift(k, 1)}T00:00Z`) + m * 60000).toISOString().slice(0, 16);
    activity[k] = { sleep: { start: at(-30), end: at(asleep), asleep }, lifts: lift ? [{ at: "07:00", min: 60 }] : [] };
  }
  return S.patterns({ activity }, new Set(), today).sets.find(s => s.id === "work").pairs[0];
}
test("chance alone is rarely called a difference, even when weeks run alike", () => {
  let hits = 0; for (let i = 0; i < 400; i++) if (year({}).clear) hits++;
  assert.ok(hits / 400 < 0.02, `${hits} of 400`);
});
test("a real, steady difference is still found, and one from half the year isn't", () => {
  let real = 0, half = 0; for (let i = 0; i < 100; i++) { if (year({ effect: 35 }).clear) real++; }
  for (let i = 0; i < 100; i++) { const p = year({ effect: 40, onlyHalf: true }); if (p.clear) half++; }
  assert.ok(real >= 90, `${real} of 100`);
  assert.ok(half <= 50, `${half} of 100`);
});
