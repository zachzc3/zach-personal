// The bar across the top of Today, Food, Workouts, Calendar, Trends and Body, with the sign-in. Load after sync.js.
(() => {
  "use strict";
  const LINKS = [["Today", "/zach-personal/fitness/"], ["Food", "/zach-personal/macro-tracker/"], ["Workouts", "/SETLOG/Workout_Tracker.html"], ["Calendar", "/zach-personal/fitness/calendar.html"], ["Trends", "/zach-personal/fitness/trends.html"], ["Body", "/zach-personal/coach/"]];
  const here = location.pathname.replace(/index\.html$/, "");
  if (here.startsWith("/zach-personal/fitness/")) {
    const applyTheme = () => {
      try {
        const theme = JSON.parse(localStorage.getItem("macroscale_v1"))?.theme;
        document.documentElement.style.colorScheme = ["dark", "light"].includes(theme) ? theme : "light dark";
      } catch { /* Keep the system preference if storage is unavailable. */ }
    };
    applyTheme();
    window.addEventListener("pageshow", applyTheme);
    window.addEventListener("storage", e => { if (e.key === "macroscale_v1") applyTheme(); });
  }
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>
    :host { all: initial; display: block; font: 600 15px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; }
    * { box-sizing: border-box; }
    nav { display: flex; justify-content: center; background: #16181d; padding: env(safe-area-inset-top) max(4px, env(safe-area-inset-right)) 0 max(4px, env(safe-area-inset-left)); }
    a, .cloud { flex: 0 1 112px; min-width: 0; min-height: 46px; display: grid; place-items: center; padding: 0 4px; color: #c3c8d2; text-decoration: none; border: 0; border-bottom: 3px solid transparent; background: none; font: inherit; cursor: pointer; }
    a[aria-current] { color: #fff; border-color: #f0c419; }
    .cloud { flex: 0 0 auto; padding: 0 10px; font-size: 13px; }
    .cloud span { display: flex; align-items: center; gap: 6px; }
    i { width: 9px; height: 9px; border-radius: 50%; background: #7d8594; }
    .ok i { background: #35b36b; } .busy i { background: #4c8df0; } .held i, .error i { background: #ff6b57; } .offline i { background: #f0c419; }
    [hidden] { display: none !important; }
    :focus-visible { outline: 3px solid #8ab8ff; outline-offset: -3px; }
    @media (max-width: 480px) { a { flex: 1 1 auto; font-size: 13px; padding: 0 2px; } .cloud { padding: 0 6px; font-size: 12px; } .cloud span { gap: 4px; } }
    @media (max-width: 430px) {
      nav { display: grid; grid-template-columns: repeat(3, 1fr) auto; gap: 3px; padding-top: calc(env(safe-area-inset-top) + 4px); padding-bottom: 4px; }
      nav a { font-size: 13px; min-height: 44px; border-bottom: 0; border-radius: 8px; }
      nav a[aria-current] { background: #2a2f3a; color: #fff; box-shadow: inset 0 -2.5px 0 #f0c419; }
      .cloud { grid-column: 4; grid-row: 1 / 3; padding: 0 8px; }
    }
    dialog { width: min(400px, calc(100vw - 32px)); padding: 22px; border: 0; border-radius: 16px; background: #fff; color: #16181d; font-weight: 400; }
    dialog::backdrop { background: rgb(0 0 0 / .55); }
    h2 { margin: 0 0 6px; font-size: 21px; } p { margin: 0 0 14px; }
    label { display: block; margin-bottom: 12px; font-weight: 600; }
    input { display: block; width: 100%; min-height: 46px; margin-top: 4px; padding: 0 12px; border: 1px solid #868d99; border-radius: 8px; background: #fff; color: #16181d; font: 16px system-ui, sans-serif; }
    dialog button { min-height: 46px; padding: 0 16px; border: 1px solid #868d99; border-radius: 8px; background: none; color: inherit; font: inherit; font-weight: 600; cursor: pointer; }
    dialog button.main { background: #16181d; border-color: #16181d; color: #fff; } button:disabled { opacity: .6; }
    dialog { max-height: calc(100dvh - 32px); overflow: auto; } h3 { margin: 18px 0 4px; font-size: 17px; } ul { margin: 0; padding: 0; list-style: none; } li { padding: 10px 0; border-top: 1px solid #868d9966; } li p { margin-bottom: 8px; } li button { margin-right: 8px; }
    a.plain { display: inline; padding: 0; border: 0; color: inherit; text-decoration: underline; }
    .row { display: flex; flex-wrap: wrap; gap: 8px; } .bad { color: #b3261e; } .bad:empty { display: none; }
    @media (prefers-color-scheme: dark) {
      dialog, input { background: #20242c; color: #eef0f4; } dialog button.main { background: #f0f1f4; border-color: #f0f1f4; color: #16181d; } .bad { color: #ff9d94; }
    }
  </style>
  <nav aria-label="Fitness">${LINKS.map(([t, u]) => `<a href="${u}"${here === u ? ' aria-current="page"' : ""}>${t}</a>`).join("")}<button type="button" class="cloud"><span><i></i><b></b></span></button></nav>
  <dialog aria-labelledby="t"><h2 id="t"></h2><div id="body"></div></dialog>`;
  const btn = root.querySelector(".cloud"), dlg = root.querySelector("dialog"), title = root.querySelector("h2"), body = root.querySelector("#body");
  const LABEL = { signedout: "Sign in", busy: "Syncing", ok: "Synced", offline: "Offline", error: "Problem", held: "Check" };
  let shown = "";

  function draw(s) {
    btn.hidden = !FitSync.ready;
    const look = s.state === "ok" && s.clashes ? "held" : s.state;
    btn.className = `cloud ${look}`;
    btn.querySelector("b").textContent = LABEL[look] || "";
    if (dlg.open && s.state !== shown && s.state !== "busy") panel(s);
  }
  const day = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); };
  const counted = (g, n = g.count) => `${n.toLocaleString()} ${n === 1 ? /^(days of|weights on)/.test(g.name) ? g.name.replace("days", "day").replace("weights", "weight") : g.name.replace(/ies$/, "y").replace(/s$/, "") : g.name}${g.from ? `, ${g.from === g.to ? day(g.from) : `${day(g.from)} to ${day(g.to)}`}` : ""}`;

  // ==================== TWO VERSIONS ====================
  const FIELDS = { steps: "steps", kcal: "calories burned", active: "active calories", rhr: "resting heart rate", sleepScore: "sleep score", kg: "weight", fat: "body fat %", waist: "waist", hips: "hips", chest: "chest", arm: "arm", thigh: "thigh", neck: "neck", cal: "calories", pro: "protein", carb: "carbs", grams: "grams", name: "name" };
  const imperial = () => { try { return JSON.parse(localStorage.getItem("macroscale_v1"))?.profile?.unitSystem !== "metric"; } catch { return true; } };
  function said(k, v) {
    if (k === "sleep") return `sleep ${Math.floor(v.asleep / 60)}h ${v.asleep % 60}m`;
    if (k === "kg") return `weight ${(imperial() ? v * 2.2046226 : v).toFixed(1)} ${imperial() ? "lb" : "kg"}`;
    if (["waist", "hips", "chest", "arm", "thigh", "neck"].includes(k)) return `${FIELDS[k]} ${(imperial() ? v / 2.54 : v).toFixed(1)} ${imperial() ? "in" : "cm"}`;
    return FIELDS[k] && v !== null && typeof v !== "object" ? `${FIELDS[k]} ${typeof v === "number" ? v.toLocaleString() : v}` : "";
  }
  // The parts that differ, in words. Anything with no plain name is just called the other version.
  function describe(mine, other) {
    const list = v => v && typeof v === "object" ? Object.keys(v).filter(k => JSON.stringify(mine?.[k]) !== JSON.stringify(other?.[k])).map(k => said(k, v[k])).filter(Boolean).slice(0, 4).join(", ") : v == null ? "" : String(v).slice(0, 60);
    return [list(mine) || "this device's version", list(other) || "the other version"];
  }
  function drawClashes() {
    const box = body.querySelector("#clashes"), list = FitSync.conflicts();
    box.hidden = !list.length;
    if (!list.length) return;
    box.innerHTML = `<h3></h3><p>This device's version is in use. Pick the other one if it's right.</p><ul></ul>`;
    box.querySelector("h3").textContent = `${list.length} change${list.length === 1 ? " was" : "s were"} made in two places`;
    for (const c of list.slice(0, 20)) {
      const li = document.createElement("li"), date = /\d{4}-\d\d-\d\d/.exec(c.id)?.[0], [mine, other] = describe(c.kept, c.other), what = c.kept?.name || c.other?.name;
      const p = document.createElement("p");
      p.textContent = `${[date && day(date), typeof what === "string" && what].filter(Boolean).join(", ") || FitSync.KIND_NAMES[FitSync.kindOf(c.id)] || "A setting"}. In use: ${mine}. Other: ${other}.`;
      li.append(p);
      for (const [text, use] of [["Keep this one", ""], ["Use the other", "1"]]) { const b = document.createElement("button"); b.textContent = text; b.dataset.do = "settle"; b.dataset.key = c.key; b.dataset.use = use; li.append(b); }
      box.querySelector("ul").append(li);
    }
  }
  function panel(s) {
    shown = s.state;
    if (s.state === "signedout" || s.state === "off") {
      title.textContent = "Sign in";
      body.innerHTML = `<p>Use your SETLOG login. What's already on this device is kept and added to your account.</p>
        <form><label>Email<input id="fit-email" type="email" autocomplete="username" required></label>
        <label>Password<input id="fit-password" type="password" autocomplete="current-password" required></label>
        <p class="bad" role="alert"></p><div class="row"><button class="main">Sign in</button><button type="button" data-do="close">Cancel</button></div></form>`;
      body.querySelector("form").addEventListener("submit", async e => {
        e.preventDefault();
        const go = body.querySelector(".main"), bad = body.querySelector(".bad");
        go.disabled = true; go.textContent = "Signing in"; bad.textContent = "";
        try { await FitSync.signIn(root.getElementById("fit-email").value.trim(), root.getElementById("fit-password").value); }
        catch (err) {
          bad.textContent = /invalid login/i.test(err.message) ? "That email or password isn't right." : /fetch|network|load failed/i.test(err.message) ? "Couldn't connect. Check your internet and try again." : err.message;
          go.disabled = false; go.textContent = "Sign in";
        }
      });
      return;
    }
    const when = s.at ? new Date(s.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";
    title.textContent = { ok: "Synced", offline: "You're offline", error: "Sync problem", held: "Remove these everywhere?" }[s.state] || "Syncing";
    body.innerHTML = `<p id="msg"></p><p id="who"></p><div class="row">${s.state === "held"
      ? `<button data-do="restore" class="main">Bring them back</button><button data-do="remove">Remove everywhere</button>`
      : `<button data-do="sync" class="main">Sync now</button><button data-do="out">Sign out</button>`}<button data-do="close">Close</button></div>
      <div id="clashes" hidden></div>
      <p style="margin:16px 0 0"><a class="plain" href="/zach-personal/fitness/backup.html">Back up or restore everything</a></p>
      ${localStorage.getItem(FitSync.COPY_KEY) ? `<p style="margin:16px 0 0"><button data-do="copy">Download the copy from before your first sync</button></p>` : ""}`;
    body.querySelector("#msg").textContent = {
      ok: `This device is up to date with your account as of ${when}. New numbers from your phone arrive when its Shortcut runs.`, error: `${s.message} Your data is still saved on this device.`,
      offline: "Keep logging. Everything is saved on this device and will sync when you're back online.",
      held: `Removed on this device: ${(s.groups || []).map(g => counted(g)).join("; ") || `${s.held} items`}. They're still in your account and on your other devices.`
    }[s.state] || "";
    body.querySelector("#who").textContent = s.email ? `Signed in as ${s.email}.` : "";
    drawClashes();
  }
  body.addEventListener("click", async e => {
    const act = e.target.dataset?.do;
    if (!act) return;
    if (act === "close") return dlg.close();
    if (act === "settle") {
      const msg = body.querySelector("#msg");
      try { FitSync.settle(e.target.dataset.key, Boolean(e.target.dataset.use)); drawClashes(); msg.textContent = "Saved."; }
      catch (err) { msg.textContent = err.name === "QuotaExceededError" ? "This browser is out of storage space, so nothing was changed." : err.message; }
      return;
    }
    if (act === "copy") {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([localStorage.getItem(FitSync.COPY_KEY)], { type: "application/json" }));
      a.download = "fitness-before-first-sync.json"; a.click();
      return setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
    e.target.disabled = true;
    if (act === "sync") await FitSync.sync();
    if (act === "out") await FitSync.signOut();
    if (act === "restore" || act === "remove") await FitSync.answerHeld(act === "remove");
    panel(FitSync.status);
  });
  btn.addEventListener("click", () => { panel(FitSync.status); dlg.showModal(); });
  // Typing in the sign-in box shouldn't set off the page's own shortcuts
  host.addEventListener("keydown", e => e.stopPropagation());
  document.body.prepend(host);
  FitSync.onStatus(draw);
  FitSync.start();
})();
