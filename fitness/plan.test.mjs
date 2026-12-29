// Run: node --test fitness/*.test.mjs
// The weekly workout plan. All data is made up.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const window = {};
vm.runInNewContext(readFileSync(new URL("./plan.js", import.meta.url), "utf8"), { window });
const P = window.FitPlan, plain = v => JSON.parse(JSON.stringify(v));
const T = [{ id: "a", name: "Push", days: [1, 4] }, { id: "b", name: "Pull", days: [2] }, { id: "c", name: "Spare" }];
const did = (day, templateId, hour = 17) => ({ templateId, date: new Date(2026, 2, day, hour).toISOString() });
const at = day => new Date(2026, 2, day, 12); // March 2, 2026 is a Monday
const done = (sessions, day = 8) => plain(P.week(T, sessions, at(day)).days.filter(x => x.done).map(x => x.d));

test("no plan, or unreadable lists, gives nothing", () => {
  for (const t of [null, [], {}, [{ id: "x", name: "X" }], [{ id: "x", days: "1" }], [{ id: "x", days: [9] }]]) assert.equal(P.week(t, null, at(2)), null);
});
test("a template counts on any day of the week, once for each planned day", () => {
  assert.deepEqual(done([did(3, "a")]), [1]);
  assert.deepEqual(done([did(5, "a")]), [4], "its own day comes first");
  assert.deepEqual(done([did(2, "a"), did(3, "a"), did(6, "a")]), [1, 4]);
});
test("another workout counts on a planned day but not on a rest day", () => {
  assert.deepEqual(done([did(2, undefined)]), [1]);
  assert.deepEqual(done([did(4, "c")]), []);
});
test("weeks run Monday to Sunday", () => {
  assert.deepEqual(done([did(1, "a", 23)]), []); assert.deepEqual(done([did(8, "b", 23)]), [2]); assert.deepEqual(done([did(9, "a", 0)]), []);
  assert.equal(P.week(T, [], at(8)).today.d, 0);
});
test("the sentence fits the day", () => {
  assert.equal(P.say(P.week(T, [], at(2))), "Push is planned for today. 0 of 3 planned workouts done this week.");
  assert.equal(P.say(P.week(T, [did(2, "a")], at(2))), "Push is done. Next: Pull on Tuesday. 1 of 3 planned workouts done this week.");
  assert.equal(P.say(P.week(T, [did(2, "a")], at(4))), "Rest day. Still open: Pull (Tue). 1 of 3 planned workouts done this week.");
  assert.equal(P.say(P.week(T, [did(2, "a"), did(3, "b"), did(5, "a")], at(8))), "Rest day. 3 of 3 planned workouts done this week.");
});
test("saving a plan changes only the days", () => {
  const next = plain(P.assign(T, { 1: "b", 3: "b", 0: "c", 2: "" }));
  assert.deepEqual(next, [{ id: "a", name: "Push" }, { id: "b", name: "Pull", days: [1, 3] }, { id: "c", name: "Spare", days: [0] }]);
  assert.deepEqual(T[0].days, [1, 4]);
});
