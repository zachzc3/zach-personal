# Daily Habits

## What it is
A personal daily habit checklist that runs in the browser. The whole app is one file, `index.html` (HTML + CSS + vanilla JS). A few small files beside it make it installable. There's no build step, no dependencies and no backend. To run it, open the file in a browser. Data lives in `localStorage`.

## Features (working today)
| Area | Behavior |
|---|---|
| **Today** | Scheduled habits for the selected date. A goal of 1 shows a checkbox; a goal above 1 shows a −/+ counter with a mini progress bar. Day progress bar. ‹ › arrows go to past days (no future days). Lists habits that aren't scheduled that day. |
| **Scheduling** | Each habit repeats on chosen weekdays (`days`: 0=Sun…6=Sat). A habit only counts from its `created` date onward. Changing the goal or days applies from today; earlier days are still judged by the old settings. |
| **History** | 20-week heatmap (GitHub-style), for all habits or one habit. Clicking a cell opens that date in Today. Shows perfect-day and tracked-day counts. |
| **Stats** | Last-7-day average compared with the previous 7 days, a 7-day bar chart, and per habit: this week done/scheduled, 30-day %, current streak and best streak. |
| **Habits** | Add, edit, delete and reorder. Fields: emoji, name, goal, unit, reminder time, repeat days. |
| **Reminders** | Checked every 20 seconds. Fires within 5 minutes of the set time if the habit is scheduled and not done, at most once per day per habit (tracked in memory). Uses the Notification API when allowed, plus an in-page toast. |
| **Backup** | Export and import the full state as JSON. A backup is checked in full before it replaces anything. If saved data can't be read, a copy is kept and can be downloaded here. |
| **Midnight rollover** | If the page stays open past midnight, Today moves to the new day. Also checked when you return to the page and on every tap. |
| **Several tabs** | Changes made in one tab show up in the others, and are re-read before every save. |
| **Install and offline** | Installs to a phone or computer from the browser and opens offline. The Habits tab explains how. Online, it always loads the newest version. |

## Install files
- `manifest.webmanifest` and `icon-*.png`: the app's name, colours and icons.
- `sw.js`: the service worker. It covers only `habits/`. It loads `index.html` from the network first and uses the saved copy when offline or after 4 seconds. Change the number in `CACHE` when an icon or the manifest changes.
- Cache names start with `habits-`, because every site here shares cache storage.
- `index.html` skips all of this when opened as a file.

## Data model (`localStorage["habitTracker.v1"]`)
```js
{
  habits: [{ id, name, emoji, goal /* int ≥1 */, unit, days /* [0-6] */, reminder /* "HH:MM" | "" */, created /* "YYYY-MM-DD" */,
             past /* optional, oldest first: [{ until, goal, unit, days }]; until = last date it applied */ }],
  log: { "YYYY-MM-DD": { [habitId]: count } }   // count 0 is deleted, as are empty days
}
```
- `past` is only there once a goal or days have been changed. Use `rule(h, dateKey)` for the goal, unit and days on a date, not `h.goal` directly.
- `clean()` checks everything read from storage or a backup. Update it if the format changes.
- Data that can't be read is copied to `habitTracker.v1.unreadable.<timestamp>`.
- Dates are **local** `YYYY-MM-DD` strings (`key()`, `parseKey()`). Don't switch to UTC/ISO.
- A habit is "done" when `count >= goal` (the goal on that date). Day % is the average of `min(count/goal, 1)` over scheduled habits.
- A streak counts consecutive *scheduled* days that are done. If today isn't done yet, the streak doesn't break.

## Code layout (inside `<script>`)
`Data` (date helpers, seed, load/save) → `Logic` (scheduled, counts, streaks, stats) → `Views` (`renderToday/History/Stats/Habits`, each returns an HTML string) → `render()` → `Events` (one delegated `click`/`submit`/`change` handler using `data-action`) → `Reminders` and the timers.
UI state: `view`, `viewDate`, `editingId`, `historyHabit`. Every change calls `save()` and then re-renders everything with `render()`.

## Constraints (please keep)
- The app stays in a **single file with no dependencies** that works when opened via `file://`.
- Don't break existing saved data. If the schema changes, bump the key or migrate inside `load()`.
- Escape all user text with `esc()` before it goes into HTML.
- Dark theme uses the CSS variables in `:root`. Keep the UI simple and work on mobile widths.

## Known limitations
- Reminders only work while the page or app is open. There's no background or push notification.
- Data is per browser. No sync. Move it with a backup file. An app installed on an iPhone or iPad also keeps its own data, separate from Safari.
- Goal and day changes made before `past` was added can't be recovered, so those days are judged by the settings that were in place when it was added.
- `bestStreak()` walks every day since `created` on each Stats render. That's fine for now but O(days × habits).
- Tests cover the date, streak and data-checking logic only, not the screens.

## Suggested next tasks (pick or confirm with the owner)
1. **Accessibility:** labels, keeping focus after a tap, ARIA on the heatmap and checkboxes.
2. **Nice to have:** a short note per day, a light/dark toggle, editable `created` date or backfilling, "skip/rest day" so a day doesn't break a streak.

## Tests
Run `node --test habits/logic.test.mjs` from the repo root. It reads the code straight out of `index.html`, so the site stays a single file.

## Definition of done for any change
Still opens and works from `index.html` with no console errors. Existing `localStorage` data still loads. Today, History, Stats and Habits all still work. Briefly explain what changed and why.
