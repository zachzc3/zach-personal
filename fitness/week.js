// Copy my week: turns the week shown in the weekly check-in into plain text, to paste into a chat with an AI.
// It never includes a name, a place or a login, and nothing here is sent anywhere.
window.FitWeek = (() => {
  "use strict";
  const H = window.MacroCoach;
  const tidy = s => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const one = n => (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, "");
  const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const arr = x => (Array.isArray(x) ? x : []);

  // The best set: the heaviest, then the most reps. Weights in Workouts are always in pounds.
  const working = e => arr(e?.sets).filter(s => s?.done && !s.isWarmup);
  const better = (a, b) => (Number(b.weight) || 0) - (Number(a.weight) || 0) || (Number(b.reps) || 0) - (Number(a.reps) || 0);
  const best = e => { const s = [...working(e)].sort(e.usesWeight ? better : (a, b) => (Number(b.reps) || 0) - (Number(a.reps) || 0))[0]; return e.usesWeight && Number(s.weight) > 0 ? `${one(Number(s.weight))} lb x ${Number(s.reps) || 0}` : `${Number(s.reps) || 0} reps`; };
  function exercise(e, before) {
    const sets = working(e);
    if (!sets.length) return "";
    if (e.mode === "cardio") { const sum = k => sets.reduce((n, s) => n + (Number(s[k]) || 0), 0), mi = sum("distanceMi"); return `${tidy(e.name)}: ${one(sum("durationMin"))} min${mi ? `, ${one(mi)} mi` : ""}`; }
    return `${tidy(e.name)}: ${count(sets.length, "set")}, best ${best(e)}${before ? ` (time before: ${best(before)})` : ""}`;
  }

  // d: what the weekly check-in worked out. days run oldest to newest.
  function text({ days, rows, change, food, coach, sessions, metric, eaten, full, dayKey, kg, today }) {
    const acts = coach.activity || {}, end = days[6], out = [];
    const date = (k, o = { weekday: "short", month: "short", day: "numeric" }) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("en-US", o); };
    const whole = n => Math.round(n).toLocaleString("en-US"), span = m => `${Math.floor(Math.round(m) / 60)}h ${Math.round(m) % 60}m`;
    const add = (title, lines) => { if (lines.length) out.push("", title, ...lines.map(l => `- ${l}`)); };

    out.push(`My fitness week, ${date(days[0])} to ${date(end, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}`, "My goal is slow fat loss while keeping muscle.");
    const t = food.targets || {}, aims = [t.cal > 0 && `${whole(t.cal)} calories`, t.pro > 0 && `${whole(t.pro)} g protein`, coach.stepGoal > 0 && `${whole(coach.stepGoal)} steps`].filter(Boolean);
    if (aims.length) out.push(`Daily targets: ${aims.join(", ")}.`);

    add("Averages, with the week before", rows.filter(r => r.a.length || r.b.length).map(r => {
      const part = (v, list) => v == null ? "no data" : `${r.fmt(v)}${list.length < 7 ? ` (${count(list.length, r.word)})` : ""}`;
      return `${r.label}: ${part(r.now, r.a)}, was ${part(r.then, r.b)}${r.a.length > 2 && r.b.length > 2 ? `, ${change(r) === "Same" ? "no change" : `change ${change(r)}`}` : ""}`;
    }));

    add("Day by day", days.map(k => {
      const e = eaten(food, k), a = acts[k] || {}, w = kg[H.shift(k, 1)], bits = [];
      if (e.cal > 0) bits.push(`${whole(e.cal)} calories, ${whole(e.pro)} g protein${e.cal < full ? " (looks only partly logged)" : ""}`); else bits.push("no food logged");
      if (a.steps > 0) bits.push(`${whole(a.steps)} steps`);
      if (a.sleep?.asleep > 0) bits.push(`slept ${span(a.sleep.asleep)} that night${a.sleepScore > 0 ? `, score ${whole(a.sleepScore)}` : ""}`);
      if (w > 0) bits.push(`${one(metric ? w : w * H.LB)} ${metric ? "kg" : "lb"} the next morning`);
      return `${date(k)}: ${bits.join("; ")}`;
    }));

    const all = arr(sessions).filter(s => s && !isNaN(new Date(s.date))).map(s => ({ ...s, day: dayKey(new Date(s.date)) })).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const earlier = (s, e) => { for (const p of all.slice(0, all.indexOf(s)).reverse()) { const hit = arr(p.exercises).find(x => x?.name === e.name && x.mode !== "cardio" && working(x).length); if (hit) return hit; } return null; };
    const lifting = days.flatMap(k => {
      const mine = all.filter(s => s.day === k).map(s => arr(s.exercises).map(e => exercise(e, e?.mode === "cardio" ? null : earlier(s, e))).filter(Boolean)).filter(l => l.length);
      return mine.length ? mine.map(l => `${date(k)}: ${l.join("; ")}`) : arr(acts[k]?.lifts).filter(l => l?.min > 0).map(l => `${date(k)}: lifted ${whole(l.min)} min, exercises not recorded`);
    });
    add("Lifting", lifting.length ? lifting : ["None recorded"]);

    const cardio = days.flatMap(k => arr(acts[k]?.cardio).filter(c => c && !c.gone && c.min > 0).map(c => `${date(k)}: ${c.unsure ? "HIIT or lifting" : tidy(c.kind)}, ${whole(c.min)} min${c.km > 0 ? `, ${one(metric ? c.km : c.km / 1.609344)} ${metric ? "km" : "mi"}` : ""}`));
    add("Cardio and walks", cardio.length ? cardio : ["None recorded"]);

    const bp = arr(coach.bp).filter(r => days.includes(r?.date) && r.sys > 0 && r.dia > 0), mean = k => Math.round(bp.reduce((n, r) => n + r[k], 0) / bp.length);
    const waistDay = Object.keys(coach.tape || {}).filter(k => k <= end && k > H.shift(end, -28) && coach.tape[k]?.waist > 0).sort().at(-1);
    add("Other", [
      bp.length && `Blood pressure: ${mean("sys")}/${mean("dia")}, average of ${count(bp.length, "reading")}`,
      waistDay && `Waist: ${one(metric ? coach.tape[waistDay].waist : coach.tape[waistDay].waist / H.CM_PER_IN)} ${metric ? "cm" : "in"} on ${date(waistDay)}`
    ].filter(Boolean));

    out.push("", `Anything missing wasn't recorded, so don't treat it as zero. Calories burned are a watch estimate. Food averages use only days with at least ${full} calories logged.`,
      "What went well this week, and what one or two changes should I make next week?");
    return out.join("\n");
  }
  return { text };
})();
