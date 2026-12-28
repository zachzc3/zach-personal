// Run: node --test coach/save.test.mjs
// Uses Coach's own scripts with made-up data. Nothing here touches the network or a real browser.
import test from "node:test";
import assert from "node:assert/strict";
import { openPage, readText } from "../tests/fake-page.mjs";

const at = file => readText(new URL(file, import.meta.url));
const html = at("./index.html"), scripts = [at("./health.js"), at("./app.js")];
const KEY = "coach_v1";

const demo = (more = {}) => ({
  app: "coach", body: { "2026-01-02": { kg: 80 } }, activity: { "2026-01-02": { steps: 5000 } }, tape: { "2026-01-02": { waist: 90 } },
  bp: [{ date: "2026-01-02", minutes: 600, sys: 120, dia: 80, pulse: 60 }], stepGoal: 9000, sentTargets: null, theme: "light",
  lastBackupAt: null, lastBackupHash: null, backupSnoozeUntil: 0, ...more
});
async function open(saved = demo(), options = {}) {
  const page = openPage({ html, scripts, saved: { [KEY]: saved }, ...options });
  await page.settle();
  return page;
}
const full = op => op === "set";
const toast = page => page.$("toast").textContent;
const undo = async page => { page.$("toast").children.find(b => b.textContent === "Undo").click(); await page.settle(); };
const setGoal = async (page, value) => { page.$("step-goal").value = String(value); await page.$("step-goal").fire("change"); await page.settle(); };
const addFile = async (page, name, text) => { page.$("files").files = [new File([text], name)]; await page.$("files").fire("change"); await page.settle(); await page.settle(); };

test("a field from a newer version survives an ordinary edit and a reload", async () => {
  const newer = { waterGoal: 8, futureLog: { "2026-01-02": { note: "keep me" } } };
  const page = await open(demo(newer));
  await setGoal(page, 10000);
  const again = openPage({ html, scripts, saved: page.store });
  await setGoal(again, 11000);
  const got = again.read(KEY);
  assert.equal(got.stepGoal, 11000);
  assert.equal(got.waterGoal, 8);
  assert.deepEqual(got.futureLog, newer.futureLog);
});

test("known fields are still checked when they load", async () => {
  const page = await open(demo({ bp: "wrong", body: ["wrong"], tape: "wrong", stepGoal: "lots", waterGoal: 8 }));
  await setGoal(page, 10000);
  const got = page.read(KEY);
  assert.deepEqual([got.bp, got.body, got.tape, got.stepGoal, got.waterGoal], [[], {}, {}, 10000, 8]);
});

for (const [name, raw] of [["cut-off text", '{"app":"coach","body":{"2026-01-02":{"kg":8'], ["a list instead of a record", "[1,2]"]]) {
  test(`saved data that can't be read (${name}) is never overwritten`, async () => {
    const page = await open(raw);
    await setGoal(page, 10000);
    await page.click("btn-theme");
    await page.click("btn-backup-later");
    await page.click("btn-remove");
    page.$("tape-date").value = "2026-01-03";
    await page.$("form-tape").fire("submit");
    await addFile(page, "demo.csv", "Date,Steps\n2026-01-03,7000\n");
    assert.equal(page.store.get(KEY), raw);
    assert.equal(page.syncs, 0);
    assert.equal(page.$("unreadable").classList.contains("hidden"), false, "says so on the page");
  });
}

test("the unreadable original can be downloaded, and only a confirmed backup replaces it", async () => {
  const raw = '{"app":"coach","bo';
  const page = await open(raw, { confirm: () => false });
  await page.click("btn-unreadable");
  assert.equal(await page.lastText(), raw);
  await addFile(page, "backup.json", JSON.stringify(demo()));
  assert.equal(page.store.get(KEY), raw);
  page.confirm = () => true;
  await addFile(page, "backup.json", JSON.stringify(demo()));
  assert.deepEqual(page.read(KEY).body, demo().body);
  assert.equal(page.$("unreadable").classList.contains("hidden"), true);
});

test("a first visit still starts empty and can save", async () => {
  const page = openPage({ html, scripts });
  await setGoal(page, 10000);
  assert.equal(page.read(KEY).stepGoal, 10000);
  assert.equal(page.syncs, 1);
});

test("a failed removal keeps the data and doesn't say it was removed", async () => {
  const page = await open(demo(), { failOn: full });
  await page.click("btn-remove");
  assert.doesNotMatch(toast(page), /removed/i);
  assert.equal(page.syncs, 0);
  page.failOn = () => false;
  await setGoal(page, 10000);
  assert.deepEqual(page.read(KEY).body, demo().body, "a later save doesn't finish the removal");
});

