# MacroScale

A gram-first, Cronometer-inspired calorie and macro tracker built for weighing food on a kitchen scale. Plain HTML, CSS, and JavaScript with no build step — all logs, custom foods, recipes, and targets stay in your browser's `localStorage` and can be exported to JSON or CSV anytime.

## Features

- **Gram-first logging (`#diary`)**: Search 142 built-in whole foods (including raw vs. cooked weights), custom foods, and recipes. Defaults to grams with quick scale presets (`50g`, `100g`, `150g`, `200g`, `+10g`, `+25g`), plus `oz`, `lb`, and household serving conversions.
- **Faster repeat logging**: A food you have logged before opens at the last amount used, the meal is picked from the time of day, and search understands plurals and common alternate names ("eggs", "yoghurt").
- **Safer edits**: Removing an item or copying the previous day can be undone, copying the same day twice asks first, and a page left open overnight moves to the new day when you return.
- **Macros & key micros**: Tracks calories, protein, carbs (and net carbs), fat, fiber (goal), sodium (limit), and sugar (limit), alongside daily body weight weigh-ins.
- **Custom foods (`#foods`)**: Enter values straight from a Nutrition Facts label; automatically normalized to per-100g while saving the label serving as an option.
- **Cooked-weight recipes (`#recipes`)**: Weigh raw ingredients once, enter the total cooked dish weight (or servings), and scoop/log exact gram portions later.
- **Trends (`#trends`)**: 7-, 14-, and 30-day calorie, protein, and body weight charts rendered as offline SVGs.
- **TDEE & macro calculator (`#targets`)**: Mifflin-St Jeor BMR/TDEE calculator with imperial/metric toggle, manual target overrides, JSON backup/restore, and diary CSV export.

## Data Sources

- Built-in per-100g food values are reference averages sourced from [USDA FoodData Central](https://fdc.nal.usda.gov/) (Foundation Foods & SR Legacy). Packaged brands and cooking yield vary, so custom foods and cooked-weight recipes are supported for higher precision.
- BMR and TDEE calculations are estimates based on the [Mifflin-St Jeor equation](https://pubmed.ncbi.nlm.nih.gov/2305711/) (1990) with standard activity multipliers.
