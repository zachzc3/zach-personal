// Reads scale, Garmin, tape measure and blood pressure data, and works out the numbers behind the page.
// Everything here runs on the device. Nothing is uploaded.
window.MacroCoach = (() => {
  "use strict";

  const LB = 2.2046226;
  const KCAL_PER_KG = 7700; // common approximation for body weight change
  const FULL_DAY_MS = 23 * 60 * 60 * 1000 - 1; // 23 h allows for the clock change
  const FULL_LOG_KCAL = 800; // below this a diary day is treated as partly logged

  // ==================== DATES & MATH ====================
  function shift(key, days) {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
  }
  function daysBetween(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000); }
  function mean(list) { return list.length ? list.reduce((s, v) => s + v, 0) / list.length : null; }
  function slope(points) {
    const mx = mean(points.map(p => p.x)), my = mean(points.map(p => p.y));
    const den = points.reduce((s, p) => s + (p.x - mx) ** 2, 0);
    return den ? points.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0) / den : null;
  }
  function numberIn(text, min, max) {
    const m = /-?\d[\d,]*(\.\d+)?/.exec(String(text ?? ""));
    if (!m) return null;
    const n = Number(m[0].replace(/,/g, ""));
    return n >= min && n <= max ? n : null;
  }

  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  // "09/16/2026, 10:28 AM", "2026-09-16 10:28:00", "Sep 16, 2026" or "9/16/2026" (US month first)
  function parseWhen(text) {
    const s = String(text ?? "").trim();
    let y, mo, d;
    let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s);
    if (m) [y, mo, d] = [+m[1], +m[2], +m[3]];
    else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s))) [mo, d, y] = [+m[1], +m[2], +m[3]];
    else if ((m = /^([a-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})/i.exec(s)) && MONTHS.includes(m[1].toLowerCase())) {
      [mo, d, y] = [MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2], +m[3]];
    } else return null;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    const t = /(\d{1,2}):(\d{2})(?::\d{2})?\s*([AP]M)?/i.exec(s.slice(m[0].length));
    let minutes = 0;
    const timed = Boolean(t);
    if (t) {
      let h = +t[1];
      if (t[3]) h = (h % 12) + (/p/i.test(t[3]) ? 12 : 0);
      minutes = h * 60 + +t[2];
    }
    return { key: dt.toISOString().slice(0, 10), minutes, timed };
  }

  // ==================== CSV ====================
  function parseCsv(text) {
    const rows = [];
    let row = [], cell = "", quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
      else if (c !== "\r") cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(v => v.trim()));
  }

  function toKg(cell, header) {
    const n = numberIn(cell, 1, 800);
    if (n == null) return null;
    const unit = /(kg|lbs?)\b/i.exec(String(cell).replace(/\d/g, " ")) || /(kg|lbs?)\b/i.exec(header);
    if (!unit) return null; // never guess the unit
    return /kg/i.test(unit[1]) ? n : n / LB;
  }

  const PARTS = {
    waist: ["Waist", /^waist/i], hips: ["Hips", /^hips?\b/i], chest: ["Chest", /^(chest|bust)/i],
    arm: ["Upper arm", /^(upper ?)?(arm|bicep)s?\b/i], thigh: ["Thigh", /^thighs?\b/i], neck: ["Neck", /^neck/i]
  };
  const CM_PER_IN = 2.54;
  const validCm = cm => cm >= 15 && cm <= 250;

  function toCm(cell, header) {
    const n = numberIn(cell, 1, 400);
    if (n == null) return null;
    const re = /(cm|inch(?:es)?|in|")(?![a-z])/i;
    const unit = re.exec(String(cell).replace(/[\d.]/g, " ")) || re.exec(header.replace(/^\w+/, ""));
    if (!unit) return null; // never guess the unit
    const cm = /cm/i.test(unit[1]) ? n : n * CM_PER_IN;
    return validCm(cm) ? cm : null;
  }

  function validBp(sys, dia) { return sys >= 50 && sys <= 300 && dia >= 30 && dia <= 200 && sys > dia; }

  function parseHealthCsv(text) {
    const rows = parseCsv(text.replace(/^\uFEFF/, ""));
    // Some apps put a title or a name above the column headings
    const isHead = r => r.some(h => /^\s*(measure\w* )?(time|date)/i.test(h)) && r.length > 1;
    const headAt = rows.slice(0, 15).findIndex(isHead);
    const head = (rows.splice(0, Math.max(0, headAt) + 1).pop() || []).map(h => h.trim());
    const col = re => head.findIndex(h => re.test(h));
    const c = {
      when: col(/^(measure\w* )?date/i), time: col(/^(measure\w* )?time/i), kg: col(/^weight/i), fat: col(/^body fat/i),
      muscle: col(/^muscle mass/i), bmi: col(/^bmi/i), steps: col(/^(total )?steps/i),
      kcal: col(/^total calories/i), active: col(/^active calories/i), rhr: col(/^resting (hr|heart)/i),
      sys: col(/systolic|^sys\b/i), dia: col(/diastolic|^dia\b/i), pulse: col(/^(pulse|heart rate)/i),
      both: col(/^(blood pressure|bp)\b(?!.*(systolic|diastolic))/i)
    };
    if (c.when < 0) { c.when = c.time; c.time = -1; }
    const parts = Object.entries(PARTS).map(([id, [, re]]) => [id, col(re)]).filter(([, i]) => i >= 0);
    const body = {}, activity = {}, tape = {}, bp = [];
    let skipped = 0;
    if (c.when < 0 || (c.kg < 0 && c.steps < 0 && !parts.length && (c.sys < 0 || c.dia < 0) && c.both < 0)) return null;
    const at = (r, i) => (i < 0 ? null : r[i]);
    for (const r of rows) {
      while (r.length > head.length && !r.at(-1).trim()) r.pop();
      // A stray comma, as in 1,234 without quotes, would shift every column after it
      if (r.length > head.length) { skipped++; continue; }
      // The same comma in a short row: 1,234 would read as 1 step and 234 in the next column
      if (r.length < head.length && c.steps >= 0 && /^\s*\d{1,3}\s*$/.test(r[c.steps] ?? "") && /^\s*\d{3}\s*$/.test(r[c.steps + 1] ?? "")) { skipped++; continue; }
      const when = parseWhen(c.time < 0 ? r[c.when] : `${String(r[c.when]).trim()} ${at(r, c.time) ?? ""}`);
      const kg = c.kg < 0 ? null : toKg(r[c.kg], head[c.kg]);
      const steps = numberIn(at(r, c.steps), 0, 200000);
      const sizes = parts.map(([id, i]) => [id, toCm(at(r, i), head[i])]).filter(([, cm]) => cm != null);
      const pair = c.both < 0 ? null : /(\d{2,3})\s*\/\s*(\d{2,3})/.exec(at(r, c.both) ?? "");
      const sys = pair ? +pair[1] : numberIn(at(r, c.sys), 1, 400), dia = pair ? +pair[2] : numberIn(at(r, c.dia), 1, 400);
      const hasBp = sys != null && dia != null && validBp(sys, dia);
      if (!when || ((kg == null || kg < 20 || kg > 350) && steps == null && !sizes.length && !hasBp)) { skipped++; continue; }
      if (sizes.length) tape[when.key] = { ...tape[when.key], ...Object.fromEntries(sizes) };
      if (hasBp) bp.push({ date: when.key, minutes: when.timed ? when.minutes : null, sys, dia, pulse: numberIn(at(r, c.pulse), 25, 250) });
      if (kg != null && kg >= 20 && kg <= 350) {
        // Keep the first weigh-in of the day, the closest to a fasted morning weight
        const old = body[when.key];
        if (!old || when.minutes < old.minutes) {
          body[when.key] = {
            minutes: when.minutes, kg,
            fat: numberIn(at(r, c.fat), 2, 70),
            muscleKg: c.muscle < 0 ? null : toKg(r[c.muscle], head[c.muscle]),
            bmi: numberIn(at(r, c.bmi), 10, 80)
          };
        }
      }
      if (steps != null) {
        activity[when.key] = {
          steps, kcal: numberIn(at(r, c.kcal), 500, 12000),
          active: numberIn(at(r, c.active), 0, 10000), rhr: numberIn(at(r, c.rhr), 25, 150)
        };
      }
    }
    Object.values(body).forEach(b => delete b.minutes);
    return { body, activity, tape, bp, skipped };
  }
  // How many days or readings a file held
  function countOf(got) {
    return Object.keys(got.body).length + Object.keys(got.activity).length + Object.keys(got.tape || {}).length + (got.bp || []).length;
  }

  // ==================== SHORTCUT LINK ====================
  // Reads #add?steps=8000&weight=150&waist=33&sys=118&dia=76&pulse=60
  // Steps belong to yesterday, everything else to today. Blank values are left out.
  function parseLink(hash, today, lastKg = null) {
    const query = new URLSearchParams(hash.replace(/^#add\??/, ""));
    const got = { body: {}, activity: {}, tape: {}, bp: [], skipped: 0 }, problems = [];
    const read = (name, label, units, lo, hi) => {
      const text = (query.get(name) ?? "").trim();
      if (!text) return null;
      const m = /^(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*([a-z/]*)$/i.exec(text);
      const unit = (m?.[3] || "").toLowerCase(), value = m ? Number(m[1].replace(/,/g, "") + (m[2] || "")) : NaN;
      if (value === 0) return null; // Shortcuts adds up "no samples" as 0
      const scale = units ? units[unit] : 1;
      if (!m || !scale || !(value * scale >= lo && value * scale <= hi)) {
        problems.push(`${label} was left out because "${text.slice(0, 30)}" doesn't look right.`);
        return null;
      }
      return value * scale;
    };
    const steps = read("steps", "Steps", null, 1, 200000);
    const kg = read("weight", "Weight", { "": 1 / LB, lb: 1 / LB, lbs: 1 / LB, kg: 1 }, 20, 350);
    // With no unit this is inches, so a bare 82 is really centimeters
    const waist = read("waist", "Waist", { "": CM_PER_IN, in: CM_PER_IN, cm: 1 }, 40, 190);
    const sys = read("sys", "The top blood pressure number", null, 50, 300);
    const dia = read("dia", "The bottom blood pressure number", null, 30, 200);
    const pulse = read("pulse", "Pulse", null, 25, 250);
    if (steps != null) got.activity[shift(today, -1)] = { steps: Math.round(steps), kcal: null, active: null, rhr: null };
    if (kg != null) {
      // Kilograms sent as pounds would still be a possible weight, so compare it with the last one
      if (lastKg && Math.abs(kg / lastKg - 1) > 0.2) problems.push("Weight was left out because it's more than 20% away from your last one. Check that the Shortcut sends pounds.");
      else got.body[today] = { kg, fat: null, muscleKg: null, bmi: null };
    }
    if (waist != null) got.tape[today] = { waist };
    if (sys != null && dia != null && validBp(sys, dia)) got.bp.push({ date: today, minutes: null, sys: Math.round(sys), dia: Math.round(dia), pulse: pulse == null ? null : Math.round(pulse) });
    else if (sys != null || dia != null) problems.push("Blood pressure was left out because it needs a top number and a smaller bottom number.");
    return { got, problems };
  }

  // ==================== APPLE HEALTH EXPORT ====================
  // The export can be over a gigabyte, so it's read in pieces and only a few kinds of record are kept.
  const APPLE = {
    HKQuantityTypeIdentifierBodyMass: "kg", HKQuantityTypeIdentifierBodyFatPercentage: "fat", HKQuantityTypeIdentifierBodyMassIndex: "bmi",
    HKQuantityTypeIdentifierBloodPressureSystolic: "sys", HKQuantityTypeIdentifierBloodPressureDiastolic: "dia",
    HKQuantityTypeIdentifierStepCount: "steps", HKQuantityTypeIdentifierRestingHeartRate: "rhr",
    HKQuantityTypeIdentifierActiveEnergyBurned: "active", HKQuantityTypeIdentifierBasalEnergyBurned: "resting",
    HKQuantityTypeIdentifierWaistCircumference: "waist", HKCategoryTypeIdentifierSleepAnalysis: "sleep"
  };
  const STAGES = [[/awake/i, 1], [/deep/i, 2], [/rem$/i, 3], [/core/i, 4], [/asleep/i, 5]];

  // What each kind of workout is called here. Lifting and "Other" aren't cardio.
  const CARDIO = [[/walk/, "Walk"], [/run/, "Run"], [/hik/, "Hike"], [/cycling|biking/, "Ride"], [/stair|stepmill/, "Stairs"], [/elliptical/, "Elliptical"], [/rowing/, "Row"],
    [/swim/, "Swim"], [/dance/, "Dance"], [/tabletennis/, "Table tennis"], [/tennis/, "Tennis"], [/pickleball/, "Pickleball"], [/basketball/, "Basketball"], [/soccer/, "Soccer"], [/volleyball/, "Volleyball"],
    [/interval|hiit/, "HIIT"], [/jumprope/, "Jump rope"], [/mixedcardio/, "Cardio"]];
  const cardioKind = type => { const t = String(type).toLowerCase().replace(/^hkworkoutactivitytype/, "").replace(/[^a-z]/g, ""); return CARDIO.find(([re]) => re.test(t))?.[1]; };

  // Apps copy workouts to each other, so when two sources cover the same time only one counts: Garmin, then a watch, then Strava.
  // Garmin files lifting under HIIT, so its HIIT counts as lifting.
  const rank = w => w.src === "Connect" ? 0 : w.src === "Strava" ? 2 : 1;
  const same = (a, b) => Math.min(a.to, b.to) - Math.max(a.from, b.from) > 0.5 * Math.min(a.to - a.from, b.to - b.from);
  const garminLift = w => w.src === "Connect" && cardioKind(w.type) === "HIIT", isLift = w => /strength/i.test(w.type) || garminLift(w);
  function pickCardio(list) {
    const lifting = list.filter(isLift), kept = [], days = {};
    for (const w of list.filter(w => cardioKind(w.type) && !isLift(w) && w.to > w.from).sort((a, b) => rank(a) - rank(b) || a.from - b.from)) {
      const kind = cardioKind(w.type), min = Math.round(w.min);
      if (min < 1 || min > 1440 || (kind === "HIIT" && lifting.some(l => same(l, w))) || kept.some(k => k.src !== w.src && same(k, w))) continue;
      kept.push(w);
      const at = new Date(w.from * 60000).toISOString(), one = { at: at.slice(11, 16), kind, min, ...w.zone };
      if (w.km > 0.05 && w.km < 500) one.km = Math.round(w.km * 100) / 100;
      (days[at.slice(0, 10)] ??= []).push(one);
    }
    for (const list of Object.values(days)) list.sort((a, b) => a.at.localeCompare(b.at));
    return days;
  }

  // Lifting from another app, such as Strong: only when and how long, because the export has no exercises
  function pickLifts(list) {
    const kept = [], days = {};
    for (const w of list.filter(w => isLift(w) && w.to > w.from && w.min >= 1 && w.min <= 1440).sort((a, b) => garminLift(a) - garminLift(b) || a.from - b.from)) {
      if (kept.some(k => same(k, w))) continue;
      kept.push(w);
      const at = new Date(w.from * 60000).toISOString();
      (days[at.slice(0, 10)] ??= []).push({ at: at.slice(11, 16), min: Math.round(w.min), ...(garminLift(w) ? { hiit: true } : {}), ...w.zone });
    }
    for (const list of Object.values(days)) list.sort((a, b) => a.at.localeCompare(b.at));
    return days;
  }

  async function readAppleXml(stream, onProgress) {
    const first = { kg: {}, fat: {}, bmi: {}, waist: {} }, sums = { steps: {}, active: {}, resting: {} }, rhr = {}, pressure = {}, sleep = {}, zone = {}, workouts = [];
    const zoneOf = t => { const z = / ([+-])(\d\d)(\d\d)$/.exec(t || ""); return z ? { off: (z[1] === "-" ? -1 : 1) * (z[2] * 60 + +z[3]) } : {}; }; // minutes from UTC, for FitPlaces
    const minuteOf = t => Math.floor(Date.parse(t.slice(0, 10) + "T" + t.slice(11, 16) + "Z") / 60000); // the clock time where it was recorded
    const toKm = (n, unit) => n * ({ km: 1, mi: 1.609344, m: 0.001, yd: 0.0009144, ft: 0.0003048 }[unit] || 0);
    const keepWorkout = tag => {
      const a = {};
      for (const [, k, v] of tag.matchAll(/ (\w+)="([^"]*)"/g)) a[k] = v;
      if (tag.startsWith("<WorkoutS")) { if (/Distance/.test(a.type) && workouts.length) workouts.at(-1).km ||= toKm(Number(a.sum), a.unit); return; }
      if (!/^\d{4}-\d\d-\d\d \d\d:\d\d/.test(a.startDate || "") || !a.endDate) return;
      const from = minuteOf(a.startDate), to = minuteOf(a.endDate), min = Number(a.duration) * ({ s: 1 / 60, hr: 60 }[a.durationUnit] || 1);
      workouts.push({ type: a.workoutActivityType || "", src: a.sourceName || "", from, to, min: min > 0 ? min : to - from, km: toKm(Number(a.totalDistance) || 0, a.totalDistanceUnit), zone: zoneOf(a.startDate) });
    };
    const keep = tag => {
      if (tag.startsWith("<W")) return keepWorkout(tag);
      const type = APPLE[/ type="([^"]*)"/.exec(tag)?.[1]];
      if (!type) return;
      const a = {};
      for (const [, k, v] of tag.matchAll(/ (sourceName|unit|startDate|endDate|value)="([^"]*)"/g)) a[k] = v;
      const at = a.startDate || "", day = at.slice(0, 10), n = Number(a.value);
      if (!/^\d{4}-\d\d-\d\d \d\d:\d\d/.test(at)) return;
      if (type === "sleep") {
        const kind = STAGES.find(([re]) => re.test(a.value || ""))?.[1], from = minuteOf(at), to = minuteOf(a.endDate || "");
        if (kind && to > from && to - from < 960) {
          (sleep[a.sourceName || ""] ??= []).push([from, to, kind]);
          zone[a.endDate.slice(0, 10)] = zoneOf(a.endDate);
        }
        return;
      }
      if (!(n > 0)) return;
      const src = a.sourceName || "";
      if (type in sums) {
        const kcal = type === "steps" ? n : /^kJ$/i.test(a.unit) ? n / 4.184 : n;
        const by = (sums[type][day] ??= {});
        by[src] = (by[src] || 0) + kcal;
      } else if (type === "rhr") { if (!rhr[day] || src === "Connect" || rhr[day][0] !== "Connect") rhr[day] = [src, n]; }
      else if (type === "sys" || type === "dia") (pressure[at] ??= {})[type] = n;
      else {
        const v = type === "kg" ? n * ({ lb: 1 / LB, g: 0.001, st: 14 / LB }[a.unit] || 1) : type === "fat" ? (n <= 1 ? n * 100 : n) : type === "waist" ? n * ({ in: CM_PER_IN, m: 100, ft: 12 * CM_PER_IN }[a.unit] || 1) : n;
        if (!first[type][day] || at < first[type][day][0]) first[type][day] = [at, v]; // the first of the day, as the Shortcut does
      }
    };

    const TAG = /<(?:Record|Workout|WorkoutStatistics) /g;
    const reader = stream.pipeThrough(new TextDecoderStream()).getReader();
    let rest = "", exported = "", seen = false, chars = 0, told = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      rest += value; chars += value.length;
      if (!seen && /<HealthData\b/.test(rest)) seen = true;
      exported ||= /<ExportDate value="(\d{4}-\d\d-\d\d)/.exec(rest)?.[1] || "";
      if (!seen && chars > 2e6) break;
      let p = 0;
      for (;;) {
        TAG.lastIndex = p;
        const start = TAG.exec(rest)?.index ?? -1;
        if (start < 0) { p = Math.max(p, rest.length - 20); break; }
        const end = rest.indexOf(">", start);
        if (end < 0) { p = start; break; }
        keep(rest.slice(start, end));
        p = end;
      }
      rest = rest.slice(p);
      if (chars - told > 20e6) { told = chars; onProgress?.(Math.round(chars / 1e6)); await new Promise(r => setTimeout(r)); }
    }
    if (!seen) return null;

    const got = { body: {}, activity: {}, tape: {}, bp: [], skipped: 0, fill: true };
    const round = (n, d) => Math.round(n * 10 ** d) / 10 ** d, inside = (n, lo, hi) => n >= lo && n <= hi ? n : null;
    for (const [day, [at, kg]] of Object.entries(first.kg)) {
      if (inside(kg, 20, 350) == null) { got.skipped++; continue; }
      const v = round(kg, 4), fat = inside(first.fat[day]?.[1], 2, 70), bmi = inside(first.bmi[day]?.[1], 8, 80);
      got.body[day] = { kg: v, fat: fat == null ? null : round(fat, 1), muscleKg: null, bmi: bmi == null ? null : round(bmi, 1), weighed: { at: at.slice(11, 16), kg: v, ...zoneOf(at) } };
    }
    for (const [day, [, cm]] of Object.entries(first.waist)) if (validCm(cm)) got.tape[day] = { waist: round(cm, 2) };
    for (const [at, r] of Object.entries(pressure)) {
      const sys = Math.round(r.sys), dia = Math.round(r.dia);
      if (validBp(sys, dia)) got.bp.push({ date: at.slice(0, 10), minutes: +at.slice(11, 13) * 60 + +at.slice(14, 16), sys, dia, pulse: null, ...zoneOf(at) });
      else got.skipped++;
    }
    const dayOf = key => (got.activity[key] ??= { steps: null, kcal: null, active: null, rhr: null });
    // A phone and a watch both count the same walk, so use one of them: Garmin, unless it counted far less than
    // another device (not worn all day), or else the one that counted most
    for (const [day, by] of Object.entries(sums.steps)) {
      const most = Math.max(...Object.values(by)), n = inside(Math.round(by.Connect >= most * 0.7 ? by.Connect : most), 1, 200000);
      if (n) dayOf(day).steps = n;
    }
    for (const [day, [, n]] of Object.entries(rhr)) if (inside(n, 25, 150)) dayOf(day).rhr = Math.round(n);
    for (const [day, by] of Object.entries(sums.resting)) {
      const rest = by.Connect, moved = sums.active[day]?.Connect;
      if (rest >= 800 && moved > 0 && rest + moved >= 1000 && rest + moved <= 12000) Object.assign(dayOf(day), { kcal: Math.round(moved) + Math.round(rest), active: Math.round(moved), phone: true });
    }
    if (exported) {
      delete got.activity[exported]; // the day of the export is only part of a day
      for (const set of [got.body, got.activity, got.tape]) for (const k of Object.keys(set)) if (k > exported) delete set[k];
      got.bp = got.bp.filter(r => r.date <= exported);
    }
    for (const [day, list] of Object.entries(pickCardio(workouts))) if (!exported || day <= exported) dayOf(day).cardio = list;
    for (const [day, list] of Object.entries(pickLifts(workouts))) if (!exported || day <= exported) dayOf(day).lifts = list;
    // Two sleep apps can cover the same night, so each night comes from one of them: Garmin, or else the longest
    const byNight = {};
    for (const [src, pieces] of Object.entries(sleep)) for (const n of nights(pieces)) {
      const day = n.end.slice(0, 10), old = byNight[day];
      if (!old || src === "Connect" || (old.src !== "Connect" && n.asleep > old.n.asleep)) byNight[day] = { src, n };
    }
    for (const [day, { n }] of Object.entries(byNight)) if (!exported || day <= exported) dayOf(shift(day, -1)).sleep = { ...n, ...zone[day] };
    return got;
  }

  // The same rules as the Shortcut's receiver: pieces under 90 minutes apart are one sleep, overlaps count once,
  // and each night is the longest sleep that ended that day.
  function nights(pieces) {
    const best = {}, stamp = m => new Date(m * 60000).toISOString().slice(0, 16);
    const finish = block => {
      const kinds = new Map(), n = [0, 0, 0, 0, 0, 0];
      for (const [a, b, k] of block) for (let m = a; m < b; m++) if (!(kinds.get(m) <= k)) kinds.set(m, k);
      let start = Infinity, end = -Infinity;
      for (const [m, k] of kinds) { n[k]++; if (k > 1) { start = Math.min(start, m); end = Math.max(end, m + 1); } }
      const asleep = n[2] + n[3] + n[4] + n[5];
      if (asleep < 60) return;
      const night = { start: stamp(start), end: stamp(end), asleep, deep: n[2], rem: n[3], light: n[4], awake: n[1] }, day = night.end.slice(0, 10);
      if (!(best[day]?.asleep >= asleep)) best[day] = night;
    };
    let block = [], last = -Infinity;
    for (const p of [...pieces].sort((a, b) => a[0] - b[0])) {
      if (p[0] - last >= 89 && block.length) { finish(block); block = []; }
      block.push(p);
      last = Math.max(block.length > 1 ? last : -Infinity, p[1]);
    }
    if (block.length) finish(block);
    return Object.values(best);
  }

  // ==================== GARMIN JSON & ZIP ====================
  function parseGarminDays(list) {
    if (!Array.isArray(list)) return null;
    const activity = {};
    let skipped = 0, seen = false;
    for (const r of list) {
      if (!r || !("calendarDate" in r) || !("totalSteps" in r)) continue;
      seen = true;
      const when = parseWhen(r.calendarDate);
      // The export's last day is usually only part of a day, which would drag averages down
      if (!when || r.totalSteps == null || !(r.durationInMilliseconds >= FULL_DAY_MS)) { skipped++; continue; }
      activity[when.key] = {
        steps: r.totalSteps, kcal: numberIn(r.totalKilocalories, 500, 12000),
        active: numberIn(r.activeKilocalories, 0, 10000), rhr: numberIn(r.currentDayRestingHeartRate ?? r.restingHeartRate, 25, 150) // the day's own number, which is what Garmin sends Apple Health
      };
    }
    return seen ? { body: {}, activity, skipped } : null;
  }

  // Garmin's sleepData files: one record a night, by the day you woke up, with times in UTC. Each night is saved with the day before it,
  // on this device's clock, and "off" says how far that is from UTC so Fitness can show it on the clock where you were.
  function parseGarminSleep(list) {
    if (!Array.isArray(list)) return null;
    const activity = {}, clock = t => {
      const ms = Date.parse(`${String(t).slice(0, 19)}Z`), off = -new Date(ms).getTimezoneOffset();
      return { off, at: new Date(ms + off * 60000).toISOString().slice(0, 16) };
    };
    let skipped = 0, seen = false;
    for (const r of list) {
      if (!r || !("calendarDate" in r) || !("sleepStartTimestampGMT" in r)) continue;
      seen = true;
      const when = parseWhen(r.calendarDate), min = k => Math.round((r[`${k}SleepSeconds`] || 0) / 60), asleep = min("deep") + min("light") + min("rem");
      if (!when || asleep < 60 || asleep > 1200 || !r.sleepStartTimestampGMT || !r.sleepEndTimestampGMT) { skipped++; continue; }
      const start = clock(r.sleepStartTimestampGMT), end = clock(r.sleepEndTimestampGMT), score = numberIn(r.sleepScores?.overallScore, 1, 100);
      activity[shift(when.key, -1)] = {
        sleep: { start: start.at, end: end.at, asleep, deep: min("deep"), rem: min("rem"), light: min("light"), awake: min("awake"), off: end.off, ...(start.off !== end.off ? { startOff: start.off } : {}) }, // the two differ on a night the clocks changed
        ...(score ? { sleepScore: Math.round(score) } : {})
      };
    }
    return seen ? { body: {}, activity, skipped } : null;
  }

  // Opens only the files it needs inside a Garmin or Apple Health export, so a large zip stays fast on a phone
  async function readZip(file, onProgress) {
    const view = async (from, to) => new DataView(await file.slice(from, to).arrayBuffer());
    const tailStart = Math.max(0, file.size - 65557);
    const tail = await view(tailStart, file.size);
    let end = tail.byteLength - 22;
    while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error("That zip file looks incomplete. Try downloading it again.");
    const dirSize = tail.getUint32(end + 12, true), dirAt = tail.getUint32(end + 16, true);
    if (dirAt === 0xffffffff) throw new Error("That zip is too large to read here. Unzip it and choose the UDSFile and sleepData files.");
    const dir = await view(dirAt, dirAt + dirSize);
    const merged = { body: {}, activity: {}, skipped: 0 };
    let found = 0;
    for (let p = 0; p + 46 <= dir.byteLength && dir.getUint32(p, true) === 0x02014b50;) {
      const method = dir.getUint16(p + 10, true), size = dir.getUint32(p + 20, true), full = dir.getUint32(p + 24, true);
      const nameLen = dir.getUint16(p + 28, true);
      const next = p + 46 + nameLen + dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true);
      const at = dir.getUint32(p + 42, true);
      const name = new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, nameLen));
      p = next;
      const apple = /(^|\/)export\.xml$/i.test(name);
      if (!apple && (!/(^|\/)(UDSFile[^/]*|[^/]*sleepData)\.json$/i.test(name) || full > 50e6)) continue;
      const local = await view(at, at + 30);
      const from = at + 30 + local.getUint16(26, true) + local.getUint16(28, true);
      let stream = file.slice(from, from + size).stream();
      if (method === 8) {
        if (!window.DecompressionStream) throw new Error("This browser can't open zip files. Unzip it and choose the UDSFile and sleepData files.");
        stream = stream.pipeThrough(new DecompressionStream("deflate-raw"));
      } else if (method !== 0) continue;
      if (apple) { const got = await readAppleXml(stream, onProgress); if (got) return got; continue; }
      const data = JSON.parse(await new Response(stream).text()), part = parseGarminDays(data) || parseGarminSleep(data);
      if (!part) continue;
      found++;
      for (const [day, a] of Object.entries(part.activity)) merged.activity[day] = { steps: null, kcal: null, active: null, rhr: null, ...merged.activity[day], ...a };
      merged.skipped += part.skipped;
    }
    if (!found) throw new Error("No Garmin daily summaries or Apple Health export were found in that zip.");
    return merged;
  }

  async function readFile(file, onProgress) {
    let result;
    if (/\.zip$/i.test(file.name)) result = await readZip(file, onProgress);
    else if (/\.xml$/i.test(file.name)) result = await readAppleXml(file.stream(), onProgress);
    else {
      const text = await file.text();
      if (/^\uFEFF?\s*[[{]/.test(text)) {
        let data;
        try { data = JSON.parse(text.replace(/^\uFEFF/, "")); } catch { throw new Error("That file is damaged or incomplete."); }
        result = parseGarminDays(data) || parseGarminSleep(data);
      } else result = parseHealthCsv(text);
    }
    if (!result) throw new Error("I couldn't find a date with weight, steps, measurements or blood pressure in this file.");
    if (!countOf(result)) {
      throw new Error("No usable days were found in this file.");
    }
    return result;
  }

  // ==================== ANALYSIS ====================
  // intake(key) returns { cal, pro } for a logged day, or null
  function analyze({ weights, body, activity, intake, today, stepGoal, heightCm }) {
    const upTo = obj => Object.keys(obj).filter(k => k <= today).sort();
    const windowKeys = (end, n) => Array.from({ length: n }, (_, i) => shift(end, i - n + 1));
    const wKeys = upTo(weights), aKeys = upTo(activity), bKeys = upTo(body);
    const weightEnd = wKeys.at(-1) || null, activityEnd = aKeys.at(-1) || null;
    const avgOf = (keys, get) => mean(keys.map(get).filter(v => v != null));

    const out = {
      weightEnd, activityEnd,
      weightAge: weightEnd ? daysBetween(weightEnd, today) : null,
      activityAge: activityEnd ? daysBetween(activityEnd, today) : null
    };

    const trendFor = (end, minPoints, minSpan) => {
      const keys = windowKeys(end, 28).filter(k => weights[k] != null);
      if (keys.length < minPoints || daysBetween(keys[0], keys.at(-1)) < minSpan) return null;
      return slope(keys.map(k => ({ x: daysBetween(keys[0], k), y: weights[k] })));
    };

    if (weightEnd) {
      out.kg = avgOf(windowKeys(weightEnd, 7), k => weights[k]);
      const perDay = trendFor(weightEnd, 6, 14);
      out.kgPerWeek = perDay == null ? null : perDay * 7;
      out.pctPerWeek = perDay == null ? null : (perDay * 7 / out.kg) * 100;
    }
    const bodyEnd = bKeys.at(-1);
    if (bodyEnd) {
      const recent = windowKeys(bodyEnd, 7), before = windowKeys(shift(bodyEnd, -90), 14);
      out.bodyEnd = bodyEnd;
      out.fat = avgOf(recent, k => body[k]?.fat);
      out.fatBefore = avgOf(before, k => body[k]?.fat);
      out.muscleKg = avgOf(recent, k => body[k]?.muscleKg);
      out.muscleBefore = avgOf(before, k => body[k]?.muscleKg);
      out.bmi = avgOf(recent, k => body[k]?.bmi);
    }
    if (out.bmi == null && out.kg && heightCm) out.bmi = out.kg / (heightCm / 100) ** 2;

    if (activityEnd) {
      out.steps7 = avgOf(windowKeys(activityEnd, 7), k => activity[k]?.steps);
      out.steps28 = avgOf(windowKeys(activityEnd, 28), k => activity[k]?.steps);
      out.burn7 = avgOf(windowKeys(activityEnd, 7), k => activity[k]?.kcal);
    }

    // Today is left out: it isn't finished yet
    const yesterday = shift(today, -1);
    const logged = n => windowKeys(yesterday, n).map(intake).filter(d => d && d.cal >= FULL_LOG_KCAL);
    const week = logged(7), month = logged(28);
    out.loggedDays = week.length;
    out.eaten7 = mean(week.map(d => d.cal));
    out.protein7 = mean(week.map(d => d.pro));

    // Best: your own food log against your own weight change. Otherwise Garmin's estimate.
    const ownTrend = month.length >= 20 ? trendFor(yesterday, 8, 21) : null;
    if (ownTrend != null) {
      const kcal = mean(month.map(d => d.cal)) - ownTrend * KCAL_PER_KG;
      if (kcal > 1200 && kcal < 5500) out.maintenance = { kcal, source: "log" };
    }
    if (!out.maintenance && activityEnd) {
      const burns = windowKeys(activityEnd, 28).map(k => activity[k]?.kcal).filter(v => v != null);
      if (burns.length >= 14) out.maintenance = { kcal: mean(burns), source: "garmin" };
    }

    if (out.maintenance && out.kg) {
      const keep = out.maintenance.kcal;
      const lose = out.bmi == null || out.bmi >= 20;
      const cal = Math.round((lose ? Math.min(keep, Math.max(1500, keep * 0.9)) : keep) / 50) * 50;
      const pro = Math.min(220, Math.round((out.kg * LB * 0.85) / 5) * 5);
      const fat = Math.round((cal * 0.27) / 9);
      out.plan = { lose, cal, pro, fat, carb: Math.round((cal - pro * 4 - fat * 9) / 4), fiber: Math.round((cal / 1000) * 14) };
    }

    out.tips = tips(out, stepGoal);
    return out;
  }

  function tips(a, stepGoal) {
    const list = [];
    const freshWeight = a.weightAge != null && a.weightAge <= 14;
    const freshSteps = a.activityAge != null && a.activityAge <= 14;
    const n = v => Math.round(v).toLocaleString();
    if (!freshWeight || !freshSteps) {
      const what = !freshWeight && !freshSteps ? "scale and Garmin data" : !freshWeight ? "scale data" : "Garmin data";
      list.push([`Add newer ${what}`, "Advice about your weight and steps waits until the data is less than two weeks old."]);
    }
    if (freshWeight && a.pctPerWeek != null && a.pctPerWeek < -1) {
      list.push(["Eat a little more", `You're losing about ${Math.abs(a.pctPerWeek).toFixed(1)}% of your weight a week. Faster than 1% makes muscle harder to keep, so try adding 150 to 200 calories a day.`]);
    }
    if (a.loggedDays < 5) {
      list.push(["Log at least 5 full days this week", `You logged ${a.loggedDays} of the last 7 in MacroScale. Without that, I can't compare what you eat with what you burn.`]);
    } else if (freshWeight && a.pctPerWeek != null && a.pctPerWeek > -0.1 && a.plan?.lose) {
      list.push([`Aim for about ${n(a.plan.cal)} calories a day`, `You averaged ${n(a.eaten7)} and your weight isn't trending down yet.`]);
    }
    if (a.loggedDays >= 5 && a.plan && a.protein7 < a.plan.pro * 0.9) {
      list.push([`Add about ${n(a.plan.pro - a.protein7)} g of protein a day`, `You averaged ${n(a.protein7)} g. Around ${a.plan.pro} g helps keep muscle while you lose fat.`]);
    }
    if (freshSteps && a.steps7 < stepGoal) {
      list.push([`Add about ${n(Math.max(100, Math.round((stepGoal - a.steps7) / 100) * 100))} steps a day`, `You averaged ${n(a.steps7)} against your goal of ${n(stepGoal)}.`]);
    }
    if (freshWeight && a.pctPerWeek == null) {
      list.push(["Weigh in most mornings", "I need at least 6 weigh-ins over two weeks to see which way your weight is going."]);
    }
    if (!list.length) list.push(["Keep doing what you're doing", "Your weight, protein and steps are all where you want them."]);
    return list.slice(0, 2);
  }

  // ==================== TAPE & BLOOD PRESSURE ====================
  function sortBp(list) { return [...list].sort((a, b) => a.date.localeCompare(b.date) || (a.minutes ?? 0) - (b.minutes ?? 0)); }

  // The same reading can arrive from a file, a Shortcut and by hand
  function mergeBp(old, fresh) {
    const out = [...old];
    for (const r of fresh) {
      const twin = out.find(o => o.date === r.date && o.sys === r.sys && o.dia === r.dia &&
        (o.minutes === r.minutes || o.minutes == null || r.minutes == null));
      if (twin) { twin.minutes ??= r.minutes; twin.pulse ??= r.pulse; }
      else out.push({ ...r });
    }
    return sortBp(out);
  }

  // Latest size, and the change from the oldest one in the 90 days before it
  function tapeTrend(tape, part, today) {
    const keys = Object.keys(tape).filter(k => k <= today && tape[k][part] != null).sort();
    const end = keys.at(-1);
    if (!end) return null;
    const first = keys.find(k => daysBetween(k, end) <= 90);
    return {
      end, cm: tape[end][part],
      ...(daysBetween(first, end) >= 14 ? { since: first, change: tape[end][part] - tape[first][part] } : {})
    };
  }

  // American Heart Association categories
  function bpCategory(sys, dia) {
    if (sys > 180 || dia > 120) return "Severe range";
    if (sys >= 140 || dia >= 90) return "Stage 2 range";
    if (sys >= 130 || dia >= 80) return "Stage 1 range";
    if (sys >= 120) return "Elevated range";
    if (sys < 90 || dia < 60) return "Below 90/60";
    return "Normal range";
  }

  function bpSummary(bp, today) {
    const list = sortBp(bp.filter(r => r.date <= today));
    const last = list.at(-1);
    if (!last) return null;
    const week = list.filter(r => daysBetween(r.date, last.date) < 7);
    const sys = Math.round(mean(week.map(r => r.sys))), dia = Math.round(mean(week.map(r => r.dia)));
    return {
      last, sys, dia, count: week.length, category: bpCategory(sys, dia),
      pulse: mean(week.map(r => r.pulse).filter(v => v != null)),
      severe: daysBetween(last.date, today) <= 7 && (last.sys > 180 || last.dia > 120)
    };
  }

  // ==================== CHART DATA ====================
  function weightSeries(weights, end, days) {
    const pts = [];
    for (let i = days - 1; i >= 0; i--) {
      const key = shift(end, -i);
      if (weights[key] == null) continue;
      const near = [];
      for (let j = 0; j < 7; j++) if (weights[shift(key, -j)] != null) near.push(weights[shift(key, -j)]);
      pts.push({ x: days - 1 - i, key, kg: weights[key], avg: mean(near) });
    }
    return pts;
  }

  // Daily bars for a month, weekly averages for longer ranges
  function stepSeries(activity, end, days) {
    const size = days <= 28 ? 1 : 7;
    const bars = [];
    for (let i = Math.floor(days / size) - 1; i >= 0; i--) {
      const last = shift(end, -i * size), first = shift(last, 1 - size);
      const vals = [];
      for (let k = first; k <= last; k = shift(k, 1)) if (activity[k]?.steps != null) vals.push(activity[k].steps);
      bars.push({ first, last, value: mean(vals), days: vals.length });
    }
    return bars;
  }

  return { LB, CM_PER_IN, PARTS, validCm, validBp, countOf, mergeBp, tapeTrend, bpCategory, bpSummary, shift, daysBetween, parseHealthCsv, parseLink, parseGarminDays, parseGarminSleep, readFile, pickCardio, analyze, weightSeries, stepSeries };
})();
