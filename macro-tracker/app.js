(() => {
  "use strict";

  const STORAGE_KEY = "macroscale_v1";
  const MEALS = [
    { id: "breakfast", label: "Breakfast" },
    { id: "lunch", label: "Lunch" },
    { id: "dinner", label: "Dinner" },
    { id: "snacks", label: "Snacks" }
  ];
  const RING_CIRCUMFERENCE = 2 * Math.PI * 56; // 351.858
  const OZ_TO_G = 28.3495;
  const LB_TO_G = 453.592;
  const KG_TO_LB = 2.2046226;

  // ==================== DEFAULT STATE ====================
  function createDefaultState() {
    return {
      theme: matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
      welcomeDismissed: false,
      targets: { ...window.FitTargets },
      profile: {
        sex: "male",
        age: 28,
        heightFt: 5,
        heightIn: 10,
        heightCm: 178,
        weightKg: 79.4,
        activity: 1.55,
        goalDelta: 0,
        split: "high-protein-bw",
        unitSystem: "imperial"
      },
      diary: {},        // { "YYYY-MM-DD": [ Entry ] }
      weights: {},      // { "YYYY-MM-DD": weightInKg }
      coachWeights: {}, // the weights above that were filled in from the Coach site
      coachTargetsAt: 0, // when the last targets taken from the Coach site were sent
      customFoods: [],  // [ Food ]
      recipes: [],      // [ Recipe ]
      mealPlan: {},     // meal ideas on the shopping list: { mealId: how many }
      shoppingDone: [], // ticked shopping items: [ "store:foodId" ]
      favorites: [],    // [ foodOrRecipeId ]
      recentIds: [],    // [ foodOrRecipeId ]
      lastBackupAt: null,    // ms timestamp of the last JSON export
      lastBackupHash: null,  // what the data looked like then
      backupSnoozeUntil: 0
    };
  }

  let lastRaw = null; // the saved text this tab last read or wrote
  let state = loadState();
  let currentDate = toDateKey(new Date());
  let activeTab = "diary";
  let trendsRange = 7;

  // Log Modal ephemeral state
  let logModalState = {
    mode: "add", // "add" | "edit"
    editEntryId: null,
    filter: "all",
    selectedItem: null, // normalized food or recipe object
    meal: "breakfast"
  };

  // Recipe Builder ephemeral state
  let recipeDraftIngredients = [];
  let pendingRecipeIngredientFood = null;

  // ==================== STORAGE ====================
  // Fill in anything a saved copy or backup is missing
  function normalizeState(parsed) {
    const def = createDefaultState();
    return {
      ...def,
      ...parsed,
      targets: { ...def.targets, ...(parsed.targets || {}) },
      profile: { ...def.profile, ...(parsed.profile || {}) },
      diary: parsed.diary || {},
      weights: parsed.weights || {},
      coachWeights: parsed.coachWeights || {},
      customFoods: Array.isArray(parsed.customFoods) ? parsed.customFoods : [],
      recipes: Array.isArray(parsed.recipes) ? parsed.recipes : [],
      mealPlan: parsed.mealPlan || {},
      shoppingDone: Array.isArray(parsed.shoppingDone) ? parsed.shoppingDone : [],
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      recentIds: Array.isArray(parsed.recentIds) ? parsed.recentIds : []
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      lastRaw = raw;
      return raw ? normalizeState(JSON.parse(raw)) : createDefaultState();
    } catch (e) {
      console.warn("Could not load saved state, using defaults:", e);
      return createDefaultState();
    }
  }

  function saveState() {
    try {
      const raw = JSON.stringify(state);
      localStorage.setItem(STORAGE_KEY, raw);
      lastRaw = raw;
      window.FitSync?.changed();
      return true;
    } catch (e) {
      showToast("Storage full — export a JSON backup.");
      return false;
    }
  }

  // Each save writes everything, so a tab holding an old copy would erase what another
  // tab logged. This picks up the other tab's save. Returns true if there was one.
  function adoptNewerSave() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      // If storage was emptied, this tab may hold the only copy, so keep it
      if (!raw || raw === lastRaw) return false;
      state = normalizeState(JSON.parse(raw));
      lastRaw = raw;
      return true;
    } catch (e) {
      return false;
    }
  }

  function renderActiveTab() {
    applyTheme();
    switchTab(activeTab, false);
  }

  function refreshFromOtherTab() {
    if (adoptNewerSave()) renderActiveTab();
  }

  // ==================== UTILITIES ====================
  function uid(prefix = "id") {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function toDateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function parseDateKey(key) {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function shiftDateKey(key, deltaDays) {
    const dt = parseDateKey(key);
    dt.setDate(dt.getDate() + deltaDays);
    return toDateKey(dt);
  }

  function formatDateHeading(key) {
    const todayKey = toDateKey(new Date());
    const yestKey = shiftDateKey(todayKey, -1);
    const tomKey = shiftDateKey(todayKey, 1);
    const dt = parseDateKey(key);
    const short = dt.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
    if (key === todayKey) return `Today · ${short}`;
    if (key === yestKey) return `Yesterday · ${short}`;
    if (key === tomKey) return `Tomorrow · ${short}`;
    return dt.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  }

  function r0(n) { return Math.round(Number(n) || 0); }
  function r1(n) { return Math.round((Number(n) || 0) * 10) / 10; }
  function fmtInt(n) { return r0(n).toLocaleString(); }
  function fmt1(n) {
    const v = r1(n);
    return Number.isInteger(v) ? String(v) : v.toFixed(1);
  }

  // Full-precision value for form fields, so opening and saving never changes a number
  function numStr(n) { return String(Number((Number(n) || 0).toFixed(6))); }
  function fmtAmount(n) { return String(Math.round((Number(n) || 0) * 100) / 100); }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  let toastTimer = null;
  function showToast(msg, onUndo = null) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    if (typeof onUndo === "function") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "toast-undo";
      btn.textContent = "Undo";
      btn.addEventListener("click", () => {
        onUndo();
        saveState();
        renderActiveTab();
        showToast("Undone");
      });
      el.appendChild(btn);
    }
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), onUndo ? 7000 : 2600);
  }

  // ==================== CATALOG HELPERS ====================
  function recipeToFoodItem(rec) {
    const rawWeight = rec.ingredients.reduce((s, i) => s + (Number(i.grams) || 0), 0);
    const effectiveWeight = rec.cookedWeightGrams > 0 ? rec.cookedWeightGrams : Math.max(rawWeight, 1);
    const totals = rec.ingredients.reduce(
      (acc, i) => {
        acc.cal += i.cal || 0;
        acc.pro += i.pro || 0;
        acc.carb += i.carb || 0;
        acc.fat += i.fat || 0;
        acc.fiber += i.fiber || 0;
        acc.sodium += i.sodium || 0;
        acc.sugar += i.sugar || 0;
        return acc;
      },
      { cal: 0, pro: 0, carb: 0, fat: 0, fiber: 0, sodium: 0, sugar: 0 }
    );
    const factor = 100 / effectiveWeight;
    const servingsCount = Math.max(Number(rec.servingsCount) || 1, 0.01);
    const gramsPerServing = effectiveWeight / servingsCount;

    return {
      id: rec.id,
      name: rec.name,
      category: "Recipe",
      isRecipe: true,
      cal: totals.cal * factor,
      pro: totals.pro * factor,
      carb: totals.carb * factor,
      fat: totals.fat * factor,
      fiber: totals.fiber * factor,
      sodium: totals.sodium * factor,
      sugar: totals.sugar * factor,
      servings: [
        { label: `1 serving (${r0(gramsPerServing)}g)`, grams: gramsPerServing },
        { label: `Full recipe (${r0(effectiveWeight)}g)`, grams: effectiveWeight }
      ],
      _recipeMeta: {
        rawWeight,
        effectiveWeight,
        servingsCount,
        gramsPerServing,
        totals
      }
    };
  }

  function getAllBaseFoods() {
    const builtin = [...(window.BUILTIN_FOODS || []), ...(window.STORE_FOODS || [])].map(f => ({ ...f, custom: false, isRecipe: false }));
    const custom = state.customFoods.map(f => ({ ...f, custom: true, isRecipe: false }));
    return [...custom, ...builtin];
  }

  function getAllCatalogItems() {
    const foods = getAllBaseFoods();
    const recipes = state.recipes.map(recipeToFoodItem);
    return [...recipes, ...foods];
  }

  function findCatalogItemById(id) {
    return getAllCatalogItems().find(item => item.id === id) || null;
  }

  function getUnitsForItem(item) {
    const units = [
      { key: "g", label: item.isRecipe ? "g (weighed portion)" : "g (grams)", grams: 1 },
      { key: "oz", label: "oz (ounces)", grams: OZ_TO_G },
      { key: "lb", label: "lb (pounds)", grams: LB_TO_G }
    ];
    if (Array.isArray(item.servings)) {
      item.servings.forEach((s, idx) => {
        if (s && s.grams > 0) {
          units.push({
            key: `srv_${idx}`,
            label: s.label.includes("g)") ? s.label : `${s.label} (${fmt1(s.grams)}g)`,
            shortLabel: s.label,
            grams: Number(s.grams)
          });
        }
      });
    }
    return units;
  }

  function computeNutrition(foodPer100g, grams) {
    const mult = (Number(grams) || 0) / 100;
    return {
      cal: (foodPer100g.cal || 0) * mult,
      pro: (foodPer100g.pro || 0) * mult,
      carb: (foodPer100g.carb || 0) * mult,
      fat: (foodPer100g.fat || 0) * mult,
      fiber: (foodPer100g.fiber || 0) * mult,
      sodium: (foodPer100g.sodium || 0) * mult,
      sugar: (foodPer100g.sugar || 0) * mult
    };
  }

  // Other words people type for foods in the built-in list
  const SEARCH_ALIASES = {
    yoghurt: "yogurt", yoghurts: "yogurt", hamburger: "ground beef", mince: "ground",
    oatmeal: "oats", porridge: "oats", prawn: "shrimp", prawns: "shrimp",
    courgette: "zucchini", courgettes: "zucchini", garbanzos: "garbanzo",
    noodles: "pasta", spaghetti: "pasta", mayo: "mayonnaise", catsup: "ketchup"
  };

  // Regexes a typed word may match: as typed, its singular/plural forms, or an alias
  function tokenPatterns(token) {
    const safe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pats = [new RegExp(safe(token))];
    const whole = w => pats.push(new RegExp(`(^|[^a-z])${safe(w)}($|[^a-z])`));
    if (token.length > 3) {
      if (token.endsWith("ies")) whole(`${token.slice(0, -3)}y`);
      if (token.endsWith("es")) whole(token.slice(0, -2));
      if (token.endsWith("s") && !token.endsWith("ss")) whole(token.slice(0, -1));
      if (token.endsWith("y")) whole(`${token.slice(0, -1)}ies`);
    }
    if (Object.hasOwn(SEARCH_ALIASES, token)) pats.push(new RegExp(safe(SEARCH_ALIASES[token])));
    return pats;
  }

  function queryTokens(query) {
    return String(query || "").toLowerCase().trim().split(/\s+/).filter(Boolean).map(tokenPatterns);
  }

  function matchesQuery(text, query) {
    const hay = text.toLowerCase();
    return queryTokens(query).every(pats => pats.some(p => p.test(hay)));
  }

  // Put foods that are the thing searched for first ("milk" -> Milk before Greek Yogurt,
  // "rice" -> White Rice), judged by the part of the name before the first comma
  function rankByName(items, query) {
    const first = queryTokens(query)[0];
    if (!first) return items;
    const score = item => {
      const head = item.name.toLowerCase().split(",")[0];
      const hits = first.map(p => head.match(p)).filter(Boolean);
      if (hits.some(m => m.index === 0 || m.index + m[0].length === head.length)) return 0;
      return hits.length ? 1 : 2;
    };
    return items.map(i => [score(i), i]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
  }

  // The most recent diary entry for a food, used to prefill its usual amount
  function lastEntryFor(foodId) {
    const dates = Object.keys(state.diary).sort().reverse();
    for (const date of dates) {
      const list = state.diary[date] || [];
      for (let i = list.length - 1; i >= 0; i--) {
        if (list[i].foodId === foodId && list[i].grams > 0) return list[i];
      }
    }
    return null;
  }

  function toggleFavorite(id) {
    const idx = state.favorites.indexOf(id);
    if (idx >= 0) state.favorites.splice(idx, 1);
    else state.favorites.push(id);
    saveState();
  }

  function pushRecent(id) {
    state.recentIds = [id, ...state.recentIds.filter(x => x !== id)].slice(0, 25);
  }

  function getDayEntries(dateKey) {
    return state.diary[dateKey] || [];
  }

  function sumEntries(entries) {
    return entries.reduce(
      (acc, e) => {
        acc.cal += e.cal || 0;
        acc.pro += e.pro || 0;
        acc.carb += e.carb || 0;
        acc.fat += e.fat || 0;
        acc.fiber += e.fiber || 0;
        acc.sodium += e.sodium || 0;
        acc.sugar += e.sugar || 0;
        return acc;
      },
      { cal: 0, pro: 0, carb: 0, fat: 0, fiber: 0, sodium: 0, sugar: 0 }
    );
  }

  // ==================== THEME ====================
  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.theme);
    document.getElementById("theme-icon").textContent = state.theme === "dark" ? "☀" : "☾";
  }

  // ==================== NEW-DAY CHECK ====================
  // A tab left open overnight would keep logging to yesterday. When the user comes
  // back, move to the new day, but only if they were on "today" when it changed.
  let lastToday = toDateKey(new Date());
  let lastActive = Date.now();

  function checkForNewDay() {
    const today = toDateKey(new Date());
    if (today === lastToday) return;
    const wasOnToday = currentDate === lastToday;
    lastToday = today;
    if (wasOnToday) {
      currentDate = today;
      showToast(`New day: now on ${formatDateHeading(today)}`);
    }
    if (activeTab === "diary") renderDiary();
    if (activeTab === "trends") renderTrends();
    if (activeTab === "meals") renderMeals();
  }

  function noteActivity() {
    // Covers a window that stayed visible all night, without interrupting someone
    // who is logging a late snack right at midnight.
    if (Date.now() - lastActive > 10 * 60 * 1000) checkForNewDay();
    lastActive = Date.now();
  }

  function mealForNow() {
    const h = new Date().getHours();
    if (h >= 4 && h < 11) return "breakfast";
    if (h >= 11 && h < 15) return "lunch";
    if (h >= 17 && h < 21) return "dinner";
    return "snacks";
  }

  // ==================== COACH SITE ====================
  // The Coach site (../coach/) keeps its own data under "coach_v1". Each site only writes
  // its own key: this one picks up scale weights and targets, and Coach reads the diary.
  function syncFromCoach() {
    refreshFromOtherTab();
    let coach = null;
    try { coach = JSON.parse(localStorage.getItem("coach_v1")); } catch { return; }
    if (!coach) return;
    const body = coach.body || {};
    let changed = false;
    for (const key of new Set([...Object.keys(body), ...Object.keys(state.coachWeights)])) {
      const kg = body[key]?.kg ?? null, filled = state.coachWeights[key] ?? null, now = state.weights[key] ?? null;
      // Typed and deliberately cleared weights are left alone
      if (kg === filled || now !== filled) continue;
      if (kg == null) { delete state.weights[key]; delete state.coachWeights[key]; }
      else { state.weights[key] = kg; state.coachWeights[key] = kg; }
      changed = true;
    }
    const sent = coach.sentTargets;
    let before = null;
    if (sent?.values && sent.at > (state.coachTargetsAt || 0)) {
      before = state.targets;
      state.targets = { ...before, ...sent.values };
      state.coachTargetsAt = sent.at;
      changed = true;
    }
    if (!changed) return;
    saveState();
    if (activeTab === "diary") renderDiary();
    if (activeTab === "trends") renderTrends();
    if (activeTab === "targets" && before) renderTargetsView();
    if (activeTab === "meals") renderMeals();
    if (before) {
      showToast(`New targets from Coach: ${fmtInt(state.targets.cal)} kcal, ${fmtInt(state.targets.pro)}g protein`, () => {
        state.targets = before;
      });
    }
  }

  // ==================== NAVIGATION ====================
  const VALID_TABS = ["diary", "foods", "meals", "shopping", "recipes", "trends", "targets"];
  const MEAL_TABS = ["meals", "shopping", "recipes"]; // share one button in the menu

  function switchTab(tab, updateHash = true) {
    if (!VALID_TABS.includes(tab)) tab = "diary";
    activeTab = tab;
    if (updateHash && window.location.hash !== `#${tab}`) {
      history.replaceState(null, "", `#${tab}`);
    }
    document.querySelectorAll(".nav-tab").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.tab === tab || (btn.dataset.tab === "meals" && MEAL_TABS.includes(tab)));
    });
    document.querySelectorAll(".view").forEach(sec => {
      sec.classList.toggle("active", sec.id === `view-${tab}`);
    });
    if (tab === "diary") renderDiary();
    if (tab === "foods") renderFoodsTable();
    if (tab === "meals") renderMeals();
    if (tab === "shopping") renderShopping();
    if (tab === "recipes") { renderRecipes(); renderShoppingCount(); }
    if (tab === "trends") renderTrends();
    if (tab === "targets") renderTargetsView();
  }

  // ==================== DIARY RENDERING ====================
  function renderDiary() {
    document.getElementById("date-display").textContent = formatDateHeading(currentDate);
    document.getElementById("date-input").value = currentDate;

    // Daily body weight input
    const isImp = state.profile.unitSystem === "imperial";
    document.getElementById("daily-weight-unit").textContent = isImp ? "lb" : "kg";
    const weightInput = document.getElementById("daily-weight-input");
    const savedKg = state.weights[currentDate];
    weightInput.value = savedKg ? fmt1(isImp ? savedKg * KG_TO_LB : savedKg) : "";

    const entries = getDayEntries(currentDate);
    const totals = sumEntries(entries);
    const t = state.targets;

    // Energy Ring
    const calConsumed = r0(totals.cal);
    const calTarget = Math.max(r0(t.cal), 1);
    const calDiff = calTarget - calConsumed;
    const calPct = Math.min(calConsumed / calTarget, 1);

    const ringEl = document.getElementById("cal-ring-progress");
    ringEl.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - calPct));

    const badgeEl = document.getElementById("cal-status-badge");
    if (calConsumed === 0) {
      ringEl.style.stroke = "var(--accent)";
      badgeEl.className = "badge badge-neutral";
      badgeEl.textContent = "Not logged";
    } else if (calConsumed > calTarget * 1.05) {
      ringEl.style.stroke = "var(--danger)";
      badgeEl.className = "badge badge-danger";
      badgeEl.textContent = `${fmtInt(calConsumed - calTarget)} over`;
    } else if (calConsumed >= calTarget * 0.92) {
      ringEl.style.stroke = "var(--success)";
      badgeEl.className = "badge badge-success";
      badgeEl.textContent = "On target";
    } else {
      ringEl.style.stroke = "var(--accent)";
      badgeEl.className = "badge badge-neutral";
      badgeEl.textContent = `${Math.round((calConsumed / calTarget) * 100)}% of goal`;
    }

    document.getElementById("cal-remaining-val").textContent = fmtInt(Math.abs(calDiff));
    document.getElementById("cal-remaining-label").textContent = calDiff >= 0 ? "kcal left" : "kcal over";
    document.getElementById("cal-consumed-val").textContent = `${fmtInt(calConsumed)} kcal`;
    document.getElementById("cal-target-val").textContent = `${fmtInt(calTarget)} kcal`;

    // Macro calorie split
    const proKcal = totals.pro * 4;
    const carbKcal = totals.carb * 4;
    const fatKcal = totals.fat * 9;
    const macroTotalKcal = proKcal + carbKcal + fatKcal;
    const pPct = macroTotalKcal > 0 ? Math.round((proKcal / macroTotalKcal) * 100) : 0;
    const cPct = macroTotalKcal > 0 ? Math.round((carbKcal / macroTotalKcal) * 100) : 0;
    const fPct = macroTotalKcal > 0 ? Math.max(0, 100 - pPct - cPct) : 0;

    document.getElementById("macro-split-text").textContent = `${pPct}% P · ${cPct}% C · ${fPct}% F`;
    document.getElementById("seg-pro").style.width = `${pPct}%`;
    document.getElementById("seg-carb").style.width = `${cPct}%`;
    document.getElementById("seg-fat").style.width = `${fPct}%`;

    // Macros Bars
    updateMacroBar("pro", totals.pro, t.pro, "g");
    updateMacroBar("carb", totals.carb, t.carb, "g");
    updateMacroBar("fat", totals.fat, t.fat, "g");
    const netCarbs = Math.max(0, totals.carb - totals.fiber);
    document.getElementById("net-carbs-summary").textContent = `Net carbs: ${fmt1(netCarbs)}g`;

    // Micros Bars
    updateMicroBar("fiber", totals.fiber, t.fiber, false);
    updateMicroBar("sodium", totals.sodium, t.sodium, true);
    updateMicroBar("sugar", totals.sugar, t.sugar, true);

    // Meals
    const mealsContainer = document.getElementById("meals-container");
    mealsContainer.innerHTML = MEALS.map(meal => {
      const mealEntries = entries.filter(e => e.meal === meal.id);
      const mSum = sumEntries(mealEntries);

      const rowsHtml = mealEntries.length
        ? `<table class="meal-entries"><tbody>${mealEntries.map(entry => {
            const amountText = entry.isQuick
              ? "Quick entry"
              : (entry.unitLabel === "g"
                  ? `${fmtAmount(entry.grams)} g`
                  : `${fmtAmount(entry.amount)} ${esc(entry.unitLabel)} (${r0(entry.grams)}g)`);
            const tag = entry.isRecipe ? `<span class="entry-tag">Recipe</span>` : "";
            return `
              <tr>
                <td>
                  <button class="entry-name-btn" data-action="edit-entry" data-id="${esc(entry.id)}">${esc(entry.name)}</button>
                  ${tag}
                  <button class="entry-amount-pill" data-action="edit-entry" data-id="${esc(entry.id)}" title="Click to adjust weight">${amountText}</button>
                  <div class="macro-line"><span class="c-pro">${fmt1(entry.pro)}p</span> <span class="c-carb">${fmt1(entry.carb)}c</span> <span class="c-fat">${fmt1(entry.fat)}f</span></div>
                </td>
                <td class="entry-macros-col hide-sm" title="Protein"><span style="color:var(--pro)">${fmt1(entry.pro)}p</span></td>
                <td class="entry-macros-col hide-sm" title="Carbs"><span style="color:var(--carb)">${fmt1(entry.carb)}c</span></td>
                <td class="entry-macros-col hide-sm" title="Fat"><span style="color:var(--fat)">${fmt1(entry.fat)}f</span></td>
                <td class="entry-cal-col">${fmtInt(entry.cal)} kcal</td>
                <td class="entry-actions-col">
                  <button class="btn btn-ghost btn-xs" data-action="dup-entry" data-id="${esc(entry.id)}" title="Duplicate">⧉</button>
                  <button class="btn btn-danger-ghost btn-xs" data-action="del-entry" data-id="${esc(entry.id)}" title="Remove">✕</button>
                </td>
              </tr>`;
          }).join("")}</tbody></table>`
        : `<div class="meal-empty">
             <span>No items logged for ${meal.label.toLowerCase()}.</span>
             <button class="btn btn-ghost btn-xs" data-action="add-to-meal" data-meal="${meal.id}">+ Weigh &amp; add</button>
           </div>`;

      return `
        <div class="meal-card">
          <div class="meal-header">
            <div class="meal-title-wrap">
              <span class="meal-title">${meal.label}</span>
              <div class="meal-subtotals">
                <span><strong>${fmtInt(mSum.cal)}</strong> kcal</span>
                <span class="c-pro">${fmt1(mSum.pro)}g P</span>
                <span class="c-carb">${fmt1(mSum.carb)}g C</span>
                <span class="c-fat">${fmt1(mSum.fat)}g F</span>
              </div>
            </div>
            <button class="btn btn-outline btn-xs" data-action="add-to-meal" data-meal="${meal.id}">+ Add</button>
          </div>
          ${rowsHtml}
        </div>`;
    }).join("");

    // Welcome banner if completely empty across all days
    const hasAnyEntries = Object.values(state.diary).some(arr => arr && arr.length > 0);
    document.getElementById("welcome-banner").classList.toggle("hidden", hasAnyEntries || state.welcomeDismissed);
    renderBackupBanner();
  }

  function updateMacroBar(key, val, target, unit) {
    const safeTarget = Math.max(Number(target) || 1, 1);
    const pct = Math.min((val / safeTarget) * 100, 100);
    const rem = safeTarget - val;
    document.getElementById(`${key}-val`).textContent = fmt1(val);
    document.getElementById(`${key}-target`).textContent = fmtInt(safeTarget);
    document.getElementById(`${key}-rem`).textContent =
      rem >= 0 ? `(${fmt1(rem)}${unit} left)` : `(+${fmt1(Math.abs(rem))}${unit} over)`;
    document.getElementById(`${key}-bar`).style.width = `${pct}%`;
  }

  function updateMicroBar(key, val, target, isLimit) {
    const safeTarget = Math.max(Number(target) || 1, 1);
    const pct = Math.min((val / safeTarget) * 100, 100);
    document.getElementById(`${key}-val`).textContent = key === "sodium" ? fmtInt(val) : fmt1(val);
    document.getElementById(`${key}-target`).textContent = key === "sodium" ? fmtInt(safeTarget) : fmtInt(safeTarget);
    const bar = document.getElementById(`${key}-bar`);
    bar.style.width = `${pct}%`;
    bar.classList.remove("fill-warn", "fill-danger");
    if (isLimit) {
      if (val > safeTarget) bar.classList.add("fill-danger");
      else if (val >= safeTarget * 0.85) bar.classList.add("fill-warn");
    }
  }

  // ==================== LOG FOOD MODAL ====================
  function openLogFoodModal(meal = mealForNow(), preselectFoodId = null) {
    logModalState = {
      mode: "add",
      editEntryId: null,
      filter: "all",
      selectedItem: null,
      meal
    };

    document.getElementById("log-modal-title").textContent = "Log Food";
    document.getElementById("btn-submit-log").textContent = "Add to Diary";
    document.getElementById("log-meal").value = meal;
    document.getElementById("log-search-input").value = "";
    document.querySelector(".log-modal-body").classList.remove("edit-mode", "has-selection");

    document.querySelectorAll("#log-filter-pills .pill").forEach(p => {
      p.classList.toggle("active", p.dataset.filter === "all");
    });

    renderLogSearchResults();

    if (preselectFoodId) {
      const item = findCatalogItemById(preselectFoodId);
      if (item) selectFoodForWeighing(item);
    } else {
      document.getElementById("log-empty-selection").classList.remove("hidden");
      document.getElementById("log-entry-form").classList.add("hidden");
    }

    openModal("modal-log-food");
    setTimeout(() => {
      if (preselectFoodId) {
        const amt = document.getElementById("log-amount");
        amt.focus();
        amt.select();
      } else {
        document.getElementById("log-search-input").focus();
      }
    }, 30);
  }

  function openEditEntryModal(entryId) {
    const entries = getDayEntries(currentDate);
    const entry = entries.find(e => e.id === entryId);
    if (!entry) return;

    if (entry.isQuick) {
      // Edit quick entry via Quick Add modal
      openQuickAddModal(entry);
      return;
    }

    // Reconstruct per-100g item from catalog or from entry snapshot
    let item = findCatalogItemById(entry.foodId);
    if (!item) {
      const factor = entry.grams > 0 ? 100 / entry.grams : 1;
      item = {
        id: entry.foodId,
        name: entry.name,
        category: entry.isRecipe ? "Recipe" : "Archived",
        isRecipe: !!entry.isRecipe,
        cal: entry.cal * factor,
        pro: entry.pro * factor,
        carb: entry.carb * factor,
        fat: entry.fat * factor,
        fiber: entry.fiber * factor,
        sodium: entry.sodium * factor,
        sugar: entry.sugar * factor,
        servings: []
      };
    }

    logModalState = {
      mode: "edit",
      editEntryId: entry.id,
      filter: "all",
      selectedItem: item,
      meal: entry.meal,
      date: currentDate
    };

    document.getElementById("log-modal-title").textContent = "Edit Logged Food";
    document.getElementById("btn-submit-log").textContent = "Update Entry";
    document.querySelector(".log-modal-body").classList.add("edit-mode");

    selectFoodForWeighing(item, entry.amount, entry.unitLabel, entry.grams);
    document.getElementById("log-meal").value = entry.meal;

    openModal("modal-log-food");
    setTimeout(() => {
      const amt = document.getElementById("log-amount");
      amt.focus();
      amt.select();
    }, 30);
  }

  function renderLogSearchResults() {
    const query = document.getElementById("log-search-input").value;
    const filter = logModalState.filter;
    let items = getAllCatalogItems();

    if (filter === "favorites") {
      items = items.filter(i => state.favorites.includes(i.id));
    } else if (filter === "recent") {
      const map = new Map(items.map(i => [i.id, i]));
      items = state.recentIds.map(id => map.get(id)).filter(Boolean);
    } else if (filter === "recipes") {
      items = items.filter(i => i.isRecipe);
    } else if (filter === "custom") {
      items = items.filter(i => i.custom);
    }

    if (query.trim()) {
      items = rankByName(items.filter(i => matchesQuery(`${i.name} ${i.category}`, query)), query);
    }

    // Sort: favorites & recent boosted slightly when no filter
    if (filter === "all" && !query.trim()) {
      const favSet = new Set(state.favorites);
      const recRank = new Map(state.recentIds.map((id, idx) => [id, idx]));
      items.sort((a, b) => {
        const aFav = favSet.has(a.id) ? 0 : 1;
        const bFav = favSet.has(b.id) ? 0 : 1;
        if (aFav !== bFav) return aFav - bFav;
        const aRec = recRank.has(a.id) ? recRank.get(a.id) : 999;
        const bRec = recRank.has(b.id) ? recRank.get(b.id) : 999;
        if (aRec !== bRec) return aRec - bRec;
        return a.name.localeCompare(b.name);
      });
    }

    const container = document.getElementById("log-search-results");
    if (!items.length) {
      container.innerHTML = `<div class="empty-selection"><p class="text-sm">No matching foods found.</p></div>`;
      return;
    }

    const limited = items.slice(0, 60);
    container.innerHTML = limited.map(item => {
      const isSelected = logModalState.selectedItem && logModalState.selectedItem.id === item.id;
      const isStar = state.favorites.includes(item.id);
      const badge = item.isRecipe ? "Recipe · " : (item.custom ? "Custom · " : "");
      return `
        <button type="button" class="search-item ${isSelected ? "selected" : ""}" data-select-food="${esc(item.id)}">
          <div>
            <div class="search-item-title">${isStar ? "★ " : ""}${esc(item.name)}</div>
            <div class="search-item-sub">${badge}${esc(item.category)} · ${fmt1(item.pro)}p / ${fmt1(item.carb)}c / ${fmt1(item.fat)}f per 100g</div>
          </div>
          <div class="search-item-cal">${r0(item.cal)} kcal</div>
        </button>`;
    }).join("");
  }

  function selectFoodForWeighing(item, initialAmount = null, initialUnitLabel = null, fallbackGrams = null) {
    logModalState.selectedItem = item;
    document.querySelector(".log-modal-body").classList.add("has-selection");
    if (initialAmount == null) {
      const last = lastEntryFor(item.id);
      if (last) {
        initialAmount = last.amount;
        initialUnitLabel = last.unitLabel;
        fallbackGrams = last.grams;
      }
    }
    document.getElementById("log-empty-selection").classList.add("hidden");
    document.getElementById("log-entry-form").classList.remove("hidden");

    document.getElementById("sel-food-name").textContent = item.name;
    document.getElementById("sel-food-meta").textContent =
      `${item.isRecipe ? "Recipe" : item.category} · ${r0(item.cal)} kcal, ${fmt1(item.pro)}g P, ${fmt1(item.carb)}g C, ${fmt1(item.fat)}g F per 100g`;

    const starBtn = document.getElementById("btn-sel-star");
    const isStar = state.favorites.includes(item.id);
    starBtn.textContent = isStar ? "★" : "☆";
    starBtn.classList.toggle("starred", isStar);

    const units = getUnitsForItem(item);
    const unitSelect = document.getElementById("log-unit");
    unitSelect.innerHTML = units.map(u => `<option value="${esc(u.key)}" data-grams="${u.grams}" data-short="${esc(u.shortLabel || u.key)}">${esc(u.label)}</option>`).join("");

    const amountInput = document.getElementById("log-amount");
    if (initialAmount != null) {
      const matched = units.find(u => (u.shortLabel || u.key) === initialUnitLabel || u.key === initialUnitLabel);
      if (matched) {
        unitSelect.value = matched.key;
        amountInput.value = numStr(initialAmount);
      } else {
        unitSelect.value = "g";
        amountInput.value = numStr(fallbackGrams || initialAmount);
      }
    } else {
      unitSelect.value = "g";
      amountInput.value = "100";
    }

    updateLiveNutritionPreview();
    renderLogSearchResults();
  }

  function getCurrentWeighGrams() {
    const amount = Math.max(parseFloat(document.getElementById("log-amount").value) || 0, 0);
    const unitSelect = document.getElementById("log-unit");
    const opt = unitSelect.options[unitSelect.selectedIndex];
    const gramsPerUnit = opt ? parseFloat(opt.dataset.grams) || 1 : 1;
    const shortLabel = opt ? opt.dataset.short || "g" : "g";
    return { amount, grams: amount * gramsPerUnit, shortLabel, unitKey: unitSelect.value };
  }

  function updateLiveNutritionPreview() {
    const item = logModalState.selectedItem;
    if (!item) return;
    const { grams } = getCurrentWeighGrams();
    const n = computeNutrition(item, grams);

    document.getElementById("live-cal").textContent = fmtInt(n.cal);
    document.getElementById("live-grams-equiv").textContent = `${fmt1(grams)} g total`;
    document.getElementById("live-pro").textContent = `${fmt1(n.pro)}g`;
    document.getElementById("live-carb").textContent = `${fmt1(n.carb)}g`;
    document.getElementById("live-fat").textContent = `${fmt1(n.fat)}g`;
    document.getElementById("live-fiber").textContent = `${fmt1(n.fiber)}g`;
    document.getElementById("live-sodium").textContent = `${fmtInt(n.sodium)}mg`;
    document.getElementById("live-sugar").textContent = `${fmt1(n.sugar)}g`;
  }

  function submitLogEntry(e) {
    e.preventDefault();
    const item = logModalState.selectedItem;
    if (!item) return;
    const { amount, grams, shortLabel } = getCurrentWeighGrams();
    if (grams <= 0) {
      showToast("Enter a weight greater than 0.");
      return;
    }

    const meal = document.getElementById("log-meal").value;
    const n = computeNutrition(item, grams);

    if (!state.diary[currentDate]) state.diary[currentDate] = [];

    if (logModalState.mode === "edit" && logModalState.editEntryId) {
      const dayList = getDayEntries(logModalState.date);
      const idx = dayList.findIndex(x => x.id === logModalState.editEntryId);
      if (idx >= 0) {
        dayList[idx] = {
          ...dayList[idx],
          meal,
          amount,
          unitLabel: shortLabel,
          grams,
          ...n
        };
      }
      showToast(idx >= 0 ? `Updated ${item.name}` : "That entry was removed in another tab");
    } else {
      state.diary[currentDate].push({
        id: uid("ent"),
        meal,
        foodId: item.id,
        name: item.name,
        isRecipe: !!item.isRecipe,
        isQuick: false,
        amount,
        unitLabel: shortLabel,
        grams,
        ...n
      });
      pushRecent(item.id);
      showToast(`Logged ${fmt1(grams)}g ${item.name}`);
    }

    saveState();
    closeModal("modal-log-food");
    if (activeTab !== "diary") switchTab("diary");
    else renderDiary();
  }

  // ==================== QUICK ADD MODAL ====================
  let editingQuickEntryId = null;
  let editingQuickDate = null;

  function openQuickAddModal(existingEntry = null) {
    editingQuickEntryId = existingEntry ? existingEntry.id : null;
    editingQuickDate = currentDate;
    document.getElementById("quick-add-title").textContent = existingEntry ? "Edit Quick Entry" : "Quick Entry";
    document.getElementById("qa-name").value = existingEntry ? existingEntry.name : "";
    document.getElementById("qa-meal").value = existingEntry ? existingEntry.meal : mealForNow();
    document.getElementById("qa-cal").value = existingEntry ? numStr(existingEntry.cal) : "";
    document.getElementById("qa-pro").value = existingEntry ? numStr(existingEntry.pro) : "0";
    document.getElementById("qa-carb").value = existingEntry ? numStr(existingEntry.carb) : "0";
    document.getElementById("qa-fat").value = existingEntry ? numStr(existingEntry.fat) : "0";
    document.getElementById("qa-fiber").value = existingEntry ? numStr(existingEntry.fiber) : "0";
    document.getElementById("qa-sodium").value = existingEntry ? numStr(existingEntry.sodium) : "0";
    document.getElementById("qa-sugar").value = existingEntry ? numStr(existingEntry.sugar) : "0";
    openModal("modal-quick-add");
    setTimeout(() => document.getElementById("qa-name").focus(), 30);
  }

  function submitQuickAdd(e) {
    e.preventDefault();
    const name = document.getElementById("qa-name").value.trim();
    if (!name) return;
    const meal = document.getElementById("qa-meal").value;
    const entryData = {
      meal,
      name,
      isQuick: true,
      isRecipe: false,
      foodId: null,
      amount: 1,
      unitLabel: "entry",
      grams: 0,
      cal: parseFloat(document.getElementById("qa-cal").value) || 0,
      pro: parseFloat(document.getElementById("qa-pro").value) || 0,
      carb: parseFloat(document.getElementById("qa-carb").value) || 0,
      fat: parseFloat(document.getElementById("qa-fat").value) || 0,
      fiber: parseFloat(document.getElementById("qa-fiber").value) || 0,
      sodium: parseFloat(document.getElementById("qa-sodium").value) || 0,
      sugar: parseFloat(document.getElementById("qa-sugar").value) || 0
    };

    if (!state.diary[currentDate]) state.diary[currentDate] = [];
    if (editingQuickEntryId) {
      const dayList = getDayEntries(editingQuickDate);
      const idx = dayList.findIndex(x => x.id === editingQuickEntryId);
      if (idx >= 0) dayList[idx] = { id: editingQuickEntryId, ...entryData };
      showToast(idx >= 0 ? "Quick entry updated" : "That entry was removed in another tab");
    } else {
      state.diary[currentDate].push({ id: uid("qa"), ...entryData });
      showToast(`Added ${name}`);
    }
    saveState();
    closeModal("modal-quick-add");
    renderDiary();
  }

  // ==================== FOODS LIBRARY & CUSTOM FOOD ====================
  function populateFoodCategoryFilter() {
    const sel = document.getElementById("foods-category-filter");
    const cats = [...new Set(getAllBaseFoods().map(f => f.category))].sort();
    const prev = sel.value;
    sel.innerHTML = `<option value="all">All Categories</option>` + cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
    if (cats.includes(prev)) sel.value = prev;
  }

  function renderFoodsTable() {
    populateFoodCategoryFilter();
    const q = document.getElementById("foods-search").value;
    const cat = document.getElementById("foods-category-filter").value;
    const src = document.getElementById("foods-source-filter").value;

    let foods = getAllBaseFoods();
    if (cat !== "all") foods = foods.filter(f => f.category === cat);
    if (src === "favorites") foods = foods.filter(f => state.favorites.includes(f.id));
    if (src === "custom") foods = foods.filter(f => f.custom);
    if (src === "builtin") foods = foods.filter(f => !f.custom);
    if (q.trim()) foods = foods.filter(f => matchesQuery(`${f.name} ${f.category}`, q));

    foods.sort((a, b) => a.name.localeCompare(b.name));

    const tbody = document.getElementById("foods-table-body");
    if (!foods.length) {
      tbody.innerHTML = `<tr><td colspan="10" class="muted" style="text-align:center;padding:24px">No foods match your filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = foods.map(f => {
      const isStar = state.favorites.includes(f.id);
      const customBtns = f.custom
        ? `<button class="btn btn-ghost btn-xs" data-food-edit="${esc(f.id)}" title="Edit">✎</button>
           <button class="btn btn-danger-ghost btn-xs" data-food-del="${esc(f.id)}" title="Delete">✕</button>`
        : "";
      return `
        <tr>
          <td><button class="star-btn ${isStar ? "starred" : ""}" data-food-star="${esc(f.id)}" title="Toggle favorite">${isStar ? "★" : "☆"}</button></td>
          <td>
            <strong>${esc(f.name)}</strong>
            ${f.custom ? `<span class="entry-tag">Custom</span>` : ""}
            <div class="macro-line"><strong>${r0(f.cal)} kcal</strong> <span class="c-pro">${fmt1(f.pro)}p</span> <span class="c-carb">${fmt1(f.carb)}c</span> <span class="c-fat">${fmt1(f.fat)}f</span></div>
          </td>
          <td class="muted">${esc(f.category)}</td>
          <td class="num"><strong>${r0(f.cal)}</strong></td>
          <td class="num" style="color:var(--pro)">${fmt1(f.pro)}g</td>
          <td class="num" style="color:var(--carb)">${fmt1(f.carb)}g</td>
          <td class="num" style="color:var(--fat)">${fmt1(f.fat)}g</td>
          <td class="num">${fmt1(f.fiber)}g</td>
          <td class="num">${r0(f.sodium)}mg</td>
          <td style="text-align:right;white-space:nowrap">
            <button class="btn btn-outline btn-xs" data-food-log="${esc(f.id)}">+ Log</button>
            ${customBtns}
          </td>
        </tr>`;
    }).join("");
  }

  function openCustomFoodModal(foodId = null) {
    const existing = foodId ? state.customFoods.find(f => f.id === foodId) : null;
    document.getElementById("custom-food-title").textContent = existing ? "Edit Custom Food" : "Create Custom Food";
    document.getElementById("cf-id").value = existing ? existing.id : "";
    document.getElementById("cf-barcode").value = (existing && existing.barcode) || "";
    clearScanMarks();
    document.getElementById("cf-name").value = existing ? existing.name : "";
    document.getElementById("cf-category").value = existing ? existing.category : "Packaged & Custom";

    // When editing, show per-100g cleanly (preserving any saved serving)
    const firstSrv = existing && existing.servings && existing.servings[0];
    if (existing && firstSrv && firstSrv.grams > 0) {
      const m = firstSrv.grams / 100;
      document.getElementById("cf-serving-grams").value = numStr(firstSrv.grams);
      document.getElementById("cf-serving-label").value = firstSrv.label;
      document.getElementById("cf-cal").value = numStr(existing.cal * m);
      document.getElementById("cf-pro").value = numStr(existing.pro * m);
      document.getElementById("cf-carb").value = numStr(existing.carb * m);
      document.getElementById("cf-fat").value = numStr(existing.fat * m);
      document.getElementById("cf-fiber").value = numStr(existing.fiber * m);
      document.getElementById("cf-sodium").value = numStr(existing.sodium * m);
      document.getElementById("cf-sugar").value = numStr(existing.sugar * m);
    } else if (existing) {
      document.getElementById("cf-serving-grams").value = "100";
      document.getElementById("cf-serving-label").value = "";
      document.getElementById("cf-cal").value = numStr(existing.cal);
      document.getElementById("cf-pro").value = numStr(existing.pro);
      document.getElementById("cf-carb").value = numStr(existing.carb);
      document.getElementById("cf-fat").value = numStr(existing.fat);
      document.getElementById("cf-fiber").value = numStr(existing.fiber);
      document.getElementById("cf-sodium").value = numStr(existing.sodium);
      document.getElementById("cf-sugar").value = numStr(existing.sugar);
    } else {
      document.getElementById("cf-serving-grams").value = "100";
      document.getElementById("cf-serving-label").value = "";
      document.getElementById("cf-cal").value = "";
      document.getElementById("cf-pro").value = "0";
      document.getElementById("cf-carb").value = "0";
      document.getElementById("cf-fat").value = "0";
      document.getElementById("cf-fiber").value = "0";
      document.getElementById("cf-sodium").value = "0";
      document.getElementById("cf-sugar").value = "0";
    }

    updateCustomFoodPreview();
    openModal("modal-custom-food");
    setTimeout(() => document.getElementById("cf-name").focus(), 30);
  }

  function updateCustomFoodPreview() {
    const sg = Math.max(parseFloat(document.getElementById("cf-serving-grams").value) || 100, 0.1);
    const f = 100 / sg;
    const cal = (parseFloat(document.getElementById("cf-cal").value) || 0) * f;
    const pro = (parseFloat(document.getElementById("cf-pro").value) || 0) * f;
    const carb = (parseFloat(document.getElementById("cf-carb").value) || 0) * f;
    const fat = (parseFloat(document.getElementById("cf-fat").value) || 0) * f;
    document.getElementById("cf-norm-preview-text").textContent =
      `Per 100g: ${r0(cal)} kcal · ${fmt1(pro)}g P · ${fmt1(carb)}g C · ${fmt1(fat)}g F`;

    const fit = scannedForm ? formCalorieFit() : { ok: true };
    const warn = document.getElementById("cf-cal-warning");
    warn.classList.toggle("hidden", fit.ok);
    if (!fit.ok) {
      warn.textContent = `Look again: these macros add up to about ${fit.expected} kcal, not ${document.getElementById("cf-cal").value}. One of the numbers may be misread.`;
    }
  }

  // ==================== SCANNING ====================
  const SCAN_FIELDS = { cal: "Calories", pro: "Protein", carb: "Carbs", fat: "Fat", fiber: "Fiber", sodium: "Sodium", sugar: "Sugars" };
  let scannedForm = false;    // the custom food form was filled in by a scan
  let scanFrom = "foods";     // "log" | "foods" | "form": where the scan was started
  let scanMeal = null;        // meal to return to after saving, when started from Log Food
  let stopCamera = null;
  let scanJob = 0;            // bumped to ignore results that arrive after closing

  function formNumber(id) {
    const v = document.getElementById(id).value;
    return v === "" ? null : Number(v);
  }

  function formCalorieFit() {
    const v = {};
    Object.keys(SCAN_FIELDS).forEach(k => { v[k] = formNumber(`cf-${k}`); });
    return MacroScan.caloriesFit(v);
  }

  function clearScanMarks() {
    scannedForm = false;
    document.querySelectorAll("#custom-food-form .check-me").forEach(el => el.classList.remove("check-me"));
    document.getElementById("cf-scan-note").classList.add("hidden");
  }

  function setScanNote(text, isWarning = false) {
    const el = document.getElementById("cf-scan-note");
    el.textContent = text;
    el.classList.remove("hidden");
    el.classList.toggle("warn", isWarning);
  }

  function setScanStatus(text, isWarning = false) {
    const el = document.getElementById("scan-status");
    el.textContent = text;
    el.classList.toggle("warn", isWarning);
  }

  function endCamera() {
    if (stopCamera) stopCamera();
    stopCamera = null;
  }

  function openScanModal(from, meal = null) {
    scanFrom = from;
    scanMeal = meal;
    if (from === "log") closeModal("modal-log-food");
    document.getElementById("scan-code").value = "";
    document.getElementById("scan-view").classList.remove("hidden");
    setScanStatus("Point the camera at the barcode.");
    openModal("modal-scan");
    endCamera();
    stopCamera = MacroScan.startCamera(document.getElementById("scan-video"), handleBarcode, msg => {
      document.getElementById("scan-view").classList.add("hidden");
      setScanStatus(msg, true);
    });
  }

  // Leaves the scan window with the custom food form open underneath
  function showFormAfterScan() {
    const from = scanFrom, meal = scanMeal;
    if (from !== "form") openCustomFoodModal();
    closeModal("modal-scan");
    scanFrom = from;
    scanMeal = meal;
  }

  async function handleBarcode(code) {
    endCamera();
    document.getElementById("scan-view").classList.add("hidden");
    const saved = state.customFoods.find(f => f.barcode === code);
    if (saved && scanFrom !== "form") {
      const meal = scanMeal || mealForNow();
      closeModal("modal-scan");
      openLogFoodModal(meal, saved.id);
      return;
    }
    const job = ++scanJob;
    setScanStatus(`Looking up ${code}…`);
    let food;
    try {
      food = await MacroScan.lookupBarcode(code);
    } catch (e) {
      if (job === scanJob) setScanStatus(e.message, true);
      return;
    }
    if (job !== scanJob) return;
    showFormAfterScan();
    document.getElementById("cf-barcode").value = code;
    if (!food || Object.values(food.values).every(v => v == null)) {
      if (food && food.name && !document.getElementById("cf-name").value) document.getElementById("cf-name").value = food.name;
      setScanNote("No nutrition listed for this barcode. Take a photo of the label, or type the numbers in. Next time, the barcode will find it.", true);
      return;
    }
    fillFromScan(food, [], "From Open Food Facts, which anyone can edit. Check these against the package.");
  }

  function fillFromScan(food, unsure, intro) {
    const set = (id, v) => { document.getElementById(id).value = v == null ? "" : numStr(v); };
    document.querySelectorAll("#custom-food-form .check-me").forEach(el => el.classList.remove("check-me"));
    const nameEl = document.getElementById("cf-name");
    if (food.name && !nameEl.value.trim()) nameEl.value = food.name;
    set("cf-serving-grams", food.servingGrams);
    document.getElementById("cf-serving-label").value = food.servingLabel || "";
    if (!food.servingGrams || food.servingUnsure) document.getElementById("cf-serving-grams").classList.add("check-me");

    const missing = [];
    Object.entries(SCAN_FIELDS).forEach(([k, label]) => {
      set(`cf-${k}`, food.values[k]);
      if (food.values[k] == null) missing.push(label.toLowerCase());
      if (food.values[k] == null || unsure.includes(k)) document.getElementById(`cf-${k}`).classList.add("check-me");
    });
    if (!food.servingGrams) missing.unshift("serving weight");

    const notes = [intro];
    if (missing.length) notes.push(`Not found: ${missing.join(", ")}.`);
    if (unsure.length || food.servingUnsure) notes.push("Double-check the highlighted boxes.");
    if (food.isLiquid) notes.push("The label is in ml, so 1 ml is counted as 1 g.");
    setScanNote(notes.join(" "), missing.length > 0 || unsure.length > 0);
    scannedForm = true;
    updateCustomFoodPreview();
    if (!nameEl.value.trim()) nameEl.focus();
  }

  async function handleLabelPhoto(input) {
    const file = input.files && input.files[0];
    input.value = "";
    if (!file) return;
    if (input.id === "scan-label-photo") showFormAfterScan();
    const job = ++scanJob;
    setScanNote("Getting the reader ready…");
    try {
      const res = await MacroScan.readLabel(file, msg => { if (job === scanJob) setScanNote(msg); });
      if (job !== scanJob) return;
      const found = Object.values(res.values).filter(v => v != null).length;
      if (found < 3) {
        setScanNote("Could not read that label. Try again with the Nutrition Facts panel filling the photo, flat and in good light.", true);
        return;
      }
      fillFromScan(res, res.unsure, "Read from your photo. Check these against the label.");
    } catch (e) {
      if (job === scanJob) setScanNote(e.message || "Could not read that photo.", true);
    }
  }

  async function handleBarcodePhoto(input) {
    const file = input.files && input.files[0];
    input.value = "";
    if (!file) return;
    endCamera();
    document.getElementById("scan-view").classList.add("hidden");
    const job = ++scanJob;
    setScanStatus("Reading the barcode…");
    try {
      const code = await MacroScan.barcodeFromPhoto(file);
      if (job !== scanJob) return;
      if (code) handleBarcode(code);
      else setScanStatus("No barcode found in that photo. Get closer, or type the number.", true);
    } catch (e) {
      if (job === scanJob) setScanStatus(e.message, true);
    }
  }

  function submitCustomFood(e) {
    e.preventDefault();
    const fit = scannedForm ? formCalorieFit() : { ok: true };
    if (!fit.ok && !confirm(`These macros add up to about ${fit.expected} kcal, which doesn't match the calories. Save anyway?`)) return;
    const id = document.getElementById("cf-id").value || uid("cf");
    const name = document.getElementById("cf-name").value.trim();
    const category = document.getElementById("cf-category").value;
    const sg = Math.max(parseFloat(document.getElementById("cf-serving-grams").value) || 100, 0.1);
    const sLabel = document.getElementById("cf-serving-label").value.trim();
    const f = 100 / sg;

    const food = {
      id,
      name,
      category,
      custom: true,
      cal: (parseFloat(document.getElementById("cf-cal").value) || 0) * f,
      pro: (parseFloat(document.getElementById("cf-pro").value) || 0) * f,
      carb: (parseFloat(document.getElementById("cf-carb").value) || 0) * f,
      fat: (parseFloat(document.getElementById("cf-fat").value) || 0) * f,
      fiber: (parseFloat(document.getElementById("cf-fiber").value) || 0) * f,
      sodium: (parseFloat(document.getElementById("cf-sodium").value) || 0) * f,
      sugar: (parseFloat(document.getElementById("cf-sugar").value) || 0) * f,
      servings: sLabel ? [{ label: sLabel, grams: sg }] : (sg !== 100 ? [{ label: "1 label serving", grams: sg }] : [])
    };

    const barcode = document.getElementById("cf-barcode").value;
    if (barcode) food.barcode = barcode;

    const idx = state.customFoods.findIndex(x => x.id === id);
    if (idx >= 0) state.customFoods[idx] = food;
    else state.customFoods.push(food);

    saveState();
    const backToMeal = scanFrom === "log" ? scanMeal : null;
    closeModal("modal-custom-food");
    renderFoodsTable();
    if (backToMeal) openLogFoodModal(backToMeal, id);
    showToast(`Saved "${name}" to Food Library`);
  }

  // ==================== RECIPES ====================
  function renderRecipes() {
    const grid = document.getElementById("recipes-grid");
    if (!state.recipes.length) {
      grid.innerHTML = `
        <div class="card" style="grid-column:1/-1;text-align:center;padding:36px 20px">
          <div style="font-size:28px;margin-bottom:8px">🍳</div>
          <h2>No custom recipes yet</h2>
          <p class="muted text-sm" style="max-width:460px;margin:6px auto 16px">
            Build meal-prep dishes by weighing raw ingredients once, then weigh your finished pot so you can scoop and log any exact gram portion on your kitchen scale.
          </p>
          <button class="btn btn-primary" id="btn-empty-new-recipe">+ Create Your First Recipe</button>
        </div>`;
      const btn = document.getElementById("btn-empty-new-recipe");
      if (btn) btn.addEventListener("click", () => openRecipeModal());
      return;
    }

    grid.innerHTML = state.recipes.map(rec => {
      const asFood = recipeToFoodItem(rec);
      const m = asFood._recipeMeta;
      const srvCal = m.totals.cal / m.servingsCount;
      const srvPro = m.totals.pro / m.servingsCount;
      const srvCarb = m.totals.carb / m.servingsCount;
      const srvFat = m.totals.fat / m.servingsCount;
      const weightLabel = rec.cookedWeightGrams > 0
        ? `Cooked: ${fmtInt(rec.cookedWeightGrams)}g`
        : `Raw sum: ${fmtInt(m.rawWeight)}g`;

      return `
        <div class="card recipe-card">
          <div class="card-header-row" style="margin-bottom:0">
            <h2>${esc(rec.name)}</h2>
            <span class="badge badge-neutral">${rec.ingredients.length} items</span>
          </div>
          <div class="recipe-meta-pills">
            <span class="badge badge-neutral">${fmt1(m.servingsCount)} servings</span>
            <span class="badge badge-neutral">${weightLabel}</span>
            <span class="badge badge-neutral">${r0(m.gramsPerServing)}g / serving</span>
          </div>
          <div>
            <div class="muted text-xs mb-sm">Per Serving (${r0(m.gramsPerServing)}g)</div>
            <div class="recipe-macro-strip">
              <div><span>Calories</span><strong>${r0(srvCal)}</strong></div>
              <div><span>Protein</span><strong style="color:var(--pro)">${fmt1(srvPro)}g</strong></div>
              <div><span>Carbs</span><strong style="color:var(--carb)">${fmt1(srvCarb)}g</strong></div>
              <div><span>Fat</span><strong style="color:var(--fat)">${fmt1(srvFat)}g</strong></div>
            </div>
          </div>
          <div class="muted text-xs">
            Per 100g: <strong>${r0(asFood.cal)} kcal</strong> · ${fmt1(asFood.pro)}p / ${fmt1(asFood.carb)}c / ${fmt1(asFood.fat)}f
          </div>
          <div style="display:flex;gap:8px;margin-top:auto;padding-top:4px">
            <button class="btn btn-primary btn-sm" style="flex:1" data-rec-log="${esc(rec.id)}">+ Log Portion</button>
            <button class="btn btn-outline btn-sm" data-rec-edit="${esc(rec.id)}">Edit</button>
            <button class="btn btn-danger-ghost btn-sm" data-rec-del="${esc(rec.id)}">✕</button>
          </div>
        </div>`;
    }).join("");
  }

  function openRecipeModal(recipeId = null) {
    const existing = recipeId ? state.recipes.find(r => r.id === recipeId) : null;
    document.getElementById("recipe-modal-title").textContent = existing ? "Edit Recipe" : "Create Recipe";
    document.getElementById("rec-id").value = existing ? existing.id : "";
    document.getElementById("rec-name").value = existing ? existing.name : "";
    document.getElementById("rec-servings").value = existing ? existing.servingsCount : 4;
    document.getElementById("rec-cooked-weight").value = existing && existing.cookedWeightGrams ? existing.cookedWeightGrams : "";
    document.getElementById("rec-ing-search").value = "";
    document.getElementById("rec-ing-grams").value = "100";
    document.getElementById("rec-ing-suggestions").classList.add("hidden");

    recipeDraftIngredients = existing ? existing.ingredients.map(i => ({ ...i })) : [];
    pendingRecipeIngredientFood = null;

    renderRecipeDraft();
    openModal("modal-recipe");
    setTimeout(() => document.getElementById("rec-name").focus(), 30);
  }

  function renderRecipeDraft() {
    const list = document.getElementById("rec-ingredients-list");
    if (!recipeDraftIngredients.length) {
      list.innerHTML = `<div class="muted text-sm" style="padding:18px;text-align:center">Search and add ingredients above to build your recipe.</div>`;
    } else {
      list.innerHTML = recipeDraftIngredients.map((ing, idx) => `
        <div class="rec-ing-row">
          <div style="flex:1;min-width:0">
            <div class="font-medium">${esc(ing.name)}</div>
            <div class="muted text-xs">${r0(ing.cal)} kcal · ${fmt1(ing.pro)}p / ${fmt1(ing.carb)}c / ${fmt1(ing.fat)}f</div>
          </div>
          <div style="display:flex;align-items:center;gap:6px">
            <input type="number" class="input rec-ing-grams-input" min="1" step="any" value="${numStr(ing.grams)}" data-rec-ing-idx="${idx}" aria-label="Ingredient grams" />
            <span class="muted text-xs">g</span>
            <button type="button" class="btn btn-danger-ghost btn-xs" data-rec-ing-rm="${idx}">✕</button>
          </div>
        </div>`).join("");
    }

    // Update totals bar
    const rawW = recipeDraftIngredients.reduce((s, i) => s + (Number(i.grams) || 0), 0);
    const cookedW = parseFloat(document.getElementById("rec-cooked-weight").value) || 0;
    const effW = cookedW > 0 ? cookedW : Math.max(rawW, 1);
    const srvs = Math.max(parseFloat(document.getElementById("rec-servings").value) || 1, 0.01);
    const sum = sumEntries(recipeDraftIngredients);

    const per100 = 100 / effW;
    document.getElementById("rec-totals-bar").innerHTML = `
      <div><strong>Total:</strong> ${r0(sum.cal)} kcal (${fmtInt(rawW)}g raw${cookedW > 0 ? ` → ${fmtInt(cookedW)}g cooked` : ""})</div>
      <div><strong>Per Serving:</strong> ${r0(sum.cal / srvs)} kcal · ${fmt1(sum.pro / srvs)}p / ${fmt1(sum.carb / srvs)}c / ${fmt1(sum.fat / srvs)}f</div>
      <div><strong>Per 100g:</strong> ${r0(sum.cal * per100)} kcal · ${fmt1(sum.pro * per100)}p</div>`;
  }

  function addIngredientToDraft() {
    const q = document.getElementById("rec-ing-search").value.trim();
    const grams = parseFloat(document.getElementById("rec-ing-grams").value) || 0;
    if (grams <= 0) {
      showToast("Enter ingredient weight in grams.");
      return;
    }
    let food = pendingRecipeIngredientFood;
    if (!food && q) {
      food = rankByName(getAllBaseFoods().filter(f => matchesQuery(f.name, q)), q)[0];
    }
    if (!food) {
      showToast("Select a food from the search suggestions.");
      return;
    }

    const n = computeNutrition(food, grams);
    recipeDraftIngredients.push({
      foodId: food.id,
      name: food.name,
      grams,
      ...n
    });
    pendingRecipeIngredientFood = null;
    document.getElementById("rec-ing-search").value = "";
    document.getElementById("rec-ing-grams").value = "100";
    document.getElementById("rec-ing-suggestions").classList.add("hidden");
    renderRecipeDraft();
    document.getElementById("rec-ing-search").focus();
  }

  function submitRecipe(e) {
    e.preventDefault();
    const name = document.getElementById("rec-name").value.trim();
    if (!name) return;
    if (!recipeDraftIngredients.length) {
      showToast("Add at least one ingredient to save this recipe.");
      return;
    }
    const id = document.getElementById("rec-id").value || uid("rec");
    const servingsCount = Math.max(parseFloat(document.getElementById("rec-servings").value) || 1, 0.25);
    const cookedWeightGrams = parseFloat(document.getElementById("rec-cooked-weight").value) || 0;

    const recipe = {
      id,
      name,
      servingsCount,
      cookedWeightGrams,
      ingredients: recipeDraftIngredients
    };

    const idx = state.recipes.findIndex(r => r.id === id);
    if (idx >= 0) state.recipes[idx] = recipe;
    else state.recipes.push(recipe);

    saveState();
    closeModal("modal-recipe");
    renderRecipes();
    showToast(`Saved recipe "${name}"`);
  }

  // ==================== MEAL IDEAS & SHOPPING LIST ====================
  const SLOT_SHARE = { breakfast: 0.25, lunch: 0.3, dinner: 0.35, snacks: 0.1 };
  let ideaSlot = null;   // null = pick from the time of day
  let ideaStore = "all";

  function mealItems(meal) {
    return meal.items.map(([id, grams]) => {
      // Built-in values only, so a meal can't change because of something else in the library
      const food = [...window.STORE_FOODS, ...window.BUILTIN_FOODS].find(f => f.id === id);
      return { food, grams, name: MEAL_IDEAS.plain[id] || food.name.replace(/ \((Trader Joe's|Sam's Club)\)$/, ""), ...computeNutrition(food, grams) };
    });
  }

  function leftToday() {
    const eaten = sumEntries(getDayEntries(currentDate));
    return { cal: state.targets.cal - eaten.cal, pro: state.targets.pro - eaten.pro };
  }

  // A fair share of what's left for this meal, given the meals not logged yet
  function slotTarget(slot, left) {
    const order = MEALS.map(m => m.id);
    const used = new Set(getDayEntries(currentDate).map(e => e.meal));
    const open = order.filter(m => m === slot || (!used.has(m) && order.indexOf(m) > order.indexOf(slot)));
    const share = SLOT_SHARE[slot] / open.reduce((s, m) => s + SLOT_SHARE[m], 0);
    return { cal: Math.max(0, left.cal * share), pro: Math.max(0, left.pro * share) };
  }

  function rankedMeals(slot, store) {
    const left = leftToday(), goal = slotTarget(slot, left);
    return MEAL_IDEAS.meals
      .filter(m => m.slots.includes(slot) && (store === "all" || m.store === store))
      .map(meal => {
        const totals = sumEntries(mealItems(meal));
        const over = totals.cal - left.cal;
        const miss = Math.abs(totals.cal - goal.cal) / Math.max(goal.cal, 100) +
          Math.max(0, goal.pro - totals.pro) / Math.max(goal.pro, 10);
        return { meal, totals, over, miss };
      })
      .sort((a, b) => (a.over > 25) - (b.over > 25) || (a.over > 25 ? a.over - b.over : a.miss - b.miss));
  }

  function renderMeals() {
    const slot = ideaSlot || mealForNow();
    const label = MEALS.find(m => m.id === slot).label;
    const left = leftToday(), goal = slotTarget(slot, left);
    const day = formatDateHeading(currentDate);
    document.getElementById("meals-left").innerHTML = left.cal > 0
      ? `<strong>${fmtInt(left.cal)} calories and ${fmtInt(Math.max(0, left.pro))} g protein left</strong> <span class="muted">${esc(day)}</span>
         <div class="muted text-sm">A good size for ${label.toLowerCase()} is about ${fmtInt(goal.cal)} calories and ${fmtInt(goal.pro)} g protein. ${goal.cal > 750 ? "That's more than one of these meals, so add a snack or weigh out a bigger portion." : "The closest matches come first."}</div>`
      : `<strong>You've reached your calorie target</strong> <span class="muted">${esc(day)}</span>
         <div class="muted text-sm">The smallest meals come first, in case you're still hungry.</div>`;
    const press = (box, attr, value) => document.querySelectorAll(`#${box} .seg-btn`).forEach(b => {
      b.classList.toggle("active", b.dataset[attr] === value);
      b.setAttribute("aria-pressed", String(b.dataset[attr] === value));
    });
    press("meals-slot", "slot", slot);
    press("meals-store", "store", ideaStore);

    document.getElementById("meals-grid").innerHTML = rankedMeals(slot, ideaStore).map(({ meal, totals, over }) => {
      const planned = state.mealPlan[meal.id] || 0;
      const items = mealItems(meal).map(i => {
        const name = i.food.url
          ? `<a href="${esc(i.food.url)}" target="_blank" rel="noopener">${esc(i.name)}</a>` : esc(i.name);
        return `<li><span>${name}</span><span class="muted">${fmtInt(i.grams)} g</span></li>`;
      }).join("");
      return `
        <article class="card meal-idea">
          <div class="card-header-row">
            <h2>${esc(meal.name)}</h2>
            <span class="badge badge-neutral">${esc(MEAL_IDEAS.stores[meal.store])}</span>
          </div>
          <div class="recipe-macro-strip">
            <div><span>Calories</span><strong>${fmtInt(totals.cal)}</strong></div>
            <div><span>Protein</span><strong>${fmtInt(totals.pro)}g</strong></div>
            <div><span>Carbs</span><strong>${fmtInt(totals.carb)}g</strong></div>
            <div><span>Fat</span><strong>${fmtInt(totals.fat)}g</strong></div>
          </div>
          ${over > 25 ? `<p class="meal-flag">${fmtInt(over)} calories more than you have left</p>` : ""}
          ${totals.sodium > 900 ? `<p class="meal-flag">High in sodium: ${fmtInt(totals.sodium)} mg</p>` : ""}
          <ul class="meal-items">${items}</ul>
          <p class="muted text-sm">${esc(meal.how)}</p>
          <div class="meal-actions">
            <button class="btn btn-primary btn-sm" data-meal-log="${meal.id}">Log to ${label}</button>
            <button class="btn btn-outline btn-sm" data-meal-plan="${meal.id}">${planned ? `On list ×${planned}. Add again` : "Add to shopping list"}</button>
          </div>
        </article>`;
    }).join("");
    renderShoppingCount();
  }

  function logMealIdea(id) {
    const meal = MEAL_IDEAS.meals.find(m => m.id === id);
    const slot = ideaSlot || mealForNow(), date = currentDate;
    const entries = mealItems(meal).map(i => ({
      id: uid("ent"), meal: slot, foodId: i.food.id, name: i.food.name, isRecipe: false, isQuick: false,
      amount: i.grams, unitLabel: "g", grams: i.grams,
      cal: i.cal, pro: i.pro, carb: i.carb, fat: i.fat, fiber: i.fiber, sodium: i.sodium, sugar: i.sugar
    }));
    state.diary[date] = [...(state.diary[date] || []), ...entries];
    saveState();
    switchTab("diary");
    showToast(`Logged ${meal.name}`, () => {
      const ids = new Set(entries.map(e => e.id));
      state.diary[date] = (state.diary[date] || []).filter(e => !ids.has(e.id));
    });
  }

  function changePlan(id, delta) {
    const meal = MEAL_IDEAS.meals.find(m => m.id === id);
    const count = Math.max(0, Math.min(21, (state.mealPlan[id] || 0) + delta));
    if (count) state.mealPlan[id] = count;
    else delete state.mealPlan[id];
    // Needing more of something already ticked off puts it back on the list
    if (delta > 0) {
      const keys = new Set(meal.items.map(([food]) => `${meal.store}:${food}`));
      state.shoppingDone = state.shoppingDone.filter(k => !keys.has(k));
    }
    saveState();
  }

  function shoppingItems() {
    const items = new Map();
    for (const meal of MEAL_IDEAS.meals) {
      const count = state.mealPlan[meal.id] || 0;
      if (!count) continue;
      for (const i of mealItems(meal)) {
        const key = `${meal.store}:${i.food.id}`;
        const item = items.get(key) || { key, store: meal.store, name: i.name, food: i.food, grams: 0 };
        item.grams += i.grams * count;
        items.set(key, item);
      }
    }
    // Store products first, then basics
    return [...items.values()].sort((a, b) => !a.food.pack - !b.food.pack || a.name.localeCompare(b.name));
  }

  function shoppingAmount(item) {
    const piece = MEAL_IDEAS.pieces[item.food.id];
    if (piece) {
      const n = Math.ceil(item.grams / piece[1] - 0.01);
      return `${n} ${piece[0]}${n === 1 ? "" : "s"}`;
    }
    const oz = item.grams / OZ_TO_G;
    const weight = `${fmtInt(item.grams)} g (${oz >= 16 ? `${fmt1(oz / 16)} lb` : `${fmt1(oz)} oz`})`;
    if (!item.food.pack) return weight;
    const packs = Math.ceil(item.grams / item.food.pack - 0.01);
    return `${packs} package${packs === 1 ? "" : "s"}, uses ${weight}`;
  }

  function renderShoppingCount() {
    const n = shoppingItems().filter(i => !state.shoppingDone.includes(i.key)).length;
    document.querySelectorAll("[data-shopping-count]").forEach(el => { el.textContent = n ? ` (${n})` : ""; });
  }

  function renderShopping() {
    const items = shoppingItems();
    const planned = MEAL_IDEAS.meals.filter(m => state.mealPlan[m.id]);
    renderShoppingCount();
    document.getElementById("shopping-empty").classList.toggle("hidden", planned.length > 0);
    document.getElementById("shopping-body").classList.toggle("hidden", !planned.length);
    document.getElementById("shopping-meals").innerHTML = planned.map(m => `
      <li>
        <span>${esc(m.name)} <span class="muted text-sm">${esc(MEAL_IDEAS.stores[m.store])}</span></span>
        <span class="stepper">
          <button class="btn btn-outline btn-icon" data-plan-less="${m.id}" aria-label="One fewer ${esc(m.name)}">−</button>
          <strong>${state.mealPlan[m.id]}</strong>
          <button class="btn btn-outline btn-icon" data-plan-more="${m.id}" aria-label="One more ${esc(m.name)}">+</button>
        </span>
      </li>`).join("");
    document.getElementById("shopping-stores").innerHTML = Object.entries(MEAL_IDEAS.stores).map(([store, name]) => {
      const mine = items.filter(i => i.store === store);
      if (!mine.length) return "";
      return `<div class="card"><h2>${esc(name)}</h2><ul class="shopping-list">${mine.map(i => `
        <li><label>
          <input type="checkbox" data-shopping-key="${esc(i.key)}" ${state.shoppingDone.includes(i.key) ? "checked" : ""} />
          <span><strong>${esc(i.name)}</strong><span class="muted text-sm">${esc(shoppingAmount(i))}</span></span>
        </label></li>`).join("")}</ul></div>`;
    }).join("");
  }

  function shoppingText() {
    const items = shoppingItems().filter(i => !state.shoppingDone.includes(i.key));
    return Object.entries(MEAL_IDEAS.stores).map(([store, name]) => {
      const mine = items.filter(i => i.store === store);
      return mine.length ? `${name}\n${mine.map(i => `- ${i.name}: ${shoppingAmount(i)}`).join("\n")}` : "";
    }).filter(Boolean).join("\n\n");
  }

  // ==================== TRENDS & SVG CHARTS ====================
  function renderTrends() {
    const days = [];
    const endKey = currentDate;
    for (let i = trendsRange - 1; i >= 0; i--) {
      const key = shiftDateKey(endKey, -i);
      const entries = getDayEntries(key);
      const totals = sumEntries(entries);
      const dt = parseDateKey(key);
      const label = dt.toLocaleDateString(undefined, { month: "numeric", day: "numeric" });
      days.push({
        key,
        label,
        logged: entries.length > 0,
        ...totals,
        weightKg: state.weights[key] ?? null
      });
    }

    const loggedDays = days.filter(d => d.logged);
    const avgCal = loggedDays.length ? loggedDays.reduce((s, d) => s + d.cal, 0) / loggedDays.length : 0;
    const avgPro = loggedDays.length ? loggedDays.reduce((s, d) => s + d.pro, 0) / loggedDays.length : 0;
    const avgFiber = loggedDays.length ? loggedDays.reduce((s, d) => s + d.fiber, 0) / loggedDays.length : 0;

    const onTargetCount = loggedDays.filter(d => Math.abs(d.cal - state.targets.cal) <= state.targets.cal * 0.1).length;

    const isImp = state.profile.unitSystem === "imperial";
    const unit = isImp ? "lb" : "kg";
    const weighIns = days.filter(d => d.weightKg != null);
    let weightDeltaText = "—";
    let weightSubText = "Log daily weights in Diary";
    if (weighIns.length >= 2) {
      const first = isImp ? weighIns[0].weightKg * KG_TO_LB : weighIns[0].weightKg;
      const last = isImp ? weighIns[weighIns.length - 1].weightKg * KG_TO_LB : weighIns[weighIns.length - 1].weightKg;
      const delta = last - first;
      weightDeltaText = `${delta >= 0 ? "+" : ""}${fmt1(delta)} ${unit}`;
      weightSubText = `${fmt1(first)} → ${fmt1(last)} ${unit}`;
    } else if (weighIns.length === 1) {
      const val = isImp ? weighIns[0].weightKg * KG_TO_LB : weighIns[0].weightKg;
      weightDeltaText = `${fmt1(val)} ${unit}`;
      weightSubText = "1 weigh-in recorded";
    }

    document.getElementById("trends-kpis").innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Avg Daily Calories</div>
        <div class="kpi-value">${loggedDays.length ? fmtInt(avgCal) : "—"}</div>
        <div class="kpi-sub">Target: ${fmtInt(state.targets.cal)} kcal</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Avg Daily Protein</div>
        <div class="kpi-value" style="color:var(--pro)">${loggedDays.length ? `${fmt1(avgPro)}g` : "—"}</div>
        <div class="kpi-sub">Target: ${fmtInt(state.targets.pro)}g · Avg Fiber: ${fmt1(avgFiber)}g</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Days Logged (${trendsRange}d)</div>
        <div class="kpi-value">${loggedDays.length} / ${trendsRange}</div>
        <div class="kpi-sub">${onTargetCount} within ±10% of calorie goal</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Body Weight Trend</div>
        <div class="kpi-value">${weightDeltaText}</div>
        <div class="kpi-sub">${weightSubText}</div>
      </div>`;

    renderBarChartSvg("chart-calories", days, "cal", state.targets.cal, "var(--accent)", "kcal");
    renderBarChartSvg("chart-protein", days, "pro", state.targets.pro, "var(--pro)", "g");
    renderWeightChartSvg("chart-weight", days, isImp, unit);
    renderWeekText();
  }

  // ==================== COPY MY WEEK ====================
  const FULL_LOG_KCAL = 800; // the same cutoff Coach uses for a fully logged day

  // Plain text for the 7 days up to yesterday. Empty if there is nothing to report.
  function weekText() {
    let coach = null;
    try { coach = JSON.parse(localStorage.getItem("coach_v1")); } catch { /* no steps then */ }
    const isImp = state.profile.unitSystem === "imperial";
    const unit = isImp ? "lb" : "kg";
    const today = toDateKey(new Date());
    const days = Array.from({ length: 7 }, (_, i) => {
      const key = shiftDateKey(today, i - 7);
      const entries = getDayEntries(key), sum = sumEntries(entries), kg = state.weights[key];
      return {
        key, logged: entries.length > 0, full: sum.cal >= FULL_LOG_KCAL, cal: sum.cal, pro: sum.pro,
        weight: kg ? (isImp ? kg * KG_TO_LB : kg) : null,
        steps: coach?.activity?.[key]?.steps ?? null
      };
    });
    const full = days.filter(d => d.full), weighed = days.filter(d => d.weight != null), walked = days.filter(d => d.steps != null);
    if (!days.some(d => d.logged) && !weighed.length && !walked.length) return "";

    const avg = (list, field) => list.reduce((s, d) => s + d[field], 0) / list.length;
    const date = (key, extra) => parseDateKey(key).toLocaleDateString(undefined, { month: "short", day: "numeric", ...extra });
    const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
    const lines = [`My week: ${date(days[0].key)} to ${date(days[6].key, { year: "numeric" })}`, ""];
    if (full.length) {
      lines.push(`Calories: ${fmtInt(avg(full, "cal"))} a day on average (target ${fmtInt(state.targets.cal)})`,
        `Protein: ${fmtInt(avg(full, "pro"))} g a day on average (target ${fmtInt(state.targets.pro)} g)`);
    }
    lines.push(`Food logged in full: ${full.length} of 7 days`);
    if (weighed.length) {
      const range = weighed.length > 1 ? `, first ${fmt1(weighed[0].weight)}, last ${fmt1(weighed.at(-1).weight)}` : "";
      lines.push(`Weight: ${fmt1(avg(weighed, "weight"))} ${unit} average (${count(weighed.length, "weigh-in")}${range})`);
    } else lines.push("Weight: no weigh-ins");
    lines.push(walked.length ? `Steps: ${fmtInt(avg(walked, "steps"))} a day on average (${count(walked.length, "day")} of data)` : "Steps: no data");
    lines.push("", "Day by day");
    days.forEach(d => {
      const bits = [d.logged ? `${fmtInt(d.cal)} cal, ${fmtInt(d.pro)} g protein${d.full ? "" : " (partly logged)"}` : "no food logged"];
      if (d.weight != null) bits.push(`${fmt1(d.weight)} ${unit}`);
      if (d.steps != null) bits.push(`${fmtInt(d.steps)} steps`);
      lines.push(`${date(d.key, { weekday: "short" })}: ${bits.join(", ")}`);
    });
    return lines.join("\n");
  }

  function renderWeekText() {
    const text = weekText();
    document.getElementById("week-text").value = text || "Nothing logged in the last 7 finished days yet.";
    return text;
  }

  async function copyWeek() {
    const text = renderWeekText();
    if (!text) return showToast("Nothing to copy yet");
    try {
      await navigator.clipboard.writeText(text);
      showToast("Your week is copied");
    } catch {
      const box = document.getElementById("week-text");
      box.focus();
      box.select();
      showToast("Couldn't copy it for you. The text is selected, so copy it yourself.");
    }
  }

  // Days marked on Fitness Trends, such as an injury. at(i) is where day i of the chart sits.
  function markedDays(days, at, left, right, top, bottom) {
    let coach = null;
    try { coach = JSON.parse(localStorage.getItem("coach_v1")); } catch { /* no marks then */ }
    return window.FitMarks?.lines(coach, { at: key => { const i = days.findIndex(d => d.key === key); return i < 0 ? null : at(i); }, left, right, top, bottom, paper: "var(--surface)" }) || "";
  }

  function renderBarChartSvg(containerId, days, field, target, barColor, unit) {
    const box = document.getElementById(containerId);
    const W = Math.max(260, box.clientWidth || 520), H = 220;
    const padL = 44, padR = 14, padT = 16, padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxData = Math.max(...days.map(d => d[field]), target * 1.15, 10);
    const yMax = Math.ceil(maxData / 50) * 50;
    const yScale = v => padT + plotH - (v / yMax) * plotH;

    const barGap = days.length > 14 ? 2 : 5;
    const barW = Math.max(4, (plotW - barGap * (days.length - 1)) / days.length);
    const labelEvery = days.length > 14 ? 5 : (days.length > 7 ? 2 : 1);

    // Gridlines
    const gridLines = [0, 0.25, 0.5, 0.75, 1].map(f => {
      const val = yMax * f;
      const y = yScale(val);
      return `
        <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border)" stroke-width="1" />
        <text x="${padL - 6}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--text-muted)">${r0(val)}</text>`;
    }).join("");

    // Target line
    const ty = yScale(target);
    const targetLine = `
      <line x1="${padL}" y1="${ty}" x2="${W - padR}" y2="${ty}" stroke="var(--text-secondary)" stroke-width="1.5" stroke-dasharray="4 4" />`;

    // Bars
    const bars = days.map((d, i) => {
      const val = d[field];
      const x = padL + i * (barW + barGap);
      const y = yScale(val);
      const h = Math.max(0, padT + plotH - y);
      const fill = field === "cal" && val > target * 1.05 ? "var(--danger)" : barColor;
      const showLabel = (days.length - 1 - i) % labelEvery === 0;
      return `
        <g>
          <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="3" fill="${val > 0 ? fill : "var(--surface-subtle)"}" opacity="${val > 0 ? 0.9 : 0.5}">
            <title>${d.key}: ${fmt1(val)} ${unit} (Target: ${fmtInt(target)} ${unit})</title>
          </rect>
          ${showLabel ? `<text x="${x + barW / 2}" y="${H - 8}" text-anchor="middle" font-size="11" fill="var(--text-muted)">${d.label}</text>` : ""}
        </g>`;
    }).join("");

    box.innerHTML = `<svg class="chart-svg" viewBox="0 0 ${W} ${H}">${gridLines}${bars}${targetLine}${markedDays(days, i => padL + i * (barW + barGap) + barW / 2, padL, W - padR, padT, padT + plotH)}</svg>`;
  }

  function renderWeightChartSvg(containerId, days, isImp, unit) {
    const box = document.getElementById(containerId);
    const pts = days
      .map((d, idx) => d.weightKg != null ? { idx, key: d.key, label: d.label, val: isImp ? d.weightKg * KG_TO_LB : d.weightKg } : null)
      .filter(Boolean);

    if (!pts.length) {
      box.innerHTML = `<div class="muted text-sm" style="text-align:center;padding:30px">No body weights logged in this range yet. Enter your daily weight in the Diary top bar to plot your trend.</div>`;
      return;
    }

    const W = Math.max(260, box.clientWidth || 900), H = 220;
    const padL = 50, padR = 20, padT = 18, padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const vals = pts.map(p => p.val);
    const minV = Math.floor(Math.min(...vals) - 2);
    const maxV = Math.ceil(Math.max(...vals) + 2);
    const span = Math.max(maxV - minV, 1);

    const xScale = idx => days.length <= 1 ? padL + plotW / 2 : padL + (idx / (days.length - 1)) * plotW;
    const yScale = v => padT + plotH - ((v - minV) / span) * plotH;

    const gridLines = [0, 0.5, 1].map(f => {
      const v = minV + span * f;
      const y = yScale(v);
      return `
        <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border)" stroke-width="1" />
        <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--text-muted)">${fmt1(v)}</text>`;
    }).join("");

    const pathD = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${xScale(p.idx)} ${yScale(p.val)}`).join(" ");
    const dots = pts.map(p => `
      <circle cx="${xScale(p.idx)}" cy="${yScale(p.val)}" r="4.5" fill="var(--accent)" stroke="var(--surface)" stroke-width="2">
        <title>${p.key}: ${fmt1(p.val)} ${unit}</title>
      </circle>`).join("");

    const labelEvery = days.length > 14 ? 5 : (days.length > 7 ? 2 : 1);
    const xLabels = days.map((d, i) => ((days.length - 1 - i) % labelEvery === 0)
      ? `<text x="${xScale(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="var(--text-muted)">${d.label}</text>`
      : "").join("");

    box.innerHTML = `
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}">
        ${gridLines}
        <path d="${pathD}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
        ${dots}
        ${markedDays(days, xScale, padL, W - padR, padT, padT + plotH)}
        ${xLabels}
      </svg>`;
  }

  // ==================== TARGETS & TDEE CALCULATOR ====================
  function renderTargetsView() {
    const p = state.profile;
    const isImp = p.unitSystem === "imperial";

    document.querySelectorAll("#body-unit-control .seg-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.unit === p.unitSystem);
    });
    document.getElementById("field-height-imp").classList.toggle("hidden", !isImp);
    document.getElementById("field-height-met").classList.toggle("hidden", isImp);
    document.getElementById("calc-weight-label").textContent = isImp ? "Weight (lbs)" : "Weight (kg)";

    document.getElementById("calc-sex").value = p.sex;
    document.getElementById("calc-age").value = p.age;
    document.getElementById("calc-height-ft").value = p.heightFt;
    document.getElementById("calc-height-in").value = p.heightIn;
    document.getElementById("calc-height-cm").value = r0(p.heightCm);
    document.getElementById("calc-weight").value = fmt1(isImp ? p.weightKg * KG_TO_LB : p.weightKg);
    document.getElementById("calc-activity").value = String(p.activity);
    document.getElementById("calc-goal").value = String(p.goalDelta);
    document.getElementById("calc-split").value = p.split;

    // Populate manual targets form
    const t = state.targets;
    document.getElementById("target-cal").value = r0(t.cal);
    document.getElementById("target-pro").value = r0(t.pro);
    document.getElementById("target-carb").value = r0(t.carb);
    document.getElementById("target-fat").value = r0(t.fat);
    document.getElementById("target-fiber").value = r0(t.fiber);
    document.getElementById("target-sodium").value = r0(t.sodium);
    document.getElementById("target-sugar").value = r0(t.sugar);

    document.getElementById("last-backup-text").textContent = lastBackupText();

    updateTdeePreview();
    updateManualCalCheck();
  }

  function calculateTdeeFromForm() {
    const isImp = state.profile.unitSystem === "imperial";
    const sex = document.getElementById("calc-sex").value;
    const age = Math.max(parseFloat(document.getElementById("calc-age").value) || 28, 15);
    let heightCm;
    if (isImp) {
      const ft = parseFloat(document.getElementById("calc-height-ft").value) || 5;
      const inc = parseFloat(document.getElementById("calc-height-in").value) || 0;
      heightCm = (ft * 12 + inc) * 2.54;
    } else {
      heightCm = parseFloat(document.getElementById("calc-height-cm").value) || 175;
    }
    const rawW = parseFloat(document.getElementById("calc-weight").value) || 170;
    const weightKg = isImp ? rawW / KG_TO_LB : rawW;
    const weightLbs = weightKg * KG_TO_LB;
    const activity = parseFloat(document.getElementById("calc-activity").value) || 1.55;
    const goalDelta = parseFloat(document.getElementById("calc-goal").value) || 0;
    const split = document.getElementById("calc-split").value;

    // Mifflin-St Jeor Equation
    const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === "male" ? 5 : -161);
    const tdee = bmr * activity;
    const cal = Math.max(1200, Math.round((tdee + goalDelta) / 10) * 10);

    let pro, carb, fat;
    if (split === "high-protein-bw") {
      pro = Math.round(weightLbs * 0.9);
      fat = Math.round((cal * 0.27) / 9);
      carb = Math.max(20, Math.round((cal - pro * 4 - fat * 9) / 4));
    } else {
      const ratios = {
        balanced: [0.30, 0.40, 0.30],
        "high-protein": [0.35, 0.35, 0.30],
        athletic: [0.30, 0.45, 0.25],
        "low-carb": [0.35, 0.20, 0.45]
      }[split] || [0.30, 0.40, 0.30];
      pro = Math.round((cal * ratios[0]) / 4);
      carb = Math.round((cal * ratios[1]) / 4);
      fat = Math.round((cal * ratios[2]) / 9);
    }

    const fiber = Math.round((cal / 1000) * 14);
    const sugar = Math.round((cal * 0.08) / 4);

    return {
      bmr: r0(bmr),
      tdee: r0(tdee),
      cal,
      pro,
      carb,
      fat,
      fiber,
      sodium: 2300,
      sugar,
      profileSnapshot: {
        sex,
        age,
        heightFt: Math.floor(heightCm / 2.54 / 12),
        heightIn: r1((heightCm / 2.54) % 12),
        heightCm,
        weightKg,
        activity,
        goalDelta,
        split
      }
    };
  }

  function updateTdeePreview() {
    const res = calculateTdeeFromForm();
    document.getElementById("prev-bmr").textContent = `${fmtInt(res.bmr)} kcal`;
    document.getElementById("prev-tdee").textContent = `${fmtInt(res.tdee)} kcal`;
    document.getElementById("prev-cal").textContent = `${fmtInt(res.cal)} kcal`;
    document.getElementById("prev-macros").textContent =
      `Suggested: ${res.pro}g Protein · ${res.carb}g Carbs · ${res.fat}g Fat · ${res.fiber}g Fiber`;
  }

  function updateManualCalCheck() {
    const cal = parseFloat(document.getElementById("target-cal").value) || 0;
    const p = parseFloat(document.getElementById("target-pro").value) || 0;
    const c = parseFloat(document.getElementById("target-carb").value) || 0;
    const f = parseFloat(document.getElementById("target-fat").value) || 0;
    const macroKcal = Math.round(p * 4 + c * 4 + f * 9);
    const diff = macroKcal - cal;
    const el = document.getElementById("manual-cal-check");
    el.textContent = `Macro sum: ${fmtInt(macroKcal)} kcal (${diff === 0 ? "exact match" : (diff > 0 ? `+${diff}` : diff) + " vs calorie target"})`;
  }

  // ==================== DATA MANAGEMENT ====================
  const DAY_MS = 24 * 60 * 60 * 1000;

  function dataHash() {
    const text = JSON.stringify([state.diary, state.weights, state.customFoods, state.recipes, state.targets]);
    let h = 5381;
    for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
    return `${text.length}-${h}`;
  }

  function lastBackupText() {
    if (!state.lastBackupAt) return "Last backup: never";
    const when = new Date(state.lastBackupAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
    return `Last backup: ${when}${dataHash() === state.lastBackupHash ? " (up to date)" : " (changes since then)"}`;
  }

  // First reminder after 3 logged days, then weekly, and only if something changed
  function renderBackupBanner() {
    const now = Date.now();
    const daysLogged = Object.values(state.diary).filter(list => list && list.length).length;
    const age = state.lastBackupAt ? Math.floor((now - state.lastBackupAt) / DAY_MS) : null;
    const due = age == null ? daysLogged >= 3 : age >= 7;
    const show = due && now >= (state.backupSnoozeUntil || 0) && dataHash() !== state.lastBackupHash;
    document.getElementById("backup-banner").classList.toggle("hidden", !show);
    if (show) {
      document.getElementById("backup-banner-text").textContent = age == null
        ? `You have ${daysLogged} days logged, ${localStorage.getItem("fit_base_v1") ? "linked to your fitness login" : "and they exist only in this browser"}.`
        : `Your last backup was ${age} days ago, and your data has changed since.`;
    }
  }

  function exportJsonBackup() {
    state.lastBackupAt = Date.now();
    state.lastBackupHash = dataHash();
    state.backupSnoozeUntil = 0;
    saveState();
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    downloadBlob(blob, `macroscale-backup-${toDateKey(new Date())}.json`);
    showToast("Backup file downloaded");
    renderBackupBanner();
    document.getElementById("last-backup-text").textContent = lastBackupText();
  }

  function importJsonBackup(file) {
    const reader = new FileReader();
    reader.onload = () => {
      let restored;
      try {
        const parsed = JSON.parse(String(reader.result));
        const isObject = v => Boolean(v) && typeof v === "object" && !Array.isArray(v);
        if (!isObject(parsed) || !isObject(parsed.targets) || (parsed.diary && !isObject(parsed.diary))) {
          throw new Error("Invalid backup file");
        }
        restored = { ...normalizeState(parsed), coachTargetsAt: Date.now() }; // keep the restored targets
      } catch (err) {
        showToast("Could not import file — invalid MacroScale JSON.");
        return;
      }
      adoptNewerSave();
      const summary = s => {
        const days = Object.values(s.diary).filter(list => list && list.length);
        const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
        return [count(days.length, "logged day"), count(days.flat().length, "food entry").replace("entrys", "entries"), count(Object.keys(s.weights).length, "weigh-in"),
          count(s.customFoods.length, "custom food"), count(s.recipes.length, "recipe")].join(", ");
      };
      const made = restored.lastBackupAt ? ` from ${new Date(restored.lastBackupAt).toLocaleDateString()}` : "";
      if (!confirm(`Replace everything in MacroScale with this backup?\n\nHere now: ${summary(state)}.\nBackup${made}: ${summary(restored)}.`)) return;
      adoptNewerSave(); // another tab may have saved while the question was open
      const before = state;
      state = restored;
      if (!saveState()) {
        state = before;
        return;
      }
      syncFromCoach();
      renderActiveTab();
      showToast("Backup restored", () => { state = before; });
    };
    reader.readAsText(file);
  }

  function exportDiaryCsv() {
    const rows = [["Date", "Meal", "Food", "Amount", "Unit", "Grams", "Calories", "Protein_g", "Carbs_g", "Fat_g", "Fiber_g", "Sodium_mg", "Sugar_g"]];
    const dates = Object.keys(state.diary).sort();
    dates.forEach(date => {
      (state.diary[date] || []).forEach(e => {
        rows.push([
          date, e.meal, e.name, fmtAmount(e.amount), e.unitLabel, fmt1(e.grams),
          r0(e.cal), fmt1(e.pro), fmt1(e.carb), fmt1(e.fat), fmt1(e.fiber), r0(e.sodium), fmt1(e.sugar)
        ]);
      });
    });
    const csv = rows.map(r => r.map(cell => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), `macroscale-diary-${toDateKey(new Date())}.csv`);
    showToast("Exported Diary CSV");
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function loadSampleDay() {
    const samples = [
      { meal: "breakfast", foodId: "usda-rolled-oats-dry", grams: 60 },
      { meal: "breakfast", foodId: "usda-whey-protein", grams: 32 },
      { meal: "breakfast", foodId: "usda-blueberries", grams: 95 },
      { meal: "breakfast", foodId: "usda-peanut-butter", grams: 16 },
      { meal: "lunch", foodId: "usda-chicken-breast-cooked", grams: 175 },
      { meal: "lunch", foodId: "usda-white-rice-cooked", grams: 210 },
      { meal: "lunch", foodId: "usda-broccoli-cooked", grams: 130 },
      { meal: "lunch", foodId: "usda-olive-oil", grams: 10 },
      { meal: "dinner", foodId: "usda-salmon-cooked", grams: 165 },
      { meal: "dinner", foodId: "usda-sweet-potato-baked", grams: 220 },
      { meal: "dinner", foodId: "usda-asparagus", grams: 120 },
      { meal: "snacks", foodId: "usda-greek-yogurt-0", grams: 185 },
      { meal: "snacks", foodId: "usda-honey", grams: 12 }
    ];

    if (!state.diary[currentDate]) state.diary[currentDate] = [];
    samples.forEach(s => {
      const food = findCatalogItemById(s.foodId);
      if (!food) return;
      const n = computeNutrition(food, s.grams);
      state.diary[currentDate].push({
        id: uid("ent"),
        meal: s.meal,
        foodId: food.id,
        name: food.name,
        isRecipe: false,
        isQuick: false,
        amount: s.grams,
        unitLabel: "g",
        grams: s.grams,
        ...n
      });
    });
    state.welcomeDismissed = true;
    saveState();
    renderDiary();
    showToast("Loaded sample weighed day!");
  }

  // ==================== MODAL HELPERS ====================
  function openModal(id) {
    document.getElementById(id).classList.remove("hidden");
  }

  function closeModal(id) {
    document.getElementById(id).classList.add("hidden");
    if (id === "modal-scan" || id === "modal-custom-food") {
      endCamera();
      scanJob++;
      scanFrom = "foods";
      scanMeal = null;
    }
  }

  function closeAllModals() {
    document.querySelectorAll(".modal-backdrop").forEach(m => closeModal(m.id));
  }

  // ==================== EVENT LISTENERS ====================
  function bindEvents() {
    // Nav tabs
    document.querySelectorAll(".nav-tab").forEach(btn => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // Theme toggle
    document.getElementById("btn-theme-toggle").addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      saveState();
      applyTheme();
    });

    // Global Add button
    document.getElementById("btn-global-add").addEventListener("click", () => openLogFoodModal());

    // Another tab saved something
    window.addEventListener("storage", e => {
      if (e.key === STORAGE_KEY) refreshFromOtherTab();
      if (e.key === "coach_v1") syncFromCoach();
    });
    // A phone can put a tab to sleep so it misses that message. Check again just before
    // anything here can save. Drawing waits until the tap has been handled.
    ["click", "change", "submit", "keydown"].forEach(type => {
      document.addEventListener(type, () => { if (adoptNewerSave()) setTimeout(renderActiveTab); }, true);
    });

    // Moving to the new day after the page sat open
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) return;
      refreshFromOtherTab();
      checkForNewDay();
    });
    window.addEventListener("focus", () => { refreshFromOtherTab(); checkForNewDay(); });
    window.addEventListener("pageshow", () => { checkForNewDay(); syncFromCoach(); });
    document.addEventListener("pointerdown", noteActivity, true);
    document.addEventListener("keydown", noteActivity, true);

    // Keyboard shortcuts
    document.addEventListener("keydown", e => {
      const tag = document.activeElement && document.activeElement.tagName;
      const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (e.key === "Escape") {
        closeAllModals();
        return;
      }
      if ((e.key === "/" && !inInput) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        openLogFoodModal();
      }
    });

    // Modal close buttons & backdrop click
    document.querySelectorAll("[data-close]").forEach(btn => {
      btn.addEventListener("click", () => closeModal(btn.dataset.close));
    });
    document.querySelectorAll(".modal-backdrop").forEach(backdrop => {
      backdrop.addEventListener("click", e => {
        if (e.target === backdrop) closeModal(backdrop.id);
      });
    });

    // Diary Date Navigation
    document.getElementById("btn-prev-day").addEventListener("click", () => {
      currentDate = shiftDateKey(currentDate, -1);
      renderDiary();
    });
    document.getElementById("btn-next-day").addEventListener("click", () => {
      currentDate = shiftDateKey(currentDate, 1);
      renderDiary();
    });
    document.getElementById("btn-today").addEventListener("click", () => {
      currentDate = toDateKey(new Date());
      renderDiary();
    });
    document.getElementById("date-input").addEventListener("change", e => {
      if (e.target.value) {
        currentDate = e.target.value;
        renderDiary();
      }
    });

    // Daily Weight Input
    document.getElementById("daily-weight-input").addEventListener("change", e => {
      const raw = parseFloat(e.target.value);
      if (!raw || raw <= 0) {
        delete state.weights[currentDate];
      } else {
        const isImp = state.profile.unitSystem === "imperial";
        state.weights[currentDate] = isImp ? raw / KG_TO_LB : raw;
        showToast("Body weight saved");
      }
      saveState();
    });

    // Copy Yesterday
    document.getElementById("btn-copy-prev").addEventListener("click", () => {
      const prevKey = shiftDateKey(currentDate, -1);
      const prevEntries = getDayEntries(prevKey);
      if (!prevEntries.length) {
        showToast("No entries found on the previous day.");
        return;
      }
      // Guard against a double tap: is every one of those items already here?
      const sig = x => [x.meal, x.name, x.grams, x.cal].join("|");
      const here = new Set(getDayEntries(currentDate).map(sig));
      if (prevEntries.every(x => here.has(sig(x))) &&
          !confirm("The previous day's items are already in this day. Copy them again?")) return;
      const dateKey = currentDate;
      if (!state.diary[currentDate]) state.diary[currentDate] = [];
      const copies = prevEntries.map(item => ({ ...item, id: uid("ent") }));
      state.diary[currentDate].push(...copies);
      saveState();
      renderDiary();
      const ids = new Set(copies.map(x => x.id));
      showToast(`Copied ${copies.length} ${copies.length === 1 ? "item" : "items"} from previous day`, () => {
        state.diary[dateKey] = getDayEntries(dateKey).filter(x => !ids.has(x.id));
      });
    });

    // Quick Add
    document.getElementById("btn-quick-add").addEventListener("click", () => openQuickAddModal());
    document.getElementById("quick-add-form").addEventListener("submit", submitQuickAdd);

    // Welcome Banner
    document.getElementById("btn-load-sample").addEventListener("click", loadSampleDay);
    document.getElementById("btn-dismiss-welcome").addEventListener("click", () => {
      state.welcomeDismissed = true;
      saveState();
      renderDiary();
    });

    // Meal container delegated clicks
    document.getElementById("meals-container").addEventListener("click", e => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === "add-to-meal") {
        openLogFoodModal(btn.dataset.meal);
      } else if (action === "edit-entry") {
        openEditEntryModal(btn.dataset.id);
      } else if (action === "dup-entry") {
        const list = state.diary[currentDate] || [];
        const orig = list.find(x => x.id === btn.dataset.id);
        if (orig) {
          list.push({ ...orig, id: uid("ent") });
          saveState();
          renderDiary();
          showToast(`Duplicated ${orig.name}`);
        }
      } else if (action === "del-entry") {
        const list = state.diary[currentDate] || [];
        const idx = list.findIndex(x => x.id === btn.dataset.id);
        if (idx >= 0) {
          const dateKey = currentDate;
          const [removed] = list.splice(idx, 1);
          saveState();
          renderDiary();
          showToast(`Removed ${removed.name}`, () => {
            if (!state.diary[dateKey]) state.diary[dateKey] = [];
            state.diary[dateKey].splice(idx, 0, removed);
          });
        }
      }
    });

    // Log Food Modal controls
    const logSearchInput = document.getElementById("log-search-input");
    logSearchInput.addEventListener("input", renderLogSearchResults);
    logSearchInput.addEventListener("keydown", e => {
      if (e.key === "Enter") {
        e.preventDefault();
        const firstBtn = document.querySelector("#log-search-results [data-select-food]");
        if (firstBtn) {
          const item = findCatalogItemById(firstBtn.dataset.selectFood);
          if (item) {
            selectFoodForWeighing(item);
            const amt = document.getElementById("log-amount");
            amt.focus();
            amt.select();
          }
        }
      }
    });
    document.getElementById("log-filter-pills").addEventListener("click", e => {
      const pill = e.target.closest(".pill");
      if (!pill) return;
      logModalState.filter = pill.dataset.filter;
      document.querySelectorAll("#log-filter-pills .pill").forEach(p => p.classList.toggle("active", p === pill));
      renderLogSearchResults();
    });
    document.getElementById("log-search-results").addEventListener("click", e => {
      const row = e.target.closest("[data-select-food]");
      if (!row) return;
      const item = findCatalogItemById(row.dataset.selectFood);
      if (item) {
        selectFoodForWeighing(item);
        const amt = document.getElementById("log-amount");
        amt.focus();
        amt.select();
      }
    });
    document.getElementById("btn-change-food").addEventListener("click", () => {
      logModalState.selectedItem = null;
      document.querySelector(".log-modal-body").classList.remove("has-selection");
      document.getElementById("log-empty-selection").classList.remove("hidden");
      document.getElementById("log-entry-form").classList.add("hidden");
      renderLogSearchResults();
      logSearchInput.focus();
      logSearchInput.select();
    });
    document.getElementById("btn-sel-star").addEventListener("click", () => {
      if (!logModalState.selectedItem) return;
      toggleFavorite(logModalState.selectedItem.id);
      const isStar = state.favorites.includes(logModalState.selectedItem.id);
      const starBtn = document.getElementById("btn-sel-star");
      starBtn.textContent = isStar ? "★" : "☆";
      starBtn.classList.toggle("starred", isStar);
      renderLogSearchResults();
    });
    document.getElementById("log-amount").addEventListener("input", updateLiveNutritionPreview);
    document.getElementById("log-unit").addEventListener("change", () => {
      // When switching to a named serving (like 1 large egg), default amount to 1; when switching to g, default to 100
      const unitVal = document.getElementById("log-unit").value;
      const amtInput = document.getElementById("log-amount");
      if (unitVal.startsWith("srv_")) amtInput.value = "1";
      else if (unitVal === "oz") amtInput.value = "4";
      else if (unitVal === "lb") amtInput.value = "0.5";
      else if (parseFloat(amtInput.value) <= 10) amtInput.value = "100";
      updateLiveNutritionPreview();
    });
    document.getElementById("scale-chips").addEventListener("click", e => {
      const chip = e.target.closest(".chip");
      if (!chip) return;
      const unitSelect = document.getElementById("log-unit");
      const amtInput = document.getElementById("log-amount");
      if (chip.dataset.setG) {
        unitSelect.value = "g";
        amtInput.value = chip.dataset.setG;
      } else if (chip.dataset.addG) {
        if (unitSelect.value !== "g") {
          const { grams } = getCurrentWeighGrams();
          unitSelect.value = "g";
          amtInput.value = numStr(grams + parseFloat(chip.dataset.addG));
        } else {
          const cur = parseFloat(amtInput.value) || 0;
          amtInput.value = numStr(cur + parseFloat(chip.dataset.addG));
        }
      }
      updateLiveNutritionPreview();
      amtInput.focus();
    });
    document.getElementById("log-entry-form").addEventListener("submit", submitLogEntry);

    // Foods Library controls
    document.getElementById("foods-search").addEventListener("input", renderFoodsTable);
    document.getElementById("foods-category-filter").addEventListener("change", renderFoodsTable);
    document.getElementById("foods-source-filter").addEventListener("change", renderFoodsTable);
    document.getElementById("btn-new-custom-food").addEventListener("click", () => openCustomFoodModal());
    document.getElementById("foods-table-body").addEventListener("click", e => {
      const star = e.target.closest("[data-food-star]");
      if (star) {
        toggleFavorite(star.dataset.foodStar);
        renderFoodsTable();
        return;
      }
      const logBtn = e.target.closest("[data-food-log]");
      if (logBtn) {
        openLogFoodModal(undefined, logBtn.dataset.foodLog);
        return;
      }
      const editBtn = e.target.closest("[data-food-edit]");
      if (editBtn) {
        openCustomFoodModal(editBtn.dataset.foodEdit);
        return;
      }
      const delBtn = e.target.closest("[data-food-del]");
      if (delBtn) {
        const id = delBtn.dataset.foodDel;
        const food = state.customFoods.find(f => f.id === id);
        if (food && confirm(`Delete custom food "${food.name}"?`)) {
          state.customFoods = state.customFoods.filter(f => f.id !== id);
          saveState();
          renderFoodsTable();
          showToast("Custom food deleted");
        }
      }
    });

    // Custom Food form live preview & submit
    ["cf-serving-grams", "cf-cal", "cf-pro", "cf-carb", "cf-fat", "cf-fiber"].forEach(id => {
      document.getElementById(id).addEventListener("input", updateCustomFoodPreview);
    });
    document.getElementById("custom-food-form").addEventListener("submit", submitCustomFood);

    // Scanning
    document.getElementById("btn-foods-scan").addEventListener("click", () => openScanModal("foods"));
    document.getElementById("btn-cf-scan").addEventListener("click", () => openScanModal("form", scanMeal));
    document.getElementById("btn-log-scan").addEventListener("click", () => openScanModal("log", logModalState.meal));
    document.getElementById("cf-label-photo").addEventListener("change", e => handleLabelPhoto(e.target));
    document.getElementById("scan-label-photo").addEventListener("change", e => handleLabelPhoto(e.target));
    document.getElementById("scan-barcode-photo").addEventListener("change", e => handleBarcodePhoto(e.target));
    document.getElementById("scan-code-form").addEventListener("submit", e => {
      e.preventDefault();
      const code = MacroScan.normalizeBarcode(document.getElementById("scan-code").value);
      if (code) handleBarcode(code);
      else setScanStatus("That number doesn't check out. Type all the digits under the barcode.", true);
    });
    document.getElementById("custom-food-form").addEventListener("input", e => e.target.classList.remove("check-me"));

    // Recipes View & Builder controls
    document.getElementById("btn-new-recipe").addEventListener("click", () => openRecipeModal());
    document.getElementById("recipes-grid").addEventListener("click", e => {
      const logBtn = e.target.closest("[data-rec-log]");
      if (logBtn) {
        openLogFoodModal(undefined, logBtn.dataset.recLog);
        return;
      }
      const editBtn = e.target.closest("[data-rec-edit]");
      if (editBtn) {
        openRecipeModal(editBtn.dataset.recEdit);
        return;
      }
      const delBtn = e.target.closest("[data-rec-del]");
      if (delBtn) {
        const id = delBtn.dataset.recDel;
        const rec = state.recipes.find(r => r.id === id);
        if (rec && confirm(`Delete recipe "${rec.name}"?`)) {
          state.recipes = state.recipes.filter(r => r.id !== id);
          saveState();
          renderRecipes();
          showToast("Recipe deleted");
        }
      }
    });

    const recSearch = document.getElementById("rec-ing-search");
    const recSugg = document.getElementById("rec-ing-suggestions");
    recSearch.addEventListener("input", () => {
      pendingRecipeIngredientFood = null;
      const q = recSearch.value.trim();
      if (!q) {
        recSugg.classList.add("hidden");
        return;
      }
      const matches = rankByName(getAllBaseFoods().filter(f => matchesQuery(f.name, q)), q).slice(0, 12);
      if (!matches.length) {
        recSugg.innerHTML = `<div class="rec-sugg-item muted">No foods found</div>`;
      } else {
        recSugg.innerHTML = matches.map(f =>
          `<div class="rec-sugg-item" data-pick-ing="${esc(f.id)}">
             <span>${esc(f.name)}</span>
             <span class="muted text-xs">${r0(f.cal)} kcal / 100g</span>
           </div>`
        ).join("");
      }
      recSugg.classList.remove("hidden");
    });
    recSugg.addEventListener("click", e => {
      const item = e.target.closest("[data-pick-ing]");
      if (!item) return;
      const food = getAllBaseFoods().find(f => f.id === item.dataset.pickIng);
      if (food) {
        pendingRecipeIngredientFood = food;
        recSearch.value = food.name;
        recSugg.classList.add("hidden");
        const gInput = document.getElementById("rec-ing-grams");
        gInput.focus();
        gInput.select();
      }
    });
    document.getElementById("btn-rec-add-ing").addEventListener("click", addIngredientToDraft);
    document.getElementById("rec-ing-grams").addEventListener("keydown", e => {
      if (e.key === "Enter") {
        e.preventDefault();
        addIngredientToDraft();
      }
    });
    document.getElementById("rec-servings").addEventListener("input", renderRecipeDraft);
    document.getElementById("rec-cooked-weight").addEventListener("input", renderRecipeDraft);
    document.getElementById("rec-ingredients-list").addEventListener("input", e => {
      const inp = e.target.closest("[data-rec-ing-idx]");
      if (!inp) return;
      const idx = parseInt(inp.dataset.recIngIdx, 10);
      const grams = Math.max(parseFloat(inp.value) || 0, 0);
      const ing = recipeDraftIngredients[idx];
      if (!ing) return;
      const food = getAllBaseFoods().find(f => f.id === ing.foodId);
      if (food) {
        recipeDraftIngredients[idx] = { ...ing, grams, ...computeNutrition(food, grams) };
      } else if (ing.grams > 0) {
        const scale = grams / ing.grams;
        recipeDraftIngredients[idx] = {
          ...ing, grams,
          cal: ing.cal * scale, pro: ing.pro * scale, carb: ing.carb * scale,
          fat: ing.fat * scale, fiber: ing.fiber * scale, sodium: ing.sodium * scale, sugar: ing.sugar * scale
        };
      }
      const updated = recipeDraftIngredients[idx];
      const subEl = inp.closest(".rec-ing-row")?.querySelector(".muted.text-xs");
      if (subEl && updated) {
        subEl.textContent = `${r0(updated.cal)} kcal · ${fmt1(updated.pro)}p / ${fmt1(updated.carb)}c / ${fmt1(updated.fat)}f`;
      }
      // Update totals bar without wiping input focus
      const rawW = recipeDraftIngredients.reduce((s, i) => s + (Number(i.grams) || 0), 0);
      const cookedW = parseFloat(document.getElementById("rec-cooked-weight").value) || 0;
      const effW = cookedW > 0 ? cookedW : Math.max(rawW, 1);
      const srvs = Math.max(parseFloat(document.getElementById("rec-servings").value) || 1, 0.01);
      const sum = sumEntries(recipeDraftIngredients);
      const per100 = 100 / effW;
      document.getElementById("rec-totals-bar").innerHTML = `
        <div><strong>Total:</strong> ${r0(sum.cal)} kcal (${fmtInt(rawW)}g raw${cookedW > 0 ? ` → ${fmtInt(cookedW)}g cooked` : ""})</div>
        <div><strong>Per Serving:</strong> ${r0(sum.cal / srvs)} kcal · ${fmt1(sum.pro / srvs)}p / ${fmt1(sum.carb / srvs)}c / ${fmt1(sum.fat / srvs)}f</div>
        <div><strong>Per 100g:</strong> ${r0(sum.cal * per100)} kcal · ${fmt1(sum.pro * per100)}p</div>`;
    });
    document.getElementById("rec-ingredients-list").addEventListener("click", e => {
      const rm = e.target.closest("[data-rec-ing-rm]");
      if (!rm) return;
      recipeDraftIngredients.splice(parseInt(rm.dataset.recIngRm, 10), 1);
      renderRecipeDraft();
    });
    document.getElementById("recipe-form").addEventListener("submit", submitRecipe);

    // Trends range buttons
    document.getElementById("trends-range-control").addEventListener("click", e => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      trendsRange = parseInt(btn.dataset.days, 10);
      document.querySelectorAll("#trends-range-control .seg-btn").forEach(b => b.classList.toggle("active", b === btn));
      renderTrends();
    });

    document.getElementById("btn-copy-week").addEventListener("click", copyWeek);

    // Charts are drawn to fit, so redraw them when the width changes
    let chartWidth = window.innerWidth;
    window.addEventListener("resize", () => {
      if (window.innerWidth === chartWidth) return;
      chartWidth = window.innerWidth;
      if (activeTab === "trends") renderTrends();
    });

    // Targets & Calculator controls
    document.getElementById("body-unit-control").addEventListener("click", e => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      const newUnit = btn.dataset.unit;
      if (newUnit === state.profile.unitSystem) return;
      // Save current height/weight into profile before toggling display
      const snap = calculateTdeeFromForm().profileSnapshot;
      state.profile = { ...state.profile, ...snap, unitSystem: newUnit };
      saveState();
      renderTargetsView();
    });

    ["calc-sex", "calc-age", "calc-height-ft", "calc-height-in", "calc-height-cm", "calc-weight", "calc-activity", "calc-goal", "calc-split"].forEach(id => {
      document.getElementById(id).addEventListener("input", updateTdeePreview);
      document.getElementById(id).addEventListener("change", updateTdeePreview);
    });

    document.getElementById("tdee-form").addEventListener("submit", e => {
      e.preventDefault();
      const res = calculateTdeeFromForm();
      state.profile = { ...state.profile, ...res.profileSnapshot };
      state.targets = {
        cal: res.cal,
        pro: res.pro,
        carb: res.carb,
        fat: res.fat,
        fiber: res.fiber,
        sodium: res.sodium,
        sugar: res.sugar
      };
      saveState();
      renderTargetsView();
      showToast(`Applied targets: ${fmtInt(res.cal)} kcal (${res.pro}P / ${res.carb}C / ${res.fat}F)`);
    });

    ["target-cal", "target-pro", "target-carb", "target-fat"].forEach(id => {
      document.getElementById(id).addEventListener("input", updateManualCalCheck);
    });

    document.getElementById("manual-targets-form").addEventListener("submit", e => {
      e.preventDefault();
      state.targets = {
        cal: parseFloat(document.getElementById("target-cal").value) || 2000,
        pro: parseFloat(document.getElementById("target-pro").value) || 150,
        carb: parseFloat(document.getElementById("target-carb").value) || 200,
        fat: parseFloat(document.getElementById("target-fat").value) || 65,
        fiber: parseFloat(document.getElementById("target-fiber").value) || 30,
        sodium: parseFloat(document.getElementById("target-sodium").value) || 2300,
        sugar: parseFloat(document.getElementById("target-sugar").value) || 50
      };
      saveState();
      showToast("Daily targets saved");
    });

    // Meal ideas and shopping list
    document.querySelectorAll("[data-go]").forEach(btn => btn.addEventListener("click", () => switchTab(btn.dataset.go)));
    document.getElementById("meals-slot").addEventListener("click", e => {
      const btn = e.target.closest("[data-slot]");
      if (btn) { ideaSlot = btn.dataset.slot; renderMeals(); }
    });
    document.getElementById("meals-store").addEventListener("click", e => {
      const btn = e.target.closest("[data-store]");
      if (btn) { ideaStore = btn.dataset.store; renderMeals(); }
    });
    document.getElementById("meals-grid").addEventListener("click", e => {
      const log = e.target.closest("[data-meal-log]"), plan = e.target.closest("[data-meal-plan]");
      if (log) logMealIdea(log.dataset.mealLog);
      if (plan) {
        changePlan(plan.dataset.mealPlan, 1);
        renderMeals();
        document.querySelector(`[data-meal-plan="${plan.dataset.mealPlan}"]`)?.focus({ preventScroll: true });
        showToast("Added to your shopping list");
      }
    });
    document.getElementById("shopping-meals").addEventListener("click", e => {
      const less = e.target.closest("[data-plan-less]"), more = e.target.closest("[data-plan-more]");
      if (!less && !more) return;
      changePlan(less ? less.dataset.planLess : more.dataset.planMore, less ? -1 : 1);
      renderShopping();
    });
    document.getElementById("shopping-stores").addEventListener("change", e => {
      const key = e.target.dataset.shoppingKey;
      if (!key) return;
      state.shoppingDone = state.shoppingDone.filter(k => k !== key);
      if (e.target.checked) state.shoppingDone.push(key);
      saveState();
      renderShoppingCount();
    });
    document.getElementById("btn-shopping-copy").addEventListener("click", async () => {
      const text = shoppingText();
      if (!text) return showToast("Everything is ticked off");
      try { await navigator.clipboard.writeText(text); showToast("Shopping list copied"); }
      catch { showToast("Couldn't copy the list in this browser"); }
    });
    document.getElementById("btn-shopping-clear").addEventListener("click", () => {
      const before = { mealPlan: state.mealPlan, shoppingDone: state.shoppingDone };
      state.mealPlan = {};
      state.shoppingDone = [];
      saveState();
      renderShopping();
      showToast("Shopping list cleared", () => Object.assign(state, before));
    });

    // Data backup actions
    document.getElementById("btn-backup-now").addEventListener("click", exportJsonBackup);
    document.getElementById("btn-backup-later").addEventListener("click", () => {
      state.backupSnoozeUntil = Date.now() + 3 * DAY_MS;
      saveState();
      renderBackupBanner();
    });
    document.getElementById("btn-export-json").addEventListener("click", exportJsonBackup);
    document.getElementById("input-import-json").addEventListener("change", e => {
      const file = e.target.files && e.target.files[0];
      if (file) importJsonBackup(file);
      e.target.value = "";
    });
    document.getElementById("btn-export-csv").addEventListener("click", exportDiaryCsv);
    document.getElementById("btn-reset-data").addEventListener("click", () => {
      if (confirm("Reset all diary logs, custom foods, recipes, and targets? This cannot be undone.")) {
        state = createDefaultState();
        state.coachTargetsAt = Date.now();
        saveState();
        applyTheme();
        renderTargetsView();
        renderDiary();
        showToast("All data reset");
      }
    });
  }

  // ==================== INIT ====================
  function init() {
    applyTheme();
    bindEvents();
    window.addEventListener("hashchange", () => {
      const h = window.location.hash.replace(/^#/, "");
      if (VALID_TABS.includes(h) && h !== activeTab) switchTab(h, false);
    });
    const initialTab = window.location.hash.replace(/^#/, "");
    switchTab(VALID_TABS.includes(initialTab) ? initialTab : "diary", false);
    if (initialTab === "log") {
      history.replaceState(null, "", "#diary");
      openLogFoodModal();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
