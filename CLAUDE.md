# zach-personal

A set of small personal sites, one folder each, published with GitHub Pages at https://zachzc3.github.io/zach-personal/. The front page is `index.html`. A push to `main` publishes everything.

Read the folder's README before changing a site. Where it disagrees with this file, the README wins.

## Working with the owner

- For a big feature, show a short plan and one working sample first. For small changes, just do them.
- If a request is ambiguous, choose the sensible option and say what was assumed. Ask only when the answer would change the build.
- Explain results in plain language. Lead with what changed and the link to see it.
- Commit and push to `main` only when asked. "Publish it" or "make it live" counts as asking.

## Private: this repo is public

- Never commit health, fitness, food, finance or other personal exports, app backup files, `mine.json`, source spreadsheets, API keys or `*.key` files, or `raw/` and `cache/` downloads.
- What is typed into these sites stays in the visitor's browser. Don't send it anywhere without the owner's explicit approval.
- Check what is staged before every commit, and stage files by name.

## Fitness sites

- `macro-tracker/` (MacroScale, food log), `coach/` (weight, steps and measurements) and `habits/` (Daily Habits) are separate sites. Every site here shares one browser storage area, so each writes only its own keys.
- Never break saved data. If the format changes, migrate the old data when the page loads.

## Building

- Plain HTML, CSS and JavaScript. No framework or build step unless asked.
- Preview with a local server (`python3 -m http.server`).
- Every page must work at phone width (375 px): no sideways page scrolling, buttons big enough to tap, and nothing that depends on hover alone.
- Credit sources with links, label estimates, and never fill a gap with an invented number.
- Never rename the repo or change a published link without asking. A new site needs a line in the `SITES` list in `index.html`.

## Before saying it's done

1. Open the changed pages at phone and desktop widths, click through what changed, and check the console for errors.
2. Update the README if features or data changed.
3. After publishing, confirm the change on the live link.
4. Say what was checked, what couldn't be checked, and anything that looks weak.
