// Run: node --test fitness/marks.test.mjs
// Marked days with made-up names and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { openPage, readText } from "../tests/fake-page.mjs";

const at = f => readText(new URL(f, import.meta.url));
const M = openPage({ html: "", scripts: [at("./marks.js")] }).window.FitMarks, plain = v => JSON.parse(JSON.stringify(v));
const box = { at: () => 100, left: 40, right: 330, top: 12, bottom: 176, paper: "white" }, one = (name, day = "2026-03-04") => ({ events: [{ day, name }] });

test("only real days with a name are used, oldest first", () => {
  assert.deepEqual(plain(M.list(null)), []); assert.deepEqual(plain(M.list({ events: "x" })), []);
  assert.deepEqual(plain(M.list({ events: [{ day: "2026-03-04", name: " B " }, { day: "2026-02-30", name: "no" }, { day: "2026-01-02", name: "A" }, null, { day: "2026-01-03", name: "  " }, { day: "2026-01-03" }] })), [{ day: "2026-01-02", name: "A" }, { day: "2026-03-04", name: "B" }]);
});
test("a line is drawn only where the chart covers the day", () => {
  assert.match(M.lines(one("Demo"), box), /<line x1="100.0"[\s\S]*Mar 4: Demo/);
  assert.equal(M.lines(one("Demo"), { ...box, at: () => null }), ""); assert.equal(M.lines({}, box), "");
});
test("the words go on the roomier side, get cut to fit, and are safe", () => {
  assert.match(M.lines(one("Demo"), box), /text-anchor="start"/); assert.match(M.lines(one("Demo"), { ...box, at: () => 300 }), /text-anchor="end"/);
  assert.match(M.lines(one("x".repeat(40)), { ...box, right: 200 }), />Mar 4: x+…</); assert.doesNotMatch(M.lines(one("<img src=x>"), box), /<img/);
});
test("a mark goes through sync and the backup, and is removed cleanly", async () => {
  const saved = { coach_v1: { app: "coach", body: {}, activity: {}, tape: {}, bp: [], ...one("Demo") } }, p = openPage({ html: at("./backup.html"), scripts: [at("./sync.js"), at("./backup.js")], saved }), S = p.window.FitSync, B = p.window.FitBackup;
  const file = JSON.parse(JSON.stringify(B.make(S.readStore()).file)); assert.deepEqual(file.data.coach_v1.events, saved.coach_v1.events);
  assert.deepEqual(plain(B.check(JSON.stringify(file)).data.coach_v1.events), saved.coach_v1.events);
});
