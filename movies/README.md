# Zach’s Movie Ratings

Personal movie ranking ledger built around two 1–10 axes—**Rewatchability** and **Movie Quality**—averaged into an overall score and 1–10 tier, synced against [@LiterallyZach on Letterboxd](https://letterboxd.com/LiterallyZach/), compared against **Letterboxd** and **IMDb** community ratings, and charted across chronological movie **Series / Franchises**.

## Features

- **Ranked Library (`#library`)** — Search and filter by tier, genre, or decade; sort by rank, Rewatchability, Quality, Rewatch-vs-Quality gap, or disagreements with Letterboxd and IMDb; toggle between Ledger and Poster Grid views.
- **Missing Ratings (`#missing`)** — Lists every film logged on [Letterboxd](https://letterboxd.com/LiterallyZach/films/) that still needs Rewatchability and Movie Quality scores (*Not in Sheet* vs *Unrated in Sheet*), plus workbook films not on Letterboxd, with inline 1–10 sliders to rate right away.
- **Genres (`#genres` / `#genres/<slug>`)** — Opens on a comparison of every genre: average, Rewatchability vs. Quality, top 3 posters and hit rate (share of films scored 8.5+). Genres with fewer than 10 rated films are listed separately as small samples. Each genre has its own page with a 1–10 score chart and within-genre rankings.
- **Genre pairs (`#genres/pairs` / `#genres/<slug>+<slug>`)** — Best and worst genre combinations (10+ rated films), a clickable grid of every pair, and a page for each pair such as `#genres/comedy+crime`.
- **Series (`#series` / `#series/<slug>`)** — Chronological premiere-order charts for 90 franchises (Star Wars, Harry Potter, Middle-earth, MCU, Batman, Toy Story, The Hunger Games, etc.) tracking your Average, Rewatchability, Quality, Letterboxd community (×2), and IMDb over each release.
- **Me vs. Crowd (`#crowd`)** — Measures how different you are from Letterboxd and IMDb (mean bias, average absolute gap, correlation `r`, agreement bands, scatter plot, biggest hot takes, and split decisions where Letterboxd and IMDb disagree).
- **2D Matrix (`#matrix`)** — Interactive 1–10 × 1–10 Rewatchability vs. Movie Quality scatter plot with quadrants and top comfort-rewatch / one-time-masterpiece lists.
- **1–10 Tiers (`#tiers`)** — Mirrors the workbook's `10` through `1` sheets in 0.05-step score bands.
- **Top 100 Classics (`#top100`)** — Progress tracker across AFI (1998), AFI (2007), The Hollywood Reporter (2014), and IMDb Top lists.
- **Stats (`#stats`)** — Top 4 Favorites showcase, Me vs. Letterboxd vs. IMDb rating distributions, decades, top directors, genre averages, and runtime stats.
- **Adding Movies & Updating Live** — Click **+ Rate Film** or rate any missing movie, then open **Sync / Export**. **Publish Edits to GitHub** uses an optional fine-grained personal access token kept only in your browser's `localStorage`. It applies this device's edits to the newest published copy, so an old tab can't overwrite newer ratings, and asks which rating to keep if the same film was changed in both places.
- **Excel download** — **Download Excel File** produces an `.xlsx` laid out like the workbook's **All Movies** sheet, formulas included, plus a **Changes** sheet. Paste it over **All Movies** (Paste Special → Formulas and number formats) and the workbook's tier, statistics and Top 100 sheets recalculate. Built by `xlsx.js`, with no libraries.
- Also in **Sync / Export**: import fresh Letterboxd `watched.csv` / `ratings.csv` exports, or download `data.json` / CSV backups.

On phones the tab bar stays pinned to the top and keeps the current tab in view, and the summary stats are one swipeable row shown only on the Library.

## Data Sources

- **Personal ratings workbook (`Movie_Ratings.xlsm`)** — Rewatchability, Movie Quality, runtimes, genres, directors, IMDb ratings, and the Top 100 classics tracker (source spreadsheet kept local, not committed).
- **[Letterboxd — @LiterallyZach](https://letterboxd.com/LiterallyZach/)** — Watched film list (883 films), personal star ratings, Top 4 favorites, recent RSS diary dates, poster artwork, and Letterboxd community aggregate ratings (synced 2026-12-22).
- **[IMDb Non-Commercial Datasets (`title.ratings.tsv.gz`)](https://developer.imdb.com/non-commercial-datasets/)** — Official IMDb community ratings and vote counts used to fill in Letterboxd-only films and power crowd comparisons.
- **Canonical Top 100 lists** — [AFI's 100 Years…100 Movies (1998 & 2007)](https://www.afi.com/afis-100-years-100-movies/), [The Hollywood Reporter's 100 Favorite Films (2014)](https://www.hollywoodreporter.com/lists/100-best-films-ever-hollywood-favorites-818512/), and [IMDb Top 250](https://www.imdb.com/chart/top/).

## Rebuilding `data.json`

Ratings published from the website land on GitHub first, so pull before rebuilding (the script stops if you forget). From `zach-personal/movies/`:

```powershell
git pull
python build/build.py --workbook path\to\Movie_Ratings.xlsm --dry-run
python build/build.py --workbook path\to\Movie_Ratings.xlsm
```

`--dry-run` lists what would change without writing anything. Add `--letterboxd-csv path\to\letterboxd-export\` to bring in a new Letterboxd export. Letterboxd, poster and IMDb data that isn't supplied is carried over from the current `data.json`.

**Website ratings are kept.** Each film in `data.json` stores the scores the workbook had at the last rebuild (`wb`), so the script can tell which side changed. If both changed the same film differently, it writes nothing and lists those films; fix them in the workbook, or rerun with `--prefer site` or `--prefer workbook`.

Preview locally:

```powershell
python -m http.server 8000
```
