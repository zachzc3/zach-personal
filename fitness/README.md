# Fitness

One app for food, workouts and body numbers, linked between phone and computer with one private login.

It joins three pages that still work on their own: Food ([MacroScale](../macro-tracker/)), Workouts ([SETLOG](https://github.com/zachzc3/SETLOG)) and Body ([Coach](../coach/)). `index.html` here is **Today**: food against target, body averages, a form for new readings, and steps by hour. `bar.js` puts the same menu and sign-in on every page.

## Set it up

It uses the Supabase project SETLOG already has.

1. In that project's SQL Editor, run all of `supabase/schema.sql`. It adds one table and doesn't touch SETLOG's old one. The result should list `fit_items` (and `kv_store`, if SETLOG's old sync was used) with `protected` = true.
2. Under Authentication, check that your login exists, and turn **off** new user signups.
3. Put the Project URL and the publishable key in `config.js`. That key is meant to be public. Never put a secret or `service_role` key there.
4. Publish this repo and SETLOG together, then sign in once in each browser or Home Screen icon. An iPhone icon keeps its own storage, separate from Safari.

With `config.js` blank, everything stays in the browser and there is no sign-in button.

## How syncing works

- Each browser keeps a full copy, so logging works with no signal. It syncs after a save, when the page is opened or shown again, and every 30 seconds while it's open.
- Data is split into small items, such as one food entry, weigh-in or workout. Only changed items are sent, so two devices can log at the same time.
- A day of body data is compared field by field, so steps from the phone and a run typed on the computer are both kept. Lists of cardio and lifting are combined.
- If the same field, or the same food entry or workout, was changed in two places, the version on the device that syncs last is used and the other is kept on that device. The sync button then says Check and offers both. If one device deleted something and the other edited it, the edit is kept.
- A save never overwrites a change that reached the server after this device last looked. It reads the change first and combines the two.
- On a first sign-in, both sides are combined. Where they disagree about the same item or setting, the online version wins. A copy from before that is kept, and can be downloaded from the sync button.
- It asks before removing things everywhere if more than 20 items and over 30% of the food, body or workout data disappear, or if every item of one kind does, such as all measurements. It says what and which dates. A yes covers only what was shown.
- If there's no room for the copy made before a first sync, it stops and changes nothing.
- SETLOG's earlier cloud copy (`kv_store`) is brought over at the first sign-in and never changed.
- When a new kind of data is added, as vitamins were, each device reads everything again once. An older cached page skips kinds it doesn't know but counts them as seen.
- Themes, backup reminders and the Claude API key in the Workouts settings stay on each device. Daily Habits isn't included.
- Deleted items stay in the table, marked as deleted, so other devices hear about it. Their contents are cleared.

## Backup and restore

`backup.html` makes one private file with everything the app syncs, and restores it. It leaves out the login, the API key and each device's own settings.

- A file is checked completely before anything changes, and the page shows how many items of each kind would be added, changed or removed.
- "Add what's missing" never changes what's already there. "Replace with the file" does, and synced devices follow.
- What was there before is copied first. If the restore fails or the page closes partway, it's put back. "Undo it" puts it back later, until the next restore.
- Backups made by the Food, Body and Workouts pages still go in on those pages.

## Health numbers from an iPhone Shortcut

`supabase/shortcut.sql` adds a small receiver to the same project, so a Shortcut can save steps, weight, blood pressure, sleep, resting heart rate, calories burned and body fat without opening a page.

- Run it in the SQL Editor after signing in to the app once. The first run shows a private key, one time. Running it again keeps that key. The top of the file says how to replace a lost one. Never put the key in this repo or any page.
- The Shortcut sends a POST with a JSON body to `<project URL>/rest/v1/rpc/fit_send?apikey=<publishable key>`. The text fields are `key`, `date` (the phone's current date), `steps` and `weight`. The rest are optional: `weighed` (when the weigh-in happened), `times` and `counts` (the start time and count of each piece of yesterday's steps, one per line), and `sys`, `dia` and `bptimes` (the top number, bottom number and time of each blood pressure reading, one per line and in the same order). The reply is a sentence to show on the phone.
- Steps are saved for yesterday and weight for today. Weight is in pounds unless it ends in `kg`. Blank and zero values are left out.
- More optional fields: `fat` (today's body fat percentage), `rhr` (yesterday's resting heart rate), `active` and `resting` (yesterday's calories burned, one line per piece), and `sleep`, `sleepstart` and `sleepend` (the stage, start and end of each piece of sleep in the last 2 days).
- Steps, sleep, resting heart rate and calories burned can cover the last 7 days, so a missed day fills itself in. Then `rhrtimes`, `activetimes` and `restingtimes` are needed too (the start date of each number), and `steps` is ignored because each day is added up from `times` and `counts`. The oldest day is skipped because it may be cut short, and an earlier day is only filled in or raised, never lowered.
- Last night is the longest sleep that ended today, so naps aren't counted. It's saved with the day before it, next to that day's steps. Garmin doesn't pass its sleep score to Apple Health, so that is typed in on Today.
- Calories burned need both kinds, and are left out if the day looks incomplete.
- The pieces are saved as 96 quarter hours and shown by hour on Today. They're left out if they don't add up to the total.
- A weight more than 20% away from the last one is refused. Steps from a Garmin file are kept over the Shortcut's.
- Blood pressure readings can be up to 31 days old. Sending one again doesn't duplicate it, and one deleted in the app stays deleted. If the three lists don't line up, none of them are saved.
- The key can only add these numbers. It can't read anything. Only a scrambled copy is stored.
- iPhones block Health data while locked, so run it at a moment when the phone is in use, such as when the scale app closes.

## Cardio

Runs, rides, stairs, sports and other cardio are kept on their day, from an Apple Health export, the Shortcut or typed on Trends.

- When two apps recorded the same time, one is kept: Garmin, then a watch, then Strava.
- Garmin files lifting under HIIT, so its HIIT is saved as lifting. On the Calendar, "It was HIIT" switches one to cardio and "It was lifting" switches it back.
- Walks are listed but not added to cardio minutes, because steps already cover them.
- Shortcuts has no action of its own for workouts. The free Actions app adds Find Workout. The optional fields are `cardio`, `cardiostart` and `cardioend` (type, start and end, one line per workout), plus `cardiosource` and `cardiodistance`, which are used only if every workout has one. Up to 31 days can be sent, and sending a workout again doesn't duplicate it.

## Calendar

`calendar.html` shows a month at a time from what the other pages save. Days are marked L for lifting, C for cardio and W for a weigh-in, or shaded by sleep, steps or cardio. Tap a day for everything on it. The address keeps the day and view, such as `calendar.html#2026-03-14,sleep`.

- Sleep is shown on the day you woke up, as Apple Health does.
- Lifting from an Apple Health export has only a time and length. A workout logged in Workouts on the same day is shown instead.

## Trends

`trends.html` has the weekly check-in, charts, the last 7 days and cardio. The charts cover weight, body fat, sleep, sleep score, steps and resting heart rate, over a month, 3 months, a year or everything, and the address keeps the choice, such as `trends.html#3months`.

- Lines are the average of the 7 days up to each reading. Sleep, steps and heart rate need 3 of those 7 days. A line breaks where more than 14 days are missing, so a gap never looks like a trend.
- Ranges over about 3 months leave out the single-day dots, and their tables show a row a month.
- Body fat is the scale's estimate.

### Marked days

"Mark a day on the charts" adds a labelled line for something that explains a change, such as an injury or a trip. It shows on every Trends, Body, Food and Workouts chart that covers the day, and between the two nights in Bedtime and sunrise. Up to 20 are kept with the body data as `events`, so they sync privately, go in the backup and aren't in this repo. `marks.js` draws them, and Workouts loads it from here for its Progress charts.

### What helps you sleep

Compares nights from the last 12 months by bedtime, workout or not, when the last workout ended, and weekend or weeknight.

- A group needs 10 nights, and its score needs 10 scored nights. Smaller groups are named but not shown.
- A difference is called out only if it's more than 2.8 times its standard error, points the same way in the earlier and later half of the nights, covers at least 6 weeks, and is at least 10 minutes of sleep (15 between bedtimes) or 2 points of score. The error is worked out week by week, because nights in one week tend to be alike.
- Walks and unconfirmed HIIT don't count as workouts. A workout without a time is left out of the comparison by finish time.
- The bedtime goal is saved with the body data as `sleepGoal`. Today counts the last 7 days, and only nights with sleep recorded.

### Bedtime and sunrise

A row for every night of a month, from falling asleep to waking up, with the sunrise where you were. The address keeps the month, such as `trends.html#year,2026-08`.

- Sunrise is worked out in `places.js` by [NOAA's method](https://gml.noaa.gov/grad/solcalc/calcdetails.html), so nothing is looked up online.
- Home and trips are set under "Where you were". They're saved with the body data, so they sync privately and aren't in this repo.
- An Apple Health export writes every time in the zone the phone was in on the day of the export. Nights, cardio, lifting, weigh-ins and blood pressure from one keep that zone (`off`, minutes from UTC), so they can be shown on the clock where you were. Each stays on the day it was saved with, so something done after midnight there says so. The Shortcut sends local time already.

## Workout plan

"Workout plan" opens a form in Workouts to pick a template for each weekday. On a planned day, the button on Today starts that template. On other days a line says what's next, or what's still open from earlier in the week.

- Weeks run Monday to Sunday, and the plan repeats.
- A planned workout is done when its template was finished on any day that week, or when any other workout was done on its day.
- The days are kept on the templates as `days`, so they sync and are backed up with them. `plan.js` works out the week, and Workouts loads it from here.

## Adding numbers by hand

On Today, weight and sleep score are at the top of Body, because the sleep score never arrives by itself. Blood pressure, pulse and waist open underneath, and tapping one of their cards opens them too.

## When nothing new arrives

Today shows a notice when the newest steps are from more than two days ago, after a sync has finished. Usually Garmin Connect hasn't synced, so the Shortcut has nothing to send. Hide keeps it away until newer steps arrive and then stop again. It only appears for someone whose steps come from the Shortcut.

## Weekly check-in

It compares the last 7 full days with the 7 before, and the arrows go back through earlier weeks. Food averages only use days with at least 800 calories logged. A change is shown only with 3 days in both weeks. The one thing to work on is picked in this order: sleep under 7 hours ([CDC](https://www.cdc.gov/sleep/about/index.html)), food logged on fewer than 4 days, protein under 90% of target, steps missing on more than 3 days (which means the phone isn't sending), no workouts, then steps down by more than 15%. A number that stopped arriving shows the date of its newest value. The 800 is this app's own guess at a fully logged day.

### Copy my week

Copies the week being shown as plain text, to paste into a chat with an AI: targets, averages against the week before, each day, lifting with the best set and the time before, cardio, blood pressure and waist. It says what wasn't recorded. It leaves out names, places and logins, and the page sends it nowhere. `week.js` writes it.

## Fat loss check

On Trends, it reads weight, waist and lifts over the last 8 weeks together and says what they fit, such as losing fat while keeping muscle. It is a best guess, and it says what's missing instead of guessing when there isn't enough. `fatloss.js` works it out.

- **Weight:** a straight line through weekly averages, from at least 8 weigh-ins in 4 different weeks, spanning 4 weeks or more, the newest within 14 days. Steady is under 0.1% of body weight a week and fast is over 1%, the same as Body. The 1% sits between the 0.7% and 1.4% a week compared in [Garthe and others, 2011](https://pubmed.ncbi.nlm.nih.gov/21558571/), a study of 24 athletes.
- **Waist:** the same kind of line through at least 4 measurements. Under half an inch (1.27 cm) counts as steady.
- **Lifts:** the best set of each workout as an estimated one-rep max (Epley: weight × (1 + reps ÷ 30)), then the median of the last 4 weeks against the 4 before. A lift needs 2 workouts in each, and 3 lifts are needed. Under 5% is steady for one lift, and under 3% for the median of all of them. Assisted lifts, warm-ups and sets over 15 reps are left out.

The waist and lift cutoffs are this app's own guesses. A weight or waist line also has to differ clearly from flat (Student's t, 98% for weight and 95% for waist), so ordinary ups and downs aren't called a change. `fatloss.test.mjs` measures how often that happens on made-up data.

## Vitamins

A checklist on Today for whatever you add, once a day each. The arrows go back 6 days for something you forgot to tick. Under each name is how many of the last 7 days it was taken, or fewer for something new, and today only counts once it's ticked. Removing one hides it and keeps its history, and adding the same name again brings it back. When everything for today is ticked, the section shrinks to one line, and Show opens it again. It only keeps track, and says so: it gives no advice on doses or mixing. It has its own saved record, `vitamins_v1`, because putting it with each day's steps would make Body think newer steps had arrived.

## Older history

The Coach page reads an Apple Health export or a full Garmin export, and the result syncs like everything else.

Garmin's export has nights and steps that never reached Apple Health. It adds missing nights and sleep scores, and replaces steps, resting heart rate and calories, except steps on days when the watch counted under 70% of what was already saved. Those days are listed on the page with both numbers, and nothing changes until you pick Garmin's. Exactly double usually means Apple Health counted twice, so those can be switched together.

## Privacy

- Each account can only reach its own rows, and signed-out visitors get nothing. Someone without a login keeps everything in their own browser.
- All `zachzc3.github.io` sites share browser storage, so code on any of them could read the saved sign-in. Don't add untrusted scripts to them. Every page lists the only addresses it may contact in its Content-Security-Policy tag, so a new library or service has to be added there too.
- Supabase's free plan pauses a project after about a week without use. The data on each device still works, and syncing returns once it's restarted from the dashboard.

## Files

| File | What it does |
|---|---|
| `app.js`, `styles.css` | Today. The greeting uses the name in the Workouts settings |
| `calendar.html`, `calendar.js` | Calendar |
| `trends.html`, `trends.js` | Trends |
| `sleep.js`, `habits.js` | Sleep shared by Today and Trends, and What helps you sleep with the bedtime goal |
| `nights.js`, `places.js` | Bedtime and sunrise, and where each night was |
| `marks.js` | Marked days on the charts |
| `sync.js` | Splits, merges and syncs the data |
| `bar.js` | The menu and sign-in on every page |
| `vitamins.js` | The vitamin checklist on Today |
| `fatloss.js` | The fat loss check |
| `week.js` | The text for Copy my week |
| `plan.js` | The weekly workout plan, shared with Workouts |
| `backup.html`, `backup.js` | Backup and restore |
| `sync.test.mjs`, `backup.test.mjs` | Tests with made-up data. Run `node --test fitness/*.test.mjs` |
| `config.js` | Project address and public key |
| `supabase/schema.sql` | Table and access rules |
| `supabase/shortcut.sql` | Receiver for the iPhone Shortcut |

To preview, run `python -m http.server` one folder above both repos, with SETLOG's folder named `SETLOG`.

Uses [supabase-js](https://github.com/supabase/supabase-js) 2.58.0 from jsDelivr with an integrity check. If the version changes, update the hash in `sync.js`.
