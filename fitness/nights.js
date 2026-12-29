// Bedtime and sunrise, on Trends: a row for every night of a month, with the sunrise where you were.
(() => {
  "use strict";
  const H = window.MacroCoach, P = window.FitPlaces, $ = id => document.getElementById(id), BODY = "coach_v1";
  const read = () => { try { return JSON.parse(localStorage.getItem(BODY)) || {}; } catch { return {}; } };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const asDate = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
  const show = (k, o) => asDate(k).toLocaleDateString(undefined, o), short = k => show(k, { month: "short", day: "numeric" });
  const clock = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return new Date(2000, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }); };
  const bare = m => clock(m).replace(/\s*[AP]M$/i, ""), hour = h => new Date(2000, 0, 1, ((h % 24) + 24) % 24).toLocaleTimeString(undefined, { hour: "numeric" }).replace(/\s/, " ");
  const span = m => { m = Math.round(m); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`; };
  const middle = list => { const s = [...list].sort((a, b) => a - b), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
  const CITY = Object.fromEntries(P.CITIES.map(c => [c.n, c]));

  let month = /(\d{4}-\d\d)$/.exec(location.hash)?.[1] || null, picked = null, rows = [], tops = [], drawn = ""; // no month chosen means the newest one with a night in it

  function render() {
    const coach = read(), nights = FitSleep.nights(coach), today = dayKey(new Date()), have = Object.keys(nights).filter(k => k <= today).sort();
    $("nights-section").hidden = !have.length;
    drawPlaces(coach.places || {});
    if (!have.length) return;
    const first = have[0].slice(0, 7), last = have.at(-1).slice(0, 7), m = !month || month > last ? last : month < first ? first : month;
    const move = n => { const d = asDate(`${m}-01`); d.setMonth(d.getMonth() + n); return dayKey(d).slice(0, 7); };
    const go = n => { month = move(n); picked = null; history.replaceState(null, "", `#${location.hash.slice(1).replace(/,?\d{4}-\d\d$/, "") || "year"},${month}`); render(); };
    $("nights-month").textContent = show(`${m}-01`, { month: "long", year: "numeric" });
    $("nights-prev").disabled = m <= first; $("nights-next").disabled = m >= last;
    $("nights-prev").onclick = () => go(-1); $("nights-next").onclick = () => go(1);

    const end = new Date(+m.slice(0, 4), +m.slice(5), 0).getDate();
    rows = Array.from({ length: end }, (_, i) => `${m}-${String(i + 1).padStart(2, "0")}`).filter(k => k <= today).reverse()
      .map(k => { const place = P.of(coach.places, k); return { k, place, sun: place ? P.sunrise(place, k) : null, ...nights[k], marks: FitMarks.list(coach).filter(e => e.day === k) }; });
    const width = $("nights").clientWidth, stamp = JSON.stringify([width, rows]);
    if (stamp !== drawn) { drawn = stamp; if (picked >= rows.length) picked = null; draw(width); }
    say();
  }

  function draw(W) {
    const slept = rows.filter(r => r.asleep), RH = 26, T = 24, L = 50, PAD = 34, GAP = 20;
    // A marked day gets its own strip, just above the night that ended that morning because newer nights are higher up
    let down = T;
    tops = rows.map(r => { down += r.marks.length * GAP; const at = down; down += RH; return at; });
    const HT = down + 4;
    const lo = Math.floor(Math.min(-60, ...slept.map(r => r.from)) / 60), hi = Math.ceil(Math.max(540, ...slept.map(r => r.to), ...rows.filter(r => r.sun != null).map(r => r.sun)) / 60);
    const x = m => L + PAD + (m - lo * 60) / ((hi - lo) * 60) * (W - L - 2 * PAD), f = n => n.toFixed(1), y = i => tops[i];
    const every = [1, 2, 3, 4, 6].find(n => (hi - lo) / n * 46 <= W - L - 2 * PAD + 20) || 6;
    let svg = "";
    rows.forEach((r, i) => { if (r.sun != null) svg += `<rect class="light" x="${f(x(r.sun))}" y="${y(i)}" width="${f(Math.max(0, W - x(r.sun)))}" height="${RH + 0.5}"/>`; });
    for (let h = Math.ceil(lo / every) * every; h <= hi; h += every) svg += `<line class="${h ? "g" : "mid"}" x1="${f(x(h * 60))}" x2="${f(x(h * 60))}" y1="${T}" y2="${HT - 4}"/><text x="${f(x(h * 60))}" y="${T - 8}" text-anchor="middle">${hour(h)}</text>`;
    svg += `<rect class="on" x="0" width="${W}" height="${RH}" rx="5" hidden/>`;
    rows.forEach((r, i) => {
      svg += `<text class="date" x="0" y="${y(i) + 17.5}">${show(r.k, { weekday: "short" })} ${+r.k.slice(8)}</text>`;
      if (r.asleep) svg += `<rect class="bar" x="${f(x(r.from))}" y="${y(i) + 6}" width="${f(Math.max(3, x(r.to) - x(r.from)))}" height="14" rx="4"/>`;
    });
    // The sunrise steps down the rows, and breaks where the place isn't known
    let path = "", on = false;
    rows.forEach((r, i) => { if (r.sun == null) { on = false; return; } path += `${on ? "L" : "M"}${f(x(r.sun))} ${y(i)}V${y(i) + RH}`; on = true; });
    if (path) svg += `<path class="halo" d="${path}"/><path class="sun" d="${path}"/>`;
    rows.forEach((r, i) => { if (r.asleep) svg += `<text class="time" x="${f(x(r.from) - 5)}" y="${y(i) + 17.5}" text-anchor="end">${bare(r.from)}</text><text class="time" x="${f(x(r.to) + 5)}" y="${y(i) + 17.5}">${bare(r.to)}</text>`; });
    rows.forEach((r, i) => r.marks.forEach((e, n) => { const at = y(i) - (r.marks.length - n) * GAP + GAP - 3; svg += `<g class="mark"><line x1="0" x2="${W}" y1="${at}" y2="${at}"/><text x="0" y="${at - 4}">${esc(`${short(e.day)}: ${e.name}`)}</text></g>`; }));
    $("nights").innerHTML = `<svg width="${W}" height="${HT}" viewBox="0 0 ${W} ${HT}" aria-hidden="true">${svg}</svg>`;

    const pick = e => { const at = e.clientY - $("nights").getBoundingClientRect().top, i = tops.findIndex(t => at >= t && at < t + RH); picked = i >= 0 ? i : null; say(); };
    $("nights").onclick = pick;
    $("nights").onpointermove = e => { if (e.pointerType === "mouse") pick(e); };
    $("nights").onpointerleave = e => { if (e.pointerType === "mouse") { picked = null; say(); } };
    $("nights").onkeydown = e => {
      const to = { ArrowDown: (picked ?? -1) + 1, ArrowUp: (picked ?? rows.length) - 1, Home: 0, End: rows.length - 1 }[e.key];
      if (e.key === "Escape") { picked = null; say(); }
      if (to == null) return;
      e.preventDefault(); picked = Math.max(0, Math.min(rows.length - 1, to)); say();
    };
    const sunny = rows.some(r => r.sun != null);
    $("nights-key").innerHTML = `<span><i class="k-bar"></i>Asleep</span>${sunny ? `<span><i class="k-sun"></i>Sunrise</span><span><i class="k-light"></i>Daylight</span>` : ""}`;
    $("nights-table").innerHTML = `<thead><tr><th scope="col">Woke up</th><th scope="col">Asleep</th><th scope="col">Awake</th><th scope="col">Sunrise</th><th scope="col">Place</th></tr></thead><tbody>${rows.map(r => `<tr><th scope="row">${short(r.k)}</th>${r.asleep ? `<td>${clock(r.from)}</td><td>${clock(r.to)}</td>` : `<td class="none">—</td><td class="none">—</td>`}<td>${r.sun == null ? "—" : clock(r.sun)}</td><td>${esc(r.place?.n || "—")}</td></tr>`).join("")}</tbody>`;
  }

  function say() {
    const r = rows[picked], on = $("nights").querySelector(".on"), slept = rows.filter(x => x.asleep);
    if (!on) return;
    on.toggleAttribute("hidden", !r);
    if (r) {
      on.setAttribute("y", tops[picked]);
      const gap = r.asleep && r.sun != null ? r.to - r.sun : 0;
      $("nights-note").innerHTML = `<strong>${show(r.k, { weekday: "short", month: "short", day: "numeric" })}${r.place ? `, ${esc(r.place.n)}` : ""}.</strong> ${r.asleep ? `Asleep at ${clock(r.from)}, up at ${clock(r.to)}, with ${span(r.asleep)} of sleep.` : "No sleep recorded."}${r.sun == null ? "" : ` Sunrise was at ${clock(r.sun)}${!r.asleep ? "" : Math.abs(gap) < 1 ? ", right as you woke up" : `, ${span(Math.abs(gap))} ${gap > 0 ? "before" : "after"} you woke up`}.`}`;
      return;
    }
    const lit = slept.filter(x => x.sun != null), early = lit.filter(x => x.to < x.sun).length, suns = rows.filter(x => x.sun != null).map(x => x.sun);
    $("nights-note").innerHTML = !slept.length ? "No sleep recorded this month."
      : `Usually asleep by <strong>${clock(middle(slept.map(x => x.from)))}</strong> and up at <strong>${clock(middle(slept.map(x => x.to)))}</strong>.${suns.length ? ` The sun rose between ${clock(Math.min(...suns))} and ${clock(Math.max(...suns))}, and you were up before it on ${early} of ${lit.length} days.` : ""}`;
  }

  // ==================== PLACES ====================
  const options = P.CITIES.map(c => `<option>${esc(c.n)}</option>`).join("");
  $("p-home").innerHTML = `<option value="">Choose a city</option>${options}`;
  $("p-city").innerHTML = options;
  let listed = "";
  function drawPlaces(places) {
    const stamp = JSON.stringify(places);
    $("nights-ask").hidden = !!places.home;
    if (stamp === listed) return;
    listed = stamp;
    $("p-home").value = CITY[places.home?.n] ? places.home.n : "";
    const long = k => show(k, { month: "short", day: "numeric", year: "numeric" });
    const stays = (places.stays || []).map((s, i) => ({ ...s, i })).sort((a, b) => b.from.localeCompare(a.from));
    $("p-list").innerHTML = stays.map(s => `<li><span><strong>${esc(s.n)}</strong><small>${long(s.from)} to ${long(s.to)}</small></span><button type="button" class="link" data-i="${s.i}" aria-label="Remove ${esc(s.n)}, ${long(s.from)}">Remove</button></li>`).join("");
  }
  function change(edit, done) {
    let coach;
    try { coach = JSON.parse(localStorage.getItem(BODY)) || { app: "coach" }; } catch { $("p-note").textContent = "Your saved body data can't be read, so nothing was changed."; return false; }
    coach.places = edit({ home: null, stays: [], ...coach.places });
    try { localStorage.setItem(BODY, JSON.stringify(coach)); } catch { $("p-note").textContent = "This browser is out of storage space, so nothing was saved."; return false; }
    FitSync.changed();
    render();
    $("p-note").textContent = done;
    return true;
  }
  $("p-home").onchange = e => change(p => ({ ...p, home: CITY[e.target.value] || null }), "Saved.");
  $("p-list").onclick = e => { const i = e.target.closest("button")?.dataset.i; if (i != null) change(p => ({ ...p, stays: p.stays.filter((_, n) => n !== +i) }), "Removed."); };
  $("p-add").onsubmit = e => {
    e.preventDefault();
    const from = $("p-from").value, to = $("p-to").value;
    if (!from || !to || to < from) { $("p-note").textContent = "Pick the first and last morning you woke up there. Nothing was saved."; return; }
    if (change(p => ({ ...p, stays: [...p.stays, { from, to, ...CITY[$("p-city").value] }] }), "Added.")) $("p-from").value = $("p-to").value = "";
  };

  window.addEventListener("storage", e => { if (!e.key || e.key === BODY) render(); });
  window.addEventListener("marked", render);
  window.addEventListener("pageshow", render);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });
  window.addEventListener("hashchange", () => { const m = /(\d{4}-\d\d)$/.exec(location.hash)?.[1]; if (m) { month = m; picked = null; render(); } });
  let wait, state;
  window.addEventListener("resize", () => { clearTimeout(wait); wait = setTimeout(render, 150); });
  render();
  FitSync.onStatus(s => { if (s.state !== state) { state = s.state; render(); } });
})();
