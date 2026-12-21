# Tokens, checks and polish (Dec 2026, second batch)

- **Every style sheet checked** (E22): test/css.test.ts finds the renderer's top-level `*.css` itself (`PAGES`: all but
  the core ones each test names, `CORE`), so a new sheet is held to the V2 tokens (space, corners, shadows, stacking,
  type: weights 400, 600, 700), the font-size scale, the `:has()` rules and the hover-for-every-arrow rule as it lands.
  And every `var(--name)` with no fallback must name a property something sets: a rule's `--name:`, a string `'--name'`
  in the code (a style, `setProperty`), or a template's prefix (`--ph-${…}`). What it caught: `--text` (now `--fg`),
  `--font` (`--ui-font`), `--purple` (`--tc-purple`), `--raised` (`--hover`) and `--r-lg` (`--r-l`).
- **A bot's spend, out of the way** (U89): the Bots page shows no dollar amounts (the status bar's total, the digest's,
  the Board cards', the header badge) unless a bot is over its spend a day (the header's red badge, the over-cap words).
  Its ⋯ (and a row's right click) › *Spend & details*: a dialog with BotTabs.tsx `BotCost` (today and this month, its
  asks and its workspaces), its spend-a-day bar, *Open in Usage* and *Its Settings*. Settings › Limits keeps `BotCost`.
