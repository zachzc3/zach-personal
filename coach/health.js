// Reads scale and Garmin exports, and works out the numbers behind the page.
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

  // "09/16/2026, 10:28 AM", "2026-09-16 10:28:00" or "9/16/2026" (US month first)
  function parseWhen(text) {
    const s = String(text ?? "").trim();
    let y, mo, d;
    let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s);
    if (m) [y, mo, d] = [+m[1], +m[2], +m[3]];
    else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s))) [mo, d, y] = [+m[1], +m[2], +m[3]];
    else return null;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    const t = /(\d{1,2}):(\d{2})(?::\d{2})?\s*([AP]M)?/i.exec(s.slice(m[0].length));
    let minutes = 0;
    if (t) {
      let h = +t[1];
      if (t[3]) h = (h % 12) + (/p/i.test(t[3]) ? 12 : 0);
      minutes = h * 60 + +t[2];
    }
    return { key: dt.toISOString().slice(0, 10), minutes };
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

  function parseHealthCsv(text) {
    const rows = parseCsv(text.replace(/^\uFEFF/, ""));
    const head = (rows.shift() || []).map(h => h.trim());
    const col = re => head.findIndex(h => re.test(h));
    const c = {
      when: col(/^(time|date)/i), kg: col(/^weight/i), fat: col(/^body fat/i),
      muscle: col(/^muscle mass/i), bmi: col(/^bmi/i), steps: col(/^(total )?steps/i),
      kcal: col(/^total calories/i), active: col(/^active calories/i), rhr: col(/^resting (hr|heart)/i)
    };
    const body = {}, activity = {};
    let skipped = 0;
    if (c.when < 0 || (c.kg < 0 && c.steps < 0)) return null;
    const at = (r, i) => (i < 0 ? null : r[i]);
    for (const r of rows) {
      // A stray comma, as in 10,433 without quotes, would shift every column after it
      if (r.length > head.length) { skipped++; continue; }
      const when = parseWhen(r[c.when]);
      const kg = c.kg < 0 ? null : toKg(r[c.kg], head[c.kg]);
      const steps = numberIn(at(r, c.steps), 0, 200000);
      if (!when || ((kg == null || kg < 20 || kg > 350) && steps == null)) { skipped++; continue; }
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
    return { body, activity, skipped };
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
        active: numberIn(r.activeKilocalories, 0, 10000), rhr: numberIn(r.restingHeartRate, 25, 150)
      };
    }
    return seen ? { body: {}, activity, skipped } : null;
  }

  // Opens only the daily summary files inside the export, so a large zip stays fast on a phone
  async function readGarminZip(file) {
    const view = async (from, to) => new DataView(await file.slice(from, to).arrayBuffer());
    const tailStart = Math.max(0, file.size - 65557);
    const tail = await view(tailStart, file.size);
    let end = tail.byteLength - 22;
    while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error("That zip file looks incomplete. Try downloading it again.");
    const dirSize = tail.getUint32(end + 12, true), dirAt = tail.getUint32(end + 16, true);
    if (dirAt === 0xffffffff) throw new Error("That zip is too large to read here. Unzip it and choose the UDSFile files.");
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
      if (!/(^|\/)UDSFile[^/]*\.json$/i.test(name) || full > 50e6) continue;
      const local = await view(at, at + 30);
      const from = at + 30 + local.getUint16(26, true) + local.getUint16(28, true);
      let stream = file.slice(from, from + size).stream();
      if (method === 8) {
        if (!window.DecompressionStream) throw new Error("This browser can't open zip files. Unzip it and choose the UDSFile files.");
        stream = stream.pipeThrough(new DecompressionStream("deflate-raw"));
      } else if (method !== 0) continue;
      const part = parseGarminDays(JSON.parse(await new Response(stream).text()));
      if (!part) continue;
      found++;
      Object.assign(merged.activity, part.activity);
      merged.skipped += part.skipped;
    }
    if (!found) throw new Error("No Garmin daily summaries were found in that zip.");
    return merged;
  }

  async function readFile(file) {
    let result;
    if (/\.zip$/i.test(file.name)) result = await readGarminZip(file);
    else {
      const text = await file.text();
      if (/^\uFEFF?\s*[[{]/.test(text)) {
        let data;
        try { data = JSON.parse(text.replace(/^\uFEFF/, "")); } catch { throw new Error("That file is damaged or incomplete."); }
        result = parseGarminDays(data);
      } else result = parseHealthCsv(text);
    }
    if (!result) throw new Error("This isn't a scale or Garmin file I recognize.");
    if (!Object.keys(result.body).length && !Object.keys(result.activity).length) {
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
      for (let k = first; k <= last; k = shift(k, 1)) if (activity[k]) vals.push(activity[k].steps);
      bars.push({ first, last, value: mean(vals), days: vals.length });
    }
    return bars;
  }

  return { LB, shift, daysBetween, parseHealthCsv, parseGarminDays, readFile, analyze, weightSeries, stepSeries };
})();
