/* Spanish by topic: back up progress to a file, and combine a backup with what's already here.
   Combining only adds: it keeps the most recent review of each word and the higher score, and is safe to repeat. */
{
const APP = "spanish-by-topic", KEYS = ["custom", "saved", "seen", "box", "due", "daily", "call"];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const num = d => { const [y, m, n] = d.split("-").map(Number); return Math.round(Date.UTC(y, m - 1, n) / 864e5); };
const isDay = d => typeof d === "string" && DAY.test(d) && new Date(num(d) * 864e5).toISOString().slice(0, 10) === d;
const obj = v => v && typeof v === "object" && !Array.isArray(v) ? v : {};
const arr = v => Array.isArray(v) ? v : [];
const int = (v, max = 1e9) => Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0;
const str = (v, n) => typeof v === "string" ? v.slice(0, n) : "";
const key = it => it.es + "|" + it.en;

/* A file can be edited or damaged, so only known fields of the right type get through. */
const cleanItem = o => { o = obj(o); return { emoji: str(o.emoji, 16), art: str(o.art, 4), es: str(o.es, 200), en: str(o.en, 200), exEs: str(o.exEs, 300), exEn: str(o.exEn, 300), note: str(o.note, 300), kind: ["word", "verb", "phrase"].includes(o.kind) ? o.kind : "word", pack: str(o.pack, 40) }; };
const items = v => arr(v).map(cleanItem).filter(i => i.es);
const pairs = (v, ok) => Object.fromEntries(Object.entries(obj(v)).filter(([k, x]) => k.length < 500 && ok(x)));
const clean = d => {
  d = obj(d); const y = obj(d.daily), c = obj(d.call);
  return {
    custom: arr(d.custom).map(obj).filter(s => /^c[a-z0-9]{1,20}$/.test(s.id)).map(s => ({ id: s.id, name: str(s.name, 40) || "My set", es: str(s.es, 40), items: items(s.items) })).filter(s => s.items.length),
    saved: items(d.saved), seen: items(d.seen),
    box: pairs(d.box, x => Number.isInteger(x) && x >= 0 && x <= 4),
    due: pairs(d.due, isDay),
    daily: { day: isDay(y.day) ? y.day : "", done: int(y.done, 10), streak: int(y.streak, 99999), last: isDay(y.last) ? y.last : "" },
    call: { pts: int(c.pts), games: int(c.games), best: pairs(c.best, x => Number.isInteger(x) && x >= 0), ...(Number.isInteger(c.level) && c.level >= 0 && c.level <= 2 ? { level: c.level } : {}), ...(typeof c.sound === "boolean" ? { sound: c.sound } : {}), ...(typeof c.quiet === "boolean" ? { quiet: c.quiet } : {}) }
  };
};

const union = (a, b, k) => { const have = new Set(a.map(k)); return [...a, ...b.filter(x => !have.has(k(x)))]; };
/* Each streak is a run of days. If the two runs touch, the real streak is both together. */
const mergeDaily = (a, b) => {
  const [hi, lo] = !b.last || (a.last && (a.last > b.last || (a.last === b.last && a.streak >= b.streak))) ? [a, b] : [b, a];
  let streak = hi.streak;
  if (hi.last && lo.last && lo.streak && num(lo.last) >= num(hi.last) - hi.streak) streak = Math.max(streak, num(hi.last) - num(lo.last) + lo.streak);
  const day = a.day > b.day ? a.day : b.day;
  return { day, done: Math.max(a.day === day ? a.done : 0, b.day === day ? b.done : 0), streak, last: hi.last };
};
const merge = (here, file, wait) => {
  const box = {}, due = {};
  const when = (s, k) => k in s.due ? num(s.due[k]) - wait[s.box[k] || 0] : k in s.box ? -1 : -2;   /* day of the last review */
  new Set([...Object.keys(here.box), ...Object.keys(file.box), ...Object.keys(here.due), ...Object.keys(file.due)]).forEach(k => {
    const a = when(here, k), b = when(file, k), s = b > a || (a === b && (file.box[k] || 0) > (here.box[k] || 0)) ? file : here;
    if (k in s.box) box[k] = s.box[k];
    if (k in s.due) due[k] = s.due[k];
  });
  const best = { ...file.call.best };
  Object.entries(here.call.best).forEach(([k, v]) => { best[k] = Math.max(v, best[k] || 0); });
  return {
    custom: union(here.custom, file.custom, s => s.id), saved: union(here.saved, file.saved, key), seen: union(here.seen, file.seen, key).slice(0, 600),
    box, due, daily: mergeDaily(here.daily, file.daily),
    call: { ...file.call, ...here.call, best, pts: Math.max(here.call.pts, file.call.pts), games: Math.max(here.call.games, file.call.games) }
  };
};

window.Backup = api => {
  const { esc, store, toast, today, wait } = api;
  let pending = null;
  const read = () => clean(Object.fromEntries(KEYS.map(k => [k, store.get(k, null)])));
  const nice = d => new Date(num(d) * 864e5).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? "" : "s"}`;
  const facts = d => [plural(d.saved.length, "saved word"), plural(Object.keys(d.box).length, "word") + " practiced", d.daily.streak ? `${d.daily.streak}-day streak as of ${nice(d.daily.last || d.daily.day || today())}` : "no streak", plural(d.call.pts, "Call the Game point"), ...(d.custom.length ? [plural(d.custom.length, "topic") + " you made"] : [])];
  const html = () => {
    const made = store.get("backup", "");
    return `<section class="backup" id="backup"><h3>Back up your progress</h3>
      <p>Your streak, saved words, review schedule and Call the Game rank live only in this browser. Keep a copy in a file, or use it to move them to another phone or computer.</p>
      <div class="row"><button class="primary" data-bk="save">Save a backup</button><button class="ghost" data-bk="pick">Restore from a file</button></div>
      <input type="file" id="bkFile" accept=".json,application/json" aria-label="Backup file" hidden>
      <p class="hint">${isDay(made) ? `Last backup made here: ${nice(made)}.` : "No backup made here yet."}</p><div id="bkOut" role="status"></div></section>`;
  };
  const made = () => { store.set("backup", today()); const h = document.querySelector("#backup .hint"); if (h) h.textContent = `Last backup made here: ${nice(today())}.`; };
  const save = async () => {
    const name = `spanish-backup-${today()}.json`, text = JSON.stringify({ app: APP, version: 1, made: today(), data: read() });
    const file = new File([text], name, { type: "application/json" });
    /* phones get the share sheet, so the file can go straight to Files, Drive or a message */
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); made(); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    const a = document.createElement("a"), url = URL.createObjectURL(file);
    a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    made(); toast("Backup sent to your downloads.");
  };
  const say = h => { const o = document.querySelector("#bkOut"); if (o) o.innerHTML = h; };
  const load = async file => {
    pending = null;
    try {
      if (file.size > 5e6) throw 0;
      const f = obj(JSON.parse(await file.text()));
      if (f.app !== APP || !f.data) throw 0;
      if (f.version !== 1) return say(`<p class="bkmsg">That backup is from a newer version of this site. Refresh the page and try again.</p>`);
      pending = clean(f.data);
      say(`<div class="bkmsg"><p><b>${isDay(f.made) ? `Backup from ${nice(f.made)}` : "Backup"}</b></p><ul>${facts(pending).map(x => `<li>${esc(x)}</li>`).join("")}</ul>
        <p>This adds the backup to what's here. Nothing saved here is erased, but words you removed since the backup will come back.</p>
        <div class="row"><button class="primary" data-bk="go">Restore it</button><button class="ghost" data-bk="cancel">Cancel</button></div></div>`);
    } catch (e) { say(`<p class="bkmsg">That isn't a backup from this site. Look for a file named spanish-backup, ending in .json. Nothing was changed.</p>`); }
  };
  const go = () => {
    const before = KEYS.map(k => ["sbt." + k, localStorage.getItem("sbt." + k)]), next = merge(read(), pending, wait);
    try { KEYS.forEach(k => localStorage.setItem("sbt." + k, JSON.stringify(next[k]))); }
    catch (e) {                                                    /* out of room: put everything back */
      before.forEach(([k]) => localStorage.removeItem(k)); before.forEach(([k, v]) => v !== null && localStorage.setItem(k, v));
      return say(`<p class="bkmsg">This browser is out of storage space, so nothing was changed.</p>`);
    }
    store.set("restored", true); location.reload();
  };
  document.addEventListener("click", e => {
    const a = e.target.closest("[data-bk]")?.dataset.bk;
    if (a === "save") save();
    else if (a === "pick") document.querySelector("#bkFile").click();
    else if (a === "cancel") { pending = null; say(""); }
    else if (a === "go" && pending) go();
  });
  document.addEventListener("change", e => { if (e.target.id === "bkFile" && e.target.files[0]) { load(e.target.files[0]); e.target.value = ""; } });
  if (store.get("restored", false)) { store.set("restored", false); toast("Backup restored."); }
  return { html };
};
}
