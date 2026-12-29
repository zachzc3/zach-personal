// Days marked by the owner, such as an injury or a trip, drawn as a line on every chart that covers them.
// SETLOG loads this file too. Kept with the body data as coach_v1.events = [{ day: "YYYY-MM-DD", name }], so they sync privately and aren't in this repo.
window.FitMarks = (() => {
  "use strict";
  const MOST = 20, LONG = 40, DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const show = (day, o) => { const [y, m, d] = day.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, o); };
  const short = day => show(day, { month: "short", day: "numeric" }), long = day => show(day, { month: "short", day: "numeric", year: "numeric" });
  const real = day => { if (!DAY.test(day)) return false; const [y, m, d] = day.split("-").map(Number); return new Date(y, m - 1, d).getDate() === d; };

  // Anything that isn't a real day with a name is left out
  function list(coach) {
    return (Array.isArray(coach?.events) ? coach.events : []).filter(e => real(e?.day) && typeof e.name === "string" && e.name.trim())
      .sort((a, b) => a.day.localeCompare(b.day)).slice(0, MOST).map(e => ({ day: e.day, name: e.name.trim().slice(0, LONG) }));
  }

  // An upright line for each marked day. at(day) gives its place across, or null when the chart doesn't cover it.
  function lines(coach, { at, left, right, top, bottom, paper }) {
    return list(coach).map(e => ({ ...e, x: at(e.day) })).filter(e => e.x != null && e.x >= left - 0.5 && e.x <= right + 0.5).map((e, i) => {
      // The words go on the roomier side, and are cut short only if they still don't fit
      const after = right - e.x >= e.x - left, room = Math.floor(((after ? right - e.x : e.x - left) - 6) / 6.3), full = `${short(e.day)}: ${e.name}`;
      const text = full.length > room ? `${full.slice(0, Math.max(1, room - 1)).trimEnd()}…` : full, x = e.x.toFixed(1);
      return `<g class="mark"><title>${esc(`${long(e.day)}: ${e.name}`)}</title><line x1="${x}" x2="${x}" y1="${top}" y2="${bottom}" style="stroke:currentColor;stroke-width:1.5"/><text x="${(e.x + (after ? 5 : -5)).toFixed(1)}" y="${top + 10 + (i % 3) * 14}" text-anchor="${after ? "start" : "end"}" style="fill:currentColor;font-size:12px;font-weight:600;paint-order:stroke;stroke:${paper};stroke-width:4px;stroke-linejoin:round">${esc(text)}</text></g>`;
    }).join("");
  }
  return { MOST, LONG, real, list, lines, short, long, esc };
})();
