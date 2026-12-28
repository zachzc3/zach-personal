// Fat loss check: reads weight, waist and lifts over the last 8 weeks together. It only reads, and it says so when there isn't enough.
window.FatLoss = (() => {
  "use strict";
  const H = window.MacroCoach;
  const DAYS = 56, HALF = 28;
  const STEADY = 0.1, FAST = 1;           // % of body weight a week, the same rules as Body
  const WAIST = 1.27, LIFT = 5, ALL = 3;  // half an inch in cm, then % for one lift and for all of them: this app's guesses
  // How many standard errors a line has to be from flat, by points beyond the first two. It's Student's t, so fewer points means a higher bar:
  // 95% for waist, and 98% for weight, which has plenty of points but wobbles for longer.
  const T95 = [Infinity, 12.71, 4.3, 3.18, 2.78, 2.57, 2.45, 2.36], T98 = [Infinity, 31.82, 6.96, 4.54, 3.75, 3.36, 3.14, 3];
  const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
  const median = list => { const s = [...list].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const arr = x => (Array.isArray(x) ? x : []);
  const way = (n, edge) => (n <= -edge ? "down" : n >= edge ? "up" : "steady");
  function perDay(points, T) {
    const mx = mean(points.map(p => p[0])), my = mean(points.map(p => p[1])), den = points.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
    const slope = points.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / den;
    const left = points.reduce((s, p) => s + (p[1] - my - slope * (p[0] - mx)) ** 2, 0);
    // Clear means the line is well beyond what the usual scatter around it would produce
    return { slope, clear: Math.abs(slope) > T[Math.min(points.length - 2, 7)] * Math.sqrt(left / (points.length - 2) / den) };
  }

  // values: { day: number }. Needs enough points, at least 4 weeks from first to last, and a recent one.
  function trend(values, today, need, weekly) {
    const from = H.shift(today, 1 - DAYS), keys = Object.keys(values).filter(k => k >= from && k <= today && values[k] > 0).sort();
    if (!keys.length) return { missing: "none" };
    const out = { from: keys[0], to: keys.at(-1), count: keys.length, last: values[keys.at(-1)], need };
    if (H.daysBetween(out.to, today) > 14) return { ...out, missing: "old" };
    if (keys.length < need) return { ...out, missing: "few" };
    if (H.daysBetween(out.from, out.to) < HALF) return { ...out, missing: "short" };
    // Weight wanders for days at a time, so it goes in as one average a week. Counting each day would make a wobble look like proof.
    let points = keys.map(k => [H.daysBetween(k, today), values[k]]);
    if (weekly) points = Object.values(points.reduce((w, p) => ((w[Math.floor(p[0] / 7)] ??= []).push(p), w), {})).map(w => [mean(w.map(p => p[0])), mean(w.map(p => p[1]))]);
    if (points.length < 4) return { ...out, missing: "gaps" };
    const { slope, clear } = perDay(points.map(([x, y]) => [-x, y]), weekly ? T98 : T95);
    return { ...out, clear, perWeek: slope * 7, average: mean(keys.map(k => values[k])) };
  }

  // One number per workout for each lift: the best set as an estimated one-rep max (Epley). More than 15 reps says little about strength.
  // Assisted lifts are left out, because there a lower weight means stronger.
  function strength(sessions, today, dayKey) {
    const from = H.shift(today, 1 - DAYS), middle = H.shift(today, 1 - HALF), lifts = {};
    for (const s of arr(sessions)) {
      const when = new Date(s?.date);
      if (isNaN(when)) continue;
      const day = dayKey(when);
      if (day < from || day > today) continue;
      for (const e of arr(s.exercises)) {
        if (!e?.usesWeight || e.mode === "cardio" || /assist/i.test(e.name)) continue;
        const best = Math.max(0, ...arr(e.sets).filter(x => x?.done && !x.isWarmup).map(x => [Number(x.weight), Number(x.reps)]).filter(([w, r]) => w > 0 && r >= 1 && r <= 15).map(([w, r]) => (r === 1 ? w : w * (1 + r / 30))));
        if (best) ((lifts[String(e.name)] ??= { before: [], after: [] })[day < middle ? "before" : "after"]).push(best);
      }
    }
    const list = Object.entries(lifts).filter(([, l]) => l.before.length > 1 && l.after.length > 1)
      .map(([name, l]) => { const pct = (median(l.after) / median(l.before) - 1) * 100; return { name, pct, way: way(pct, LIFT) }; }).sort((a, b) => b.pct - a.pct);
    const out = { list, seen: Object.keys(lifts).length };
    if (list.length < 3) return { ...out, missing: out.seen ? "few" : "none" };
    const pct = median(list.map(l => l.pct));
    return { ...out, pct, way: way(pct, ALL) };
  }

  function check({ kg, tape, sessions, today, dayKey }) {
    const weight = trend(kg, today, 8, true), waist = trend(Object.fromEntries(Object.entries(tape || {}).map(([k, t]) => [k, t?.waist])), today, 4), lifts = strength(sessions, today, dayKey);
    if (!weight.missing) { weight.pct = weight.perWeek / weight.average * 100; weight.way = weight.clear ? way(weight.pct, STEADY) : "steady"; weight.fast = weight.way === "down" && weight.pct < -FAST; }
    if (!waist.missing) { waist.change = waist.perWeek * H.daysBetween(waist.from, waist.to) / 7; waist.way = waist.clear ? way(waist.change, WAIST) : "steady"; }
    return { weight, waist, lifts, ...verdict(weight, waist, lifts) };
  }

  function verdict(weight, waist, lifts) {
    const w = weight.way, t = waist.way, l = lifts.way;
    if (!w) return { title: "Not enough yet", text: "This needs a weight trend first. See what's missing below." };
    const pace = weight.fast ? " You're losing faster than 1% of your weight a week, though, and slower is easier on muscle." : "";
    if (w === "down") {
      if (l === "down") return { title: "Watch your muscle", text: `Your weight is going down, and so are your lifts. Some of the loss could be muscle, but poor sleep, missed workouts or eating less can also drag lifts down.${pace}` };
      if (!l) return t === "down" ? { title: "Losing fat, muscle unknown", text: `Your weight and waist are both down, which fits losing fat. There aren't enough logged lifts to say how your muscle is holding up.${pace}` }
        : { title: "Losing weight", text: `Your weight is going down, but there aren't enough logged lifts${t ? "" : " or waist measurements"} to say whether it's fat or muscle.${t === "up" ? " Your waist measured larger, so check that you're measuring at the same spot." : ""}${pace}` };
      const kept = l === "up" ? "your lifts are going up" : "your lifts are holding steady";
      if (t === "down") return { title: weight.fast ? "Working, but fast" : "On track", text: `Your weight and waist are down and ${kept}. That fits losing fat and keeping muscle.${pace}` };
      if (!t) return { title: weight.fast ? "Good signs, but fast" : "Good signs so far", text: `Your weight is down and ${kept}. Waist measurements would help show that it's fat.${pace}` };
      return { title: "Mixed signs", text: `Your weight is down and ${kept}, but your waist ${t === "up" ? "measured larger" : "hasn't clearly changed"}. Measure at the same spot and time of day, and check again in a few weeks.${pace}` };
    }
    if (t === "down") return { title: l === "down" ? "Mixed signs" : "Possibly losing fat", text: `Your waist is down while your weight is ${w === "up" ? "going up" : "steady"}. ${l === "up" ? "With your lifts going up, that fits losing fat and gaining muscle." : l === "down" ? "Your lifts are down too, so it isn't clear what's changing." : l ? "Your lifts are steady, so you may be losing fat without the scale showing it." : "That can happen when you lose fat and gain muscle, but there aren't enough logged lifts to tell."}` };
    const strong = l === "up" ? " Your lifts are going up, so your training is working." : l === "down" ? " Your lifts are down too, so look at sleep, food and missed workouts first." : "";
    if (w === "up") return { title: "Gaining weight", text: `Your weight is going up${t === "up" ? " and so is your waist, which fits gaining some fat" : ""}.${strong}` };
    return { title: "Holding steady", text: `Your weight isn't clearly moving${t === "up" ? ", and your waist measured larger" : t ? ", and neither is your waist" : ""}, so there's no sign of fat loss right now.${strong}` };
  }
  return { check };
})();
