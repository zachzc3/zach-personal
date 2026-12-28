// Bedtime goal and What helps you sleep, on Trends.
(() => {
  "use strict";
  const H = window.MacroCoach, S = window.FitSleep, $ = id => document.getElementById(id), BODY = "coach_v1";
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const clock = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return new Date(2000, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }); };
  const span = m => { m = Math.round(m); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`; };
  const saved = m => { m = (m + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };

  // ==================== BEDTIME GOAL ====================
  const times = []; for (let m = -240; m <= 240; m += 15) times.push(m); // 8 PM to 4 AM
  $("goal").innerHTML = `<option value="">No goal</option>${times.map(m => `<option value="${saved(m)}">${clock(m)}</option>`).join("")}`;
  function drawGoal(coach, all, today) {
    const by = S.goal(coach);
    if (document.activeElement !== $("goal")) $("goal").value = by == null ? "" : saved(by);
    if (by == null) { $("goal-note").textContent = "Pick the time you want to be asleep by. Today will count the nights you make it."; return; }
    const two = S.kept(all, by, today, 14), next = by - 15;
    $("goal-note").innerHTML = !two.of ? "No sleep recorded in the last 14 days, so there's nothing to count yet."
      : `Asleep by ${clock(by)} on <strong>${two.met} of ${two.of}</strong> recorded night${two.of === 1 ? "" : "s"} in the last 14 days.${two.of >= 10 && two.met / two.of >= 0.8 && next >= times[0] ? ` You're making it most nights, so ${clock(next)} could be next.` : ""}`;
  }
  $("goal").onchange = e => {
    let coach;
    try { coach = JSON.parse(localStorage.getItem(BODY)) || { app: "coach" }; } catch { $("goal-note").textContent = "Your saved body data can't be read, so nothing was changed."; return; }
    if (e.target.value) coach.sleepGoal = e.target.value; else delete coach.sleepGoal;
    try { localStorage.setItem(BODY, JSON.stringify(coach)); } catch { $("goal-note").textContent = "This browser is out of storage space, so nothing was saved."; return; }
    window.FitSync.changed();
    e.target.blur();
    render();
  };

  // ==================== WHAT HELPS ====================
  // One sentence a comparison, and only a difference that stands out from the usual night-to-night spread is called one
  function sentence(s) {
    const lower = t => t.replace(/^(Before|After|Midnight)/, w => w.toLowerCase());
    if (s.ordered) {
      const drop = s.pairs.filter(p => p.clear && p.d <= -15).sort((a, b) => a.d - b.d)[0];
      return drop ? `The biggest drop is for nights that started ${lower(drop.b.name)}: <strong>${span(-drop.d)} less sleep</strong> than ${lower(drop.a.name)}.` : "No bedtime stands out from the one before it.";
    }
    const [p] = s.pairs, [a, b] = s.groups, name = { work: ["after a workout", "nights without one"], late: ["after a workout that ended before 8 PM", "after a later one"], week: ["on Fridays and Saturdays", "other nights"] }[s.id];
    const said = [];
    if (p.clear && Math.abs(p.d) >= 10) said.push(`<strong>${span(Math.abs(p.d))} ${p.d < 0 ? "more" : "less"} sleep</strong>`);
    if (p.score?.clear && Math.abs(p.score.d) >= 2) { const n = Math.round(Math.abs(p.score.d)); said.push(`a score <strong>${n} points ${p.score.d < 0 ? "higher" : "lower"}</strong>`); }
    return said.length ? `Nights ${name[0]} had ${said.join(" and ")} than ${name[1]}.` : `No clear difference between ${{ work: "workout days and other days", late: "finishing before 8 PM and later", week: "Fridays and Saturdays and the other nights" }[s.id]}.`;
  }

  let drawn = "";
  function render() {
    const coach = read(BODY) || {}, all = S.nights(coach), today = dayKey(new Date()), sessions = read("workout-sessions");
    $("helps-section").hidden = !Object.keys(all).length;
    if ($("helps-section").hidden) return;
    drawGoal(coach, all, today);
    const logged = new Set((Array.isArray(sessions) ? sessions : []).map(x => new Date(x?.date)).filter(d => !isNaN(d)).map(dayKey));
    const { nights, sets } = S.patterns(coach, logged, today), top = Math.max(...sets.flatMap(s => s.groups.map(g => g.asleep)), 1);
    const html = sets.map(s => {
      const scored = s.groups.some(g => g.score != null);
      return `<div class="cmp"><h3>${s.title}</h3><p>${sentence(s)}</p><table><thead><tr><th scope="col">Nights</th><th scope="col">Average sleep</th>${scored ? `<th scope="col">Score</th>` : ""}</tr></thead><tbody>${s.groups.map(g =>
        `<tr><th scope="row">${g.name}<small>${g.n} nights</small></th><td class="amount"><span>${span(g.asleep)}</span><i style="width:${(g.asleep / top * 100).toFixed(1)}%"></i></td>${scored ? `<td>${g.score == null ? "—" : Math.round(g.score)}</td>` : ""}</tr>`).join("")}</tbody></table>${s.few.length ? `<p class="few">Left out: ${s.few.map(g => `${g.name} (${g.n} night${g.n === 1 ? "" : "s"})`).join(", ")}.</p>` : ""}</div>`;
    }).join("") || `<p>Not enough nights yet. Each group needs at least ${S.MIN_NIGHTS}, and you have ${nights} from the last year.</p>`;
    if (html !== drawn) $("helps").innerHTML = drawn = html;
  }

  window.addEventListener("storage", e => { if (!e.key || [BODY, "workout-sessions"].includes(e.key)) render(); });
  window.addEventListener("pageshow", render);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });
  let state;
  render();
  if (location.hash === "#goal") window.addEventListener("load", () => { $("helps-section").scrollIntoView(); $("goal").focus({ preventScroll: true }); });
  FitSync.onStatus(s => { if (s.state !== state) { state = s.state; render(); } });
})();
