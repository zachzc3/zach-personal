/* Barcode lookup and Nutrition Facts photo reading.
 *
 * Photos and video never leave the device. Barcode numbers are sent to Open Food Facts
 * to look the product up. The two reader libraries load from jsDelivr on first use only.
 */
window.MacroScan = (() => {
  "use strict";

  const CDN = "https://cdn.jsdelivr.net/npm";
  const TESSERACT = {
    src: `${CDN}/tesseract.js@7.0.0/dist/tesseract.min.js`,
    integrity: "sha384-2BQ3U3OdKOb0Uczxqr41I9UvZkzr4V9Hv8uSzMMZAlmhsFClvdZX5wi5fDCzG+tM"
  };
  const BARCODE = {
    src: `${CDN}/barcode-detector@3.2.6/dist/iife/ponyfill.js`,
    integrity: "sha384-SC+eeXw6D/wcY+7WXZ/FOrAewXC8KjstorLGl/wE/i/pnh5n3WzfaIuDyOHylAof"
  };
  const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e"];

  // ==================== LOADING ====================
  const loading = {};
  function loadScript({ src, integrity }) {
    if (!loading[src]) {
      loading[src] = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = src;
        s.integrity = integrity;
        s.crossOrigin = "anonymous";
        s.onload = resolve;
        s.onerror = () => {
          delete loading[src];
          s.remove();
          reject(new Error("Could not load the reader. Check your connection and try again."));
        };
        document.head.appendChild(s);
      });
    }
    return loading[src];
  }

  // Bake in photo rotation and limit size, so big phone photos stay quick
  async function fileToCanvas(file, maxSide) {
    let bmp;
    try {
      bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch (e) {
      throw new Error("That photo could not be opened. Try a JPG or PNG.");
    }
    const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bmp.width * k));
    c.height = Math.max(1, Math.round(bmp.height * k));
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    return c;
  }

  // ==================== BARCODES ====================
  function checkDigitOk(code) {
    const d = code.split("").map(Number);
    const check = d.pop();
    const sum = d.reverse().reduce((s, n, i) => s + n * (i % 2 === 0 ? 3 : 1), 0);
    return (10 - (sum % 10)) % 10 === check;
  }

  // UPC-E is a squeezed UPC-A; the last data digit says how to unpack it
  function expandUpcE(code) {
    const [n, a, b, c, d, e, f, chk] = code;
    if ("012".includes(f)) return `${n}${a}${b}${f}0000${c}${d}${e}${chk}`;
    if (f === "3") return `${n}${a}${b}${c}00000${d}${e}${chk}`;
    if (f === "4") return `${n}${a}${b}${c}${d}00000${e}${chk}`;
    return `${n}${a}${b}${c}${d}${e}0000${f}${chk}`;
  }

  // Returns one standard form (13 digits, or 8 for EAN-8), or null if it is not valid
  function normalizeBarcode(raw, format = "") {
    let code = String(raw || "").replace(/\D/g, "");
    if (code.length === 8 && (format === "upc_e" || !checkDigitOk(code))) {
      if (!"01".includes(code[0])) return null;
      code = expandUpcE(code);
    }
    if (![8, 12, 13].includes(code.length) || !checkDigitOk(code)) return null;
    return code.length === 12 ? `0${code}` : code;
  }

  let detectorPromise = null;
  function getDetector() {
    if (!detectorPromise) {
      detectorPromise = loadScript(BARCODE)
        .then(() => new window.BarcodeDetectionAPI.BarcodeDetector({ formats: FORMATS }))
        .catch(e => { detectorPromise = null; throw e; });
    }
    return detectorPromise;
  }

  async function detectIn(source) {
    const detector = await getDetector();
    for (const hit of await detector.detect(source)) {
      const code = normalizeBarcode(hit.rawValue, hit.format);
      if (code) return code;
    }
    return null;
  }

  async function barcodeFromPhoto(file) {
    return detectIn(await fileToCanvas(file, 1600));
  }

  // Starts the back camera. Returns a stop function. onCode fires once.
  function startCamera(video, onCode, onError) {
    let stopped = false;
    let stream = null;
    const stop = () => {
      stopped = true;
      if (stream) stream.getTracks().forEach(t => t.stop());
      video.srcObject = null;
    };
    (async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error("no camera");
        }
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } }
        });
        if (stopped) return stop();
        video.srcObject = stream;
        await video.play();
        await getDetector();
        let last = null;
        while (!stopped) {
          if (video.readyState >= 2) {
            const code = await detectIn(video);
            if (stopped) return;
            // Two matching reads in a row guard against a misread
            if (code && code === last) {
              stop();
              onCode(code);
              return;
            }
            if (code) last = code;
          }
          await new Promise(r => setTimeout(r, 120));
        }
      } catch (e) {
        if (stopped) return;
        stop();
        const denied = e && e.name === "NotAllowedError";
        onError(denied
          ? "Camera access is off. Allow it in your browser, or use a photo or the number instead."
          : (/reader/.test(e.message) ? e.message : "No camera available. Use a photo or type the number instead."));
      }
    })();
    return stop;
  }

  // Returns null when the product is not listed. Unknown nutrients come back as null, never 0.
  async function lookupBarcode(code) {
    const fields = "product_name,brands,serving_size,serving_quantity,serving_quantity_unit,nutriments";
    let res;
    try {
      res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${fields}`);
    } catch (e) {
      throw new Error("Could not reach Open Food Facts. Check your connection and try again.");
    }
    if (res.status === 404) return null;
    if (!res.ok) throw new Error("Open Food Facts is busy right now. Try again in a minute.");
    const data = await res.json();
    if (data.status !== 1 || !data.product) return null;
    return productToFood(data.product);
  }

  function productToFood(p) {
    const n = p.nutriments || {};
    const num = v => (v === "" || v == null || !Number.isFinite(Number(v)) || Number(v) < 0 ? null : Number(v));
    const kj = num(n["energy-kj_100g"]);
    const per100 = {
      cal: num(n["energy-kcal_100g"]) ?? (kj == null ? null : kj / 4.184),
      pro: num(n.proteins_100g),
      carb: num(n.carbohydrates_100g),
      fat: num(n.fat_100g),
      fiber: num(n.fiber_100g),
      sodium: num(n.sodium_100g) == null ? null : num(n.sodium_100g) * 1000,
      sugar: num(n.sugars_100g)
    };
    const grams = num(p.serving_quantity);
    const servingGrams = grams > 0 ? grams : 100;
    const values = {};
    Object.keys(per100).forEach(k => {
      // Same precision as a printed label
      const places = k === "cal" || k === "sodium" ? 0 : 1;
      values[k] = per100[k] == null ? null : Number((per100[k] * servingGrams / 100).toFixed(places));
    });
    const brand = String(p.brands || "").split(",")[0].trim();
    const name = String(p.product_name || "").trim();
    const hasBrand = brand && name.toLowerCase().includes(brand.toLowerCase());
    return {
      name: hasBrand ? name : [brand, name].filter(Boolean).join(" "),
      servingGrams,
      servingLabel: grams > 0 ? servingName(p.serving_size) || "1 serving" : "",
      isLiquid: String(p.serving_quantity_unit || "").toLowerCase() === "ml",
      values
    };
  }

  // "2/3 cup (55g)" -> "2/3 cup"; "39g" -> ""
  function servingName(text) {
    const t = String(text || "").replace(/\([^)]*\)?/g, " ").replace(/\s+/g, " ").replace(/^.*(?:porci|raci)\S*/i, "").replace(/^[^\d\w]+/, "").trim();
    if (!/\d/.test(t)) return "";
    return /^[\d.,\s]*(g|gr|grams?|ml|oz)?\.?$/i.test(t) ? "" : t.slice(0, 40);
  }

  // ==================== CALORIE CHECK ====================
  // 4/4/9 rule. Labels round every line and may leave fiber out of the calories, so allow for both.
  function caloriesFit({ cal, pro, carb, fat, fiber }) {
    if ([cal, pro, carb, fat].some(v => v == null || !Number.isFinite(v))) return { ok: true, known: false };
    const high = pro * 4 + carb * 4 + fat * 9;
    const low = high - Math.min(fiber || 0, carb) * 4;
    const slack = Math.max(15, cal * 0.12);
    const off = cal > high ? cal - high : (cal < low ? low - cal : 0);
    return { ok: off <= slack, known: true, expected: Math.round(high), off, slack };
  }

  // ==================== LABEL TEXT -> NUMBERS ====================
  const LABELS = {
    fat: { re: /(?:total|tota[il1]|[il1]otal)\s*fat/g, dv: 78 },
    sodium: { re: /s[o0]d[il1]um/g, dv: 2300 },
    carb: { re: /carb(?:[a-z0]*\.?)/g, dv: 275 },
    fiber: { re: /fib(?:er|re)/g, dv: 28 },
    sugar: { re: /sugars?/g },
    pro: { re: /pr[o0]te[il1]n/g }
  };

  // Possible readings of the amount at the start of `text`. A "g" is often misread as 9 or 0,
  // and decimal points get lost, so the likely alternatives are kept with a cost.
  function readAmounts(text, isMg) {
    const t = text
      .replace(/[|{}[\]]/g, " ")
      .replace(/\b[oO](?=\s?(?:m?[gq]\b|\.\d))/g, "0")
      .replace(/(\d)[oO]/g, "$10")
      .replace(/(^|\s)\/(?=g\b)/, "$17")
      .replace(/\b[lI](?=\d|\s?g\b)/g, "1");
    const m = t.match(/^([^\d<%)]{0,26}?)(<|less than)?\s*(\d+(?:[.,]\d+)?)\s*(mg|mq|g|q)?/);
    if (!m || /incl|added/.test(m[1])) return null;
    const [whole, , lessThan, amount, unit] = m;
    const rest = t.slice(whole.length);
    if (/^\s*%/.test(rest) && !unit) return null; // that number was the % Daily Value
    // Footnote rows: "Less than 65g 80g", "300g 375g"
    if (lessThan && Number(amount) > 1) return null;
    if (unit && Number(amount.replace(",", "")) >= 20 && /^\s*[\d,.]+\s*m?g\b/.test(rest) && !/%/.test(rest)) return null;
    const raw = amount.replace(",", isMg ? "" : ".");
    const n = Number(raw);
    const dvMatch = rest.match(/^\D{0,6}(\d{1,3})\s*%/);
    const out = [];
    if (lessThan && n === 1) {
      out.push({ v: 0.5, cost: 0, lessThan: true });
    } else {
      const noUnit = !unit;
      out.push({ v: n, cost: noUnit ? 0.6 : 0, unsure: noUnit });
      if (noUnit && !isMg && /^\d+(\.\d)?[09]$/.test(raw)) out.push({ v: Number(raw.slice(0, -1)), cost: 0.2, unsure: true });
      if (!isMg && /^\d{2,3}$/.test(raw) && raw.endsWith("5")) out.push({ v: n / 10, cost: 0.9, unsure: true });
    }
    return { options: out, dv: dvMatch ? Number(dvMatch[1]) : null };
  }

  function dvCost(value, dv, daily) {
    if (dv == null || !daily) return 0;
    return Math.abs((value / daily) * 100 - dv) > Math.max(0.9, dv * 0.22) ? 1 : 0;
  }

  // Pull every possible reading out of one pass over the photo
  function extract(raw) {
    const text = String(raw || "").toLowerCase().replace(/[“”"'`*_~]/g, " ").replace(/[ \t]+/g, " ");
    const found = {};

    Object.entries(LABELS).forEach(([key, spec]) => {
      for (const m of text.matchAll(spec.re)) {
        const lineStart = text.lastIndexOf("\n", m.index) + 1;
        const before = text.slice(lineStart, m.index);
        if (key === "sugar" && /(added|incl|alcohol)[^\d]*$/.test(before)) continue;
        const end = text.indexOf("\n", m.index);
        const after = text.slice(m.index + m[0].length, end < 0 ? undefined : end);
        if (key === "sugar" && /^\s*alcohol/.test(after)) continue;
        const got = readAmounts(after, key === "sodium");
        if (got) {
          found[key] = got.options.map(o => ({ ...o, cost: o.cost + dvCost(o.v, got.dv, spec.dv), offDv: dvCost(o.v, got.dv, spec.dv) > 0, onDv: got.dv != null && !!spec.dv && dvCost(o.v, got.dv, spec.dv) === 0 }));
          break;
        }
      }
    });

    for (const m of text.matchAll(/ca[l1i]or[il1]es/g)) {
      const after = text.slice(m.index + m[0].length);
      const lineStart = text.lastIndexOf("\n", m.index) + 1;
      if (/2[,.]?\d00\s*$/.test(text.slice(lineStart, m.index)) || /^\s*(from|a day)/.test(after)) continue;
      const num = after.match(/^[^\d%]{0,24}(\d{1,4})(?![\d%.,]|\s*(?:%|m?g\b))/);
      if (num) { found.cal = [{ v: Number(num[1]), cost: 0 }]; break; }
      // Big calorie numbers sometimes come out on the line above
      const prev = text.slice(0, lineStart).trimEnd().split("\n").pop().trim();
      if (/^\d{2,4}$/.test(prev)) { found.cal = [{ v: Number(prev), cost: 0 }]; break; }
    }
    return { found, serving: parseServing(text) };
  }

  // Weigh the readings from every pass together. A value wins by being seen more than once,
  // by matching its % Daily Value, and by making the macros add up to the calories.
  function choose(passes) {
    const pool = {};
    ["cal", "pro", "carb", "fat", "fiber", "sodium", "sugar"].forEach(k => {
      const byValue = new Map();
      passes.forEach(p => (p.found[k] || []).forEach(o => {
        const cur = byValue.get(o.v);
        if (!cur) byValue.set(o.v, { ...o, seen: 1 });
        else byValue.set(o.v, { ...(o.cost < cur.cost ? o : cur), seen: cur.seen + 1 });
      }));
      pool[k] = [...byValue.values()].map(o => ({ ...o, cost: o.cost - 0.4 * (o.seen - 1) }));
    });

    const servings = passes.map(p => p.serving).filter(x => x.servingGrams);
    const serving = servings.find(x => !x.servingUnsure) || servings[0] || { servingGrams: null, servingLabel: "", servingUnsure: false };
    const servingUnsure = !!serving.servingUnsure || new Set(servings.map(x => x.servingGrams)).size > 1;

    // Nothing in a serving can weigh more than the serving
    if (serving.servingGrams && !servingUnsure) {
      ["pro", "carb", "fat", "fiber", "sugar"].forEach(k => { pool[k] = pool[k].filter(o => o.v <= serving.servingGrams + 1); });
    }
    pool.sodium = pool.sodium.filter(o => o.v <= 5000);
    ["pro", "carb", "fat", "fiber", "sugar"].forEach(k => { pool[k] = pool[k].filter(o => o.v <= 250); });

    const orNone = k => (pool[k].length ? pool[k] : [null]);
    const fibers = pool.fiber.length ? Math.max(...pool.fiber.map(o => o.v)) : 0;
    let best = null;
    for (const cal of orNone("cal")) for (const fat of orNone("fat")) for (const carb of orNone("carb")) for (const pro of orNone("pro")) {
      let cost = [cal, fat, carb, pro].reduce((t, o) => t + (o ? o.cost : 0), 0);
      if (cal) {
        const fit = caloriesFit({ cal: cal.v, fat: fat ? fat.v : null, carb: carb ? carb.v : null, pro: pro ? pro.v : null, fiber: fibers });
        if (fit.known) cost += fit.ok ? Math.min(0.5, Math.abs(cal.v - fit.expected) / Math.max(20, cal.v)) : Math.min(3, 0.5 + fit.off / fit.slack);
      }
      if (!best || cost < best.cost) best = { cost, cal, fat, carb, pro };
    }
    ["fiber", "sodium", "sugar"].forEach(k => {
      const cap = k !== "sodium" && best.carb ? best.carb.v + 1 : Infinity;
      best[k] = pool[k].filter(o => o.v <= cap).sort((a, b) => a.cost - b.cost)[0] || null;
    });

    // One macro alone cannot hold far more calories than the whole serving
    if (best.cal) {
      [["fat", 9], ["pro", 4], ["carb", 4]].forEach(([k, per]) => {
        const extra = k === "carb" ? fibers * 4 : 0;
        if (best[k] && best[k].v * per > best.cal.v * 1.25 + 20 + extra) best[k] = null;
      });
    }

    const values = {}, unsure = [];
    Object.keys(pool).forEach(k => { values[k] = best[k] ? best[k].v : null; });
    // Passing the calorie check loosely is not enough to trust it: 130 read for 150
    const fit = caloriesFit(values);
    const tight = fit.known && Math.abs(values.cal - fit.expected) <= Math.max(10, values.cal * 0.08);
    Object.keys(pool).forEach(k => {
      const o = best[k];
      if (!o) return;
      const inCheck = ["cal", "pro", "carb", "fat"].includes(k);
      const rival = pool[k].some(x => x !== o && !x.unsure && x.seen >= o.seen);
      const backed = o.seen > 1 || o.onDv || (inCheck && tight);
      if (o.unsure || o.lessThan || o.offDv || rival || !backed || (k === "cal" && fit.known && !tight)) unsure.push(k);
    });

    return { values, unsure, servingGrams: serving.servingGrams, servingLabel: serving.servingLabel, servingUnsure, isLiquid: !!serving.isLiquid };
  }

  const parseLabelText = raw => choose([extract(raw)]);

  function parseServing(text) {
    if (/amount per 100\s?g/.test(text)) return { servingGrams: 100, servingLabel: "" };
    const at = text.search(/serv(?:[il1]ng|\.)\s*s[il1]ze/);
    if (at < 0) return { servingGrams: null, servingLabel: "" };
    const chunk = text.slice(at).replace(/^serv(?:[il1]ng|\.)\s*s[il1]ze[:.\s]*/, "").split("\n").slice(0, 2).join(" ")
      .split(/amount|calories|servings? per/)[0];
    let m = chunk.match(/\(\s*(?:about\s*)?(\d+(?:\.\d+)?)\s*(g|q|a|ml|mi)\b/) || chunk.match(/(\d+(?:\.\d+)?)\s*(g|q|ml)\b/);
    let grams = m ? Number(m[1]) : null;
    let servingUnsure = false;
    if (!m) {
      m = chunk.match(/\(\s*(\d{1,3})9\s*\)/); // "(559)" is "(55g)"
      if (m) { grams = Number(m[1]); servingUnsure = true; }
    }
    return {
      servingGrams: grams > 0 ? grams : null,
      servingLabel: m ? servingName(chunk.slice(0, m.index)) : "",
      servingUnsure: servingUnsure || grams < 5,
      isLiquid: !!m && /^m[li]$/.test(m[2] || "")
    };
  }

  // ==================== PHOTO -> TEXT ====================
  function prepare(source, { rotate = 0, local = false } = {}) {
    const side = rotate % 180 !== 0;
    const k = Math.max(1, Math.min(3, 1100 / Math.min(source.width, source.height)));
    const w = Math.round(source.width * k), h = Math.round(source.height * k);
    const c = document.createElement("canvas");
    c.width = side ? h : w;
    c.height = side ? w : h;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate(rotate * Math.PI / 180);
    ctx.drawImage(source, -w / 2, -h / 2, w, h);
    const img = ctx.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    const W = c.width, H = c.height;
    const gray = new Uint8ClampedArray(W * H);
    for (let i = 0; i < gray.length; i++) gray[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2];
    if (local) {
      // Compare each pixel with its neighborhood, which evens out shadows and glare
      const sum = new Float64Array((W + 1) * (H + 1));
      for (let y = 0; y < H; y++) {
        let row = 0;
        for (let x = 0; x < W; x++) {
          row += gray[y * W + x];
          sum[(y + 1) * (W + 1) + x + 1] = sum[y * (W + 1) + x + 1] + row;
        }
      }
      const r = Math.round(Math.min(W, H) / 28);
      for (let y = 0; y < H; y++) {
        const y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
        for (let x = 0; x < W; x++) {
          const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1);
          const mean = (sum[y1 * (W + 1) + x1] - sum[y0 * (W + 1) + x1] - sum[y1 * (W + 1) + x0] + sum[y0 * (W + 1) + x0]) / ((x1 - x0) * (y1 - y0));
          const v = Math.max(0, Math.min(255, 255 + (gray[y * W + x] - mean * 0.93) * 5));
          d[(y * W + x) * 4] = d[(y * W + x) * 4 + 1] = d[(y * W + x) * 4 + 2] = v;
        }
      }
    } else {
      for (let i = 0; i < gray.length; i++) d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = gray[i];
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  const isComplete = r => Object.values(r.values).every(x => x != null) && r.servingGrams && !r.servingUnsure && caloriesFit(r.values).ok && !r.unsure.length;
  const countFound = r => Object.values(r.values).filter(x => x != null).length;

  async function readLabel(file, onStatus = () => {}) {
    onStatus("Getting the reader ready…");
    const photo = await fileToCanvas(file, 2600);
    await loadScript(TESSERACT);
    let worker;
    try {
      worker = await window.Tesseract.createWorker("eng", 1, {
        workerPath: `${CDN}/tesseract.js@7.0.0/dist/worker.min.js`,
        corePath: `${CDN}/tesseract.js-core@7.0.0`,
        langPath: `${CDN}/@tesseract.js-data/eng@1.0.0/4.0.0_best_int`
      });
    } catch (e) {
      throw new Error("Could not load the reader. Check your connection and try again.");
    }
    try {
      let passes = [];
      const texts = [];
      const attempt = async (opts, psm) => {
        await worker.setParameters({ tessedit_pageseg_mode: psm, debug_file: "/dev/null" });
        const { data } = await worker.recognize(prepare(photo, opts));
        texts.push(data.text);
        passes.push(extract(data.text));
        return choose(passes);
      };
      onStatus("Reading the label…");
      // Always two passes, so each number can be checked against a second reading
      await attempt({}, "6");
      let res = await attempt({ local: true }, "6");
      if (!isComplete(res)) {
        onStatus("Taking a closer look…");
        res = await attempt({ local: true }, "4");
      }
      // Almost nothing found usually means a sideways photo
      if (countFound(res) < 3) {
        for (const rotate of [90, 270]) {
          passes = [];
          const turned = await attempt({ rotate, local: true }, "6");
          if (countFound(turned) > countFound(res)) res = turned;
          if (countFound(res) >= 5) break;
        }
      }
      return { ...res, text: texts.join("\n----\n") };
    } finally {
      worker.terminate();
    }
  }

  return { normalizeBarcode, barcodeFromPhoto, startCamera, lookupBarcode, productToFood, caloriesFit, parseLabelText, readLabel };
})();
