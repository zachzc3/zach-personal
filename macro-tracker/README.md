# MacroScale

A gram-first, Cronometer-inspired calorie and macro tracker built for weighing food on a kitchen scale. Plain HTML, CSS, and JavaScript with no build step — all logs, custom foods, recipes, and targets stay in your browser's `localStorage` and can be exported to JSON or CSV anytime.

## Features

- **Gram-first logging (`#diary`)**: Search 142 built-in whole foods (including raw vs. cooked weights), custom foods, and recipes. Defaults to grams with quick scale presets (`50g`, `100g`, `150g`, `200g`, `+10g`, `+25g`), plus `oz`, `lb`, and household serving conversions.
- **Faster repeat logging**: A food you have logged before opens at the last amount used, the meal is picked from the time of day, and search understands plurals and common alternate names ("eggs", "yoghurt").
- **Safer edits**: Removing an item or copying the previous day can be undone, copying the same day twice asks first, and a page left open overnight moves to the new day when you return.
- **Macros & key micros**: Tracks calories, protein, carbs (and net carbs), fat, fiber (goal), sodium (limit), and sugar (limit), alongside daily body weight weigh-ins.
- **Custom foods (`#foods`)**: Enter values straight from a Nutrition Facts label; automatically normalized to per-100g while saving the label serving as an option.
- **Scan a package**: Scan a barcode (camera, photo, or typed number) to look the product up in Open Food Facts, or photograph the Nutrition Facts panel to fill in the form. Scanned foods remember their barcode, so the next scan goes straight to logging.
- **Checks on scanned numbers**: Anything missing stays blank, doubtful readings are highlighted, and the app warns when protein, carbs, and fat don't add up to the calories. Always compare with the package.
- **Backup reminder**: The diary shows a reminder after 3 logged days with no backup, then when the last one is 7 days old and something has changed.
- **More than one tab**: A tab picks up what another tab saved before it saves anything itself, so an old tab can't erase newer entries.
- **Restoring a backup**: Shows what's here now next to what's in the file and asks first. Undo puts the old data back.
- **Meal ideas (`#meals`)**: 19 high-protein meals built from Trader Joe's and Sam's Club products plus basics. They are ranked by how well they fit the calories and protein left that day, flag meals that go over or are high in sodium (above 900 mg), and log every ingredient in one tap with Undo.
- **Shopping list (`#shopping`)**: Pick meals and how many times you'll make each. Ingredients are totaled by store with package counts, can be ticked off, and can be copied as text.
- **Cooked-weight recipes (`#recipes`)**: Weigh raw ingredients once, enter the total cooked dish weight (or servings), and scoop/log exact gram portions later.
- **Linked to [Coach](../coach/)**: Scale weights imported there fill in empty days here, and targets sent from there are applied with an Undo. Coach reads the diary to compare calories eaten and burned. Weights typed here always win.
- **Trends (`#trends`)**: 7-, 14-, and 30-day calorie, protein, and body weight charts rendered as offline SVGs.
- **Copy my week (`#trends`)**: Copies a plain-text summary of the last 7 finished days: calories, protein, weight, and steps from Coach. Averages skip days under 800 calories, gaps are stated, and the text only goes to the clipboard.
- **TDEE & macro calculator (`#targets`)**: Mifflin-St Jeor BMR/TDEE calculator with imperial/metric toggle, manual target overrides, JSON backup/restore, and diary CSV export.

## Scanning Notes

- `scan.js` holds the barcode and label code. It loads two pinned libraries from jsDelivr the first time each is used, so scanning needs a connection: [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0) and [barcode-detector](https://github.com/Sec-ant/barcode-detector) (MIT).
- Photos and video are processed on the device and never uploaded. Only the barcode number is sent, to Open Food Facts.
- The label reader is built for US Nutrition Facts panels. It works best when the panel fills the photo, flat and well lit. Small, curved, or crumpled labels often come back incomplete.
- `<1g` on a label is entered as 0.5 and highlighted. Labels in ml count 1 ml as 1 g.

## Meal Ideas Notes

- Products and meals live in `data/meals.js`. To add a meal, list food ids and grams; totals are always calculated from the ingredients.
- The suggested size for a meal splits what's left across the meals not logged yet: breakfast 25%, lunch 30%, dinner 35%, snacks 10%. This split and the 900 mg sodium flag are judgment calls.
- Weights are as bought: raw meat, dry rice, frozen vegetables.

## Data Sources

- Store product values are copied from the label on each product's page at [Trader Joe's](https://www.traderjoes.com/) and Sam's Club ([main site](https://www.samsclub.com/), [delivery site](https://instacart.samsclub.com/)), checked December 22, 2026. Every product links to its page. This site isn't affiliated with either store.
- Some Sam's Club listings omit the serving unit or weight. Grams for the pulled chicken, chicken bites, egg whites and Greek yogurt are estimated from package size and servings. Another listing gives the egg whites 25 calories a serving instead of 20. Trader Joe's lists no sugar value for the lentils, so it is stored as 0.
- Packaged food lookups come from [Open Food Facts](https://world.openfoodfacts.org/), available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). Anyone can edit it, so entries can be wrong or out of date.
- Built-in per-100g food values are reference averages sourced from [USDA FoodData Central](https://fdc.nal.usda.gov/) (Foundation Foods & SR Legacy). Packaged brands and cooking yield vary, so custom foods and cooked-weight recipes are supported for higher precision.
- BMR and TDEE calculations are estimates based on the [Mifflin-St Jeor equation](https://pubmed.ncbi.nlm.nih.gov/2305711/) (1990) with standard activity multipliers.