test("a failed undo says so, and can be tried again", async () => {
  const page = await open();
  await page.click("btn-remove");
  assert.deepEqual(page.read(KEY).body, {});
  page.failOn = full;
  await undo(page);
  assert.notEqual(toast(page), "Undone");
  assert.deepEqual(page.read(KEY).body, {});
  page.failOn = () => false;
  await undo(page);
  assert.equal(toast(page), "Undone");
  assert.deepEqual(page.read(KEY), demo());
});

test("a goal, theme or reminder that can't be saved goes back", async () => {
  const page = await open(demo(), { failOn: full });
  await setGoal(page, 12345);
  assert.match(toast(page), /storage/i);
  assert.equal(String(page.$("step-goal").value), "9000");
  await page.click("btn-theme");
  assert.equal(page.document.documentElement.dataset.theme, "light");
  await page.click("btn-backup-later");
  page.failOn = () => false;
  await setGoal(page, 10000);
  assert.deepEqual(page.read(KEY), demo({ stepGoal: 10000 }));
  assert.equal(page.syncs, 1, "only the save that worked is synced");
});

test("a backup still downloads when the browser is full, without recording it as done", async () => {
  const page = await open(demo(), { failOn: full });
  await page.click("btn-export");
  assert.deepEqual((await page.lastDownload()).body, demo().body);
  assert.notEqual(toast(page), "Backup file downloaded");
  assert.deepEqual(page.read(KEY), demo());
  page.failOn = () => false;
  await page.click("btn-export");
  assert.equal(toast(page), "Backup file downloaded");
  assert.ok(page.read(KEY).lastBackupAt);
});

test("restoring a backup takes only fields it knows, and keeps newer ones already here", async () => {
  const page = await open(demo({ waterGoal: 8 }));
  await addFile(page, "backup.json", JSON.stringify(demo({ stepGoal: 7000, strange: "from the file" })));
  const got = page.read(KEY);
  assert.deepEqual([got.stepGoal, got.waterGoal, "strange" in got], [7000, 8, false]);
  assert.match(page.$("import-note").textContent, /left out/i);
});

test("a sync problem after a good save isn't reported as a failed save", async () => {
  const page = await open();
  page.window.FitSync.changed = () => { throw new Error("demo"); };
  await setGoal(page, 10000);
  assert.equal(page.read(KEY).stepGoal, 10000);
  assert.doesNotMatch(toast(page), /storage/i);
});

// ---------- Garmin steps that disagree ----------
const garminFile = days => JSON.stringify(Object.entries(days).map(([d, steps]) => ({ calendarDate: d, totalSteps: steps, totalKilocalories: 2400, activeKilocalories: 500, restingHeartRate: 55, durationInMilliseconds: 86400000 })));
test("steps are never swapped for Garmin's lower number without asking", async () => {
  const day = n => `2026-01-0${n}`, start = { [day(1)]: { steps: 10000, quarters: [1] }, [day(2)]: { steps: 12000 }, [day(3)]: { steps: 9000 }, [day(4)]: { steps: 5000 } };
  const page = await open(demo({ activity: start })), steps = () => Object.values(page.read(KEY).activity).map(a => a.steps);
  await addFile(page, "UDSFile_demo.json", garminFile({ [day(1)]: 5000, [day(2)]: 6000, [day(3)]: 3000, [day(4)]: 5100 }));
  assert.deepEqual(steps(), [10000, 12000, 9000, 5100], "only the close one changed");
  assert.equal(page.read(KEY).activity[day(1)].kcal, 2400, "the rest of Garmin's day is added");
  assert.match(page.$("import-note").textContent, /steps for Jan 4/, "days that were kept aren't called added");
  assert.match(page.$("steps-check-text").textContent, /3 days/);
  assert.match(page.$("steps-check-text").textContent, /On 2 days the saved number is double/);

  await page.$("steps-check").fire("click", { target: { id: "btn-steps-twice", dataset: {} } }); await page.settle();
  assert.deepEqual(steps(), [5000, 6000, 9000, 5100]);
  assert.equal(page.read(KEY).activity[day(1)].quarters, undefined);
  await undo(page);
  assert.deepEqual(steps(), [10000, 12000, 9000, 5100]);
  await page.$("steps-check").fire("click", { target: { dataset: { garmin: day(3) } } }); await page.settle();
  assert.deepEqual(steps(), [10000, 12000, 3000, 5100]);
});
