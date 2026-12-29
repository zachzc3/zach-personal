// The vitamin checklist on Today. Saved on its own as vitamins_v1:
//   list:  [{ id, name, from, gone }]   from is the day it was added. gone hides it but keeps its history.
//   taken: { "YYYY-MM-DD_id": 1 or 0 }  one entry a tick, so ticks made on two devices never clash. Unticking saves a 0.
(() => {
  "use strict";
  const KEY = "vitamins_v1", H = window.MacroCoach, $ = id => document.getElementById(id), BACK = 6, MOST = 30;
  const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
  let back = 0; // how many days before today is shown
  let shown = false; // the list was opened again after everything was ticked

  function load() {
    const v = JSON.parse(localStorage.getItem(KEY)) ?? {};
    if (!isObj(v)) throw new Error("unreadable");
    return { ...v, list: Array.isArray(v.list) ? v.list.filter(x => x?.id && typeof x.name === "string") : [], taken: isObj(v.taken) ? v.taken : {} };
  }
  // Returns what went wrong, or nothing
  function change(edit) {
    let v;
    try { v = load(); } catch { return "Your saved vitamins can't be read, so nothing was changed."; }
    edit(v);
    try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { return "This browser is out of storage space, so nothing was saved."; }
    FitSync.changed();
    return "";
  }

  // The last 7 days, or fewer for something new. Today only counts once it's ticked, because the day isn't over.
  function week(v, x, today) {
    const took = k => v.taken[`${k}_${x.id}`] === 1, end = took(today) ? today : H.shift(today, -1);
    const days = [0, 1, 2, 3, 4, 5, 6].map(i => H.shift(end, -i)), first = [x.from, ...days.filter(took)].filter(Boolean).sort()[0], count = days.filter(k => !first || k >= first);
    return count.length > 1 ? `Taken ${count.filter(took).length} of the last ${count.length} days` : took(today) ? "Taken today" : "";
  }

  function draw() {
    const today = dayKey(new Date()), day = H.shift(today, -back), [y, m, d] = day.split("-").map(Number);
    let v;
    try { v = load(); } catch { $("vit-sum").textContent = "Your saved vitamins can't be read on this device."; $("vit-day-row").hidden = $("vit-edit").hidden = $("vit-show").hidden = true; $("vit-all").hidden = false; $("vit-list").innerHTML = ""; return; }
    const list = v.list.filter(x => !x.gone).sort((a, b) => a.name.localeCompare(b.name)), on = x => v.taken[`${day}_${x.id}`] === 1, n = list.filter(on).length;
    const focus = document.activeElement?.dataset?.vit;
    // Once today is all ticked, the section shrinks to one line
    const done = back === 0 && list.length > 0 && n === list.length;
    $("vit-show").hidden = !done;
    $("vit-show").textContent = shown ? "Hide" : "Show";
    $("vit-show").setAttribute("aria-expanded", String(shown));
    $("vit-all").hidden = done && !shown;
    $("vit-day-row").hidden = !list.length;
    $("vit-edit").hidden = false;
    if (!list.length) $("vit-edit").open = true;
    $("vit-day").textContent = back === 0 ? "Today" : back === 1 ? "Yesterday" : new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
    $("vit-prev").disabled = back >= BACK;
    $("vit-next").disabled = back === 0;
    $("vit-sum").textContent = !list.length ? "Add what you take, then tick it off each day." : n === list.length ? "All taken." : `${n} of ${list.length} taken.`;
    $("vit-list").innerHTML = list.map(x => `<li><label><input type="checkbox" data-vit="${esc(x.id)}"${on(x) ? " checked" : ""} /><span>${esc(x.name)}<small>${back ? "" : week(v, x, today)}</small></span></label></li>`).join("");
    $("vit-names").innerHTML = list.map(x => `<li><span>${esc(x.name)}</span><button type="button" class="link" data-off="${esc(x.id)}" aria-label="Remove ${esc(x.name)}">Remove</button></li>`).join("");
    if (focus && $("vit-all").hidden) $("vit-show").focus({ preventScroll: true });
    else if (focus) [...$("vit-list").querySelectorAll("input")].find(b => b.dataset.vit === focus)?.focus();
  }

  const say = t => { $("vit-note").textContent = t; };
  $("vit-list").addEventListener("change", e => {
    const id = e.target.dataset?.vit, day = H.shift(dayKey(new Date()), -back);
    if (!id) return;
    shown = false;
    say(change(v => { v.taken = { ...v.taken, [`${day}_${id}`]: e.target.checked ? 1 : 0 }; }));
    draw();
  });
  $("vit-names").addEventListener("click", e => {
    const id = e.target.dataset?.off;
    if (!id) return;
    shown = true; // still editing, so removing the last unticked one shouldn't close the list
    let name = "";
    const problem = change(v => { v.list = v.list.map(x => { if (x.id !== id) return x; name = x.name; return { ...x, gone: true }; }); });
    say(problem || `Removed ${name}. Add it again to bring back its history.`);
    draw();
  });
  $("vit-add").addEventListener("submit", e => {
    e.preventDefault();
    const name = $("vit-name").value.replace(/\s+/g, " ").trim();
    if (!name) return say("Type a name first.");
    if (name.length > 60) return say("Keep the name under 60 characters.");
    // The same name gets the same id on every device, so adding it on two doesn't make two
    const id = FitSync.hash(name.toLowerCase()), today = dayKey(new Date());
    let problem = "";
    try {
      const now = load().list.filter(x => !x.gone);
      if (now.some(x => x.id === id)) problem = `${name} is already on your list.`;
      else if (now.length >= MOST) problem = `The list holds up to ${MOST}.`;
    } catch { /* change() says so */ }
    problem ||= change(v => { v.list = [...v.list.filter(x => x.id !== id), { id, name, from: today }]; });
    if (problem) return say(problem);
    $("vit-name").value = "";
    say(`Added ${name}.`);
    draw();
  });
  $("vit-show").onclick = () => { shown = !shown; if (!shown) $("vit-edit").open = false; say(""); draw(); };
  $("vit-prev").onclick = () => { shown = true; back = Math.min(BACK, back + 1); say(""); draw(); };
  $("vit-next").onclick = () => { back = Math.max(0, back - 1); say(""); draw(); };
  window.addEventListener("storage", e => { if (!e.key || e.key === KEY) draw(); });
  // Coming back to the page starts on today again, so a tick made in the morning isn't saved to an old day
  let seen = dayKey(new Date());
  const fresh = () => { const now = dayKey(new Date()); if (now !== seen) { seen = now; back = 0; shown = false; } draw(); };
  document.addEventListener("visibilitychange", () => { if (!document.hidden) fresh(); });
  window.addEventListener("pageshow", fresh);
  draw();
})();
