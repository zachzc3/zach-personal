# Coach

A weekly read on weight, steps and calories, aimed at slow fat loss while keeping muscle. Plain HTML, CSS and JavaScript with no build step. It is a separate site from [MacroScale](../macro-tracker/) and [SETLOG](https://github.com/zachzc3/SETLOG), and the three share data.

## What it shows

- **This week**: at most two suggestions. Advice about weight and steps waits until the data is less than 14 days old.
- **Suggested daily target**: calories and macros, with a button that sends them to MacroScale.
- **Weight, body fat, steps, and eaten minus burned**, plus weight and steps charts for 4 weeks, 3 months or 1 year.

- **Measurements**: waist, hips, chest, upper arm, thigh and neck. The waist figure compares the latest size with the oldest one in the 90 days before it.
- **Backup reminder**: shows after 3 days of data with no backup, then when the last one is 7 days old and something has changed. "Remind me later" hides it for 3 days. MacroScale has its own reminder and file.
- **Blood pressure**: the average of the 7 days up to the last reading, its range, and a daily chart. A last reading above 180/120 in the past week shows what to do next.

## Getting data in

- **Scale (VeSync)**: the CSV exported by the scale's app. The first weigh-in of each day is used. Units are read from the file and never guessed.
- **Apple Health**: the zip from Health's Export All Health Data, or its `export.xml`. It is read in pieces on the device. It fills in past weight, body fat, BMI, waist, blood pressure, steps, sleep, resting heart rate and calories burned, and never changes a value already saved. The day of the export is skipped for daily totals because it isn't over.
- **Garmin**: the full account export zip, or its `UDSFile` JSON files. Only the daily summaries are opened. Days the watch didn't cover in full are skipped.
- **Tape measure (Arboleaf)**: typed in on the page. No file export was found. Store listings say the app sends waist to Apple Health, so the Shortcut can bring that in.
- **Blood pressure (iHealth)**: typed in, or a CSV with a date and systolic and diastolic columns. The reader is flexible about headings, but hasn't been tried with a real iHealth file.
- **iPhone Shortcut**: opens `coach/#add?steps=&weight=&waist=&sys=&dia=&pulse=` and Coach saves the numbers. Steps count for yesterday and the rest for today. Blank or zero values are left out, and odd ones are refused with a message. The part after `#` isn't sent to the web server, and Coach removes it from the address after reading it. Any link in this form adds numbers, so there is an Undo. The setup steps are on the page. `parseLink` in `health.js` does the reading.
- **Pasted text**: the same columns as a CSV.
- **Any CSV** with a Date column and a Steps, Weight (lb/kg), measurement (in/cm) or blood pressure column.

## How it connects to MacroScale

Both sites are on the same web address, so they can read the same browser storage. The [Fitness](../fitness/) sign-in copies it to other devices.

- Coach writes only `coach_v1`. It reads the food log, typed weights and targets from `macroscale_v1`.
- MacroScale writes only `macroscale_v1`. `syncFromCoach` in its `app.js` picks up scale weights and new targets from `coach_v1`.
- SETLOG reads both. Its Body view adds typed weight, waist and blood pressure to `coach_v1`, and never changes `macroscale_v1`.
- A weight typed or cleared in MacroScale wins over the scale file.
- Without that sign-in, all three must be opened in the same browser on the same device. Home screen icons on an iPhone keep separate storage.

## Privacy

Health data stays in the browser unless you sign in, which stores it in a private database ([how](../fitness/README.md)). Never commit scale, Garmin, blood pressure or backup files to this repo.

## How the numbers work

These are estimates, not medical advice.

- **Calories burned**: with 20 full days of food logs in the last 28 and regular weigh-ins, this comes from what was eaten and how weight changed, at about 7,700 kcal per kg. Until then it is Garmin's 28-day average.
- **Calorie target**: 10% below calories burned and not under 1,500, rounded to 50. If BMI is under 20, the target holds weight instead.
- **Protein**: 0.85 g per pound of body weight. Fat is 27% of calories, and carbs are the rest.
- **Full food day**: 800 calories or more. Today is left out because it isn't finished.
- Blood pressure ranges come from the [American Heart Association](https://www.heart.org/en/health-topics/high-blood-pressure/understanding-blood-pressure-readings), checked December 22, 2026. Only a doctor can diagnose high blood pressure.
- Body fat and muscle are the scale's own estimates.

The 10%, 0.85 g and 27% figures are judgment calls based on common guidance. They are set in `health.js`.

## If a save fails

A change that can't be saved is undone on the page, and the message says so. If the saved data can't be read, Coach leaves it alone, saves nothing over it and offers it as a download. Only a backup file you confirm replaces it. Fields added by a newer version are kept.

Test: `node --test coach/save.test.mjs`, using made-up data and no network.
