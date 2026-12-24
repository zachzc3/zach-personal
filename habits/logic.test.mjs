// Run: node --test habits/logic.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const code = html.slice(html.indexOf('/* ---------- Data'), html.indexOf('/* ---------- Install'));
const KEY = 'habitTracker.v1', ALL = [0,1,2,3,4,5,6];

// Load the page's own logic with a fixed clock and a fake localStorage.
function app(saved, now = [2026,2,20,9]) {
  const clock = { now };
  class FakeDate extends Date {
    constructor(...a) { super(...(a.length ? a : clock.now)); }
    static now() { return new FakeDate().getTime(); }
  }
  const store = new Map(saved === undefined ? [] : [[KEY, typeof saved === 'string' ? saved : JSON.stringify(saved)]]);
  const localStorage = { getItem: k => store.get(k) ?? null, setItem: (k,v) => store.set(k,v) };
  const api = new Function('Date', 'localStorage', 'setTimeout',
    code + ';return {clean,sync,setCount,scheduled,streak,bestStreak,rangeStats,dayPct,updateHabit,parseKey,get state(){return state}}'
  )(FakeDate, localStorage, () => {});
  return { api, store, clock };
}
const habit = o => ({ id:'a', name:'A', emoji:'', goal:1, unit:'', days:ALL, reminder:'', created:'2026-03-01', ...o });
const logFor = (from, to, n = 1) => Object.fromEntries(
  Array.from({ length: to-from+1 }, (_, i) => ['2026-03-' + String(from+i).padStart(2,'0'), { a:n }]));

test('streak crosses the clock change and an unfinished today does not break it', () => {
  const { api } = app({ habits:[habit()], log:logFor(1,19) }); // US clocks change 8 March 2026
  assert.equal(api.streak(api.state.habits[0]), 19);
  assert.equal(api.bestStreak(api.state.habits[0]), 19);
});

test('a missed day breaks the streak; an unscheduled day does not', () => {
  const log = logFor(1,20); delete log['2026-03-10'];
  let { api } = app({ habits:[habit()], log });
  assert.equal(api.streak(api.state.habits[0]), 10);
  // 10 March 2026 is a Tuesday
  ({ api } = app({ habits:[habit({ days:[0,1,3,4,5,6] })], log }));
  assert.equal(api.streak(api.state.habits[0]), 17);
});

test('changing the goal keeps past days as they were', () => {
  const { api } = app({ habits:[habit()], log:logFor(1,19) });
  const h = api.state.habits[0];
  api.updateHabit(h, { goal:2, days:ALL });
  assert.equal(api.streak(h), 19);
  api.setCount(h, '2026-03-20', 1); assert.equal(api.streak(h), 19);
  api.setCount(h, '2026-03-20', 2); assert.equal(api.streak(h), 20);
  api.updateHabit(h, { goal:3, days:ALL });
  assert.equal(h.past.length, 1); // two edits in one day keep one record
  api.updateHabit(h, { goal:1, days:ALL });
  assert.equal(h.past, undefined); // changed back
});

test('goal changes on different days each keep their own record', () => {
  const { api, clock } = app({ habits:[habit()], log:logFor(1,19) });
  const h = api.state.habits[0];
  api.updateHabit(h, { goal:2, days:ALL }); api.setCount(h, '2026-03-20', 2);
  clock.now = [2026,2,21,9];
  api.updateHabit(h, { goal:5, days:[1] });
  assert.deepEqual(h.past.map(p => [p.until, p.goal]), [['2026-03-19',1],['2026-03-20',2]]);
  assert.equal(api.streak(h), 20);
  assert.equal(api.scheduled(h, api.parseKey('2026-03-21')), false);
  assert.ok(api.clean(JSON.parse(JSON.stringify(api.state))));
});

test('a habit created today keeps no past settings', () => {
  const { api } = app({ habits:[habit({ created:'2026-03-20' })], log:{} });
  api.updateHabit(api.state.habits[0], { goal:4, days:ALL });
  assert.equal(api.state.habits[0].past, undefined);
});

test('damaged data is refused', () => {
  const { api } = app();
  const bad = [null, [], {}, { habits:[] }, { habits:[], log:null }, { habits:[], log:[] }, { habits:[habit()], log:{ '2026-03-01':null } },
    { habits:[habit({ days:undefined })], log:{} }, { habits:[habit({ goal:'x' })], log:{} }, { habits:[habit({ id:'"><b>' })], log:{} },
    { habits:[habit(), habit()], log:{} }, { habits:[habit({ past:[{}] })], log:{} }];
  for (const b of bad) assert.throws(() => api.clean(b), JSON.stringify(b));
});

test('existing data loads unchanged and is not rewritten', () => {
  const saved = { habits:[habit()], log:logFor(1,3) };
  const { api, store } = app(saved);
  assert.deepEqual(api.state, saved);
  assert.equal(store.get(KEY), JSON.stringify(saved));
});

test('unreadable saved data is copied before starting again', () => {
  const { store } = app('{broken');
  const copy = [...store.keys()].find(k => k.startsWith(KEY + '.unreadable.'));
  assert.equal(store.get(copy), '{broken');
});

test('a change from another tab is picked up', () => {
  const { api, store } = app({ habits:[habit()], log:logFor(20,20) });
  store.set(KEY, JSON.stringify({ habits:[habit()], log:{} }));
  assert.equal(api.sync(), true);
  assert.deepEqual(api.state.log, {});
});
