(() => {
  'use strict';

  const STORAGE_KEY = 'zach_movies_edits_v1';
  const THEME_KEY = 'zach_movies_theme_v1';
  const GH_TOKEN_KEY = 'zach_movies_gh_token_v1';
  const VALID_TABS = new Set(['library', 'missing', 'genres', 'series', 'crowd', 'matrix', 'tiers', 'top100', 'stats']);

  const state = {
    raw: null,
    movies: [],
    byId: new Map(),
    series: [],
    top100: [],
    edits: loadEdits(),
    tab: 'library',
    selectedMatrixId: null,
    selectedSeriesId: 'star-wars',
    genreSel: [],        // [] = overview, ['Comedy'] = one genre, ['Comedy', 'Crime'] = a pair
    genreView: 'genres', // overview mode: 'genres' or 'pairs'
    selectedCrowdId: null,
    lib: { q: '', tier: 'all', genre: 'all', decade: 'all', sort: 'rank', mode: 'ledger', limit: 100 },
    miss: { q: '', bucket: 'all', sort: 'year-desc', limit: 60 },
    gen: { q: '', cardSort: 'count', filmQ: '', filmStatus: 'rated', filmSort: 'rank', mode: 'ledger', limit: 60 },
    ser: { q: '', sort: 'count', showR: true, showQ: true, showImdb: false, showLb: true },
    crowd: { target: 'lb', genre: 'all' },
    mat: { q: '', genre: 'all', decade: 'all' },
    tiers: { filter: 'all' },
    t100: { q: '', status: 'all', list: 'all' },
  };

  // --- Utilities ---
  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  const round1 = n => Math.round((Number(n) + Number.EPSILON) * 10) / 10;
  const excelTier = avg => Math.floor(avg + 0.5000001);
  const clampScore = v => {
    const n = parseFloat(v);
    if (Number.isNaN(n)) return null;
    return round1(Math.min(10, Math.max(1, n)));
  };
  const fmtExact2 = n => (n == null ? '—' : Number(n).toFixed(2));
  const fmt1 = n => (n == null ? '—' : Number(n).toFixed(1));
  const fmtDelta = d => (d == null ? '—' : `${d > 0 ? '+' : ''}${d.toFixed(2)}`);
  const fmtDelta1 = d => (d == null ? '—' : `${d > 0 ? '+' : ''}${d.toFixed(1)}`);
  const starsText = r => {
    if (r == null) return '';
    const full = Math.floor(r);
    const half = r - full >= 0.5 ? '½' : '';
    return '★'.repeat(full) + half;
  };
  const normKey = s => String(s || '')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
  const slugify = (title, year) => {
    const b = normKey(title).replace(/\s+/g, '-');
    return year ? `${b}-${year}` : b;
  };
  const shortTitle = (s, max = 18) => {
    const cleaned = String(s || '')
      .replace(/^Star Wars:\s*(Episode [IVX]+\s*[-–]\s*)?/i, '')
      .replace(/^Harry Potter and the\s+/i, '')
      .replace(/^The Lord of the Rings:\s*/i, '')
      .replace(/^The Hobbit:\s*/i, '')
      .replace(/^The Hunger Games:\s*/i, '')
      .replace(/^Pirates of the Caribbean:\s*/i, '')
      .replace(/^Indiana Jones and the\s+/i, '')
      .replace(/^National Lampoon's\s+/i, '')
      .replace(/^Diary of a Wimpy Kid:\s*/i, '')
      .replace(/^Austin Powers:\s*/i, '')
      .replace(/^Austin Powers in\s+/i, '');
    return cleaned.length > max ? cleaned.slice(0, max - 1) + '…' : cleaned;
  };

  function pearson(xs, ys) {
    const n = xs.length;
    if (n < 3) return null;
    const mx = xs.reduce((a, b) => a + b, 0) / n;
    const my = ys.reduce((a, b) => a + b, 0) / n;
    let num = 0, dx = 0, dy = 0;
    for (let i = 0; i < n; i++) {
      const vx = xs[i] - mx, vy = ys[i] - my;
      num += vx * vy; dx += vx * vx; dy += vy * vy;
    }
    return dx && dy ? num / Math.sqrt(dx * dy) : null;
  }

  function posterUrl(path, hiRes = false) {
    if (!path || !state.raw) return null;
    const base = state.raw.meta.posterBase || 'https://a.ltrbxd.com/resized/';
    const full = path.startsWith('http') ? path : base + path;
    if (hiRes && full.includes('-0-70-0-105-crop.jpg')) {
      return full.replace('-0-70-0-105-crop.jpg', '-0-230-0-345-crop.jpg');
    }
    return full;
  }

  function posterHtml(m, { hiRes = false, showFav = false, scoreTag = null } = {}) {
    const src = posterUrl(m.poster, hiRes);
    const fallbackSrc = hiRes ? posterUrl(m.poster, false) : null;
    const initials = esc((m.title || '?').slice(0, 24));
    const fav = showFav && m.lbFav ? '<span class="fav-star" title="Letterboxd Favorite">★</span>' : '';
    const tag = scoreTag !== null
      ? `<span class="grid-score-tag${m.tier === 10 ? ' tier-10' : ''}">${esc(scoreTag)}</span>`
      : '';
    if (!src) {
      return `<div class="poster-wrap"><div class="poster-fallback">${initials}</div>${fav}${tag}</div>`;
    }
    const onErr = fallbackSrc && fallbackSrc !== src
      ? `if(!this.dataset.fb){this.dataset.fb='1';this.src='${esc(fallbackSrc)}';}else{this.replaceWith(Object.assign(document.createElement('div'),{className:'poster-fallback',textContent:${JSON.stringify(m.title || '?')}}));}`
      : `this.replaceWith(Object.assign(document.createElement('div'),{className:'poster-fallback',textContent:${JSON.stringify(m.title || '?')}}));`;
    return `<div class="poster-wrap"><img src="${esc(src)}" alt="${esc(m.title)} poster" loading="lazy" decoding="async" onerror="${esc(onErr)}">${fav}${tag}</div>`;
  }

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.hidden = true; }, 2800);
  }

  // --- Persistence ---
  function loadEdits() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return {
        overrides: parsed.overrides || {},
        added: Array.isArray(parsed.added) ? parsed.added : [],
      };
    } catch {
      return { overrides: {}, added: [] };
    }
  }

  function saveEdits() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.edits));
    } catch (e) {
      console.warn('Could not save edits to localStorage', e);
    }
    updateEditIndicator();
  }

  function editCount() {
    return Object.keys(state.edits.overrides).length + state.edits.added.length;
  }

  function updateEditIndicator() {
    const n = editCount();
    const dot = $('#editDot');
    if (dot) dot.hidden = n === 0;
  }

  // --- Theme ---
  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') {
      document.documentElement.dataset.theme = saved;
    }
    $('#btnTheme').addEventListener('click', () => {
      const prefersDark = matchMedia('(prefers-color-scheme: dark)').matches;
      const cur = document.documentElement.dataset.theme || (prefersDark ? 'dark' : 'light');
      const next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      localStorage.setItem(THEME_KEY, next);
      toast(next === 'dark' ? 'Dark screening room mode' : 'Light paper mode');
    });
  }

  // --- Recompute dataset with local edits ---
  function rebuildData() {
    const merged = state.raw.movies.map(m => ({
      ...m,
      genres: [...(m.genres || [])],
      directors: [...(m.directors || [])],
      series: [...(m.series || [])],
      edited: false,
    }));
    const byId = new Map(merged.map(m => [m.id, m]));

    for (const a of state.edits.added) {
      if (!byId.has(a.id)) {
        const copy = {
          ...a,
          genres: [...(a.genres || [])],
          directors: [...(a.directors || [])],
          series: [...(a.series || [])],
          edited: true,
        };
        merged.push(copy);
        byId.set(copy.id, copy);
      }
    }

    for (const [id, ov] of Object.entries(state.edits.overrides)) {
      const m = byId.get(id);
      if (!m) continue;
      if (ov.rewatch != null && ov.quality != null) {
        m.rewatch = round1(ov.rewatch);
        m.quality = round1(ov.quality);
        m.avg = round2((m.rewatch + m.quality) / 2);
        m.tier = excelTier(m.avg);
        m.status = 'rated';
        m.edited = true;
      } else if (ov.cleared) {
        m.rewatch = null;
        m.quality = null;
        m.avg = null;
        m.tier = null;
        m.status = m.inWorkbook ? 'unrated-wb' : 'lb-only';
        m.edited = true;
      }
      if (ov.lbRating !== undefined) m.lbRating = ov.lbRating;
      if (ov.onLetterboxd !== undefined) m.onLetterboxd = ov.onLetterboxd;
    }

    const rated = merged.filter(m => m.avg != null).sort((a, b) =>
      b.avg - a.avg || (b.quality - a.quality) || (b.rewatch - a.rewatch) || a.title.localeCompare(b.title)
    );
    let prev = null, rank = 0;
    rated.forEach((m, i) => {
      if (m.avg !== prev) { rank = i + 1; prev = m.avg; }
      m.rank = rank;
    });
    merged.forEach(m => {
      if (m.avg == null) m.rank = null;
      m.deltaImdb = (m.avg != null && m.imdb != null) ? round2(m.avg - m.imdb) : null;
      m.deltaLb = (m.avg != null && m.lbComm10 != null) ? round2(m.avg - m.lbComm10) : null;
      m.deltaAxis = (m.rewatch != null && m.quality != null) ? round1(m.rewatch - m.quality) : null;
    });

    merged.sort((a, b) => {
      const ar = a.rank ?? 999999, br = b.rank ?? 999999;
      if (ar !== br) return ar - br;
      return (b.year || 0) - (a.year || 0) || a.title.localeCompare(b.title);
    });

    state.movies = merged;
    state.byId = byId;
    state.series = (state.raw.series || []).map(s => ({
      ...s,
      movieIds: s.movieIds.filter(id => byId.has(id)),
    })).filter(s => s.movieIds.length >= 2);

    const keyMap = new Map();
    for (const m of merged) keyMap.set(`${normKey(m.title)}|${m.year || ''}`, m.id);
    state.top100 = (state.raw.top100 || []).map(t => {
      let mid = t.movieId;
      if (!mid || !byId.has(mid)) mid = keyMap.get(`${normKey(t.title)}|${t.year || ''}`) || null;
      return { ...t, movieId: mid };
    });

    renderHeaderMetrics();
    updateEditIndicator();
  }

  function renderHeaderMetrics() {
    const rated = state.movies.filter(m => m.avg != null);
    const missing = state.movies.filter(m => m.avg == null && m.onLetterboxd);
    const missingLbOnly = missing.filter(m => !m.inWorkbook).length;
    const missingWbUnrated = missing.filter(m => m.inWorkbook).length;
    const t100Seen = state.top100.filter(t => t.movieId).length;
    const t100Rated = state.top100.filter(t => t.movieId && state.byId.get(t.movieId)?.avg != null).length;

    const totalMins = state.movies.filter(m => m.inWorkbook || m.avg != null).reduce((s, m) => s + (m.runtime || 0), 0);
    const days = (totalMins / 1440).toFixed(1);
    const avgR = rated.length ? (rated.reduce((s, m) => s + m.rewatch, 0) / rated.length).toFixed(2) : '—';
    const avgQ = rated.length ? (rated.reduce((s, m) => s + m.quality, 0) / rated.length).toFixed(2) : '—';
    const avgAll = rated.length ? (rated.reduce((s, m) => s + m.avg, 0) / rated.length).toFixed(2) : '—';

    $('#pillLibrary').textContent = rated.length;
    $('#pillMissing').textContent = missing.length;
    $('#pillGenres').textContent = getGenres().length;
    $('#pillSeries').textContent = state.series.length;
    $('#pillTop100').textContent = `${t100Seen}/${state.top100.length}`;

    $('#statsStrip').innerHTML = `
      <div class="stat-chip">
        <span class="k">Rated Films</span>
        <span class="v">${rated.length}</span>
        <span class="sub">Avg ${avgAll} &middot; ${state.movies.filter(m => m.tier === 10).length} Tier-10s</span>
      </div>
      <div class="stat-chip accent-warn">
        <span class="k">Needs a Rating</span>
        <span class="v">${missing.length}</span>
        <span class="sub">${missingLbOnly} not in sheet &middot; ${missingWbUnrated} unrated</span>
      </div>
      <div class="stat-chip">
        <span class="k">Rewatch vs Quality</span>
        <span class="v"><span style="color:var(--rewatch)">${avgR}</span> / <span style="color:var(--quality)">${avgQ}</span></span>
        <span class="sub">Mean across rated library</span>
      </div>
      <div class="stat-chip">
        <span class="k">Top 100 Classics</span>
        <span class="v">${t100Seen} / ${state.top100.length}</span>
        <span class="sub">${t100Rated} rated &middot; ${Math.round(t100Seen / state.top100.length * 100)}% seen</span>
      </div>
      <div class="stat-chip">
        <span class="k">Logged Runtime</span>
        <span class="v">${days}d</span>
        <span class="sub">${Math.round(totalMins / 60).toLocaleString()} hours tracked</span>
      </div>
    `;

    $('#footerMeta').textContent = `Workbook (${state.raw.meta.counts.rated} rated) + Letterboxd @${state.raw.meta.letterboxdUser} (${state.raw.meta.counts.letterboxdWatched} watched, synced ${state.raw.meta.letterboxdFetchedAt}).`;
  }

  // --- Routing ---
  function parseHash() {
    const raw = (location.hash || '#library').replace(/^#/, '');
    if (raw.startsWith('film/')) {
      return { tab: state.tab, filmId: decodeURIComponent(raw.slice(5)), subId: null };
    }
    const [tabPart, subPart] = raw.split('/');
    return {
      tab: VALID_TABS.has(tabPart) ? tabPart : 'library',
      filmId: null,
      subId: subPart ? decodeURIComponent(subPart) : null,
    };
  }

  function handleRoute() {
    const { tab, filmId, subId } = parseHash();
    state.tab = tab;
    if (tab === 'series' && subId && state.series.some(s => s.id === subId)) {
      state.selectedSeriesId = subId;
    }
    if (tab === 'genres' && !filmId) {
      const names = getGenres().map(([g]) => g);
      const sel = [...new Set((subId || '').split('+')
        .map(part => names.find(g => slugify(g) === part || g.toLowerCase() === part.toLowerCase()))
        .filter(Boolean))].slice(0, 2);
      if (sel.join('+') !== state.genreSel.join('+')) {
        state.gen.filmQ = '';
        state.gen.filmStatus = 'rated';
        state.gen.limit = 60;
        // Start a newly opened genre at its top, not wherever the last page was scrolled
        requestAnimationFrame(() => {
          if ($('#app').getBoundingClientRect().top < 0) $('#app').scrollIntoView();
        });
      }
      state.genreSel = sel;
      if (!sel.length) state.genreView = subId === 'pairs' ? 'pairs' : 'genres';
    }
    document.querySelectorAll('#tabsBar .tab').forEach(el => {
      const on = el.dataset.tab === tab;
      el.classList.toggle('active', on);
      if (on) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current');
    });
    document.body.dataset.tab = tab;
    centerActiveTab();
    renderCurrentTab();
    if (tabTapped) { tabTapped = false; scrollToViewTop(); }
    if (filmId && state.byId.has(filmId)) {
      openFilmModal(filmId, false);
    } else if (!$('#filmModal').hidden && !filmId) {
      closeFilmModal(false);
    }
  }

  // On phones the tab bar scrolls sideways: keep the current tab in sight
  function centerActiveTab() {
    const bar = $('#tabsBar'), el = bar.querySelector('.tab.active');
    if (!el) return;
    const b = bar.getBoundingClientRect(), r = el.getBoundingClientRect();
    bar.scrollLeft += r.left + r.width / 2 - (b.left + b.width / 2);
  }

  // A tapped tab opens at its top, not wherever the last one was scrolled
  let tabTapped = false;
  function scrollToViewTop() {
    const app = $('#app');
    if (app.getBoundingClientRect().top < 0) app.scrollIntoView({ behavior: 'instant', block: 'start' });
  }

  function renderCurrentTab() {
    switch (state.tab) {
      case 'library': renderLibrary(); break;
      case 'missing': renderMissing(); break;
      case 'genres': renderGenres(); break;
      case 'series': renderSeries(); break;
      case 'crowd': renderCrowd(); break;
      case 'matrix': renderMatrix(); break;
      case 'tiers': renderTiers(); break;
      case 'top100': renderTop100(); break;
      case 'stats': renderStats(); break;
    }
  }

  function getGenres() {
    const counts = new Map();
    for (const m of state.movies) {
      for (const g of m.genres || []) counts.set(g, (counts.get(g) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }
  function getDecades() {
    const s = new Set();
    for (const m of state.movies) {
      if (m.year) s.add(Math.floor(m.year / 10) * 10);
    }
    return [...s].sort((a, b) => b - a);
  }

  // =========================================================================
  // VIEW 1: RANKED LIBRARY
  // =========================================================================
  function renderLibrary() {
    const genres = getGenres();
    const decades = getDecades();
    const { q, tier, genre, decade, sort, mode } = state.lib;

    $('#app').innerHTML = `
      <div class="toolbar">
        <input id="libSearch" class="search-input" type="search" placeholder="Search title, director, genre…" value="${esc(q)}" autocomplete="off">
        <select id="libGenre" class="select-input" aria-label="Filter by genre">
          <option value="all">All Genres</option>
          ${genres.map(([g, c]) => `<option value="${esc(g)}"${genre === g ? ' selected' : ''}>${esc(g)} (${c})</option>`).join('')}
        </select>
        <select id="libDecade" class="select-input" aria-label="Filter by decade">
          <option value="all">All Decades</option>
          ${decades.map(d => `<option value="${d}"${String(decade) === String(d) ? ' selected' : ''}>${d}s</option>`).join('')}
        </select>
        <select id="libSort" class="select-input" aria-label="Sort movies">
          <option value="rank"${sort === 'rank' ? ' selected' : ''}>Sort: My Rank (Average)</option>
          <option value="rewatch"${sort === 'rewatch' ? ' selected' : ''}>Sort: Rewatchability</option>
          <option value="quality"${sort === 'quality' ? ' selected' : ''}>Sort: Movie Quality</option>
          <option value="comfort"${sort === 'comfort' ? ' selected' : ''}>Sort: Rewatch &gt; Quality</option>
          <option value="prestige"${sort === 'prestige' ? ' selected' : ''}>Sort: Quality &gt; Rewatch</option>
          <option value="lb-pos"${sort === 'lb-pos' ? ' selected' : ''}>Sort: Higher than Letterboxd</option>
          <option value="lb-neg"${sort === 'lb-neg' ? ' selected' : ''}>Sort: Lower than Letterboxd</option>
          <option value="imdb-pos"${sort === 'imdb-pos' ? ' selected' : ''}>Sort: Higher than IMDb</option>
          <option value="imdb-neg"${sort === 'imdb-neg' ? ' selected' : ''}>Sort: Lower than IMDb</option>
          <option value="lbcomm"${sort === 'lbcomm' ? ' selected' : ''}>Sort: Letterboxd Community</option>
          <option value="imdb"${sort === 'imdb' ? ' selected' : ''}>Sort: IMDb Rating</option>
          <option value="year-desc"${sort === 'year-desc' ? ' selected' : ''}>Sort: Newest First</option>
          <option value="year-asc"${sort === 'year-asc' ? ' selected' : ''}>Sort: Oldest First</option>
          <option value="runtime"${sort === 'runtime' ? ' selected' : ''}>Sort: Longest Runtime</option>
        </select>
        <div class="seg-group" role="group" aria-label="Display mode">
          <button type="button" class="seg-btn${mode === 'ledger' ? ' active' : ''}" data-mode="ledger">Ledger</button>
          <button type="button" class="seg-btn${mode === 'grid' ? ' active' : ''}" data-mode="grid">Posters</button>
        </div>
      </div>

      <div class="filter-pills" id="tierPills">
        <button type="button" class="pill-btn${tier === 'all' ? ' active' : ''}" data-tier="all">All Rated</button>
        ${[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(t => `<button type="button" class="pill-btn${String(tier) === String(t) ? ' active' : ''}" data-tier="${t}">Tier ${t}</button>`).join('')}
      </div>

      <div class="results-meta" id="libMeta"></div>
      <div id="libResults"></div>
    `;

    $('#libSearch').addEventListener('input', e => { state.lib.q = e.target.value; state.lib.limit = 100; paintLibraryResults(); });
    $('#libGenre').addEventListener('change', e => { state.lib.genre = e.target.value; state.lib.limit = 100; paintLibraryResults(); });
    $('#libDecade').addEventListener('change', e => { state.lib.decade = e.target.value; state.lib.limit = 100; paintLibraryResults(); });
    $('#libSort').addEventListener('change', e => { state.lib.sort = e.target.value; paintLibraryResults(); });
    document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => {
      state.lib.mode = b.dataset.mode;
      document.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('active', x.dataset.mode === state.lib.mode));
      paintLibraryResults();
    }));
    document.querySelectorAll('#tierPills [data-tier]').forEach(b => b.addEventListener('click', () => {
      state.lib.tier = b.dataset.tier;
      state.lib.limit = 100;
      document.querySelectorAll('#tierPills [data-tier]').forEach(x => x.classList.toggle('active', x.dataset.tier === state.lib.tier));
      paintLibraryResults();
    }));

    paintLibraryResults();
  }

  function paintLibraryResults() {
    const { q, tier, genre, decade, sort, mode, limit } = state.lib;
    const term = q.trim().toLowerCase();

    let list = state.movies.filter(m => m.avg != null);
    if (tier !== 'all') list = list.filter(m => String(m.tier) === String(tier));
    if (genre !== 'all') list = list.filter(m => (m.genres || []).includes(genre));
    if (decade !== 'all') list = list.filter(m => m.year && Math.floor(m.year / 10) * 10 === Number(decade));
    if (term) {
      list = list.filter(m =>
        m.title.toLowerCase().includes(term) ||
        (m.directors || []).some(d => d.toLowerCase().includes(term)) ||
        (m.genres || []).some(g => g.toLowerCase().includes(term)) ||
        String(m.year || '').includes(term)
      );
    }

    const sorters = {
      rank: (a, b) => (a.rank - b.rank) || a.title.localeCompare(b.title),
      rewatch: (a, b) => (b.rewatch - a.rewatch) || (b.avg - a.avg),
      quality: (a, b) => (b.quality - a.quality) || (b.avg - a.avg),
      comfort: (a, b) => (b.deltaAxis - a.deltaAxis) || (b.rewatch - a.rewatch),
      prestige: (a, b) => (a.deltaAxis - b.deltaAxis) || (b.quality - a.quality),
      'lb-pos': (a, b) => ((b.deltaLb ?? -99) - (a.deltaLb ?? -99)),
      'lb-neg': (a, b) => ((a.deltaLb ?? 99) - (b.deltaLb ?? 99)),
      'imdb-pos': (a, b) => ((b.deltaImdb ?? -99) - (a.deltaImdb ?? -99)),
      'imdb-neg': (a, b) => ((a.deltaImdb ?? 99) - (b.deltaImdb ?? 99)),
      lbcomm: (a, b) => ((b.lbComm10 ?? -1) - (a.lbComm10 ?? -1)) || (b.avg - a.avg),
      imdb: (a, b) => ((b.imdb ?? -1) - (a.imdb ?? -1)) || (b.avg - a.avg),
      'year-desc': (a, b) => ((b.year || 0) - (a.year || 0)) || (b.avg - a.avg),
      'year-asc': (a, b) => ((a.year || 9999) - (b.year || 9999)) || (b.avg - a.avg),
      runtime: (a, b) => ((b.runtime || 0) - (a.runtime || 0)) || (b.avg - a.avg),
    };
    list.sort(sorters[sort] || sorters.rank);

    const meanAvg = list.length ? (list.reduce((s, m) => s + m.avg, 0) / list.length).toFixed(2) : '—';
    $('#libMeta').innerHTML = `
      <span>Showing <strong>${Math.min(limit, list.length)}</strong> of <strong>${list.length}</strong> rated films &middot; filter average <strong>${meanAvg}</strong></span>
      <span><span style="color:var(--rewatch);font-weight:700">R</span> Rewatchability &nbsp; <span style="color:var(--quality);font-weight:700">Q</span> Quality</span>
    `;

    const container = $('#libResults');
    if (!list.length) {
      container.innerHTML = `<div class="empty-box">No rated films match those filters.</div>`;
      return;
    }

    const slice = list.slice(0, limit);
    if (mode === 'grid') {
      container.innerHTML = `
        <div class="poster-grid">
          ${slice.map(m => `
            <button type="button" class="grid-card" data-open="${esc(m.id)}">
              ${posterHtml(m, { hiRes: true, showFav: true, scoreTag: fmtExact2(m.avg) })}
              <div class="grid-card-body">
                <span class="grid-card-title">${esc(m.title)}</span>
                <span class="grid-card-sub"><span>#${m.rank} &middot; ${m.year || '—'}</span><span>${m.lbComm != null ? `LB ${m.lbComm.toFixed(1)}` : ''}</span></span>
                <span class="grid-card-axes">
                  <span style="color:var(--rewatch)">R ${fmt1(m.rewatch)}</span>
                  <span style="color:var(--quality)">Q ${fmt1(m.quality)}</span>
                </span>
              </div>
            </button>
          `).join('')}
        </div>
        ${list.length > limit ? `<div class="load-more-wrap"><button type="button" class="btn" id="btnMoreLib">Show more (${list.length - limit} remaining)</button></div>` : ''}
      `;
    } else {
      const showLbFocus = sort === 'lb-pos' || sort === 'lb-neg' || sort === 'lbcomm';
      container.innerHTML = `
        <div class="ledger-list">
          ${slice.map(m => {
            const metaParts = [];
            if (m.directors?.length) metaParts.push(m.directors.join(', '));
            if (m.genres?.length) metaParts.push(m.genres.slice(0, 3).join(' · '));
            if (m.runtime) metaParts.push(`${m.runtime}m`);
            const refDelta = showLbFocus ? m.deltaLb : m.deltaImdb;
            const deltaClass = refDelta == null ? '' : refDelta >= 0.5 ? 'delta-pos' : refDelta <= -0.5 ? 'delta-neg' : '';
            const refLine = showLbFocus
              ? (m.lbComm10 != null ? `LB ${fmt1(m.lbComm10)}` : '—')
              : (m.imdb != null ? `IMDb ${fmt1(m.imdb)}` : '—');
            const secondLine = refDelta != null
              ? `<div class="${deltaClass}">${fmtDelta1(refDelta)}</div>`
              : (m.lbComm10 != null ? `<div style="color:var(--lb)">LB ${fmt1(m.lbComm10)}</div>` : '');
            return `
              <button type="button" class="ledger-row" data-open="${esc(m.id)}">
                <span class="rank-num${m.rank <= 10 ? ' top10' : ''}">#${m.rank}</span>
                ${posterHtml(m, { showFav: true })}
                <div class="film-info">
                  <div class="film-title-row">
                    <span class="film-title">${esc(m.title)}</span>
                    <span class="film-year">${m.year || ''}</span>
                    ${m.lbFav ? '<span class="badge-inline">Top 4</span>' : ''}
                    ${m.edited ? '<span class="badge-inline badge-edited">Edited</span>' : ''}
                  </div>
                  <div class="film-meta">${esc(metaParts.join(' · ') || 'Tap to view or edit rating')}</div>
                </div>
                <div class="scores-cluster">
                  <div class="axis-bars" aria-label="Rewatchability ${fmt1(m.rewatch)}, Quality ${fmt1(m.quality)}">
                    <div class="axis-line">
                      <span class="axis-tag-r">R</span>
                      <span class="bar-track"><span class="bar-fill-r" style="width:${m.rewatch * 10}%"></span></span>
                      <span class="axis-val">${fmt1(m.rewatch)}</span>
                    </div>
                    <div class="axis-line">
                      <span class="axis-tag-q">Q</span>
                      <span class="bar-track"><span class="bar-fill-q" style="width:${m.quality * 10}%"></span></span>
                      <span class="axis-val">${fmt1(m.quality)}</span>
                    </div>
                  </div>
                  <div class="avg-pill${m.tier === 10 ? ' tier-10' : ''}" title="Average (${fmtExact2(m.avg)})">${fmtExact2(m.avg)}</div>
                  <div class="imdb-col" title="${showLbFocus ? 'Letterboxd community ×2 & difference' : 'IMDb rating & difference'}">
                    <div>${refLine}</div>
                    ${secondLine}
                  </div>
                </div>
              </button>
            `;
          }).join('')}
        </div>
        ${list.length > limit ? `<div class="load-more-wrap"><button type="button" class="btn" id="btnMoreLib">Show more (${list.length - limit} remaining)</button></div>` : ''}
      `;
    }

    container.querySelectorAll('[data-open]').forEach(el => el.addEventListener('click', () => openFilmModal(el.dataset.open, true)));
    const more = $('#btnMoreLib');
    if (more) more.addEventListener('click', () => { state.lib.limit += 120; paintLibraryResults(); });
  }

  // =========================================================================
  // VIEW 2: MISSING RATINGS
  // =========================================================================
  function renderMissing() {
    const lbMissing = state.movies.filter(m => m.avg == null && m.onLetterboxd);
    const lbOnlyCount = lbMissing.filter(m => !m.inWorkbook).length;
    const wbUnratedCount = lbMissing.filter(m => m.inWorkbook).length;
    const wbNotOnLb = state.movies.filter(m => m.inWorkbook && !m.onLetterboxd);
    const { q, bucket, sort } = state.miss;

    $('#app').innerHTML = `
      <div class="callout-banner">
        <div>
          <h2>Missing from Your Rewatchability &amp; Quality Ratings</h2>
          <p>Matched against <strong>${state.raw.meta.counts.letterboxdWatched}</strong> watched films on <a href="${esc(state.raw.meta.letterboxdUrl)}" target="_blank" rel="noopener">letterboxd.com/${esc(state.raw.meta.letterboxdUser)} ↗</a>. Rate any film right here—sliders start near your Letterboxd star score (×2) as a cue, and saving moves it into your Ranked Library.</p>
        </div>
        <button type="button" class="btn" id="btnOpenCsvSync">Sync / Publish to GitHub</button>
      </div>

      <div class="toolbar">
        <input id="missSearch" class="search-input" type="search" placeholder="Filter missing movies…" value="${esc(q)}" autocomplete="off">
        <div class="seg-group" role="group" aria-label="Missing category">
          <button type="button" class="seg-btn${bucket === 'all' ? ' active' : ''}" data-bucket="all">All Missing (${lbMissing.length})</button>
          <button type="button" class="seg-btn${bucket === 'lb-only' ? ' active' : ''}" data-bucket="lb-only">Not in Sheet (${lbOnlyCount})</button>
          <button type="button" class="seg-btn${bucket === 'unrated-wb' ? ' active' : ''}" data-bucket="unrated-wb">Unrated in Sheet (${wbUnratedCount})</button>
          <button type="button" class="seg-btn${bucket === 'not-on-lb' ? ' active' : ''}" data-bucket="not-on-lb">Not on Letterboxd (${wbNotOnLb.length})</button>
        </div>
        <select id="missSort" class="select-input" aria-label="Sort missing films">
          <option value="year-desc"${sort === 'year-desc' ? ' selected' : ''}>Sort: Newest Release</option>
          <option value="lb-desc"${sort === 'lb-desc' ? ' selected' : ''}>Sort: Highest My LB ★</option>
          <option value="lb-asc"${sort === 'lb-asc' ? ' selected' : ''}>Sort: Lowest My LB ★</option>
          <option value="year-asc"${sort === 'year-asc' ? ' selected' : ''}>Sort: Oldest Release</option>
          <option value="title"${sort === 'title' ? ' selected' : ''}>Sort: Title A–Z</option>
        </select>
      </div>

      <div id="missResults"></div>
    `;

    $('#btnOpenCsvSync').addEventListener('click', openSyncModal);
    $('#missSearch').addEventListener('input', e => { state.miss.q = e.target.value; paintMissingResults(); });
    $('#missSort').addEventListener('change', e => { state.miss.sort = e.target.value; paintMissingResults(); });
    document.querySelectorAll('[data-bucket]').forEach(b => b.addEventListener('click', () => {
      state.miss.bucket = b.dataset.bucket;
      document.querySelectorAll('[data-bucket]').forEach(x => x.classList.toggle('active', x.dataset.bucket === state.miss.bucket));
      paintMissingResults();
    }));

    paintMissingResults();
  }

  function paintMissingResults() {
    const { q, bucket, sort, limit } = state.miss;
    const term = q.trim().toLowerCase();

    let list;
    if (bucket === 'not-on-lb') list = state.movies.filter(m => m.inWorkbook && !m.onLetterboxd);
    else if (bucket === 'lb-only') list = state.movies.filter(m => m.avg == null && m.onLetterboxd && !m.inWorkbook);
    else if (bucket === 'unrated-wb') list = state.movies.filter(m => m.avg == null && m.onLetterboxd && m.inWorkbook);
    else list = state.movies.filter(m => m.avg == null && m.onLetterboxd);

    if (term) {
      list = list.filter(m =>
        m.title.toLowerCase().includes(term) ||
        String(m.year || '').includes(term) ||
        (m.directors || []).some(d => d.toLowerCase().includes(term))
      );
    }

    const sorters = {
      'year-desc': (a, b) => ((b.year || 0) - (a.year || 0)) || ((b.lbRating || 0) - (a.lbRating || 0)) || a.title.localeCompare(b.title),
      'year-asc': (a, b) => ((a.year || 9999) - (b.year || 9999)) || a.title.localeCompare(b.title),
      'lb-desc': (a, b) => ((b.lbRating ?? -1) - (a.lbRating ?? -1)) || ((b.year || 0) - (a.year || 0)),
      'lb-asc': (a, b) => ((a.lbRating ?? 99) - (b.lbRating ?? 99)) || ((b.year || 0) - (a.year || 0)),
      title: (a, b) => a.title.localeCompare(b.title),
    };
    list.sort(sorters[sort] || sorters['year-desc']);

    const container = $('#missResults');
    if (!list.length) {
      container.innerHTML = `<div class="empty-box">${bucket === 'not-on-lb' ? 'Every rated movie is also logged on Letterboxd!' : 'All caught up — zero missing movies in this filter!'}</div>`;
      return;
    }

    if (bucket === 'not-on-lb') {
      container.innerHTML = `
        <div class="missing-grid">
          ${list.map(m => `
            <article class="missing-card">
              <div class="missing-top">
                ${posterHtml(m, { hiRes: true })}
                <div class="missing-info">
                  <h3>${esc(m.title)} <span class="film-year">${m.year || ''}</span></h3>
                  <div class="missing-meta">
                    <span class="source-tag tag-wb">Rated in Sheet Only</span>
                    <span>Avg <strong>${fmtExact2(m.avg)}</strong> (R ${fmt1(m.rewatch)} / Q ${fmt1(m.quality)})</span>
                  </div>
                  <div class="missing-meta" style="margin-top:8px">
                    <a class="btn btn-sm" href="https://letterboxd.com/search/${encodeURIComponent(m.title)}/" target="_blank" rel="noopener">Find on Letterboxd ↗</a>
                    <button type="button" class="btn btn-sm" data-open="${esc(m.id)}">Details</button>
                  </div>
                </div>
              </div>
            </article>
          `).join('')}
        </div>
      `;
      container.querySelectorAll('[data-open]').forEach(el => el.addEventListener('click', () => openFilmModal(el.dataset.open, true)));
      return;
    }

    const slice = list.slice(0, limit);
    container.innerHTML = `
      <div class="missing-grid">
        ${slice.map(m => {
          const seed = m.lbRating != null ? Math.min(10, Math.max(1, round1(m.lbRating * 2))) : 7.0;
          const lbLink = m.lbSlug ? `https://letterboxd.com/film/${encodeURIComponent(m.lbSlug)}/` : null;
          return `
            <article class="missing-card" data-card-id="${esc(m.id)}">
              <div class="missing-top">
                ${posterHtml(m, { hiRes: true })}
                <div class="missing-info">
                  <h3>${esc(m.title)} <span class="film-year">${m.year || ''}</span></h3>
                  <div class="missing-meta">
                    <span class="source-tag ${m.inWorkbook ? 'tag-wb' : 'tag-lb'}">${m.inWorkbook ? 'Unrated in Sheet' : 'Letterboxd Only'}</span>
                    ${m.lbRating != null ? `<span class="lb-stars" title="Your Letterboxd rating">${starsText(m.lbRating)}</span>` : ''}
                    ${m.watchedDate ? `<span>Watched ${esc(m.watchedDate)}</span>` : ''}
                  </div>
                  <div class="missing-meta" style="margin-top:4px">
                    ${m.directors?.length ? `<span>${esc(m.directors.join(', '))}</span>` : ''}
                    ${m.imdb != null ? `<span>IMDb ${fmt1(m.imdb)}</span>` : ''}
                    ${m.lbComm != null ? `<span style="color:var(--lb)">LB Avg ${m.lbComm.toFixed(2)}★</span>` : ''}
                    ${lbLink ? `<a href="${lbLink}" target="_blank" rel="noopener" style="color:var(--rewatch);font-weight:600;text-decoration:none">Letterboxd ↗</a>` : ''}
                  </div>
                </div>
              </div>
              <div class="quick-rate-box">
                <div class="qr-row">
                  <label class="qr-label r" for="qr-r-${esc(m.id)}">Rewatch</label>
                  <input class="qr-range r" type="range" min="1" max="10" step="0.1" value="${seed}" data-sync="r">
                  <input class="qr-num" id="qr-r-${esc(m.id)}" type="number" min="1" max="10" step="0.1" value="${seed}" data-val="r">
                </div>
                <div class="qr-row">
                  <label class="qr-label q" for="qr-q-${esc(m.id)}">Quality</label>
                  <input class="qr-range q" type="range" min="1" max="10" step="0.1" value="${seed}" data-sync="q">
                  <input class="qr-num" id="qr-q-${esc(m.id)}" type="number" min="1" max="10" step="0.1" value="${seed}" data-val="q">
                </div>
                <div class="qr-footer">
                  <span class="qr-preview" data-avg>Avg ${seed.toFixed(2)} · Tier ${excelTier(seed)}</span>
                  <button type="button" class="btn btn-primary btn-sm" data-save-card="${esc(m.id)}">Save Rating</button>
                </div>
              </div>
            </article>
          `;
        }).join('')}
      </div>
      ${list.length > limit ? `<div class="load-more-wrap"><button type="button" class="btn" id="btnMoreMiss">Show more (${list.length - limit} remaining)</button></div>` : ''}
    `;

    container.querySelectorAll('.missing-card').forEach(card => {
      const id = card.dataset.cardId;
      const rRange = card.querySelector('[data-sync="r"]');
      const qRange = card.querySelector('[data-sync="q"]');
      const rNum = card.querySelector('[data-val="r"]');
      const qNum = card.querySelector('[data-val="q"]');
      const preview = card.querySelector('[data-avg]');

      const updatePreview = () => {
        const rv = clampScore(rNum.value) ?? 5;
        const qv = clampScore(qNum.value) ?? 5;
        const avg = round2((rv + qv) / 2);
        preview.textContent = `Avg ${avg.toFixed(2)} · Tier ${excelTier(avg)}`;
      };
      rRange.addEventListener('input', () => { rNum.value = rRange.value; updatePreview(); });
      qRange.addEventListener('input', () => { qNum.value = qRange.value; updatePreview(); });
      rNum.addEventListener('input', () => { const v = clampScore(rNum.value); if (v != null) rRange.value = v; updatePreview(); });
      qNum.addEventListener('input', () => { const v = clampScore(qNum.value); if (v != null) qRange.value = v; updatePreview(); });

      card.querySelector('[data-save-card]').addEventListener('click', () => {
        const rv = clampScore(rNum.value);
        const qv = clampScore(qNum.value);
        if (rv == null || qv == null) { toast('Enter scores between 1.0 and 10.0'); return; }
        applyRating(id, rv, qv);
        renderMissing();
      });
    });

    const more = $('#btnMoreMiss');
    if (more) more.addEventListener('click', () => { state.miss.limit += 60; paintMissingResults(); });
  }

  // =========================================================================
  // VIEW 2.5: GENRES / CATEGORY BREAKDOWN
  // =========================================================================
  const GENRE_MIN = 10;  // fewer rated films than this is a small sample, so it is shown but not ranked
  const HIT_SCORE = 8.5; // an average this high counts as a hit (Tier 9 or 10)
  const PAIR_MIN = 5;    // pairs with fewer rated films are shown without a color

  // Link for a genre selection: #genres, #genres/pairs, #genres/comedy or #genres/comedy+crime
  function genreHash(sel = state.genreSel) {
    if (sel.length) return `#genres/${sel.map(g => encodeURIComponent(slugify(g))).join('+')}`;
    return state.genreView === 'pairs' ? '#genres/pairs' : '#genres';
  }

  function buildGenreSummaries() {
    const allRated = state.movies.filter(m => m.avg != null);
    const overallAvg = allRated.length ? allRated.reduce((s, m) => s + m.avg, 0) / allRated.length : 0;

    const overallHit = allRated.length ? allRated.filter(m => m.avg >= HIT_SCORE).length / allRated.length : 0;

    const map = new Map();
    for (const m of state.movies) {
      for (const g of m.genres || []) {
        if (!map.has(g)) map.set(g, { name: g, parts: [g], slug: slugify(g), films: [], rated: [], unrated: [] });
        const entry = map.get(g);
        entry.films.push(m);
        if (m.avg != null) entry.rated.push(m);
        else entry.unrated.push(m);
      }
    }

    const out = [...map.values()].map(g => summarizeGenre(g, overallAvg));
    return { list: out, overallAvg, overallHit };
  }

  function summarizeGenre(g, overallAvg) {
    g.rated.sort((a, b) => (a.rank - b.rank) || a.title.localeCompare(b.title));
    g.unrated.sort((a, b) => ((b.year || 0) - (a.year || 0)) || a.title.localeCompare(b.title));
    const n = g.rated.length;
    const avg = n ? g.rated.reduce((s, m) => s + m.avg, 0) / n : null;
    const avgR = n ? g.rated.reduce((s, m) => s + m.rewatch, 0) / n : null;
    const avgQ = n ? g.rated.reduce((s, m) => s + m.quality, 0) / n : null;
    const hits = g.rated.filter(m => m.avg >= HIT_SCORE).length;
    const withLb = g.rated.filter(m => m.deltaLb != null);
    const withIm = g.rated.filter(m => m.deltaImdb != null);
    const biasLb = withLb.length ? withLb.reduce((s, m) => s + m.deltaLb, 0) / withLb.length : null;
    const biasIm = withIm.length ? withIm.reduce((s, m) => s + m.deltaImdb, 0) / withIm.length : null;
    return {
      ...g,
      avg,
      avgR,
      avgQ,
      deltaOverall: avg != null ? round2(avg - overallAvg) : null,
      deltaAxis: avgR != null && avgQ != null ? round2(avgR - avgQ) : null,
      biasLb,
      biasIm,
      best: g.rated[0] || null,
      worst: g.rated[g.rated.length - 1] || null,
      top3: g.rated.slice(0, 3),
      hits,
      hitRate: n ? hits / n : null,
      small: n < GENRE_MIN,
    };
  }

  // Films that carry both genres, summarized like a single genre
  function buildPair(a, b, overallAvg) {
    const films = a.films.filter(m => (m.genres || []).includes(b.name));
    return summarizeGenre({
      name: `${a.name} + ${b.name}`,
      parts: [a.name, b.name],
      slug: `${a.slug}+${b.slug}`,
      films,
      rated: films.filter(m => m.avg != null),
      unrated: films.filter(m => m.avg == null),
    }, overallAvg);
  }

  const fmtPct = r => (r == null ? '—' : `${Math.round(r * 100)}%`);

  function renderGenres() {
    const data = buildGenreSummaries();
    const parts = state.genreSel.map(n => data.list.find(g => g.name === n)).filter(Boolean);
    if (parts.length) renderGenreDetail(parts, data);
    else renderGenreOverview(data);
  }

  function genreViewSwitch() {
    const pairs = state.genreView === 'pairs';
    return `
      <nav class="seg-group genre-switch" aria-label="Genre views">
        <a class="seg-btn${pairs ? '' : ' active'}" href="#genres"${pairs ? '' : ' aria-current="page"'}>Genres</a>
        <a class="seg-btn${pairs ? ' active' : ''}" href="#genres/pairs"${pairs ? ' aria-current="page"' : ''}>Genre pairs</a>
      </nav>`;
  }

  function renderGenreOverview(data) {
    const { list, overallAvg, overallHit } = data;
    if (state.genreView === 'pairs') { renderGenrePairs(data); return; }
    const opt = (v, label) => `<option value="${v}"${state.gen.cardSort === v ? ' selected' : ''}>Sort: ${label}</option>`;

    $('#app').innerHTML = `
      <div class="genre-head">
        <div>
          <h2>All ${list.length} Genres Compared</h2>
          <p>Overall average ${overallAvg.toFixed(2)} &middot; hit rate ${fmtPct(overallHit)}. A hit is a film you scored ${HIT_SCORE} or higher. Films count in every genre they carry.</p>
        </div>
        ${genreViewSwitch()}
      </div>
      <div class="toolbar">
        <input id="genCardSearch" class="search-input" type="search" placeholder="Filter genres…" value="${esc(state.gen.q)}" autocomplete="off">
        <select id="genCardSort" class="select-input" aria-label="Sort genres">
          ${opt('count', 'Most Rated Films')}
          ${opt('avg-desc', 'Highest Average')}
          ${opt('avg-asc', 'Lowest Average')}
          ${opt('hit', 'Highest Hit Rate')}
          ${opt('rewatch', 'Highest Rewatchability')}
          ${opt('quality', 'Highest Quality')}
          ${opt('comfort', 'Comfort Genres (R &gt; Q)')}
          ${opt('prestige', 'Prestige Genres (Q &gt; R)')}
          ${opt('name', 'Genre A–Z')}
        </select>
      </div>
      <div id="genreCardsWrap"></div>
    `;
    $('#genCardSearch').addEventListener('input', e => { state.gen.q = e.target.value; paintGenreCards(list); });
    $('#genCardSort').addEventListener('change', e => { state.gen.cardSort = e.target.value; paintGenreCards(list); });
    paintGenreCards(list);
  }

  function renderGenrePairs({ list, overallAvg }) {
    const axis = list.filter(g => !g.small).sort((a, b) => b.rated.length - a.rated.length);
    const pairs = new Map();
    axis.forEach((a, i) => axis.slice(i + 1).forEach(b => {
      const p = buildPair(a, b, overallAvg);
      pairs.set(`${a.name}|${b.name}`, p);
      pairs.set(`${b.name}|${a.name}`, p);
    }));
    const ranked = [...new Set(pairs.values())].filter(p => !p.small).sort((a, b) => b.avg - a.avg);

    const heat = avg => {
      const d = avg - overallAvg;
      const pct = Math.min(60, Math.round(Math.abs(d) * 45));
      return `background:color-mix(in srgb, var(${d >= 0 ? '--pos' : '--neg'}) ${pct}%, var(--bg-elev))`;
    };
    const cell = (a, b) => {
      if (a === b) return `<td class="gp-self" title="${esc(a.name)}: ${a.avg.toFixed(2)}">${a.avg.toFixed(1)}</td>`;
      const p = pairs.get(`${a.name}|${b.name}`);
      const n = p.rated.length;
      if (!n) return '<td class="gp-none"></td>';
      const label = `${p.name}: ${p.avg.toFixed(2)} average, ${n} rated film${n === 1 ? '' : 's'}`;
      const thin = n < PAIR_MIN;
      return `<td${thin ? ' class="gp-thin"' : ` style="${heat(p.avg)}"`}><a href="${genreHash([a.name, b.name])}" title="${esc(label)}" aria-label="${esc(label)}">${p.avg.toFixed(1)}<small>${n}</small></a></td>`;
    };
    const rows = items => items.map(p => `
      <a class="gp-row" href="${genreHash(p.parts)}">
        <span class="gp-row-name">${esc(p.name)}</span>
        <span class="gp-row-n">${p.rated.length} films &middot; ${fmtPct(p.hitRate)} hits</span>
        <strong>${p.avg.toFixed(2)}</strong>
      </a>`).join('');

    $('#app').innerHTML = `
      <div class="genre-head">
        <div>
          <h2>Genre Pairs</h2>
          <p>Your average for films that carry both genres. Tap any pair to see its films.</p>
        </div>
        ${genreViewSwitch()}
      </div>
      <div class="gp-lists">
        <section class="gp-panel"><h3>Best Pairs</h3>${rows(ranked.slice(0, 5))}</section>
        <section class="gp-panel"><h3>Worst Pairs</h3>${rows(ranked.slice(-5).reverse())}</section>
      </div>
      <p class="gp-note">Only pairs with ${GENRE_MIN}+ rated films are ranked above.</p>
      <section class="gp-panel">
        <h3>Every Pair</h3>
        <p class="gp-note">Big number is your average, small number is how many films. <span class="gp-key gp-key-pos">Green</span> is above your ${overallAvg.toFixed(2)} overall average and <span class="gp-key gp-key-neg">red</span> is below. Pairs under ${PAIR_MIN} films have no color, and genres under ${GENRE_MIN} films are left out.</p>
        <div class="gp-scroll" tabindex="0" role="region" aria-label="Genre pair grid, scrolls sideways">
          <table class="gp-table">
            <thead><tr><td></td>${axis.map(g => `<th scope="col"><span>${esc(g.name)}</span></th>`).join('')}</tr></thead>
            <tbody>${axis.map(a => `<tr><th scope="row"><a href="${genreHash([a.name])}">${esc(a.name)}</a></th>${axis.map(b => cell(a, b)).join('')}</tr>`).join('')}</tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderGenreDetail(parts, { list, overallAvg, overallHit }) {
    const [a, b] = parts;
    const active = b ? buildPair(a, b, overallAvg) : a;
    const byCount = [...list].sort((x, y) => y.rated.length - x.rated.length);
    const partners = byCount
      .filter(g => g !== a)
      .map(g => ({ g, n: a.rated.filter(m => m.genres.includes(g.name)).length }))
      .filter(x => x.n || x.g === b)
      .sort((x, y) => y.n - x.n);

    $('#app').innerHTML = `
      <div class="genre-nav">
        <a class="btn btn-ghost" href="${state.genreView === 'pairs' ? '#genres/pairs' : '#genres'}" id="genreBack">← ${state.genreView === 'pairs' ? 'Genre pairs' : 'All genres'}</a>
        <select id="genrePick" class="select-input" aria-label="Genre">
          ${byCount.map(g => `<option value="${esc(g.name)}"${g === a ? ' selected' : ''}>${esc(g.name)} (${g.rated.length})</option>`).join('')}
        </select>
        <select id="genreWith" class="select-input" aria-label="Combine with a second genre">
          <option value="">+ Combine with…</option>
          ${partners.map(({ g, n }) => `<option value="${esc(g.name)}"${g === b ? ' selected' : ''}>+ ${esc(g.name)} (${n})</option>`).join('')}
        </select>
      </div>
      <div id="genreSpotlightWrap"></div>
    `;
    $('#genrePick').addEventListener('change', e => { location.hash = genreHash([e.target.value]); });
    $('#genreWith').addEventListener('change', e => { location.hash = genreHash(e.target.value ? [a.name, e.target.value] : [a.name]); });
    paintGenreSpotlight(active, overallHit);
  }

  function paintGenreSpotlight(g, overallHit) {
    const tierDist = Array(11).fill(0);
    g.rated.forEach(m => { tierDist[m.tier] = (tierDist[m.tier] || 0) + 1; });
    const maxTier = Math.max(1, ...tierDist);

    const deltaCls = g.deltaOverall == null ? '' : g.deltaOverall >= 0.25 ? 'delta-pos' : g.deltaOverall <= -0.25 ? 'delta-neg' : '';
    const { filmQ, filmStatus, filmSort, mode } = state.gen;

    $('#genreSpotlightWrap').innerHTML = `
      <section class="genre-spotlight">
        <div class="series-hero-head">
          <div>
            <div style="font:700 12px/1 var(--font-mono);color:var(--mute);margin-bottom:4px">${g.parts.length > 1 ? 'GENRE PAIR' : 'GENRE'} &middot; ${g.rated.length} RATED${g.unrated.length ? ` · ${g.unrated.length} UNRATED` : ''}</div>
            <h2>${esc(g.name)}${g.small ? ' <span class="badge-inline">Small sample</span>' : ''}</h2>
          </div>
          <div class="seg-group" role="group" aria-label="Genre movie view mode">
            <button type="button" class="seg-btn${mode === 'ledger' ? ' active' : ''}" data-gmode="ledger">Ledger</button>
            <button type="button" class="seg-btn${mode === 'grid' ? ' active' : ''}" data-gmode="grid">Posters</button>
          </div>
        </div>

        <div class="series-kpi-row">
          <div class="stat-chip">
            <span class="k">Average</span>
            <span class="v">${g.avg != null ? g.avg.toFixed(2) : '—'}</span>
            <span class="sub"><span class="${deltaCls}">${g.deltaOverall != null ? fmtDelta(g.deltaOverall) : '—'}</span> vs your overall mean</span>
          </div>
          <div class="stat-chip">
            <span class="k">Rewatch vs Quality</span>
            <span class="v"><span style="color:var(--rewatch)">${g.avgR != null ? g.avgR.toFixed(2) : '—'}</span> / <span style="color:var(--quality)">${g.avgQ != null ? g.avgQ.toFixed(2) : '—'}</span></span>
            <span class="sub">${g.deltaAxis != null ? (g.deltaAxis > 0.2 ? 'Comfort-leaning (+' + g.deltaAxis.toFixed(2) + ' R)' : g.deltaAxis < -0.2 ? 'Quality-leaning (+' + Math.abs(g.deltaAxis).toFixed(2) + ' Q)' : 'Balanced R & Q') : '—'}</span>
          </div>
          <div class="stat-chip">
            <span class="k">Hit Rate (${HIT_SCORE}+)</span>
            <span class="v">${fmtPct(g.hitRate)}</span>
            <span class="sub">${g.hits} of ${g.rated.length} films &middot; ${fmtPct(overallHit)} overall</span>
          </div>
          <div class="stat-chip">
            <span class="k">vs. Letterboxd / IMDb</span>
            <span class="v">${g.biasLb != null ? fmtDelta1(g.biasLb) : '—'} / ${g.biasIm != null ? fmtDelta1(g.biasIm) : '—'}</span>
            <span class="sub">Mean gap in ${esc(g.name)}</span>
          </div>
          <div class="stat-chip" style="cursor:pointer" id="gBestChip">
            <span class="k">#1 in ${esc(g.name)}</span>
            <span class="v" style="color:var(--pos)">${g.best ? fmtExact2(g.best.avg) : '—'}</span>
            <span class="sub">${g.best ? `${esc(shortTitle(g.best.title, 22))} (${g.best.year || ''})` : '—'}</span>
          </div>
          <div class="stat-chip" style="cursor:pointer" id="gWorstChip">
            <span class="k">Lowest in ${esc(g.name)}</span>
            <span class="v" style="color:var(--neg)">${g.worst ? fmtExact2(g.worst.avg) : '—'}</span>
            <span class="sub">${g.worst ? `${esc(shortTitle(g.worst.title, 22))} (${g.worst.year || ''})` : '—'}</span>
          </div>
        </div>

        <div class="genre-hist" role="img" aria-label="Films per tier in ${esc(g.name)}: ${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(t => `tier ${t}, ${tierDist[t] || 0}`).join('; ')}">
          ${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(t => {
            const cnt = tierDist[t] || 0;
            const hPct = (cnt / maxTier) * 100;
            return `<div class="gh-col" title="Tier ${t}: ${cnt} film${cnt === 1 ? '' : 's'}"><span class="gh-cnt">${cnt || ''}</span><div class="gh-plot"><div class="gh-bar${cnt === 0 ? ' zero' : ''}" style="height:${hPct.toFixed(1)}%"></div></div><span class="gh-lbl">${t}</span></div>`;
          }).join('')}
        </div>

        <div class="toolbar">
          <input id="genFilmSearch" class="search-input" type="search" placeholder="Search within ${esc(g.name)}…" value="${esc(filmQ)}" autocomplete="off">
          <div class="seg-group">
            <button type="button" class="seg-btn${filmStatus === 'rated' ? ' active' : ''}" data-gstat="rated">Rated (${g.rated.length})</button>
            <button type="button" class="seg-btn${filmStatus === 'unrated' ? ' active' : ''}" data-gstat="unrated">Unrated (${g.unrated.length})</button>
            <button type="button" class="seg-btn${filmStatus === 'all' ? ' active' : ''}" data-gstat="all">All (${g.films.length})</button>
          </div>
          <select id="genFilmSort" class="select-input" aria-label="Sort films in category">
            <option value="rank"${filmSort === 'rank' ? ' selected' : ''}>Sort: Best in ${esc(g.name)}</option>
            <option value="rewatch"${filmSort === 'rewatch' ? ' selected' : ''}>Sort: Rewatchability</option>
            <option value="quality"${filmSort === 'quality' ? ' selected' : ''}>Sort: Movie Quality</option>
            <option value="lb-pos"${filmSort === 'lb-pos' ? ' selected' : ''}>Sort: Higher than Letterboxd</option>
            <option value="imdb-pos"${filmSort === 'imdb-pos' ? ' selected' : ''}>Sort: Higher than IMDb</option>
            <option value="year-desc"${filmSort === 'year-desc' ? ' selected' : ''}>Sort: Newest First</option>
            <option value="year-asc"${filmSort === 'year-asc' ? ' selected' : ''}>Sort: Oldest First</option>
          </select>
        </div>

        <div id="genreFilmsList"></div>
      </section>
    `;

    if (g.best) $('#gBestChip').addEventListener('click', () => openFilmModal(g.best.id, true));
    if (g.worst) $('#gWorstChip').addEventListener('click', () => openFilmModal(g.worst.id, true));
    $('#genFilmSearch').addEventListener('input', e => { state.gen.filmQ = e.target.value; state.gen.limit = 60; paintGenreFilms(g); });
    $('#genFilmSort').addEventListener('change', e => { state.gen.filmSort = e.target.value; paintGenreFilms(g); });
    document.querySelectorAll('[data-gstat]').forEach(b => b.addEventListener('click', () => {
      state.gen.filmStatus = b.dataset.gstat;
      state.gen.limit = 60;
      document.querySelectorAll('[data-gstat]').forEach(x => x.classList.toggle('active', x.dataset.gstat === state.gen.filmStatus));
      paintGenreFilms(g);
    }));
    document.querySelectorAll('[data-gmode]').forEach(b => b.addEventListener('click', () => {
      state.gen.mode = b.dataset.gmode;
      document.querySelectorAll('[data-gmode]').forEach(x => x.classList.toggle('active', x.dataset.gmode === state.gen.mode));
      paintGenreFilms(g);
    }));

    paintGenreFilms(g);
  }

  function paintGenreFilms(g) {
    const { filmQ, filmStatus, filmSort, mode, limit } = state.gen;
    const term = filmQ.trim().toLowerCase();
    let list = filmStatus === 'rated' ? [...g.rated] : filmStatus === 'unrated' ? [...g.unrated] : [...g.films];
    if (term) {
      list = list.filter(m =>
        m.title.toLowerCase().includes(term) ||
        (m.directors || []).some(d => d.toLowerCase().includes(term)) ||
        String(m.year || '').includes(term)
      );
    }

    const sorters = {
      rank: (a, b) => ((a.rank ?? 999999) - (b.rank ?? 999999)) || ((b.year || 0) - (a.year || 0)),
      rewatch: (a, b) => ((b.rewatch ?? -1) - (a.rewatch ?? -1)) || ((b.avg ?? -1) - (a.avg ?? -1)),
      quality: (a, b) => ((b.quality ?? -1) - (a.quality ?? -1)) || ((b.avg ?? -1) - (a.avg ?? -1)),
      'lb-pos': (a, b) => ((b.deltaLb ?? -99) - (a.deltaLb ?? -99)),
      'imdb-pos': (a, b) => ((b.deltaImdb ?? -99) - (a.deltaImdb ?? -99)),
      'year-desc': (a, b) => ((b.year || 0) - (a.year || 0)) || ((b.avg ?? -1) - (a.avg ?? -1)),
      'year-asc': (a, b) => ((a.year || 9999) - (b.year || 9999)) || ((b.avg ?? -1) - (a.avg ?? -1)),
    };
    list.sort(sorters[filmSort] || sorters.rank);

    // Precompute within-genre rank for rated movies
    const gRankMap = new Map();
    g.rated.forEach((m, i) => gRankMap.set(m.id, i + 1));

    const box = $('#genreFilmsList');
    if (!list.length) {
      box.innerHTML = `<div class="empty-box">No ${filmStatus === 'unrated' ? 'unrated' : ''} movies match in ${esc(g.name)}.</div>`;
      return;
    }

    const slice = list.slice(0, limit);
    if (mode === 'grid') {
      box.innerHTML = `
        <div class="poster-grid">
          ${slice.map(m => `
            <button type="button" class="grid-card" data-open="${esc(m.id)}">
              ${posterHtml(m, { hiRes: true, showFav: true, scoreTag: m.avg != null ? fmtExact2(m.avg) : 'Unrated' })}
              <div class="grid-card-body">
                <span class="grid-card-title">${esc(m.title)}</span>
                <span class="grid-card-sub"><span>${gRankMap.has(m.id) ? `#${gRankMap.get(m.id)} in ${esc(g.name)}` : 'Unrated'} &middot; ${m.year || ''}</span></span>
                ${m.avg != null ? `<span class="grid-card-axes"><span style="color:var(--rewatch)">R ${fmt1(m.rewatch)}</span><span style="color:var(--quality)">Q ${fmt1(m.quality)}</span></span>` : `<span style="font-size:11.5px;color:var(--gold);font-weight:600">Tap to rate</span>`}
              </div>
            </button>
          `).join('')}
        </div>
        ${list.length > limit ? `<div class="load-more-wrap"><button type="button" class="btn" id="btnMoreGen">Show more (${list.length - limit} remaining)</button></div>` : ''}
      `;
    } else {
      box.innerHTML = `
        <div class="ledger-list">
          ${slice.map(m => {
            const gr = gRankMap.get(m.id);
            const metaParts = [];
            if (m.directors?.length) metaParts.push(m.directors.join(', '));
            const otherGenres = (m.genres || []).filter(x => !g.parts.includes(x));
            if (otherGenres.length) metaParts.push(otherGenres.slice(0, 2).join(' · '));
            if (m.runtime) metaParts.push(`${m.runtime}m`);
            const deltaClass = m.deltaImdb == null ? '' : m.deltaImdb >= 0.5 ? 'delta-pos' : m.deltaImdb <= -0.5 ? 'delta-neg' : '';
            return `
              <button type="button" class="ledger-row" data-open="${esc(m.id)}">
                <span class="rank-num${gr && gr <= 3 ? ' top10' : ''}">${gr ? `#${gr}` : '—'}</span>
                ${posterHtml(m, { showFav: true })}
                <div class="film-info">
                  <div class="film-title-row">
                    <span class="film-title">${esc(m.title)}</span>
                    <span class="film-year">${m.year || ''}</span>
                    ${m.rank ? `<span class="overall-rank-tag">#${m.rank} overall</span>` : '<span class="badge-inline">Unrated</span>'}
                  </div>
                  <div class="film-meta">${esc(metaParts.join(' · ') || 'Tap to view or rate')}</div>
                </div>
                ${m.avg != null ? `
                  <div class="scores-cluster">
                    <div class="axis-bars">
                      <div class="axis-line"><span class="axis-tag-r">R</span><span class="bar-track"><span class="bar-fill-r" style="width:${m.rewatch * 10}%"></span></span><span class="axis-val">${fmt1(m.rewatch)}</span></div>
                      <div class="axis-line"><span class="axis-tag-q">Q</span><span class="bar-track"><span class="bar-fill-q" style="width:${m.quality * 10}%"></span></span><span class="axis-val">${fmt1(m.quality)}</span></div>
                    </div>
                    <div class="avg-pill${m.tier === 10 ? ' tier-10' : ''}">${fmtExact2(m.avg)}</div>
                    <div class="imdb-col">
                      <div>${m.imdb != null ? `IMDb ${fmt1(m.imdb)}` : '—'}</div>
                      <div class="${deltaClass}">${m.deltaImdb != null ? fmtDelta1(m.deltaImdb) : ''}</div>
                    </div>
                  </div>
                ` : `
                  <div class="scores-cluster">
                    <span style="font:600 12.5px var(--font-mono);color:var(--gold)">${m.lbRating != null ? `My LB ${starsText(m.lbRating)}` : 'Tap to rate'}</span>
                  </div>
                `}
              </button>
            `;
          }).join('')}
        </div>
        ${list.length > limit ? `<div class="load-more-wrap"><button type="button" class="btn" id="btnMoreGen">Show more (${list.length - limit} remaining)</button></div>` : ''}
      `;
    }

    box.querySelectorAll('[data-open]').forEach(el => el.addEventListener('click', () => openFilmModal(el.dataset.open, true)));
    const more = $('#btnMoreGen');
    if (more) more.addEventListener('click', () => { state.gen.limit += 80; paintGenreFilms(g); });
  }

  function paintGenreCards(allList) {
    const term = state.gen.q.trim().toLowerCase();
    let list = [...allList];
    if (term) list = list.filter(g => g.name.toLowerCase().includes(term));

    const sorters = {
      count: (a, b) => (b.rated.length - a.rated.length) || ((b.avg ?? 0) - (a.avg ?? 0)),
      'avg-desc': (a, b) => ((b.avg ?? -1) - (a.avg ?? -1)) || (b.rated.length - a.rated.length),
      'avg-asc': (a, b) => ((a.avg ?? 99) - (b.avg ?? 99)) || (b.rated.length - a.rated.length),
      hit: (a, b) => ((b.hitRate ?? -1) - (a.hitRate ?? -1)) || ((b.avg ?? -1) - (a.avg ?? -1)),
      rewatch: (a, b) => ((b.avgR ?? -1) - (a.avgR ?? -1)),
      quality: (a, b) => ((b.avgQ ?? -1) - (a.avgQ ?? -1)),
      comfort: (a, b) => ((b.deltaAxis ?? -99) - (a.deltaAxis ?? -99)),
      prestige: (a, b) => ((a.deltaAxis ?? 99) - (b.deltaAxis ?? 99)),
      name: (a, b) => a.name.localeCompare(b.name),
    };
    list.sort(sorters[state.gen.cardSort] || sorters.count);

    const wrap = $('#genreCardsWrap');
    if (!list.length) {
      wrap.innerHTML = `<div class="empty-box">No genres match that search.</div>`;
      return;
    }

    const card = g => {
      const dCls = g.deltaOverall == null ? '' : g.deltaOverall >= 0.25 ? 'delta-pos' : g.deltaOverall <= -0.25 ? 'delta-neg' : '';
      return `
        <a class="genre-card" href="${genreHash([g.name])}">
          <div class="genre-card-top">
            <div>
              <div class="genre-card-title">${esc(g.name)}</div>
              <div class="genre-card-sub">${g.rated.length} rated${g.unrated.length ? ` · ${g.unrated.length} unrated` : ''}</div>
            </div>
            <div class="genre-card-score">
              <strong>${g.avg != null ? g.avg.toFixed(2) : '—'}</strong>
              <small class="${dCls}">${g.deltaOverall != null ? `${fmtDelta1(g.deltaOverall)} vs avg` : ''}</small>
            </div>
          </div>
          <div class="genre-mid-row">
            <div class="genre-mini-posters">
              ${g.top3.map(m => posterHtml(m)).join('')}
            </div>
            <div class="genre-mini-axes">
              ${g.avgR != null ? `
                <div class="axis-line"><span class="axis-tag-r">R</span><span class="bar-track"><span class="bar-fill-r" style="width:${g.avgR * 10}%"></span></span><span class="axis-val">${g.avgR.toFixed(1)}</span></div>
                <div class="axis-line"><span class="axis-tag-q">Q</span><span class="bar-track"><span class="bar-fill-q" style="width:${g.avgQ * 10}%"></span></span><span class="axis-val">${g.avgQ.toFixed(1)}</span></div>
              ` : '<span style="font-size:12px;color:var(--mute)">No rated films yet</span>'}
            </div>
          </div>
          <div class="genre-hit"><strong>${fmtPct(g.hitRate)}</strong> hit rate &middot; ${g.hits} of ${g.rated.length} at ${HIT_SCORE}+</div>
        </a>
      `;
    };
    const main = list.filter(g => !g.small);
    const small = list.filter(g => g.small);
    wrap.innerHTML = `
      ${main.length ? `<div class="genre-cards-grid">${main.map(card).join('')}</div>` : ''}
      ${small.length ? `
        <div class="genre-small-head">
          <h3>Small Samples</h3>
          <p>Fewer than ${GENRE_MIN} rated films, so these averages can swing on one movie. Sorted separately.</p>
        </div>
        <div class="genre-cards-grid genre-cards-small">${small.map(card).join('')}</div>` : ''}
    `;
  }

  // =========================================================================
  // VIEW 3: SERIES & FRANCHISE PREMIERE TIMELINES
  // =========================================================================
  function seriesStats(s) {
    const films = s.movieIds.map(id => state.byId.get(id)).filter(Boolean);
    const rated = films.filter(m => m.avg != null);
    const avg = rated.length ? rated.reduce((sum, m) => sum + m.avg, 0) / rated.length : null;
    const peak = rated.length ? [...rated].sort((a, b) => b.avg - a.avg)[0] : null;
    const low = rated.length ? [...rated].sort((a, b) => a.avg - b.avg)[0] : null;
    let maxJump = null, maxDrop = null;
    for (let i = 1; i < rated.length; i++) {
      const diff = round2(rated[i].avg - rated[i - 1].avg);
      if (maxJump == null || diff > maxJump.diff) maxJump = { diff, from: rated[i - 1], to: rated[i] };
      if (maxDrop == null || diff < maxDrop.diff) maxDrop = { diff, from: rated[i - 1], to: rated[i] };
    }
    const span = films.length ? `${films[0].year || '?'}–${films[films.length - 1].year || '?'}` : '';
    const firstLastDelta = rated.length >= 2 ? round2(rated[rated.length - 1].avg - rated[0].avg) : null;
    return { ...s, films, rated, avg, peak, low, maxJump, maxDrop, span, firstLastDelta };
  }

  function renderSparkline(rated) {
    if (rated.length < 2) return '<svg class="spark-svg" viewBox="0 0 120 28"></svg>';
    const pts = rated.map((m, i) => {
      const x = 6 + (i / (rated.length - 1)) * 108;
      const y = 24 - ((m.avg - 1) / 9) * 20;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const circles = rated.map((m, i) => {
      const x = 6 + (i / (rated.length - 1)) * 108;
      const y = 24 - ((m.avg - 1) / 9) * 20;
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.3" fill="var(--quality)"/>`;
    }).join('');
    return `<svg class="spark-svg" viewBox="0 0 120 28" aria-hidden="true"><polyline fill="none" stroke="var(--quality)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" points="${pts.join(' ')}"/>${circles}</svg>`;
  }

  function renderSeries() {
    const allSeries = state.series.map(seriesStats);
    if (!allSeries.some(s => s.id === state.selectedSeriesId) && allSeries.length) {
      state.selectedSeriesId = allSeries[0].id;
    }
    const cur = allSeries.find(s => s.id === state.selectedSeriesId);

    $('#app').innerHTML = `
      <div id="seriesHeroWrap"></div>
      <div class="toolbar">
        <input id="serSearch" class="search-input" type="search" placeholder="Search franchises (Star Wars, Harry Potter, MCU…)" value="${esc(state.ser.q)}" autocomplete="off">
        <select id="serSort" class="select-input" aria-label="Sort franchises">
          <option value="count"${state.ser.sort === 'count' ? ' selected' : ''}>Sort: Most Movies</option>
          <option value="avg-desc"${state.ser.sort === 'avg-desc' ? ' selected' : ''}>Sort: Highest Rated Series</option>
          <option value="avg-asc"${state.ser.sort === 'avg-asc' ? ' selected' : ''}>Sort: Lowest Rated Series</option>
          <option value="swing"${state.ser.sort === 'swing' ? ' selected' : ''}>Sort: Biggest Quality Rollercoaster</option>
          <option value="name"${state.ser.sort === 'name' ? ' selected' : ''}>Sort: Name A–Z</option>
        </select>
      </div>
      <div class="series-grid" id="seriesGrid"></div>
    `;

    $('#serSearch').addEventListener('input', e => { state.ser.q = e.target.value; paintSeriesGrid(allSeries); });
    $('#serSort').addEventListener('change', e => { state.ser.sort = e.target.value; paintSeriesGrid(allSeries); });

    if (cur) paintSeriesHero(cur);
    paintSeriesGrid(allSeries);
  }

  function paintSeriesHero(s) {
    const { showR, showQ, showImdb, showLb } = state.ser;
    const films = s.films;
    const n = films.length;

    const W = Math.max(660, n * 86 + 110);
    const H = 330;
    const pad = { l: 48, r: 36, t: 28, b: 84 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;
    const xOf = idx => (n === 1 ? pad.l + pw / 2 : pad.l + (idx / (n - 1)) * pw);
    const yOf = val => pad.t + ph - ((val - 1) / 9) * ph;

    function buildPath(getter, color, width, dash = '') {
      let d = '';
      films.forEach((m, i) => {
        const v = getter(m);
        if (v == null) return;
        const cmd = d === '' || getter(films[i - 1]) == null ? 'M' : 'L';
        d += `${cmd}${xOf(i).toFixed(1)},${yOf(v).toFixed(1)} `;
      });
      if (!d) return '';
      return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
    }

    const yTicks = [2, 4, 6, 8, 10];
    const svg = `
      <svg class="series-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(s.name)} ratings over release order">
        ${yTicks.map(t => `
          <line x1="${pad.l}" y1="${yOf(t)}" x2="${W - pad.r}" y2="${yOf(t)}" stroke="var(--line)" stroke-width="1"/>
          <text x="${pad.l - 10}" y="${yOf(t) + 4}" text-anchor="end" font-size="11" fill="var(--mute)" font-family="var(--font-mono)">${t}</text>
        `).join('')}
        ${films.map((m, i) => `
          <line x1="${xOf(i)}" y1="${pad.t}" x2="${xOf(i)}" y2="${H - pad.b}" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4" opacity="0.7"/>
          <text x="${xOf(i)}" y="${H - pad.b + 18}" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--ink-2)" font-family="var(--font-mono)">${m.year || '?'}</text>
          <text x="${xOf(i)}" y="${H - pad.b + 34}" text-anchor="middle" font-size="10.5" fill="var(--mute)">${esc(shortTitle(m.title, 14))}</text>
        `).join('')}

        ${showImdb ? buildPath(m => m.imdb, 'var(--imdb)', 2, '5 4') : ''}
        ${showLb ? buildPath(m => m.lbComm10, 'var(--lb)', 2, '4 4') : ''}
        ${showR ? buildPath(m => m.rewatch, 'var(--rewatch)', 2, '2 3') : ''}
        ${showQ ? buildPath(m => m.quality, 'var(--quality)', 2, '2 3') : ''}
        ${buildPath(m => m.avg, 'var(--ink)', 3.2)}

        ${films.map((m, i) => {
          const cx = xOf(i);
          const dots = [];
          if (showImdb && m.imdb != null) dots.push(`<circle cx="${cx}" cy="${yOf(m.imdb)}" r="3.4" fill="var(--imdb)"/>`);
          if (showLb && m.lbComm10 != null) dots.push(`<circle cx="${cx}" cy="${yOf(m.lbComm10)}" r="3.4" fill="var(--lb)"/>`);
          if (showR && m.rewatch != null) dots.push(`<circle cx="${cx}" cy="${yOf(m.rewatch)}" r="3.4" fill="var(--rewatch)"/>`);
          if (showQ && m.quality != null) dots.push(`<circle cx="${cx}" cy="${yOf(m.quality)}" r="3.4" fill="var(--quality)"/>`);
          if (m.avg != null) {
            const cy = yOf(m.avg);
            const labelY = cy < pad.t + 20 ? cy + 19 : cy - 11;
            dots.push(`
              <g class="series-pt" data-open="${esc(m.id)}" style="cursor:pointer">
                <circle cx="${cx}" cy="${cy}" r="6" fill="${m.tier === 10 ? 'var(--gold)' : 'var(--ink)'}" stroke="var(--bg-elev)" stroke-width="2"><title>${esc(m.title)} (${m.year}) — Avg ${fmtExact2(m.avg)} (R ${fmt1(m.rewatch)} / Q ${fmt1(m.quality)})</title></circle>
                <text x="${cx}" y="${labelY}" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--ink)" font-family="var(--font-mono)">${fmtExact2(m.avg)}</text>
              </g>
            `);
          } else {
            dots.push(`
              <g class="series-pt" data-open="${esc(m.id)}" style="cursor:pointer">
                <circle cx="${cx}" cy="${H - pad.b - 12}" r="5.5" fill="var(--bg-elev)" stroke="var(--gold)" stroke-width="2" stroke-dasharray="2 2"><title>${esc(m.title)} (${m.year}) — Unrated (tap to rate)</title></circle>
                <text x="${cx}" y="${H - pad.b - 22}" text-anchor="middle" font-size="10" font-weight="700" fill="var(--gold)" font-family="var(--font-mono)">Unrated</text>
              </g>
            `);
          }
          return dots.join('');
        }).join('')}
      </svg>
    `;

    // Build chronological cards with premiere-to-premiere delta
    let prevRatedAvg = null;
    const cardsHtml = films.map((m, i) => {
      let deltaHtml = '';
      if (m.avg != null && prevRatedAvg != null) {
        const diff = round2(m.avg - prevRatedAvg);
        const cls = diff > 0 ? 'delta-pos' : diff < 0 ? 'delta-neg' : '';
        deltaHtml = `<span class="${cls}">${diff > 0 ? '▲' : diff < 0 ? '▼' : '•'} ${fmtDelta1(diff)}</span>`;
      }
      if (m.avg != null) prevRatedAvg = m.avg;
      return `
        <button type="button" class="tl-card" data-open="${esc(m.id)}">
          ${posterHtml(m, { hiRes: true })}
          <div class="tl-body">
            <div class="tl-order"><span>#${i + 1} &middot; ${m.year || '?'}</span>${deltaHtml}</div>
            <div class="tl-title">${esc(m.title)}</div>
            ${m.avg != null ? `
              <div class="tl-scores">
                <strong>Avg ${fmtExact2(m.avg)}</strong> &middot;
                <span style="color:var(--rewatch)">R ${fmt1(m.rewatch)}</span> /
                <span style="color:var(--quality)">Q ${fmt1(m.quality)}</span>
              </div>
              <div style="font:500 11.5px/1.3 var(--font-mono);color:var(--mute)">
                ${m.imdb != null ? `IMDb ${fmt1(m.imdb)}` : ''}${m.imdb != null && m.lbComm10 != null ? ' · ' : ''}${m.lbComm10 != null ? `LB ${fmt1(m.lbComm10)}` : ''}
              </div>
            ` : `
              <div class="tl-scores" style="color:var(--gold)">Unrated${m.lbRating != null ? ` · My LB ${starsText(m.lbRating)}` : ''}</div>
              <div style="font-size:11.5px;color:var(--mute)">Tap to rate &amp; add to chart</div>
            `}
          </div>
        </button>
      `;
    }).join('');

    $('#seriesHeroWrap').innerHTML = `
      <section class="series-hero">
        <div class="series-hero-head">
          <div>
            <div style="font:700 12px/1 var(--font-mono);color:var(--mute);margin-bottom:4px">CHRONOLOGICAL PREMIERE TRAJECTORY &middot; ${esc(s.span)}</div>
            <h2>${esc(s.name)}</h2>
          </div>
          <div class="series-toggles">
            <button type="button" class="toggle-chip on" disabled style="opacity:0.9;cursor:default"><i style="background:var(--ink)"></i>My Average</button>
            <button type="button" class="toggle-chip${showR ? ' on' : ''}" data-stog="showR"><i style="background:var(--rewatch)"></i>Rewatch</button>
            <button type="button" class="toggle-chip${showQ ? ' on' : ''}" data-stog="showQ"><i style="background:var(--quality)"></i>Quality</button>
            <button type="button" class="toggle-chip${showLb ? ' on' : ''}" data-stog="showLb"><i style="background:var(--lb)"></i>Letterboxd ×2</button>
            <button type="button" class="toggle-chip${showImdb ? ' on' : ''}" data-stog="showImdb"><i style="background:var(--imdb)"></i>IMDb</button>
          </div>
        </div>

        <div class="series-kpi-row">
          <div class="stat-chip">
            <span class="k">Series Average</span>
            <span class="v">${s.avg != null ? s.avg.toFixed(2) : '—'}</span>
            <span class="sub">${s.rated.length} of ${s.films.length} rated</span>
          </div>
          <div class="stat-chip">
            <span class="k">Peak Entry</span>
            <span class="v" style="color:var(--pos)">${s.peak ? fmtExact2(s.peak.avg) : '—'}</span>
            <span class="sub">${s.peak ? `${esc(shortTitle(s.peak.title, 22))} (${s.peak.year})` : '—'}</span>
          </div>
          <div class="stat-chip">
            <span class="k">Lowest Entry</span>
            <span class="v" style="color:var(--neg)">${s.low ? fmtExact2(s.low.avg) : '—'}</span>
            <span class="sub">${s.low ? `${esc(shortTitle(s.low.title, 22))} (${s.low.year})` : '—'}</span>
          </div>
          <div class="stat-chip">
            <span class="k">Biggest Sequel Drop</span>
            <span class="v" style="color:var(--neg)">${s.maxDrop && s.maxDrop.diff < 0 ? fmtDelta1(s.maxDrop.diff) : '—'}</span>
            <span class="sub">${s.maxDrop && s.maxDrop.diff < 0 ? `→ ${esc(shortTitle(s.maxDrop.to.title, 20))} (${s.maxDrop.to.year})` : 'Never dropped'}</span>
          </div>
          <div class="stat-chip">
            <span class="k">Biggest Bounce-Back</span>
            <span class="v" style="color:var(--pos)">${s.maxJump && s.maxJump.diff > 0 ? fmtDelta1(s.maxJump.diff) : '—'}</span>
            <span class="sub">${s.maxJump && s.maxJump.diff > 0 ? `→ ${esc(shortTitle(s.maxJump.to.title, 20))} (${s.maxJump.to.year})` : 'Never rose'}</span>
          </div>
        </div>

        <div class="series-chart-wrap">${svg}</div>
        <div class="timeline-cards">${cardsHtml}</div>
      </section>
    `;

    $('#seriesHeroWrap').querySelectorAll('[data-stog]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.ser[btn.dataset.stog] = !state.ser[btn.dataset.stog];
        paintSeriesHero(s);
      });
    });
    $('#seriesHeroWrap').querySelectorAll('[data-open]').forEach(el => {
      el.addEventListener('click', () => openFilmModal(el.dataset.open, true));
    });
  }

  function paintSeriesGrid(allSeries) {
    const term = state.ser.q.trim().toLowerCase();
    let list = [...allSeries];
    if (term) {
      list = list.filter(s =>
        s.name.toLowerCase().includes(term) ||
        s.films.some(m => m.title.toLowerCase().includes(term))
      );
    }
    const sorters = {
      count: (a, b) => (b.films.length - a.films.length) || ((b.avg ?? 0) - (a.avg ?? 0)),
      'avg-desc': (a, b) => ((b.avg ?? -1) - (a.avg ?? -1)) || (b.films.length - a.films.length),
      'avg-asc': (a, b) => ((a.avg ?? 99) - (b.avg ?? 99)) || (b.films.length - a.films.length),
      swing: (a, b) => (((b.peak?.avg ?? 0) - (b.low?.avg ?? 0)) - ((a.peak?.avg ?? 0) - (a.low?.avg ?? 0))),
      name: (a, b) => a.name.localeCompare(b.name),
    };
    list.sort(sorters[state.ser.sort] || sorters.count);

    const grid = $('#seriesGrid');
    if (!list.length) {
      grid.innerHTML = `<div class="empty-box">No franchises match that search.</div>`;
      return;
    }

    grid.innerHTML = list.map(s => `
      <button type="button" class="series-card${s.id === state.selectedSeriesId ? ' active' : ''}" data-pick-series="${esc(s.id)}">
        <div class="series-card-head">
          <span class="series-card-name">${esc(s.name)}</span>
          <span class="series-card-avg">${s.avg != null ? s.avg.toFixed(2) : '—'}</span>
        </div>
        <div class="series-card-meta">
          <span>${s.films.length} films &middot; ${esc(s.span)}</span>
          <span>${s.peak && s.low && s.rated.length >= 2 ? `${fmt1(s.low.avg)}–${fmt1(s.peak.avg)}` : ''}</span>
        </div>
        ${renderSparkline(s.rated)}
      </button>
    `).join('');

    grid.querySelectorAll('[data-pick-series]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.selectedSeriesId = btn.dataset.pickSeries;
        history.replaceState(null, '', `#series/${encodeURIComponent(state.selectedSeriesId)}`);
        const target = allSeries.find(x => x.id === state.selectedSeriesId);
        if (target) {
          paintSeriesHero(target);
          grid.querySelectorAll('.series-card').forEach(c => c.classList.toggle('active', c.dataset.pickSeries === state.selectedSeriesId));
          $('#seriesHeroWrap').scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });
  }

  // =========================================================================
  // VIEW 4: ME VS. CROWD (LETTERBOXD COMMUNITY & IMDB)
  // =========================================================================
  function crowdStats(list, field) {
    const sub = list.filter(m => m.avg != null && m[field] != null);
    if (!sub.length) return null;
    const diffs = sub.map(m => m.avg - m[field]);
    const myMean = sub.reduce((s, m) => s + m.avg, 0) / sub.length;
    const crowdMean = sub.reduce((s, m) => s + m[field], 0) / sub.length;
    const bias = myMean - crowdMean;
    const mad = diffs.reduce((s, d) => s + Math.abs(d), 0) / sub.length;
    const r = pearson(sub.map(m => m.avg), sub.map(m => m[field]));
    const within05 = sub.filter(m => Math.abs(m.avg - m[field]) <= 0.5).length;
    const within10 = sub.filter(m => Math.abs(m.avg - m[field]) <= 1.0).length;
    const contrarian = sub.filter(m => Math.abs(m.avg - m[field]) >= 1.5).length;
    return { n: sub.length, myMean, crowdMean, bias, mad, r, within05, within10, contrarian };
  }

  function renderCrowd() {
    const genres = getGenres();
    let rated = state.movies.filter(m => m.avg != null);
    if (state.crowd.genre !== 'all') rated = rated.filter(m => (m.genres || []).includes(state.crowd.genre));

    const lbS = crowdStats(rated, 'lbComm10');
    const imS = crowdStats(rated, 'imdb');
    const closer = (lbS && imS)
      ? (lbS.mad < imS.mad ? 'Letterboxd' : 'IMDb')
      : (lbS ? 'Letterboxd' : 'IMDb');

    // Split decisions where Letterboxd and IMDb disagree by >= 0.7 pts
    const splits = rated
      .filter(m => m.lbComm10 != null && m.imdb != null && Math.abs(m.lbComm10 - m.imdb) >= 0.7)
      .map(m => {
        const dLb = Math.abs(m.avg - m.lbComm10);
        const dIm = Math.abs(m.avg - m.imdb);
        return { m, gap: round2(Math.abs(m.lbComm10 - m.imdb)), sidedWith: dLb <= dIm ? 'Letterboxd' : 'IMDb', dLb, dIm };
      })
      .sort((a, b) => b.gap - a.gap);
    const splitLbWins = splits.filter(x => x.sidedWith === 'Letterboxd').length;
    const splitImWins = splits.filter(x => x.sidedWith === 'IMDb').length;

    const target = state.crowd.target;
    const targetField = target === 'lb' ? 'lbComm10' : 'imdb';
    const targetLabel = target === 'lb' ? 'Letterboxd Community (×2)' : 'IMDb Community';
    const targetColor = target === 'lb' ? 'var(--lb)' : 'var(--imdb)';

    const higherLb = [...rated].filter(m => m.deltaLb != null).sort((a, b) => b.deltaLb - a.deltaLb).slice(0, 10);
    const lowerLb = [...rated].filter(m => m.deltaLb != null).sort((a, b) => a.deltaLb - b.deltaLb).slice(0, 10);
    const higherIm = [...rated].filter(m => m.deltaImdb != null).sort((a, b) => b.deltaImdb - a.deltaImdb).slice(0, 10);
    const lowerIm = [...rated].filter(m => m.deltaImdb != null).sort((a, b) => a.deltaImdb - b.deltaImdb).slice(0, 10);

    const verdictText = lbS && imS
      ? `You align closer with <strong>${closer}</strong> (avg gap ${closer === 'Letterboxd' ? lbS.mad.toFixed(2) : imS.mad.toFixed(2)} pts vs ${closer === 'Letterboxd' ? imS.mad.toFixed(2) : lbS.mad.toFixed(2)} pts; correlation r=${closer === 'Letterboxd' ? lbS.r.toFixed(2) : imS.r.toFixed(2)}). Overall you rate <strong>${Math.abs(lbS.bias).toFixed(2)} pts ${lbS.bias < 0 ? 'tougher' : 'higher'}</strong> than Letterboxd and <strong>${Math.abs(imS.bias).toFixed(2)} pts ${imS.bias < 0 ? 'tougher' : 'higher'}</strong> than IMDb.`
      : 'Comparing your 1–10 ratings against IMDb and Letterboxd community scores.';

    $('#app').innerHTML = `
      <div class="verdict-banner">
        <h2>How Different Are You from Letterboxd &amp; IMDb?</h2>
        <p>${verdictText} On <strong>${splits.length}</strong> split-decision movies where Letterboxd and IMDb disagree by 0.7+ points, you sided with <strong>Letterboxd ${splitLbWins}×</strong> and <strong>IMDb ${splitImWins}×</strong>. <span style="color:var(--mute)">(Letterboxd 0.5–5★ community averages are doubled to a 1–10 scale for direct comparison.)</span></p>
      </div>

      <div class="crowd-summary">
        <div class="stat-chip">
          <span class="k" style="color:var(--lb)">vs. Letterboxd (${lbS ? lbS.n : 0})</span>
          <span class="v">${lbS ? `${lbS.bias > 0 ? '+' : ''}${lbS.bias.toFixed(2)}` : '—'}</span>
          <span class="sub">Me ${lbS ? lbS.myMean.toFixed(2) : '—'} vs LB ${lbS ? lbS.crowdMean.toFixed(2) : '—'} (MAD ${lbS ? lbS.mad.toFixed(2) : '—'} · r=${lbS?.r ? lbS.r.toFixed(2) : '—'})</span>
        </div>
        <div class="stat-chip">
          <span class="k" style="color:var(--imdb)">vs. IMDb (${imS ? imS.n : 0})</span>
          <span class="v">${imS ? `${imS.bias > 0 ? '+' : ''}${imS.bias.toFixed(2)}` : '—'}</span>
          <span class="sub">Me ${imS ? imS.myMean.toFixed(2) : '—'} vs IMDb ${imS ? imS.crowdMean.toFixed(2) : '—'} (MAD ${imS ? imS.mad.toFixed(2) : '—'} · r=${imS?.r ? imS.r.toFixed(2) : '—'})</span>
        </div>
        <div class="stat-chip">
          <span class="k">Within ±1.0 pt</span>
          <span class="v">${lbS ? Math.round(lbS.within10 / lbS.n * 100) : 0}% / ${imS ? Math.round(imS.within10 / imS.n * 100) : 0}%</span>
          <span class="sub">Letterboxd / IMDb agreement</span>
        </div>
        <div class="stat-chip">
          <span class="k">Contrarian (≥1.5 off)</span>
          <span class="v">${lbS ? lbS.contrarian : 0} / ${imS ? imS.contrarian : 0}</span>
          <span class="sub">Films vs Letterboxd / vs IMDb</span>
        </div>
      </div>

      <div class="toolbar">
        <div class="seg-group">
          <button type="button" class="seg-btn${target === 'lb' ? ' active' : ''}" data-ct="lb">Plot: Me vs. Letterboxd</button>
          <button type="button" class="seg-btn${target === 'imdb' ? ' active' : ''}" data-ct="imdb">Plot: Me vs. IMDb</button>
        </div>
        <select id="crowdGenre" class="select-input" aria-label="Filter crowd comparison by genre">
          <option value="all">All Genres</option>
          ${genres.map(([g, c]) => `<option value="${esc(g)}"${state.crowd.genre === g ? ' selected' : ''}>${esc(g)} (${c})</option>`).join('')}
        </select>
      </div>

      <div class="matrix-layout" style="margin-bottom:18px">
        <div class="card-panel">
          <div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap">
            <h2>My Score vs. ${esc(targetLabel)}</h2>
            <span style="font-size:13px;color:var(--mute)">Tap any dot to inspect</span>
          </div>
          <div id="crowdSvgWrap"></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:14px">
          <div class="card-panel" id="crowdInspector"></div>
          <div class="card-panel">
            <h3>Agreement Bands</h3>
            ${lbS && imS ? `
              <div class="agree-bars">
                <div class="agree-row"><span>≤ 0.5 pt (LB)</span><div class="agree-track"><div class="agree-fill-lb" style="width:${(lbS.within05 / lbS.n * 100).toFixed(0)}%"></div></div><span style="font-family:var(--font-mono);text-align:right">${Math.round(lbS.within05 / lbS.n * 100)}%</span></div>
                <div class="agree-row"><span>≤ 0.5 pt (IMDb)</span><div class="agree-track"><div class="agree-fill-imdb" style="width:${(imS.within05 / imS.n * 100).toFixed(0)}%"></div></div><span style="font-family:var(--font-mono);text-align:right">${Math.round(imS.within05 / imS.n * 100)}%</span></div>
                <div class="agree-row"><span>≤ 1.0 pt (LB)</span><div class="agree-track"><div class="agree-fill-lb" style="width:${(lbS.within10 / lbS.n * 100).toFixed(0)}%"></div></div><span style="font-family:var(--font-mono);text-align:right">${Math.round(lbS.within10 / lbS.n * 100)}%</span></div>
                <div class="agree-row"><span>≤ 1.0 pt (IMDb)</span><div class="agree-track"><div class="agree-fill-imdb" style="width:${(imS.within10 / imS.n * 100).toFixed(0)}%"></div></div><span style="font-family:var(--font-mono);text-align:right">${Math.round(imS.within10 / imS.n * 100)}%</span></div>
              </div>
            ` : ''}
          </div>
        </div>
      </div>

      <div class="stats-grid">
        <div class="card-panel">
          <h3 style="color:var(--pos)">You Love More than Letterboxd</h3>
          <div class="mini-list">
            ${higherLb.map(m => `
              <button type="button" class="mini-item" data-open="${esc(m.id)}">
                <span class="mini-item-name">${esc(m.title)} <small style="color:var(--mute)">(${m.year || ''})</small></span>
                <span class="mini-item-scores">Me ${fmtExact2(m.avg)} vs ${fmt1(m.lbComm10)} <span class="delta-pos">(${fmtDelta1(m.deltaLb)})</span></span>
              </button>
            `).join('')}
          </div>
        </div>
        <div class="card-panel">
          <h3 style="color:var(--neg)">Letterboxd Loves More than You</h3>
          <div class="mini-list">
            ${lowerLb.map(m => `
              <button type="button" class="mini-item" data-open="${esc(m.id)}">
                <span class="mini-item-name">${esc(m.title)} <small style="color:var(--mute)">(${m.year || ''})</small></span>
                <span class="mini-item-scores">Me ${fmtExact2(m.avg)} vs ${fmt1(m.lbComm10)} <span class="delta-neg">(${fmtDelta1(m.deltaLb)})</span></span>
              </button>
            `).join('')}
          </div>
        </div>
        <div class="card-panel">
          <h3 style="color:var(--pos)">You Love More than IMDb</h3>
          <div class="mini-list">
            ${higherIm.map(m => `
              <button type="button" class="mini-item" data-open="${esc(m.id)}">
                <span class="mini-item-name">${esc(m.title)} <small style="color:var(--mute)">(${m.year || ''})</small></span>
                <span class="mini-item-scores">Me ${fmtExact2(m.avg)} vs ${fmt1(m.imdb)} <span class="delta-pos">(${fmtDelta1(m.deltaImdb)})</span></span>
              </button>
            `).join('')}
          </div>
        </div>
        <div class="card-panel">
          <h3 style="color:var(--neg)">IMDb Loves More than You</h3>
          <div class="mini-list">
            ${lowerIm.map(m => `
              <button type="button" class="mini-item" data-open="${esc(m.id)}">
                <span class="mini-item-name">${esc(m.title)} <small style="color:var(--mute)">(${m.year || ''})</small></span>
                <span class="mini-item-scores">Me ${fmtExact2(m.avg)} vs ${fmt1(m.imdb)} <span class="delta-neg">(${fmtDelta1(m.deltaImdb)})</span></span>
              </button>
            `).join('')}
          </div>
        </div>
      </div>

      ${splits.length ? `
        <div class="card-panel" style="margin-top:16px">
          <h3>Split Decisions: Where Letterboxd &amp; IMDb Disagree Most (≥0.7 pts)</h3>
          <p style="margin:0 0 12px;font-size:13px;color:var(--mute)">Scoreboard: You sided with <strong style="color:var(--lb)">Letterboxd ${splitLbWins}</strong> vs <strong style="color:var(--imdb)">IMDb ${splitImWins}</strong></p>
          <div class="mini-list">
            ${splits.slice(0, 12).map(s => `
              <button type="button" class="mini-item" data-open="${esc(s.m.id)}">
                <span class="mini-item-name">${esc(s.m.title)} <small style="color:var(--mute)">(${s.m.year || ''})</small></span>
                <span class="mini-item-scores">Me <strong>${fmt1(s.m.avg)}</strong> · LB ${fmt1(s.m.lbComm10)} · IMDb ${fmt1(s.m.imdb)}</span>
                <span class="split-badge ${s.sidedWith === 'Letterboxd' ? 'split-lb' : 'split-imdb'}">${s.sidedWith}</span>
              </button>
            `).join('')}
          </div>
        </div>
      ` : ''}
    `;

    document.querySelectorAll('[data-ct]').forEach(b => b.addEventListener('click', () => {
      state.crowd.target = b.dataset.ct;
      renderCrowd();
    }));
    $('#crowdGenre').addEventListener('change', e => { state.crowd.genre = e.target.value; renderCrowd(); });
    $('#app').querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => openFilmModal(b.dataset.open, true)));

    paintCrowdScatter(rated, targetField, targetLabel, targetColor);
  }

  function paintCrowdScatter(list, field, label, accent) {
    const pts = list.filter(m => m.avg != null && m[field] != null);
    const W = 680, H = 520;
    const pad = { l: 62, r: 22, t: 30, b: 50 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;
    const xOf = v => pad.l + ((v - 0.8) / 9.4) * pw;
    const yOf = v => pad.t + ph - ((v - 0.8) / 9.4) * ph;

    if (!state.selectedCrowdId || !pts.some(m => m.id === state.selectedCrowdId)) {
      const biggest = [...pts].sort((a, b) => Math.abs(b.avg - b[field]) - Math.abs(a.avg - a[field]))[0];
      state.selectedCrowdId = biggest?.id || null;
    }

    const ticks = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const dots = pts.map(m => {
      const cx = xOf(m[field]).toFixed(1);
      const cy = yOf(m.avg).toFixed(1);
      const diff = m.avg - m[field];
      const sel = m.id === state.selectedCrowdId;
      const fill = diff >= 1.0 ? 'var(--pos)' : diff <= -1.0 ? 'var(--neg)' : accent;
      return `<circle class="matrix-dot${sel ? ' selected' : ''}" data-cid="${esc(m.id)}" cx="${cx}" cy="${cy}" r="${sel ? 7.2 : 4.1}" fill="${fill}" fill-opacity="${sel ? 1 : 0.72}"><title>${esc(m.title)} (${m.year || ''}) — Me: ${fmtExact2(m.avg)}, ${label}: ${fmt1(m[field])} (${fmtDelta1(diff)})</title></circle>`;
    }).join('');

    $('#crowdSvgWrap').innerHTML = `
      <svg class="matrix-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="My rating versus ${esc(label)}">
        ${ticks.map(t => `
          <line x1="${xOf(t)}" y1="${pad.t}" x2="${xOf(t)}" y2="${H - pad.b}" stroke="var(--line)" stroke-width="1"/>
          <line x1="${pad.l}" y1="${yOf(t)}" x2="${W - pad.r}" y2="${yOf(t)}" stroke="var(--line)" stroke-width="1"/>
          <text x="${xOf(t)}" y="${H - pad.b + 18}" text-anchor="middle" font-size="11" fill="var(--mute)" font-family="var(--font-mono)">${t}</text>
          <text x="${pad.l - 10}" y="${yOf(t) + 4}" text-anchor="end" font-size="11" fill="var(--mute)" font-family="var(--font-mono)">${t}</text>
        `).join('')}
        <line x1="${xOf(1)}" y1="${yOf(1)}" x2="${xOf(10)}" y2="${yOf(10)}" stroke="var(--line-strong)" stroke-width="1.6" stroke-dasharray="5 5"/>
        <text x="${pad.l + 8}" y="${pad.t - 10}" text-anchor="start" font-size="11" font-weight="700" fill="var(--pos)">▲ YOU RATE HIGHER</text>
        <text x="${W - pad.r - 4}" y="${H - pad.b - 10}" text-anchor="end" font-size="11" font-weight="700" fill="var(--neg)">▼ CROWD RATES HIGHER</text>
        <text x="${pad.l + pw / 2}" y="${H - 10}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${accent}">${esc(label.toUpperCase())} →</text>
        <text x="18" y="${pad.t + ph / 2}" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--ink)" transform="rotate(-90 18 ${pad.t + ph / 2})">MY AVERAGE (1–10) →</text>
        ${dots}
      </svg>
    `;

    $('#crowdSvgWrap').querySelectorAll('.matrix-dot').forEach(dot => {
      dot.addEventListener('click', () => {
        state.selectedCrowdId = dot.dataset.cid;
        paintCrowdScatter(list, field, label, accent);
      });
    });

    const sel = state.selectedCrowdId ? state.byId.get(state.selectedCrowdId) : null;
    const insp = $('#crowdInspector');
    if (sel) {
      insp.innerHTML = `
        <div style="display:flex;gap:12px;align-items:start">
          <div style="width:68px;flex:none">${posterHtml(sel, { hiRes: true })}</div>
          <div style="min-width:0;flex:1">
            <div style="font:700 11.5px/1 var(--font-mono);color:var(--mute)">RANK #${sel.rank} &middot; ${sel.year || ''}</div>
            <h3 style="margin:4px 0 6px;font-size:18px;line-height:1.2">${esc(sel.title)}</h3>
            <div style="font:600 12.5px/1.4 var(--font-mono)">
              <div>Me: <strong>${fmtExact2(sel.avg)}</strong> (R ${fmt1(sel.rewatch)} / Q ${fmt1(sel.quality)})</div>
              <div style="color:var(--lb)">Letterboxd: ${sel.lbComm != null ? `${sel.lbComm.toFixed(2)}★ (${fmt1(sel.lbComm10)}/10)` : '—'} ${sel.deltaLb != null ? `(${fmtDelta1(sel.deltaLb)})` : ''}</div>
              <div style="color:var(--imdb)">IMDb: ${sel.imdb != null ? `${fmt1(sel.imdb)}/10` : '—'} ${sel.deltaImdb != null ? `(${fmtDelta1(sel.deltaImdb)})` : ''}</div>
            </div>
          </div>
        </div>
        <div style="margin-top:12px">
          <button type="button" class="btn btn-sm" id="crowdOpenFilm">Open Film Details</button>
        </div>
      `;
      $('#crowdOpenFilm').addEventListener('click', () => openFilmModal(sel.id, true));
    } else {
      insp.innerHTML = `<div class="empty-box">No films in this filter.</div>`;
    }
  }

  // =========================================================================
  // VIEW 5: 2D MATRIX (REWATCHABILITY VS QUALITY)
  // =========================================================================
  function renderMatrix() {
    const genres = getGenres();
    const decades = getDecades();
    const { q, genre, decade } = state.mat;

    $('#app').innerHTML = `
      <div class="toolbar">
        <input id="matSearch" class="search-input" type="search" placeholder="Filter movies on the map…" value="${esc(q)}" autocomplete="off">
        <select id="matGenre" class="select-input" aria-label="Filter matrix by genre">
          <option value="all">All Genres</option>
          ${genres.map(([g, c]) => `<option value="${esc(g)}"${genre === g ? ' selected' : ''}>${esc(g)} (${c})</option>`).join('')}
        </select>
        <select id="matDecade" class="select-input" aria-label="Filter matrix by decade">
          <option value="all">All Decades</option>
          ${decades.map(d => `<option value="${d}"${String(decade) === String(d) ? ' selected' : ''}>${d}s</option>`).join('')}
        </select>
      </div>
      <div class="matrix-layout">
        <div class="card-panel">
          <div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap">
            <h2>Rewatchability &times; Movie Quality</h2>
            <span id="matCount" style="font-size:13px;color:var(--mute)"></span>
          </div>
          <div class="matrix-svg-wrap" id="matSvgWrap"></div>
          <div class="matrix-legend">
            <span class="legend-swatch"><i style="background:var(--gold)"></i> Tier 10 (≥9.5)</span>
            <span class="legend-swatch"><i style="background:var(--rewatch)"></i> Rewatch &gt; Quality</span>
            <span class="legend-swatch"><i style="background:var(--quality)"></i> Quality &gt; Rewatch</span>
            <span class="legend-swatch"><i style="background:var(--mute)"></i> Balanced (within 0.3)</span>
          </div>
        </div>
        <div class="card-panel" id="matInspector"></div>
      </div>
      <div class="quadrant-grid" id="matExtremes"></div>
    `;

    $('#matSearch').addEventListener('input', e => { state.mat.q = e.target.value; paintMatrix(); });
    $('#matGenre').addEventListener('change', e => { state.mat.genre = e.target.value; paintMatrix(); });
    $('#matDecade').addEventListener('change', e => { state.mat.decade = e.target.value; paintMatrix(); });
    paintMatrix();
  }

  function paintMatrix() {
    const { q, genre, decade } = state.mat;
    const term = q.trim().toLowerCase();
    let list = state.movies.filter(m => m.avg != null);
    if (genre !== 'all') list = list.filter(m => (m.genres || []).includes(genre));
    if (decade !== 'all') list = list.filter(m => m.year && Math.floor(m.year / 10) * 10 === Number(decade));
    if (term) {
      list = list.filter(m =>
        m.title.toLowerCase().includes(term) ||
        (m.directors || []).some(d => d.toLowerCase().includes(term))
      );
    }

    $('#matCount').textContent = `${list.length} films plotted · tap any dot to inspect`;

    const W = 680, H = 568;
    const pad = { l: 62, r: 22, t: 30, b: 50 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;
    const xOf = r => pad.l + ((r - 0.8) / 9.4) * pw;
    const yOf = qv => pad.t + ph - ((qv - 0.8) / 9.4) * ph;
    const x75 = xOf(7.5), y75 = yOf(7.5);

    if (!state.selectedMatrixId || !list.some(m => m.id === state.selectedMatrixId)) {
      state.selectedMatrixId = list[0]?.id || null;
    }

    const jitter = (id, salt) => {
      let h = salt;
      for (let i = 0; i < id.length; i++) h = ((h << 5) - h + id.charCodeAt(i)) | 0;
      return ((h % 100) / 100) * 3.2;
    };

    const ticks = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const dots = list.map(m => {
      const cx = (xOf(m.rewatch) + jitter(m.id, 17)).toFixed(1);
      const cy = (yOf(m.quality) + jitter(m.id, 31)).toFixed(1);
      const sel = m.id === state.selectedMatrixId;
      let fill = 'var(--mute)';
      if (m.tier === 10) fill = 'var(--gold)';
      else if (m.deltaAxis >= 0.4) fill = 'var(--rewatch)';
      else if (m.deltaAxis <= -0.4) fill = 'var(--quality)';
      return `<circle class="matrix-dot${sel ? ' selected' : ''}" data-mid="${esc(m.id)}" cx="${cx}" cy="${cy}" r="${sel ? 7.5 : (m.tier === 10 ? 5.6 : 4.2)}" fill="${fill}" fill-opacity="${sel ? 1 : 0.78}"><title>${esc(m.title)} (${m.year || ''}) — R: ${fmt1(m.rewatch)}, Q: ${fmt1(m.quality)}, Avg: ${fmtExact2(m.avg)}</title></circle>`;
    }).join('');

    $('#matSvgWrap').innerHTML = `
      <svg class="matrix-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Scatter plot of Rewatchability versus Movie Quality">
        <rect x="${x75}" y="${pad.t}" width="${W - pad.r - x75}" height="${y75 - pad.t}" fill="var(--gold)" fill-opacity="0.06"/>
        <rect x="${x75}" y="${y75}" width="${W - pad.r - x75}" height="${H - pad.b - y75}" fill="var(--rewatch)" fill-opacity="0.05"/>
        <rect x="${pad.l}" y="${pad.t}" width="${x75 - pad.l}" height="${y75 - pad.t}" fill="var(--quality)" fill-opacity="0.05"/>
        ${ticks.map(t => `
          <line x1="${xOf(t)}" y1="${pad.t}" x2="${xOf(t)}" y2="${H - pad.b}" stroke="var(--line)" stroke-width="1"/>
          <line x1="${pad.l}" y1="${yOf(t)}" x2="${W - pad.r}" y2="${yOf(t)}" stroke="var(--line)" stroke-width="1"/>
          <text x="${xOf(t)}" y="${H - pad.b + 18}" text-anchor="middle" font-size="11" fill="var(--mute)" font-family="var(--font-mono)">${t}</text>
          <text x="${pad.l - 10}" y="${yOf(t) + 4}" text-anchor="end" font-size="11" fill="var(--mute)" font-family="var(--font-mono)">${t}</text>
        `).join('')}
        <line x1="${xOf(1)}" y1="${yOf(1)}" x2="${xOf(10)}" y2="${yOf(10)}" stroke="var(--line-strong)" stroke-width="1.5" stroke-dasharray="5 5"/>
        <text x="${W - pad.r - 4}" y="${pad.t - 10}" text-anchor="end" font-size="11" font-weight="700" fill="var(--gold)">ALL-TIME GREATS (≥7.5 / ≥7.5)</text>
        <text x="${pad.l + 4}" y="${pad.t - 10}" text-anchor="start" font-size="11" font-weight="700" fill="var(--quality)">ADMIRED · RARELY REWATCHED</text>
        <text x="${W - pad.r - 8}" y="${H - pad.b - 10}" text-anchor="end" font-size="11" font-weight="700" fill="var(--rewatch)">COMFORT REWATCHES</text>
        <text x="${pad.l + 8}" y="${H - pad.b - 10}" text-anchor="start" font-size="11" font-weight="700" fill="var(--mute)">SKIPS</text>
        <text x="${pad.l + pw / 2}" y="${H - 10}" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--rewatch)">REWATCHABILITY (1–10) →</text>
        <text x="18" y="${pad.t + ph / 2}" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--quality)" transform="rotate(-90 18 ${pad.t + ph / 2})">MOVIE QUALITY (1–10) →</text>
        ${dots}
      </svg>
    `;

    $('#matSvgWrap').querySelectorAll('.matrix-dot').forEach(dot => {
      dot.addEventListener('click', () => { state.selectedMatrixId = dot.dataset.mid; paintMatrix(); });
    });

    const sel = state.selectedMatrixId ? state.byId.get(state.selectedMatrixId) : null;
    const insp = $('#matInspector');
    if (sel) {
      const gapDesc = sel.deltaAxis > 0.3
        ? `Rewatchability leads Quality by +${sel.deltaAxis.toFixed(1)} (Comfort Rewatch)`
        : sel.deltaAxis < -0.3
          ? `Quality leads Rewatchability by +${Math.abs(sel.deltaAxis).toFixed(1)} (Prestige / Heavy Watch)`
          : 'Balanced across Rewatchability & Quality';
      insp.innerHTML = `
        <div style="display:flex;gap:14px;align-items:start">
          ${posterHtml(sel, { hiRes: true, showFav: true })}
          <div style="min-width:0;flex:1">
            <div style="font:700 12px/1 var(--font-mono);color:var(--mute)">RANK #${sel.rank} &middot; ${sel.year || ''}</div>
            <h3 style="margin:4px 0 6px;font-size:20px;line-height:1.2">${esc(sel.title)}</h3>
            <div style="font-size:13px;color:var(--mute)">${esc((sel.directors || []).join(', '))}</div>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:14px;text-align:center">
          <div class="stat-chip"><span class="k" style="color:var(--rewatch)">Rewatch</span><span class="v">${fmt1(sel.rewatch)}</span></div>
          <div class="stat-chip"><span class="k" style="color:var(--quality)">Quality</span><span class="v">${fmt1(sel.quality)}</span></div>
          <div class="stat-chip"><span class="k">Average</span><span class="v">${fmtExact2(sel.avg)}</span></div>
        </div>
        <p style="margin:12px 0 14px;font-size:13px;color:var(--ink-2)">${esc(gapDesc)}</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-primary btn-sm" id="matEditBtn">Open / Edit Rating</button>
          ${sel.lbSlug ? `<a class="btn btn-sm" href="https://letterboxd.com/film/${encodeURIComponent(sel.lbSlug)}/" target="_blank" rel="noopener">Letterboxd ↗</a>` : ''}
        </div>
      `;
      $('#matEditBtn').addEventListener('click', () => openFilmModal(sel.id, true));
    } else {
      insp.innerHTML = `<div class="empty-box">No movies match the current filter.</div>`;
    }

    const comfortTop = [...list].sort((a, b) => b.deltaAxis - a.deltaAxis || b.rewatch - a.rewatch).slice(0, 10);
    const prestigeTop = [...list].sort((a, b) => a.deltaAxis - b.deltaAxis || b.quality - a.quality).slice(0, 10);
    $('#matExtremes').innerHTML = `
      <div class="card-panel">
        <h3 style="color:var(--rewatch)">Biggest Comfort Rewatches (R &gt;&gt; Q)</h3>
        <div class="mini-list">
          ${comfortTop.map(m => `
            <button type="button" class="mini-item" data-pick="${esc(m.id)}">
              <span class="mini-item-name">${esc(m.title)} <small style="color:var(--mute)">(${m.year || ''})</small></span>
              <span class="mini-item-scores"><span style="color:var(--rewatch)">R ${fmt1(m.rewatch)}</span> · Q ${fmt1(m.quality)} (+${m.deltaAxis.toFixed(1)})</span>
            </button>
          `).join('')}
        </div>
      </div>
      <div class="card-panel">
        <h3 style="color:var(--quality)">One-Time Masterpieces (Q &gt;&gt; R)</h3>
        <div class="mini-list">
          ${prestigeTop.map(m => `
            <button type="button" class="mini-item" data-pick="${esc(m.id)}">
              <span class="mini-item-name">${esc(m.title)} <small style="color:var(--mute)">(${m.year || ''})</small></span>
              <span class="mini-item-scores">R ${fmt1(m.rewatch)} · <span style="color:var(--quality)">Q ${fmt1(m.quality)}</span> (${m.deltaAxis.toFixed(1)})</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;
    $('#matExtremes').querySelectorAll('[data-pick]').forEach(el => {
      el.addEventListener('click', () => {
        state.selectedMatrixId = el.dataset.pick;
        paintMatrix();
        $('#matSvgWrap').scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });
  }

  // =========================================================================
  // VIEW 6: 1–10 TIER BOARD
  // =========================================================================
  function renderTiers() {
    const rated = state.movies.filter(m => m.avg != null);
    const activeTier = state.tiers.filter;

    const counts = {};
    for (let t = 10; t >= 1; t--) counts[t] = 0;
    rated.forEach(m => { counts[m.tier] = (counts[m.tier] || 0) + 1; });

    const tiersToShow = activeTier === 'all' ? [10, 9, 8, 7, 6, 5, 4, 3, 2, 1] : [Number(activeTier)];

    $('#app').innerHTML = `
      <div class="filter-pills">
        <button type="button" class="pill-btn${activeTier === 'all' ? ' active' : ''}" data-tf="all">All Tiers (${rated.length})</button>
        ${[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(t => `<button type="button" class="pill-btn${String(activeTier) === String(t) ? ' active' : ''}" data-tf="${t}">Tier ${t} (${counts[t]})</button>`).join('')}
      </div>
      <div id="tiersBody">
        ${tiersToShow.map(t => {
          const items = rated.filter(m => m.tier === t);
          if (!items.length) return '';
          const byScore = new Map();
          for (const m of items) {
            const k = m.avg.toFixed(2);
            if (!byScore.has(k)) byScore.set(k, []);
            byScore.get(k).push(m);
          }
          const scoreKeys = [...byScore.keys()].sort((a, b) => Number(b) - Number(a));
          const rangeLabel = t === 10 ? '9.50 – 10.00' : t === 1 ? '1.00 – 1.45' : `${(t - 0.5).toFixed(2)} – ${(t + 0.45).toFixed(2)}`;
          const badgeClass = t === 10 ? ' t10' : t === 9 ? ' t9' : t === 8 ? ' t8' : '';
          return `
            <section class="tier-section">
              <div class="tier-header">
                <div class="tier-badge">
                  <span class="tier-num${badgeClass}">${t}</span>
                  <div>
                    <strong style="font-family:var(--font-display);font-size:18px">Tier ${t}</strong>
                    <div style="font-size:12px;color:var(--mute)">${rangeLabel}</div>
                  </div>
                </div>
                <span style="font:700 13px/1 var(--font-mono);color:var(--mute)">${items.length} films</span>
              </div>
              <div class="tier-groups">
                ${scoreKeys.map(sk => `
                  <div class="substep-row">
                    <span class="substep-score">${sk}</span>
                    <div class="chip-wrap">
                      ${byScore.get(sk).map(m => `
                        <button type="button" class="film-chip" data-open="${esc(m.id)}">
                          <span>${esc(m.title)}</span>
                          <small>${m.year || ''}</small>
                        </button>
                      `).join('')}
                    </div>
                  </div>
                `).join('')}
              </div>
            </section>
          `;
        }).join('')}
      </div>
    `;

    document.querySelectorAll('[data-tf]').forEach(b => b.addEventListener('click', () => { state.tiers.filter = b.dataset.tf; renderTiers(); }));
    $('#tiersBody').querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => openFilmModal(b.dataset.open, true)));
  }

  // =========================================================================
  // VIEW 7: TOP 100 CLASSICS TRACKER
  // =========================================================================
  function renderTop100() {
    const lists = [
      { key: 'all', label: 'Combined Classics', fn: () => true },
      { key: 'afi1998', label: 'AFI (1998)', fn: t => t.afi1998 != null },
      { key: 'afi2007', label: 'AFI (2007)', fn: t => t.afi2007 != null },
      { key: 'thr2014', label: 'Hollywood Reporter', fn: t => t.thr2014 != null },
      { key: 'imdbRank', label: 'IMDb Top', fn: t => t.imdbRank != null },
    ];

    const progCards = lists.map(l => {
      const subset = state.top100.filter(l.fn);
      const seen = subset.filter(t => t.movieId).length;
      const pct = subset.length ? Math.round((seen / subset.length) * 100) : 0;
      return `
        <div class="prog-card">
          <div class="prog-head">
            <strong>${esc(l.label)}</strong>
            <span>${seen}/${subset.length} (${pct}%)</span>
          </div>
          <div class="prog-bar"><div class="prog-fill" style="width:${pct}%"></div></div>
        </div>
      `;
    }).join('');

    const { q, status, list } = state.t100;
    $('#app').innerHTML = `
      <div class="progress-grid">${progCards}</div>
      <div class="toolbar">
        <input id="t100Search" class="search-input" type="search" placeholder="Search Top 100 classics…" value="${esc(q)}" autocomplete="off">
        <div class="seg-group">
          <button type="button" class="seg-btn${status === 'all' ? ' active' : ''}" data-ts="all">All (${state.top100.length})</button>
          <button type="button" class="seg-btn${status === 'unseen' ? ' active' : ''}" data-ts="unseen">Unseen</button>
          <button type="button" class="seg-btn${status === 'seen-unrated' ? ' active' : ''}" data-ts="seen-unrated">Seen · Unrated</button>
          <button type="button" class="seg-btn${status === 'rated' ? ' active' : ''}" data-ts="rated">Rated</button>
        </div>
        <select id="t100List" class="select-input" aria-label="Filter by canonical list">
          ${lists.map(l => `<option value="${l.key}"${list === l.key ? ' selected' : ''}>${esc(l.label)}</option>`).join('')}
        </select>
      </div>
      <div id="t100Results"></div>
    `;

    $('#t100Search').addEventListener('input', e => { state.t100.q = e.target.value; paintTop100(); });
    $('#t100List').addEventListener('change', e => { state.t100.list = e.target.value; paintTop100(); });
    document.querySelectorAll('[data-ts]').forEach(b => b.addEventListener('click', () => {
      state.t100.status = b.dataset.ts;
      document.querySelectorAll('[data-ts]').forEach(x => x.classList.toggle('active', x.dataset.ts === state.t100.status));
      paintTop100();
    }));

    paintTop100();
  }

  function paintTop100() {
    const { q, status, list } = state.t100;
    const term = q.trim().toLowerCase();
    let rows = [...state.top100];

    if (list !== 'all') rows = rows.filter(t => t[list] != null);
    if (status === 'unseen') rows = rows.filter(t => !t.movieId);
    else if (status === 'seen-unrated') rows = rows.filter(t => t.movieId && state.byId.get(t.movieId)?.avg == null);
    else if (status === 'rated') rows = rows.filter(t => t.movieId && state.byId.get(t.movieId)?.avg != null);
    if (term) rows = rows.filter(t => t.title.toLowerCase().includes(term) || String(t.year || '').includes(term));

    rows.sort((a, b) => {
      const ak = list !== 'all' ? (a[list] ?? 999) : (a.highestRank ?? 999);
      const bk = list !== 'all' ? (b[list] ?? 999) : (b.highestRank ?? 999);
      return ak - bk || a.title.localeCompare(b.title);
    });

    const container = $('#t100Results');
    if (!rows.length) {
      container.innerHTML = `<div class="empty-box">No classics match that filter.</div>`;
      return;
    }

    container.innerHTML = `
      <div class="top100-table">
        ${rows.map(t => {
          const m = t.movieId ? state.byId.get(t.movieId) : null;
          const rankShown = list !== 'all' ? t[list] : t.highestRank;
          const badges = [
            t.afi1998 != null ? `<span class="lbadge">AFI98 #${t.afi1998}</span>` : '',
            t.afi2007 != null ? `<span class="lbadge">AFI07 #${t.afi2007}</span>` : '',
            t.thr2014 != null ? `<span class="lbadge">THR #${t.thr2014}</span>` : '',
            t.imdbRank != null ? `<span class="lbadge">IMDb #${t.imdbRank}</span>` : '',
          ].filter(Boolean).join('');

          let actionHtml;
          if (m && m.avg != null) {
            actionHtml = `<button type="button" class="btn btn-sm" data-open="${esc(m.id)}"><strong>${fmtExact2(m.avg)}</strong> <small style="color:var(--mute)">(R ${fmt1(m.rewatch)} / Q ${fmt1(m.quality)})</small></button>`;
          } else if (m) {
            actionHtml = `<button type="button" class="btn btn-teal btn-sm" data-open="${esc(m.id)}">Seen · Rate Now</button>`;
          } else {
            actionHtml = `<button type="button" class="btn btn-sm" data-add-classic="${esc(t.title)}" data-year="${t.year || ''}">+ Mark Seen &amp; Rate</button>`;
          }

          return `
            <div class="t100-row ${m ? 'seen' : 'unseen'}">
              <span class="rank-num">#${rankShown ?? '—'}</span>
              <div>
                <div class="film-title-row">
                  <span class="film-title">${esc(t.title)}</span>
                  <span class="film-year">${t.year || ''}</span>
                </div>
              </div>
              <div class="list-badges">${badges}</div>
              <div class="t100-action">${actionHtml}</div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    container.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => openFilmModal(b.dataset.open, true)));
    container.querySelectorAll('[data-add-classic]').forEach(b => b.addEventListener('click', () => {
      openAddMovieModal(b.dataset.addClassic, b.dataset.year);
    }));
  }

  // =========================================================================
  // VIEW 8: STATS & INSIGHTS
  // =========================================================================
  function renderStats() {
    const rated = state.movies.filter(m => m.avg != null);
    const favs = (state.raw.meta.favorites || []).map(id => state.byId.get(id)).filter(Boolean);

    const meDist = Array(11).fill(0);
    const imdbDist = Array(11).fill(0);
    const lbDist = Array(11).fill(0);
    rated.forEach(m => {
      meDist[m.tier] = (meDist[m.tier] || 0) + 1;
      if (m.imdb != null) { const it = Math.min(10, Math.max(1, excelTier(m.imdb))); imdbDist[it]++; }
      if (m.lbComm10 != null) { const lt = Math.min(10, Math.max(1, excelTier(m.lbComm10))); lbDist[lt]++; }
    });
    const maxDist = Math.max(1, ...meDist, ...imdbDist, ...lbDist);

    const decMap = new Map();
    rated.forEach(m => {
      if (!m.year) return;
      const d = Math.floor(m.year / 10) * 10;
      const cur = decMap.get(d) || { n: 0, sum: 0 };
      cur.n++; cur.sum += m.avg;
      decMap.set(d, cur);
    });
    const decs = [...decMap.entries()].sort((a, b) => b[0] - a[0]);
    const maxDec = Math.max(1, ...decs.map(x => x[1].n));

    const dirMap = new Map();
    rated.forEach(m => {
      (m.directors || []).forEach(d => {
        const cur = dirMap.get(d) || { n: 0, sum: 0, sumR: 0, sumQ: 0 };
        cur.n++; cur.sum += m.avg; cur.sumR += m.rewatch; cur.sumQ += m.quality;
        dirMap.set(d, cur);
      });
    });
    const topDirs = [...dirMap.entries()]
      .filter(([, v]) => v.n >= 3)
      .map(([name, v]) => ({ name, n: v.n, avg: v.sum / v.n, avgR: v.sumR / v.n, avgQ: v.sumQ / v.n }))
      .sort((a, b) => b.avg - a.avg || b.n - a.n)
      .slice(0, 12);

    const genMap = new Map();
    rated.forEach(m => {
      (m.genres || []).forEach(g => {
        const cur = genMap.get(g) || { n: 0, sum: 0, sumR: 0, sumQ: 0 };
        cur.n++; cur.sum += m.avg; cur.sumR += m.rewatch; cur.sumQ += m.quality;
        genMap.set(g, cur);
      });
    });
    const topGenres = [...genMap.entries()]
      .filter(([, v]) => v.n >= 10)
      .map(([name, v]) => ({ name, n: v.n, avg: v.sum / v.n, avgR: v.sumR / v.n, avgQ: v.sumQ / v.n }))
      .sort((a, b) => b.avg - a.avg);

    const rts = rated.filter(m => m.runtime).map(m => m.runtime);
    const minRt = rts.length ? Math.min(...rts) : 0;
    const maxRt = rts.length ? Math.max(...rts) : 0;
    const avgRt = rts.length ? Math.round(rts.reduce((a, b) => a + b, 0) / rts.length) : 0;
    const shortest = rated.find(m => m.runtime === minRt);
    const longest = rated.find(m => m.runtime === maxRt);

    $('#app').innerHTML = `
      <div class="card-panel" style="margin-bottom:16px">
        <div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap">
          <h2>Letterboxd Top 4 Favorites</h2>
          <span style="font-size:13px;color:var(--mute)">@LiterallyZach’s profile showcase</span>
        </div>
        <div class="favs-row">
          ${favs.map(m => `
            <button type="button" class="fav-card" data-open="${esc(m.id)}">
              ${posterHtml(m, { hiRes: true, scoreTag: m.avg != null ? fmtExact2(m.avg) : '—' })}
              <div class="fav-cap">${esc(m.title)} <span style="font:600 11px var(--font-mono);color:var(--mute)">${m.year || ''}</span></div>
            </button>
          `).join('')}
        </div>
      </div>

      <div class="stats-grid">
        <div class="card-panel">
          <h3>Rating Distribution: Me vs. Letterboxd &amp; IMDb</h3>
          <div style="font-size:12.5px;color:var(--mute);margin-bottom:6px">
            <span style="color:var(--quality);font-weight:700">■</span> Me &nbsp;
            <span style="color:var(--lb);font-weight:700">■</span> Letterboxd ×2 &nbsp;
            <span style="color:var(--line-strong);font-weight:700">■</span> IMDb
          </div>
          <div class="bar-chart">
            ${[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(t => `
              <div class="bc-row">
                <span class="bc-label">Tier ${t}</span>
                <div class="bc-dual">
                  <div class="bc-bar me" style="width:${(meDist[t] / maxDist * 100).toFixed(1)}%"></div>
                  <div class="bc-bar" style="background:var(--lb);width:${(lbDist[t] / maxDist * 100).toFixed(1)}%"></div>
                  <div class="bc-bar imdb" style="width:${(imdbDist[t] / maxDist * 100).toFixed(1)}%"></div>
                </div>
                <span class="bc-val">${meDist[t]}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="card-panel">
          <h3>Rated Films by Decade</h3>
          <div style="font-size:12.5px;color:var(--mute);margin-bottom:6px">Count &amp; average score per decade</div>
          <div class="bar-chart">
            ${decs.map(([d, v]) => `
              <div class="bc-row">
                <span class="bc-label">${d}s</span>
                <div class="bc-dual">
                  <div class="bc-bar rewatch" style="width:${(v.n / maxDec * 100).toFixed(1)}%"></div>
                </div>
                <span class="bc-val">${v.n} · ${(v.sum / v.n).toFixed(1)}</span>
              </div>
            `).join('')}
          </div>
          <div style="margin-top:14px;padding-top:12px;border-top:1px dashed var(--line);font-size:13px;color:var(--ink-2)">
            <strong>Runtime:</strong> Avg <strong>${avgRt} min</strong> &middot;
            Shortest: ${shortest ? `${esc(shortest.title)} (${minRt}m)` : '—'} &middot;
            Longest: ${longest ? `${esc(longest.title)} (${maxRt}m)` : '—'}
          </div>
        </div>

        <div class="card-panel">
          <h3>Top Directors (3+ Rated Films)</h3>
          <div class="mini-list">
            ${topDirs.map((d, i) => `
              <button type="button" class="mini-item" data-dir="${esc(d.name)}">
                <span class="mini-item-name">${i + 1}. ${esc(d.name)} <small style="color:var(--mute)">(${d.n} films)</small></span>
                <span class="mini-item-scores"><strong>${d.avg.toFixed(2)}</strong> &middot; <span style="color:var(--rewatch)">R ${d.avgR.toFixed(1)}</span> / <span style="color:var(--quality)">Q ${d.avgQ.toFixed(1)}</span></span>
              </button>
            `).join('')}
          </div>
        </div>

        <div class="card-panel">
          <h3>Genres (10+ Films): Rewatch vs. Quality</h3>
          <div class="mini-list">
            ${topGenres.map(g => `
              <button type="button" class="mini-item" data-genre="${esc(g.name)}">
                <span class="mini-item-name">${esc(g.name)} <small style="color:var(--mute)">(${g.n})</small></span>
                <span class="mini-item-scores"><strong>${g.avg.toFixed(2)}</strong> &middot; <span style="color:var(--rewatch)">R ${g.avgR.toFixed(1)}</span> / <span style="color:var(--quality)">Q ${g.avgQ.toFixed(1)}</span></span>
              </button>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    $('#app').querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => openFilmModal(b.dataset.open, true)));
    $('#app').querySelectorAll('[data-dir]').forEach(b => b.addEventListener('click', () => {
      state.lib.q = b.dataset.dir;
      state.lib.tier = 'all'; state.lib.genre = 'all'; state.lib.decade = 'all';
      location.hash = '#library';
    }));
    $('#app').querySelectorAll('[data-genre]').forEach(b => b.addEventListener('click', () => {
      location.hash = genreHash([b.dataset.genre]);
    }));
  }

  // =========================================================================
  // RATING MUTATIONS & MODALS
  // =========================================================================
  // The published scores an edit started from, so publishing can tell if another device changed the film since
  function editBase(id) {
    const prev = state.edits.overrides[id];
    if (prev?.base) return prev.base;
    const pub = state.raw.movies.find(m => m.id === id);
    return { r: pub?.rewatch ?? null, q: pub?.quality ?? null };
  }

  function applyRating(id, rewatch, quality) {
    state.edits.overrides[id] = {
      ...(state.edits.overrides[id] || {}),
      base: editBase(id),
      rewatch: round1(rewatch),
      quality: round1(quality),
      cleared: false,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    saveEdits();
    rebuildData();
    const m = state.byId.get(id);
    toast(`Saved ${m.title}: ${fmtExact2(m.avg)} (#${m.rank})`);
  }

  function clearRating(id) {
    state.edits.overrides[id] = {
      ...(state.edits.overrides[id] || {}),
      base: editBase(id),
      rewatch: null,
      quality: null,
      cleared: true,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    saveEdits();
    rebuildData();
    const m = state.byId.get(id);
    toast(`Cleared rating for ${m?.title || 'film'}`);
  }

  function openFilmModal(id, pushHash = true) {
    const m = state.byId.get(id);
    if (!m) return;
    if (pushHash) {
      const target = `#film/${encodeURIComponent(id)}`;
      if (location.hash !== target) history.pushState(null, '', target);
    }

    const seed = m.lbRating != null ? Math.min(10, Math.max(1, round1(m.lbRating * 2))) : 7.0;
    const curR = m.rewatch ?? seed;
    const curQ = m.quality ?? seed;
    const curAvg = round2((curR + curQ) / 2);
    const lbLink = m.lbSlug ? `https://letterboxd.com/film/${encodeURIComponent(m.lbSlug)}/` : `https://letterboxd.com/search/${encodeURIComponent(m.title)}/`;
    const imdbLink = m.imdbId ? `https://www.imdb.com/title/${encodeURIComponent(m.imdbId)}/` : null;
    const seriesObjs = (m.series || []).map(sid => state.series.find(s => s.id === sid)).filter(Boolean);

    $('#modalBody').innerHTML = `
      <div class="detail-head">
        ${posterHtml(m, { hiRes: true, showFav: true })}
        <div style="flex:1;min-width:0">
          <div style="font:700 12px/1 var(--font-mono);color:var(--mute);margin-bottom:4px">
            ${m.rank ? `RANK #${m.rank} · TIER ${m.tier}` : (m.inWorkbook ? 'IN WORKBOOK · UNRATED' : 'LETTERBOXD WATCHED · UNRATED')}
          </div>
          <h2 id="modalTitle">${esc(m.title)}</h2>
          <div class="detail-sub">
            ${[m.year, m.runtime ? `${m.runtime} mins` : null, m.directors?.length ? `Dir. ${m.directors.join(', ')}` : null].filter(Boolean).join(' · ')}
          </div>
          <div class="genre-tags">
            ${(m.genres || []).map(g => `<button type="button" class="gtag" data-jump-genre="${esc(g)}">${esc(g)}</button>`).join('')}
            ${m.imdb != null ? `<span class="gtag">IMDb ${fmt1(m.imdb)}/10</span>` : ''}
            ${m.lbComm != null ? `<span class="gtag" style="color:var(--lb)">LB Avg ${m.lbComm.toFixed(2)}★ (${fmt1(m.lbComm10)}/10)</span>` : ''}
            ${m.lbRating != null ? `<span class="gtag" style="color:var(--gold)">My LB ${starsText(m.lbRating)}</span>` : ''}
          </div>
          <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">
            <a class="btn btn-sm" href="${lbLink}" target="_blank" rel="noopener">Letterboxd ↗</a>
            ${imdbLink ? `<a class="btn btn-sm" href="${imdbLink}" target="_blank" rel="noopener">IMDb ↗</a>` : ''}
            ${seriesObjs.map(s => `<button type="button" class="btn btn-sm" data-jump-series="${esc(s.id)}">Series: ${esc(s.name)} →</button>`).join('')}
          </div>
        </div>
      </div>

      <div class="editor-panel">
        <h3>${m.avg != null ? 'Update Your Rating' : 'Rate This Movie'}</h3>
        <div class="qr-row" style="margin-bottom:10px">
          <label class="qr-label r" for="modR">Rewatch</label>
          <input class="qr-range r" id="modRRange" type="range" min="1" max="10" step="0.1" value="${curR}">
          <input class="qr-num" id="modR" type="number" min="1" max="10" step="0.1" value="${curR}">
        </div>
        <div class="qr-row">
          <label class="qr-label q" for="modQ">Quality</label>
          <input class="qr-range q" id="modQRange" type="range" min="1" max="10" step="0.1" value="${curQ}">
          <input class="qr-num" id="modQ" type="number" min="1" max="10" step="0.1" value="${curQ}">
        </div>
        <div class="score-preview-bar">
          <div>
            <div style="font:700 20px/1.1 var(--font-mono)" id="modAvg">Avg ${curAvg.toFixed(2)}</div>
            <div style="font-size:12.5px;color:var(--mute)" id="modSub"></div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${m.avg != null ? `<button type="button" class="btn btn-sm" id="modClear">Clear Rating</button>` : ''}
            <button type="button" class="btn btn-primary" id="modSave">Save Rating</button>
          </div>
        </div>
      </div>
    `;

    const rR = $('#modRRange'), qR = $('#modQRange'), rN = $('#modR'), qN = $('#modQ');
    const syncPreview = () => {
      const rv = clampScore(rN.value) ?? 5, qv = clampScore(qN.value) ?? 5;
      const avg = round2((rv + qv) / 2);
      $('#modAvg').textContent = `Avg ${avg.toFixed(2)}`;
      const parts = [`Tier ${excelTier(avg)}`];
      if (m.lbComm10 != null) parts.push(`${fmtDelta1(round2(avg - m.lbComm10))} vs LB`);
      if (m.imdb != null) parts.push(`${fmtDelta1(round2(avg - m.imdb))} vs IMDb`);
      $('#modSub').textContent = parts.join(' · ');
    };
    syncPreview();
    rR.addEventListener('input', () => { rN.value = rR.value; syncPreview(); });
    qR.addEventListener('input', () => { qN.value = qR.value; syncPreview(); });
    rN.addEventListener('input', () => { const v = clampScore(rN.value); if (v != null) rR.value = v; syncPreview(); });
    qN.addEventListener('input', () => { const v = clampScore(qN.value); if (v != null) qR.value = v; syncPreview(); });

    $('#modalBody').querySelectorAll('[data-jump-series]').forEach(b => b.addEventListener('click', () => {
      state.selectedSeriesId = b.dataset.jumpSeries;
      closeFilmModal(false);
      location.hash = `#series/${encodeURIComponent(state.selectedSeriesId)}`;
    }));
    $('#modalBody').querySelectorAll('[data-jump-genre]').forEach(b => b.addEventListener('click', () => {
      closeFilmModal(false);
      location.hash = genreHash([b.dataset.jumpGenre]);
    }));

    $('#modSave').addEventListener('click', () => {
      const rv = clampScore(rN.value), qv = clampScore(qN.value);
      if (rv == null || qv == null) { toast('Enter scores from 1.0 to 10.0'); return; }
      applyRating(id, rv, qv);
      closeFilmModal(true);
      renderCurrentTab();
    });

    const clr = $('#modClear');
    if (clr) {
      clr.addEventListener('click', () => {
        clearRating(id);
        closeFilmModal(true);
        renderCurrentTab();
      });
    }

    $('#filmModal').hidden = false;
  }

  function closeFilmModal(updateUrl = true) {
    $('#filmModal').hidden = true;
    if (updateUrl && location.hash.startsWith('#film/')) {
      history.replaceState(null, '', state.tab === 'genres' ? genreHash() : `#${state.tab}`);
    }
  }

  function openAddMovieModal(prefillTitle = '', prefillYear = '') {
    $('#modalBody').innerHTML = `
      <h2 id="modalTitle" style="margin:0 0 6px;font-family:var(--font-display)">Add &amp; Rate a Movie</h2>
      <p style="margin:0 0 14px;font-size:13.5px;color:var(--mute)">Add a newly watched movie right here. Then open <strong>Sync / Export</strong> to publish it or download it for Excel.</p>
      <form id="addForm">
        <div class="form-grid">
          <label class="field-label">Movie Title *
            <input class="field-input" id="addTitle" required value="${esc(prefillTitle)}" placeholder="e.g. Chinatown">
          </label>
          <label class="field-label">Year
            <input class="field-input" id="addYear" type="number" min="1900" max="2035" value="${esc(prefillYear)}" placeholder="2026">
          </label>
        </div>
        <div class="form-grid">
          <label class="field-label">Director(s)
            <input class="field-input" id="addDir" placeholder="Optional">
          </label>
          <label class="field-label">Runtime (m)
            <input class="field-input" id="addRt" type="number" min="1" max="600" placeholder="120">
          </label>
        </div>
        <label class="field-label" style="margin-bottom:14px">Genres (comma-separated)
          <input class="field-input" id="addGen" placeholder="Drama, Thriller">
        </label>
        <div class="editor-panel" style="margin-top:0">
          <div class="qr-row" style="margin-bottom:10px">
            <label class="qr-label r" for="addR">Rewatch</label>
            <input class="qr-range r" id="addRRange" type="range" min="1" max="10" step="0.1" value="7.5">
            <input class="qr-num" id="addR" type="number" min="1" max="10" step="0.1" value="7.5">
          </div>
          <div class="qr-row">
            <label class="qr-label q" for="addQ">Quality</label>
            <input class="qr-range q" id="addQRange" type="range" min="1" max="10" step="0.1" value="7.5">
            <input class="qr-num" id="addQ" type="number" min="1" max="10" step="0.1" value="7.5">
          </div>
          <div class="score-preview-bar">
            <strong id="addAvg" style="font-family:var(--font-mono)">Avg 7.50 · Tier 8</strong>
            <button type="submit" class="btn btn-primary">Add Movie</button>
          </div>
        </div>
      </form>
    `;

    const rR = $('#addRRange'), qR = $('#addQRange'), rN = $('#addR'), qN = $('#addQ');
    const sync = () => {
      const rv = clampScore(rN.value) ?? 5, qv = clampScore(qN.value) ?? 5;
      const avg = round2((rv + qv) / 2);
      $('#addAvg').textContent = `Avg ${avg.toFixed(2)} · Tier ${excelTier(avg)}`;
    };
    rR.addEventListener('input', () => { rN.value = rR.value; sync(); });
    qR.addEventListener('input', () => { qN.value = qR.value; sync(); });
    rN.addEventListener('input', () => { const v = clampScore(rN.value); if (v != null) rR.value = v; sync(); });
    qN.addEventListener('input', () => { const v = clampScore(qN.value); if (v != null) qR.value = v; sync(); });

    $('#addForm').addEventListener('submit', e => {
      e.preventDefault();
      const title = $('#addTitle').value.trim();
      const year = parseInt($('#addYear').value, 10) || null;
      const rv = clampScore(rN.value), qv = clampScore(qN.value);
      if (!title || rv == null || qv == null) return;

      const existing = state.movies.find(m => normKey(m.title) === normKey(title) && (!year || !m.year || m.year === year));
      if (existing) {
        applyRating(existing.id, rv, qv);
        closeFilmModal(false);
        renderCurrentTab();
        return;
      }

      const id = slugify(title, year);
      const avg = round2((rv + qv) / 2);
      state.edits.added.push({
        id, title, year,
        rewatch: rv, quality: qv, avg, tier: excelTier(avg),
        imdb: null, imdbId: null, imdbVotes: null,
        lbComm: null, lbComm10: null, lbVotes: null,
        runtime: parseInt($('#addRt').value, 10) || null,
        genres: $('#addGen').value.split(',').map(s => s.trim()).filter(Boolean),
        directors: $('#addDir').value.split(',').map(s => s.trim()).filter(Boolean),
        lbSlug: null, lbRating: null, lbLiked: false, lbFav: false,
        poster: null, inWorkbook: false, onLetterboxd: false,
        watchedDate: new Date().toISOString().slice(0, 10),
        status: 'rated', series: [],
      });
      saveEdits();
      rebuildData();
      closeFilmModal(false);
      toast(`Added ${title} (${avg.toFixed(2)})`);
      renderCurrentTab();
    });

    $('#filmModal').hidden = false;
  }

  // =========================================================================
  // SYNC / IMPORT / EXPORT / DIRECT GITHUB PUBLISH
  // =========================================================================
  function parseCsv(text) {
    const rows = [];
    let row = [], cell = '', inQ = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQ) {
        if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (ch === '"') inQ = false;
        else cell += ch;
      } else {
        if (ch === '"') inQ = true;
        else if (ch === ',') { row.push(cell); cell = ''; }
        else if (ch === '\n' || ch === '\r') {
          if (ch === '\r' && text[i + 1] === '\n') i++;
          row.push(cell);
          if (row.some(x => x.trim() !== '')) rows.push(row);
          row = []; cell = '';
        } else cell += ch;
      }
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  function buildExportPayload() {
    const cleanMovies = state.movies.map(({ edited, deltaImdb, deltaLb, deltaAxis, ...rest }) => rest);
    return {
      meta: {
        ...state.raw.meta,
        generatedAt: new Date().toISOString().slice(0, 10),
        counts: {
          total: cleanMovies.length,
          rated: cleanMovies.filter(m => m.avg != null).length,
          missingTotal: cleanMovies.filter(m => m.avg == null && m.onLetterboxd).length,
          missingNotInWorkbook: cleanMovies.filter(m => m.avg == null && m.onLetterboxd && !m.inWorkbook).length,
          missingUnratedInWorkbook: cleanMovies.filter(m => m.avg == null && m.onLetterboxd && m.inWorkbook).length,
          workbookNotOnLetterboxd: cleanMovies.filter(m => m.inWorkbook && !m.onLetterboxd).length,
          letterboxdWatched: cleanMovies.filter(m => m.onLetterboxd).length,
          withLbCommunity: cleanMovies.filter(m => m.lbComm != null).length,
          withImdb: cleanMovies.filter(m => m.imdb != null).length,
          seriesCount: state.series.length,
          top100Total: state.top100.length,
          top100Seen: state.top100.filter(t => t.movieId).length,
          top100Rated: state.top100.filter(t => t.movieId && state.byId.get(t.movieId)?.avg != null).length,
        },
      },
      movies: cleanMovies,
      series: state.series,
      top100: state.top100,
    };
  }

  function toBase64Utf8(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // --- Publishing ---
  // Edits are applied to whatever is on GitHub right now, never to this tab's possibly old copy.
  const hasScores = o => o != null && o.rewatch != null && o.quality != null;
  const sameScores = (a, b) => ['r', 'q'].every(k => (a[k] == null && b[k] == null) || (a[k] != null && b[k] != null && Math.abs(a[k] - b[k]) < 0.001));

  // A film added here may have been added from another device already: turn it into an edit of that film
  function rebaseEdits(edits, remote) {
    const out = { overrides: { ...edits.overrides }, added: [] };
    const byId = new Map(remote.movies.map(m => [m.id, m]));
    const byKey = new Map(remote.movies.map(m => [`${normKey(m.title)}|${m.year || ''}`, m]));
    for (const a of edits.added) {
      const match = byId.get(a.id) || byKey.get(`${normKey(a.title)}|${a.year || ''}`);
      if (!match) { out.added.push(a); continue; }
      const later = out.overrides[a.id];
      if (match.id !== a.id) delete out.overrides[a.id];
      const ov = { ...(later || {}) };
      if (!hasScores(ov) && !ov.cleared && hasScores(a)) { ov.rewatch = a.rewatch; ov.quality = a.quality; }
      if (hasScores(ov) || ov.cleared) ov.base = { r: null, q: null };
      if (a.onLetterboxd) {
        ov.onLetterboxd = true;
        if (a.lbRating != null && ov.lbRating === undefined) ov.lbRating = a.lbRating;
      }
      if (Object.keys(ov).length) out.overrides[match.id] = { ...(out.overrides[match.id] || {}), ...ov };
    }
    return out;
  }

  // Films this device changed that were also changed on GitHub since, to a different score
  function findConflicts(edits, remote) {
    const byId = new Map(remote.movies.map(m => [m.id, m]));
    const loaded = new Map(state.raw.movies.map(m => [m.id, m]));
    const out = [];
    for (const [id, ov] of Object.entries(edits.overrides)) {
      if (!hasScores(ov) && !ov.cleared) continue;
      const pub = byId.get(id);
      if (!pub) continue;
      const theirs = { r: pub.rewatch, q: pub.quality };
      const mine = ov.cleared ? { r: null, q: null } : { r: ov.rewatch, q: ov.quality };
      const old = loaded.get(id);
      const base = ov.base || { r: old?.rewatch ?? null, q: old?.quality ?? null };
      if (!sameScores(theirs, base) && !sameScores(theirs, mine)) out.push({ id, title: pub.title, year: pub.year, mine, theirs });
    }
    return out;
  }

  async function fetchPublished(apiUrl, headers) {
    const res = await fetch(apiUrl, { headers, cache: 'no-store' });
    if (!res.ok) throw new Error(res.status === 401 ? 'GitHub did not accept that token. It may have expired.' : `GitHub read failed (${res.status}). Nothing was published.`);
    const file = await res.json();
    let text;
    if (file.content) {
      text = new TextDecoder().decode(Uint8Array.from(atob(file.content.replace(/\s/g, '')), c => c.charCodeAt(0)));
    } else { // GitHub leaves the content out of files over 1 MB
      const raw = await fetch(`https://api.github.com/repos/${apiUrl.split('/repos/')[1].split('/contents/')[0]}/git/blobs/${file.sha}`, { headers: { ...headers, Accept: 'application/vnd.github.raw+json' } });
      if (!raw.ok) throw new Error(`GitHub read failed (${raw.status}). Nothing was published.`);
      text = await raw.text();
    }
    const data = JSON.parse(text);
    if (!Array.isArray(data.movies) || !data.movies.length) throw new Error('The file on GitHub looks wrong, so nothing was published.');
    return { sha: file.sha, data };
  }

  // Returns { conflicts } if the person has to choose first, otherwise { rated } after publishing.
  // choices maps a film id to 'mine' or 'theirs', with the published scores that choice was made against.
  async function publishEdits(token, repo, filePath, choices = {}) {
    const apiUrl = `https://api.github.com/repos/${repo}/contents/${filePath}`;
    const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' };
    for (let attempt = 1; ; attempt++) {
      const { sha, data } = await fetchPublished(apiUrl, headers);
      const sent = JSON.stringify(state.edits);
      const edits = rebaseEdits(JSON.parse(sent), data);
      const open = [];
      for (const c of findConflicts(edits, data)) {
        const pick = choices[c.id];
        if (!pick || !sameScores(pick.theirs, c.theirs)) { open.push(c); continue; }
        if (pick.use === 'theirs') {
          const { base, rewatch, quality, cleared, updatedAt, ...rest } = edits.overrides[c.id];
          if (Object.keys(rest).length) edits.overrides[c.id] = rest;
          else delete edits.overrides[c.id];
        }
      }
      if (open.length) return { conflicts: open };

      // Build the new file from the GitHub copy plus these edits, then put this tab's state back until it is saved
      const before = { raw: state.raw, edits: state.edits };
      let payload;
      state.raw = data;
      state.edits = edits;
      try {
        rebuildData();
        payload = buildExportPayload();
      } finally {
        state.raw = before.raw;
        state.edits = before.edits;
        rebuildData();
      }
      const res = await fetch(apiUrl, {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Update movie ratings (${payload.meta.counts.rated} rated)`,
          content: toBase64Utf8(JSON.stringify(payload)),
          sha,
        }),
      });
      if (res.status === 409 && attempt < 3) continue; // someone published in between: start over from their version
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(`${err.message || `GitHub save failed (${res.status})`}. Your edits are still saved on this device.`);
      }
      state.raw = payload;
      if (JSON.stringify(state.edits) === sent) state.edits = { overrides: {}, added: [] };
      saveEdits();
      rebuildData();
      renderCurrentTab();
      return { rated: payload.meta.counts.rated };
    }
  }

  function askConflicts(box, conflicts, onDone) {
    const show = p => (p.r == null ? 'Unrated' : `R ${fmt1(p.r)} / Q ${fmt1(p.q)}`);
    box.innerHTML = `
      <div class="conflict-box">
        <strong>${conflicts.length} film${conflicts.length === 1 ? ' was' : 's were'} also changed somewhere else</strong>
        <p>Nothing has been published yet. Pick which rating to keep.</p>
        ${conflicts.map((c, i) => `
          <fieldset>
            <legend>${esc(c.title)} ${c.year ? `(${c.year})` : ''}</legend>
            <label><input type="radio" name="conf${i}" value="mine"> This device: ${show(c.mine)}</label>
            <label><input type="radio" name="conf${i}" value="theirs"> Already published: ${show(c.theirs)}</label>
          </fieldset>`).join('')}
        <button type="button" class="btn btn-teal" id="btnConfDone" disabled>Publish with These Choices</button>
      </div>`;
    const picked = i => box.querySelector(`input[name="conf${i}"]:checked`)?.value;
    box.addEventListener('change', () => { $('#btnConfDone').disabled = !conflicts.every((c, i) => picked(i)); });
    $('#btnConfDone').addEventListener('click', () => {
      const choices = Object.fromEntries(conflicts.map((c, i) => [c.id, { use: picked(i), theirs: c.theirs }]));
      box.innerHTML = '';
      onDone(choices);
    });
  }

  function openSyncModal() {
    const editsN = editCount();
    const savedToken = localStorage.getItem(GH_TOKEN_KEY) || '';
    const repo = state.raw.meta.githubRepo || 'zachzc3/zach-personal';
    const filePath = state.raw.meta.githubPath || 'movies/data.json';

    $('#syncBody').innerHTML = `
      <h2 id="syncTitle" style="margin:0 0 6px;font-family:var(--font-display)">Sync, Add &amp; Publish</h2>
      <p style="margin:0 0 14px;font-size:13.5px;color:var(--mute)">
        Unpublished edits on this device: <strong id="syncEditCount">${editsN}</strong>
      </p>

      <div class="editor-panel" style="margin-top:0;margin-bottom:14px">
        <h3>1. One-Click Save Directly to GitHub</h3>
        <p style="margin:0 0 10px;font-size:12.5px;color:var(--ink-2)">
          Optional: paste a fine-grained <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener" style="color:var(--rewatch);font-weight:600">GitHub token ↗</a> scoped only to <code>${esc(repo)}</code> (<strong>Contents: Read &amp; Write</strong>). It stays only in this browser and lets you save new movie ratings live from your phone or laptop in one tap.
        </p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
          <input class="field-input" id="ghToken" type="password" placeholder="github_pat_…" value="${esc(savedToken)}" style="flex:1;min-width:180px">
          <button type="button" class="btn btn-sm" id="btnSaveTok">${savedToken ? 'Update Token' : 'Save Token'}</button>
        </div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <button type="button" class="btn btn-teal" id="btnPushGh">Publish Edits to GitHub</button>
          <span id="ghStatus" role="status" style="font-size:12.5px;color:var(--mute)"></span>
        </div>
        <div id="ghConflicts"></div>
      </div>

      <div class="editor-panel" style="margin-top:0;margin-bottom:14px">
        <h3>2. Refresh Missing Movies from Letterboxd Export</h3>
        <p style="margin:0 0 8px;font-size:12.5px;color:var(--ink-2)">
          In Letterboxd, go to <strong>Settings → Data → Export Your Data</strong>, unzip, and drop <code>watched.csv</code> / <code>ratings.csv</code> here. Any newly watched films appear in <strong>Missing Ratings</strong>.
        </p>
        <div class="dropzone">
          <div><strong>Choose Letterboxd CSV file(s)</strong></div>
          <input type="file" id="lbCsvInput" accept=".csv" multiple>
          <div id="csvStatus" style="margin-top:8px;font-size:13px;color:var(--rewatch);font-weight:600"></div>
        </div>
      </div>

      <div class="editor-panel" style="margin-top:0">
        <h3>3. Update Your Excel Workbook</h3>
        <p style="margin:0 0 8px;font-size:12.5px;color:var(--ink-2)">
          Downloads every film laid out like your <strong>All Movies</strong> sheet, formulas included, plus a <strong>Changes</strong> sheet listing what is new since the workbook was last synced. It includes edits you have not published yet.
        </p>
        <ol class="xl-steps">
          <li>Open the download and its <strong>All Movies</strong> sheet. Press Ctrl+A, then Ctrl+C.</li>
          <li>In your workbook, open <strong>All Movies</strong> and click cell A1.</li>
          <li>Right-click, choose <strong>Paste Special</strong>, then <strong>Formulas and number formats</strong>.</li>
        </ol>
        <button type="button" class="btn btn-primary" id="btnDlXlsx" style="margin-bottom:14px">Download Excel File</button>
        <h3>4. Backup Files</h3>
        <div style="display:flex;flex-wrap:wrap;gap:8px">
          <button type="button" class="btn" id="btnDlJson">Download data.json</button>
          <button type="button" class="btn" id="btnDlCsv">Download Ratings CSV</button>
          ${editsN > 0 ? `<button type="button" class="btn" id="btnResetEdits" style="margin-left:auto;color:var(--neg)">Reset Local Edits</button>` : ''}
        </div>
      </div>
    `;

    $('#btnSaveTok').addEventListener('click', () => {
      const val = $('#ghToken').value.trim();
      if (val) {
        localStorage.setItem(GH_TOKEN_KEY, val);
        toast('GitHub token saved in this browser');
      } else {
        localStorage.removeItem(GH_TOKEN_KEY);
        toast('GitHub token cleared');
      }
    });

    const publish = async (choices = {}) => {
      const token = $('#ghToken').value.trim() || localStorage.getItem(GH_TOKEN_KEY) || '';
      const status = $('#ghStatus'), btn = $('#btnPushGh');
      const say = (text, color) => { status.textContent = text; status.style.color = `var(${color})`; };
      if (!editCount()) { say('Nothing to publish: no edits on this device.', '--mute'); return; }
      if (!token) { say('Paste a GitHub token first.', '--neg'); return; }
      localStorage.setItem(GH_TOKEN_KEY, token);
      $('#ghConflicts').innerHTML = '';
      btn.disabled = true;
      say('Checking GitHub and publishing…', '--mute');
      try {
        const result = await publishEdits(token, repo, filePath, choices);
        if (result.conflicts) {
          say('Waiting for your choice below.', '--gold');
          askConflicts($('#ghConflicts'), result.conflicts, publish);
        } else {
          say('Published! The live site updates in about a minute.', '--pos');
          $('#syncEditCount').textContent = editCount();
          toast('Published updated ratings to GitHub!');
        }
      } catch (err) {
        say(err.message, '--neg');
      } finally {
        btn.disabled = false;
      }
    };
    $('#btnPushGh').addEventListener('click', () => publish());

    $('#lbCsvInput').addEventListener('change', async e => {
      const files = [...(e.target.files || [])];
      if (!files.length) return;
      let addedNew = 0, updatedStars = 0;
      const keyMap = new Map(state.movies.map(m => [`${normKey(m.title)}|${m.year || ''}`, m]));

      for (const file of files) {
        const rows = parseCsv(await file.text());
        if (rows.length < 2) continue;
        const hdr = rows[0].map(h => h.trim().toLowerCase());
        const idxName = hdr.indexOf('name');
        const idxYear = hdr.indexOf('year');
        const idxRating = hdr.indexOf('rating');
        const idxDate = hdr.indexOf('date');
        if (idxName < 0) continue;

        for (let i = 1; i < rows.length; i++) {
          const title = (rows[i][idxName] || '').trim();
          const year = parseInt(rows[i][idxYear], 10) || null;
          if (!title) continue;
          const starVal = idxRating >= 0 && rows[i][idxRating] ? parseFloat(rows[i][idxRating]) : null;
          const key = `${normKey(title)}|${year || ''}`;
          const existing = keyMap.get(key) || state.movies.find(m => normKey(m.title) === normKey(title) && (!year || !m.year || Math.abs(m.year - year) <= 1));

          if (existing) {
            if (!existing.onLetterboxd || (starVal != null && existing.lbRating !== starVal)) {
              state.edits.overrides[existing.id] = {
                ...(state.edits.overrides[existing.id] || {}),
                onLetterboxd: true,
                ...(starVal != null ? { lbRating: starVal } : {}),
              };
              updatedStars++;
            }
          } else {
            const id = slugify(title, year);
            const newFilm = {
              id, title, year,
              rewatch: null, quality: null, avg: null, tier: null,
              imdb: null, imdbId: null, imdbVotes: null,
              lbComm: null, lbComm10: null, lbVotes: null,
              runtime: null, genres: [], directors: [],
              lbSlug: slugify(title), lbRating: starVal, lbLiked: false, lbFav: false,
              poster: null, inWorkbook: false, onLetterboxd: true,
              watchedDate: idxDate >= 0 ? (rows[i][idxDate] || null) : null,
              status: 'lb-only', series: [],
            };
            state.edits.added.push(newFilm);
            keyMap.set(key, newFilm);
            addedNew++;
          }
        }
      }
      saveEdits();
      rebuildData();
      $('#csvStatus').textContent = `Imported! ${addedNew} new missing film(s) added, ${updatedStars} film(s) updated.`;
      renderCurrentTab();
    });

    $('#btnDlXlsx').addEventListener('click', () => {
      const n = MovieXlsx.changes(MovieXlsx.sheetFilms(state.movies)).length;
      downloadFile('Movie Ratings - from website.xlsx', MovieXlsx.build(state.movies), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      toast(n ? `Downloaded. ${n} film${n === 1 ? '' : 's'} differ from your workbook` : 'Downloaded. Your workbook already matches');
    });

    $('#btnDlJson').addEventListener('click', () => {
      downloadFile('data.json', JSON.stringify(buildExportPayload()), 'application/json');
      toast('Downloaded data.json');
    });

    $('#btnDlCsv').addEventListener('click', () => {
      const cols = ['Rank', 'Title', 'Year', 'Rewatchability', 'Movie Quality', 'Average', 'Tier', 'IMDb Rating', 'Me vs IMDb', 'Letterboxd Community (x2)', 'Me vs Letterboxd', 'My Letterboxd Stars', 'Runtime (mins)', 'Genres', 'Directors', 'Status'];
      const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const lines = [cols.join(',')];
      state.movies.forEach(m => {
        lines.push([
          m.rank ?? '', q(m.title), m.year ?? '', m.rewatch ?? '', m.quality ?? '', m.avg ?? '', m.tier ?? '',
          m.imdb ?? '', m.deltaImdb ?? '', m.lbComm10 ?? '', m.deltaLb ?? '', m.lbRating ?? '',
          m.runtime ?? '', q((m.genres || []).join(', ')), q((m.directors || []).join(', ')), m.status,
        ].join(','));
      });
      downloadFile('Zach_Movie_Ratings.csv', lines.join('\r\n'), 'text/csv;charset=utf-8');
      toast('Downloaded Zach_Movie_Ratings.csv');
    });

    const resetBtn = $('#btnResetEdits');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (!confirm('Reset all local browser edits back to the repo data.json?')) return;
        state.edits = { overrides: {}, added: [] };
        saveEdits();
        rebuildData();
        $('#syncModal').hidden = true;
        renderCurrentTab();
        toast('Local edits cleared');
      });
    }

    $('#syncModal').hidden = false;
  }

  // --- Global bindings & Boot ---
  function bindGlobals() {
    $('#btnAddMovie').addEventListener('click', () => openAddMovieModal());
    $('#btnSync').addEventListener('click', openSyncModal);
    $('#modalClose').addEventListener('click', () => closeFilmModal(true));
    $('#syncClose').addEventListener('click', () => { $('#syncModal').hidden = true; });

    $('#filmModal').addEventListener('click', e => { if (e.target === $('#filmModal')) closeFilmModal(true); });
    $('#syncModal').addEventListener('click', e => { if (e.target === $('#syncModal')) $('#syncModal').hidden = true; });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (!$('#filmModal').hidden) closeFilmModal(true);
        if (!$('#syncModal').hidden) $('#syncModal').hidden = true;
      }
      if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement?.tagName || '')) {
        const search = $('#app .search-input');
        if (search) { e.preventDefault(); search.focus(); }
      }
    });

    window.addEventListener('hashchange', handleRoute);

    $('#tabsBar').addEventListener('click', e => {
      const el = e.target.closest('.tab');
      if (!el || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (el.getAttribute('href') === location.hash) scrollToViewTop(); // already here: no hashchange fires
      else tabTapped = true;
    });
    window.addEventListener('resize', centerActiveTab);
    document.fonts?.ready.then(centerActiveTab);

    // Another tab of this browser saved an edit: pick it up here so neither tab overwrites the other
    window.addEventListener('storage', e => {
      if (e.key !== STORAGE_KEY || !state.raw) return;
      state.edits = loadEdits();
      rebuildData();
      if ($('#filmModal').hidden && $('#syncModal').hidden) renderCurrentTab();
    });
  }

  async function boot() {
    initTheme();
    bindGlobals();
    try {
      const res = await fetch('./data.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.raw = await res.json();
      rebuildData();
      handleRoute();
    } catch (err) {
      console.error(err);
      $('#app').innerHTML = `<div class="empty-box"><strong>Could not load data.json.</strong><br>Preview with a local server (<code>python -m http.server</code>) instead of opening the HTML file directly.</div>`;
    }
  }

  boot();
})();
