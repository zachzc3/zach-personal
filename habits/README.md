# Daily Habits

## What it is
A personal daily habit checklist that runs in the browser. It's one file, `index.html` (HTML + CSS + vanilla JS). There's no build step, no dependencies and no backend. To run it, open the file in a browser. Data lives in `localStorage`.

## Features (working today)
| Area | Behavior |
|---|---|
| **Today** | Scheduled habits for the selected date. A goal of 1 shows a checkbox; a goal above 1 shows a −/+ counter with a mini progress bar. Day progress bar. ‹ › arrows go to past days (no future days). Lists habits that aren't scheduled that day. |
| **Scheduling** | Each habit repeats on chosen weekdays (`days`: 0=Sun…6=Sat). A habit only counts from its `created` date onward. |
| **History** | 20-week heatmap (GitHub-style), for all habits or one habit. Clicking a cell opens that date in Today. Shows perfect-day and tracked-day counts. |
| **Stats** | Last-7-day average compared with the previous 7 days, a 7-day bar chart, and per habit: this week done/scheduled, 30-day %, current streak and best streak. |
| **Habits** | Add, edit, delete and reorder. Fields: emoji, name, goal, unit, reminder time, repeat days. |
| **Reminders** | Checked every 20 seconds. Fires within 5 minutes of the set time if the habit is scheduled and not done, at most once per day per habit (tracked in memory). Uses the Notification API when allowed, plus an in-page toast. |
| **Backup** | Export and import the full state as JSON. |
| **Midnight rollover** | If the page stays open past midnight, Today moves to the new day. |

## Data model (`localStorage["habitTracker.v1"]`)
```js
{
  habits: [{ id, name, emoji, goal /* int ≥1 */, unit, days /* [0-6] */, reminder /* "HH:MM" | "" */, created /* "YYYY-MM-DD" */ }],
  log: { "YYYY-MM-DD": { [habitId]: count } }   // count 0 is deleted, as are empty days
}
```
- Dates are **local** `YYYY-MM-DD` strings (`key()`, `parseKey()`). Don't switch to UTC/ISO.
- A habit is "done" when `count >= goal`. Day % is the average of `min(count/goal, 1)` over scheduled habits.
- A streak counts consecutive *scheduled* days that are done. If today isn't done yet, the streak doesn't break.

## Code layout (inside `<script>`)
`Data` (date helpers, seed, load/save) → `Logic` (scheduled, counts, streaks, stats) → `Views` (`renderToday/History/Stats/Habits`, each returns an HTML string) → `render()` → `Events` (one delegated `click`/`submit`/`change` handler using `data-action`) → `Reminders` and the timers.
UI state: `view`, `viewDate`, `editingId`, `historyHabit`. Every change calls `save()` and then re-renders everything with `render()`.

## Constraints (please keep)
- Stays a **single file with no dependencies** that works when opened via `file://`.
- Don't break existing saved data. If the schema changes, bump the key or migrate inside `load()`.
- Escape all user text with `esc()` before it goes into HTML.
- Dark theme uses the CSS variables in `:root`. Keep the UI simple and work on mobile widths.

## Known limitations
- Reminders only work while the tab is open. There's no background or push notification.
- Data is per browser. No sync, so nothing on the phone.
- Changing a habit's days or goal also changes how *past* days are judged; there's no history of past settings.
- `bestStreak()` walks every day since `created` on each Stats render. That's fine for now but O(days × habits).
- No automated tests.

## Suggested next tasks (pick or confirm with the owner)
1. **Code review:** bugs, edge cases (DST, midnight, editing days/goal, import validation), accessibility (labels, focus, keyboard, ARIA on the heatmap/checkboxes).
2. **Tests:** pull the pure logic (`scheduled`, `streak`, `bestStreak`, `dayPct`, `rangeStats`) into testable functions and add a small test file. No framework needed, or plain `node --test`.
3. **PWA:** add a manifest and service worker so it installs on a phone and works offline. That needs hosting over HTTPS (for example GitHub Pages).
4. **Nice to have:** a short note per day, a light/dark toggle, editable `created` date or backfilling, "skip/rest day" so a day doesn't break a streak.

## Definition of done for any change
Still opens and works from `index.html` with no console errors. Existing `localStorage` data still loads. Today, History, Stats and Habits all still work. Briefly explain what changed and why.
