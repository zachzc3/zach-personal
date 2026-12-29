// Run: node --test fitness/vitamins.test.mjs
// The checklist's own code with made-up names and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { openPage, readText } from "../tests/fake-page.mjs";

const at = f => readText(new URL(f, import.meta.url)), html = at("./index.html"), scripts = ["../coach/health.js", "./sync.js", "./vitamins.js"].map(at);
const key = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const open = (saved = {}) => openPage({ html, scripts, saved }), KEY = "vitamins_v1";
const add = (p, name) => { p.$("vit-name").value = name; return p.$("vit-add").fire("submit"); };
const tick = (p, id, checked) => p.$("vit-list").fire("change", { target: { dataset: { vit: id }, checked } });
const remove = (p, id) => p.$("vit-names").fire("click", { target: { dataset: { off: id } } });

test("add, tick, untick, remove and bring back", async () => {
  const p = open(); assert.match(p.$("vit-sum").textContent, /Add what you take/); assert.equal(p.store.has(KEY), false);
  await add(p, "  Demo   D 100 "); await add(p, "demo d 100"); assert.match(p.$("vit-note").textContent, /already on your list/);
  const [{ id, name, from }] = p.read(KEY).list; assert.equal(name, "Demo D 100"); assert.equal(from, key(0)); assert.equal(p.read(KEY).list.length, 1);
  assert.equal(p.$("vit-sum").textContent, "0 of 1 taken.");
  await tick(p, id, true); assert.deepEqual(p.read(KEY).taken, { [`${key(0)}_${id}`]: 1 }); assert.equal(p.$("vit-sum").textContent, "All taken."); assert.match(p.$("vit-list").innerHTML, /checked.*Taken today/);
  await tick(p, id, false); assert.deepEqual(p.read(KEY).taken, { [`${key(0)}_${id}`]: 0 }); assert.doesNotMatch(p.$("vit-list").innerHTML, /checked|Taken/);
  await tick(p, id, true); await remove(p, id); assert.equal(p.$("vit-list").innerHTML, ""); assert.equal(p.read(KEY).list[0].gone, true);
  await add(p, "Demo D 100"); assert.equal(p.read(KEY).list.length, 1); assert.match(p.$("vit-list").innerHTML, /checked/);
});
test("it shrinks once today is all ticked, and opens again", async () => {
  const list = [{ id: "a", name: "A", from: key(3) }, { id: "b", name: "B", from: key(3) }], p = open({ [KEY]: { list, taken: { [`${key(1)}_a`]: 1, [`${key(1)}_b`]: 1 } } }), all = p.$("vit-all"), show = p.$("vit-show");
  await tick(p, "a", true); assert.equal(all.hidden, false); assert.equal(show.hidden, true);
  await tick(p, "b", true); assert.equal(all.hidden, true); assert.equal(show.hidden, false);
  show.onclick(); assert.equal(all.hidden, false); assert.equal(show.textContent, "Hide");
  p.$("vit-prev").onclick(); assert.equal(all.hidden, false); assert.equal(show.hidden, true); p.$("vit-next").onclick(); assert.equal(all.hidden, false);
  await tick(p, "b", false); assert.equal(all.hidden, false); await remove(p, "b"); assert.equal(all.hidden, false);
  show.onclick(); assert.equal(all.hidden, true);
});
test("earlier days, and a fair count for the week", async () => {
  const taken = Object.fromEntries([1, 2, 4, 9].map(n => [`${key(n)}_a`, 1])), p = open({ [KEY]: { list: [{ id: "a", name: "Demo", from: key(20) }, { id: "n", name: "New", from: key(2) }], taken } });
  assert.match(p.$("vit-list").innerHTML, /Demo<small>Taken 3 of the last 7 days/); assert.match(p.$("vit-list").innerHTML, /New<small>Taken 0 of the last 2 days/);
  p.$("vit-prev").onclick(); assert.equal(p.$("vit-day").textContent, "Yesterday"); assert.equal(p.$("vit-sum").textContent, "1 of 2 taken.");
  await tick(p, "n", true); assert.equal(p.read(KEY).taken[`${key(1)}_n`], 1);
  for (let i = 0; i < 9; i++) p.$("vit-prev").onclick(); assert.equal(p.$("vit-prev").disabled, true); await tick(p, "a", true); assert.equal(p.read(KEY).taken[`${key(6)}_a`], 1);
});
test("a full browser, damaged data and unsafe names change nothing or stay safe", async () => {
  const saved = { list: [{ id: "a", name: "<img src=x>", from: key(3) }], taken: {} }, p = open({ [KEY]: saved });
  assert.doesNotMatch(p.$("vit-list").innerHTML + p.$("vit-names").innerHTML, /<img/);
  p.failOn = () => true; await tick(p, "a", true); assert.match(p.$("vit-note").textContent, /out of storage/); assert.doesNotMatch(p.$("vit-list").innerHTML, /checked/); assert.deepEqual(p.read(KEY), saved);
  const bad = open({ [KEY]: "{broken" }); await add(bad, "Demo"); assert.match(bad.$("vit-note").textContent, /can't be read/); assert.equal(bad.store.get(KEY), "{broken");
  const q = open(); await add(q, "   "); await add(q, "x".repeat(61)); assert.equal(q.store.has(KEY), false);
});
test("it goes into the backup file and comes back, and bad files are refused", async () => {
  const load = saved => openPage({ html: at("./backup.html"), scripts: [at("./sync.js"), at("./backup.js")], saved });
  const saved = { list: [{ id: "a", name: "Demo", from: key(3), gone: true }], taken: { [`${key(1)}_a`]: 1, [`${key(2)}_a`]: 0 } }, p = load({ [KEY]: saved }), S = p.window.FitSync, B = p.window.FitBackup;
  const file = JSON.parse(JSON.stringify(B.make(S.readStore()).file)); assert.deepEqual(file.data[KEY], saved);
  const q = load({}); await q.window.FitSync.restore(q.window.FitBackup.plan(q.window.FitSync.readStore(), q.window.FitBackup.check(JSON.stringify(file)).data, "replace").next); assert.deepEqual(q.read(KEY), saved);
  for (const wrong of [{ list: {} }, { list: [{ id: "a" }] }, { list: [], taken: { x: 1 } }, { list: [], taken: { [`${key(1)}_a`]: "<b>" } }]) assert.throws(() => B.check(JSON.stringify({ ...file, data: { [KEY]: wrong } })), /Vitamins part/);
});
