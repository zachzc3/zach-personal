// The weekly workout plan. Each template in Workouts can hold the weekdays it's for, as days: [1, 4] (0 is Sunday),
// so the plan syncs and is backed up with the templates. SETLOG loads this file too.
window.FitPlan = (() => {
  "use strict";
  const ORDER = [1, 2, 3, 4, 5, 6, 0]; // weeks start on Monday, as in the Workouts recap
  const sameDay = (a, b) => a.toDateString() === b.toDateString();
  const dayName = (n, style = "long") => new Date(2024, 0, 7 + n).toLocaleDateString(undefined, { weekday: style }); // Jan 7, 2024 was a Sunday
  const daysOf = t => ORDER.filter(d => Array.isArray(t?.days) && t.days.includes(d));
  // One workout a day. If two devices each picked one for the same day, the first in the list is used.
  const on = (templates, d) => (Array.isArray(templates) ? templates : []).find(t => daysOf(t).includes(d)) || null;

  // This week, or null when nothing is planned. A planned workout counts as done when that template was
  // finished on any day this week, or when any other workout was done on its day.
  function week(templates, sessions, now = new Date()) {
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7);
    const days = ORDER.map((d, i) => ({ d, date: new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i), tpl: on(templates, d), done: false }));
    const slots = days.filter(x => x.tpl);
    if (!slots.length) return null;
    const end = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7);
    const did = (Array.isArray(sessions) ? sessions : []).map(s => ({ id: s?.templateId, at: new Date(s?.date) })).filter(s => s.at >= monday && s.at < end).sort((a, b) => a.at - b.at);
    const use = find => { for (const s of did) if (!s.used) { const slot = slots.find(x => !x.done && find(x, s)); if (slot) slot.done = s.used = true; } };
    use((x, s) => x.tpl.id === s.id && sameDay(x.date, s.at));
    use((x, s) => x.tpl.id === s.id);
    use((x, s) => sameDay(x.date, s.at));
    const at = days.findIndex(x => sameDay(x.date, now)), today = days[at];
    return { days, today, total: slots.length, done: slots.filter(x => x.done).length,
      open: days.slice(0, at).filter(x => x.tpl && !x.done), next: days.slice(at + 1).find(x => x.tpl && !x.done) || null };
  }

  // The week in a sentence or two, as plain text
  function say(w) {
    const { today, open, next } = w, name = x => x.tpl.name;
    const first = today.tpl ? `${name(today)} is ${today.done ? "done." : "planned for today."}` : "Rest day.";
    const then = today.tpl && !today.done ? "" : open.length ? ` Still open: ${open.map(x => `${name(x)} (${dayName(x.d, "short")})`).join(", ")}.` : next ? ` Next: ${name(next)} on ${dayName(next.d)}.` : "";
    return `${first}${then} ${w.done} of ${w.total} planned workout${w.total === 1 ? "" : "s"} done this week.`;
  }

  // picks: { weekday: template id }. Returns new templates, and leaves out "days" where there are none.
  const assign = (templates, picks) => templates.map(t => {
    const { days, ...rest } = t, mine = ORDER.filter(d => picks[d] === t.id);
    return mine.length ? { ...rest, days: mine } : rest;
  });

  return { ORDER, dayName, daysOf, on, week, say, assign };
})();
