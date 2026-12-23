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
- **A lock file's All N** (U91): LockCard.tsx lists `lockAll` (shared/lockDiff.ts: `lockOrder`'s risky, major and direct
  first, then every other change in the file's order), so opening the whole list keeps the ones to check on top; each
  of those rows (`lockOdd`) is tinted with `--error` (`.lock-odd`).
- **A bot's Artifacts, in place** (F51): BotTabs.tsx' Artifacts tab opens a text, Markdown, JSON, picture or video file
  above its list (`ArtBody`): Markdown drawn (MarkdownView's `Markdown`), JSON as JsonView's tree (lazy: with the first
  one), *Rendered* or *Raw*, Copy (Copied for 1.5 s), Expand (the same in a Modal), Show in Finder, ‹ › among the ones it
  opens in place. The viewer takes the focus as a file opens (U99): ← → step, Esc closes the file, not the page; a field, a
  video, the JSON tree and Expand keep their keys.
  The daemon's `botArtifactRead` (API 391) gives a picture or a video as a data URL (MEDIA_TYPES, IMAGE_MAX, MEDIA_MAX),
  a .pdf as its pages (F58, API 414, cap `bot.pdf`: pdf.ts, `PdfView` lazy and without its notes; one that can't be drawn: why),
  only from its roots after realpath, never .vault or .laki-secrets (`artNo`). An .html opens only in BotPageModal's
  sandboxed frame.
- **The talk pill when listening ends by itself** (B26): floater.ts' talk page sends laki-speech's `final` and `end`
  through shared/talk.ts `talkStopped(phase, kind, text, partial)`: while writing, its own end as before; while still
  recording (rec, speak) it stopped by itself, so the tick and limit timers, the mic and the red dot go, then what it
  heard is written down (`end`), or the pill says the mic stopped and closes (or goes on in a conversation). main's
  `talk-listen-stop` with nothing listening any more sends an `end` for a keep, so the pill is never left writing.

