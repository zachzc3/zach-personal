# Coach

A weekly read on weight, steps and calories, aimed at slow fat loss while keeping muscle. Plain HTML, CSS and JavaScript with no build step. It is a separate site from [MacroScale](../macro-tracker/), and the two share data.

## What it shows

- **This week**: at most two suggestions. Advice about weight and steps waits until the data is less than 14 days old.
- **Suggested daily target**: calories and macros, with a button that sends them to MacroScale.
- **Weight, body fat, steps, and eaten minus burned**, plus weight and steps charts for 4 weeks, 3 months or 1 year.

## Getting data in

- **Scale**: the CSV exported by the scale's app. The first weigh-in of each day is used. Units are read from the file and never guessed.
- **Garmin**: the full account export zip, or its `UDSFile` JSON files. Only the daily summaries are opened. Days the watch didn't cover in full are skipped.
- **iPhone Shortcut**: copies yesterday's steps and today's weight as text for the Paste button. The steps are on the page.
- **Any CSV** with a Date column and a Steps or Weight (lb/kg) column.

## How it connects to MacroScale

Both sites are on the same web address, so they can read the same browser storage. There is no server.

- Coach writes only `coach_v1`. It reads the food log, typed weights and targets from `macroscale_v1`.
- MacroScale writes only `macroscale_v1`. `syncFromCoach` in its `app.js` picks up scale weights and new targets from `coach_v1`.
- A weight typed or cleared in MacroScale wins over the scale file.
- Both must be opened in the same browser on the same device. Home screen icons on an iPhone can keep separate storage.

## Privacy

Health data stays in the browser and is never uploaded. Never commit scale, Garmin or backup files to this repo.

## How the numbers work

These are estimates, not medical advice.

- **Calories burned**: with 20 full days of food logs in the last 28 and regular weigh-ins, this comes from what was eaten and how weight changed, at about 7,700 kcal per kg. Until then it is Garmin's 28-day average.
- **Calorie target**: 10% below calories burned and not under 1,500, rounded to 50. If BMI is under 20, the target holds weight instead.
- **Protein**: 0.85 g per pound of body weight. Fat is 27% of calories, and carbs are the rest.
- **Full food day**: 800 calories or more. Today is left out because it isn't finished.
- Body fat and muscle are the scale's own estimates.

The 10%, 0.85 g and 27% figures are judgment calls based on common guidance. They are set in `health.js`.
