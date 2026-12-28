// Sleep shared by Today and Trends: each night on the clock where you were, the bedtime goal, and which nights compare best.
window.FitSleep = (() => {
  "use strict";
  const H = window.MacroCoach, P = window.FitPlaces, MIN_NIGHTS = 10, LATE = 20 * 60;
  const mean = list => list.reduce((a, b) => a + b, 0) / list.length;

  // Every time is in minutes from midnight at the start of the day you woke up, so an 11 PM bedtime is -60
  function nights(coach) {
    const out = {};
    for (const [k, a] of Object.entries(coach?.activity || {})) {
      if (!(a?.sleep?.asleep > 0) || !a.sleep.start || !a.sleep.end) continue;
      const s = P.night(coach.places, H.shift(k, 1), a.sleep), day = s.end.slice(0, 10);
      const at = t => H.daysBetween(day, t.slice(0, 10)) * 1440 + +t.slice(11, 13) * 60 + +t.slice(14, 16);
      out[day] = { from: at(s.start), to: at(s.end), asleep: s.asleep, score: a.sleepScore > 0 ? a.sleepScore : null, before: k };
    }
    return out;
  }

  // ==================== BEDTIME GOAL ====================
  // Kept as coach_v1.sleepGoal = "HH:MM". Noon or later means the evening before.
  function goal(coach) {
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(coach?.sleepGoal || "");
    return m ? +m[1] * 60 + +m[2] - (+m[1] >= 12 ? 1440 : 0) : null;
  }
  // How many of the last nights were asleep by the goal
  function kept(all, by, today, days) {
    const list = Array.from({ length: days }, (_, i) => all[H.shift(today, -i)]).filter(Boolean);
    return { of: list.length, met: list.filter(n => n.from <= by).length };
  }

  // ==================== WHAT HELPS ====================
  // Workouts on the day before a night: null for none, or the latest finish in minutes after midnight (NaN when no time was saved)
  function workout(coach, day, logged) {
    const a = coach.activity?.[day] || {}, arr = x => (Array.isArray(x) ? x : []);
    const list = [...arr(a.lifts), ...arr(a.cardio).filter(c => c && !c.gone && !c.unsure && c.kind !== "Walk" && c.min > 0)];
    if (!list.length) return logged.has(day) ? NaN : null;
    const ends = list.map(x => {
      const [at, note] = P.time(coach.places, day, x.at, x.off);
      if (!/^\d\d:\d\d$/.test(at || "")) return null;
      return +at.slice(0, 2) * 60 + +at.slice(3) + (x.min || 0) + (note.includes("after midnight") ? 1440 : note ? -1440 : 0);
    }).filter(v => v != null);
    return ends.length ? Math.max(...ends) : NaN;
  }

  // The gap between two groups, and whether it stands out. Nights in the same week tend to be alike, so the spread is worked
  // out week by week. Several comparisons are made at once, so the bar is higher than for one, and both halves of the year
  // have to point the same way. a and b: [{ day, v }]
  const CLEAR = 2.8, MIN_WEEKS = 6, HALF = 4;
  function gap(a, b) {
    const ma = mean(a.map(n => n.v)), mb = mean(b.map(n => n.v)), d = ma - mb, weeks = new Map();
    const add = (list, m, sign) => { for (const n of list) { const w = Math.floor((H.daysBetween("2020-01-06", n.day)) / 7); weeks.set(w, (weeks.get(w) || 0) + sign * (n.v - m) / list.length); } };
    add(a, ma, 1); add(b, mb, -1);
    const n = weeks.size, error = Math.sqrt([...weeks.values()].reduce((t, u) => t + u * u, 0) * n / Math.max(1, n - 1));
    const days = [...a, ...b].map(x => x.day).sort(), middle = days[Math.floor(days.length / 2)];
    const steady = [x => x.day < middle, x => x.day >= middle].every(half => {
      const x = a.filter(half), y = b.filter(half);
      return x.length >= HALF && y.length >= HALF && Math.sign(mean(x.map(n => n.v)) - mean(y.map(n => n.v))) === Math.sign(d);
    });
    return { d, clear: n >= MIN_WEEKS && steady && Math.abs(d) > CLEAR * error };
  }

  // logged: days with a workout in the Workouts page. Compares the nights from the last year.
  function patterns(coach, logged, today) {
    const all = nights(coach), from = H.shift(today, -364);
    const list = Object.keys(all).filter(k => k >= from && k <= today).sort().map(k => ({ ...all[k], done: workout(coach, all[k].before, logged), dow: new Date(`${all[k].before}T12:00:00Z`).getUTCDay() }));
    const sets = [
      { id: "bed", title: "When you fell asleep", ordered: true, groups: [["Before 11 PM", n => n.from < -60], ["11 PM to midnight", n => n.from >= -60 && n.from < 0], ["Midnight to 1 AM", n => n.from >= 0 && n.from < 60], ["1 to 2 AM", n => n.from >= 60 && n.from < 120], ["After 2 AM", n => n.from >= 120]] },
      { id: "work", title: "Whether you worked out that day", groups: [["Workout", n => n.done !== null], ["No workout", n => n.done === null]] },
      { id: "late", title: "When your last workout ended", groups: [["Before 8 PM", n => n.done !== null && n.done < LATE], ["8 PM or later", n => n.done !== null && n.done >= LATE]] },
      { id: "week", title: "Weekend or weeknight", groups: [["Friday and Saturday", n => n.dow === 5 || n.dow === 6], ["Other nights", n => n.dow !== 5 && n.dow !== 6]] }
    ].map(s => {
      const groups = s.groups.map(([name, is]) => {
        const g = list.filter(is), scored = g.filter(n => n.score).map(n => ({ day: n.before, v: n.score }));
        return { name, n: g.length, mins: g.map(n => ({ day: n.before, v: n.asleep })), scores: scored, asleep: g.length ? mean(g.map(n => n.asleep)) : null, score: scored.length >= MIN_NIGHTS ? mean(scored.map(n => n.v)) : null };
      });
      const shown = groups.filter(g => g.n >= MIN_NIGHTS);
      return { ...s, groups: shown, few: groups.filter(g => g.n && g.n < MIN_NIGHTS), pairs: shown.slice(1).map((g, i) => ({ a: shown[i], b: g, ...gap(g.mins, shown[i].mins),
        score: g.score != null && shown[i].score != null ? gap(g.scores, shown[i].scores) : null })) };
    }).filter(s => s.groups.length > 1);
    return { nights: list.length, sets };
  }

  return { nights, goal, kept, patterns, MIN_NIGHTS };
})();
