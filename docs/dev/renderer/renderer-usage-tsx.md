- **`Usage.tsx`**: the status bar's first item, the plan-limits ring (in the theme's `--accent`, then `--waiting` and `--error`; `UsageButton`: each agent's first window, the shortest: 5-hour; the busier agent's, asked
  every minute; hidden while the daemon has none) and its popup: each agent's windows, bars, when they reset, then
  *Today* (the view's `today`: Meters, above).
  `USAGE_AGENTS` names the agents Settings › Appearance has switches for. `UsagePage` (⌘K, the popup's *By day and model*): the daemon's `usageDays` rows (each with its workspace) and `ai`
  (Laki AI's by `from`), one `Row` each (`src`: `ws:<id>` or `ai:<from>`); a bar a day stacked by agent in `SERIES` order,
  `COLOR`'s `--tc-*` (a filter never repaints one; Laki AI is `laki`), its legend; *Where it went* (`group` by `src`, a
  bar split by agent; the `WHERE_SHOWN` biggest, the rest under *n more*; none from a daemon before API 213); the models'
  table (`.usage-table .num`: right-aligned; the counters' rolling `Num` is `.num-roll`, a global `.num` turned cells into
  inline grids). Grok's and Antigravity's tabs are rows too (the daemon's `agentUsage.ts`: Grok's `usage.json` per turn
  at its own price, agy's conversation DB's steps, tokens only), so their filters and colors show once they've worked.
  *Cost per merged PR* (`PrCostSection`, API 251): the daemon's `prCosts` for the page's first and last day, three tiles
  (merged, the median cost and time to merge, not merged and their cost) and a table by agent; `prCostText`: *unknown*
  (no cost kept), *no price* or a *+* (some tokens unpriced, or made before the days kept); an older daemon: none shown.
  *Models* (`ModelScores`, API 286): `usageDays`' `models` in the page's days and its agent and model filters, summed by
  shared/scores.ts `scoresOf` (a row a project, agent and model): checks, first try, retries, merged, the middle merged
  PR's cost; a column's head (a button, `aria-sort`) sorts by it, again the other way.
- **`Help.tsx`**: the help page (⌘/, the sidebar's ?, ⌘K): keys (`keysOf`: Settings › Keys' in use, App's `kb`), status glyphs, where things are, the main CLI
  commands and recipes (`cli`: the app's command; `ship`: list `ship`), each section a `Sec` of `Item`s. Laid out
  like Settings (`.settings-nav`, `.help-nav`): a filter (focused as it opens, not on a touch screen; ⌘F or / goes to
  it; Esc clears it, then closes the page) keeps the rows with every word typed in their text (`textOf`) or `find`;
  the sections, the one in view lit (a scroll listener: the last whose top passed, the last at the bottom) with its
  named rows under it (chips on a phone); *The full guide* (`GUIDE`, from panels.tsx' `REPO`). Sections and named
  rows have stable ids, `help-<id>`, for a `laki://help#<id>` later. Keep it in step with the guide's keys and CLI
  recipes.
- **`src/shared/qr.ts`**: a QR encoder (byte mode, level M, versions 1–40, best mask), for the tunnel's link and the UI kit's `qr`. Its test
  compares a code with macOS CoreImage's (`test/qr.test.ts`).
- **`panels.tsx`**: the new-workspace page (ui.tsx's `Page`: over the main area, like Settings):
  `.nw-top`, a row of `.nw-pick` menus over the prompt for where it's made only (one row while it fits, else a second:
  no word cut short; the name's field gives, up to its words; the column is 860px): project and `place`
  in one menu (each sep indented under its project: `MenuItem` `indent`), *New worktree* / *Local* (`whereMenu`:
  `local`), base (`.nw-base`, typed or picked), name,
  and *More* (a race, and a typed model only after the model menu's *Another model…* or while one it doesn't list is set:
  one picker, not two). Then
  the prompt's card (`PromptInput` `lead`: who does it: the agent (`agentPick`, `.nw-agent` in its color; `OTHER_AGENTS`
  after the presets; each preset's line `presetSays`, Settings' default agent as a pill, *Make … the default* in the
  foot: `settingsSet` `agent`; a command or no agent: the card's only pick), model (`MODEL_SAYS`: claude's words and a
  cost pill), effort and permission mode (`PERMS`) menus, the template (`tplPick`); `tools`: ⚡ `.nw-fast` (`FAST`); then the mic and `send`, the round `.nw-send` (a race's count
  on it); too narrow, the picks wrap and the buttons and the send go down together, the compact window's too); a
  template's text as the card's last strip (`.template-preview`); `.nw-foot` under it (the keys, *Clear*);
  the last choices, `laki.newWs`; `images`: the menu bar's screenshots; while it's made, `.busy` fades the cards and
  `.nw-making` says what's happening and the seconds so far), the
  prompt and add-project dialogs (the last only for the web dev renderer, which has no folder picker), and About
  (`SITE`, the version from `package.json`, the build's time: `__BUILT__`, electron.vite.config.ts' `define`, none
  under `dev:web`; *Open-source licenses*: the build's notices through main's `open-path`, else the summary on GitHub;
  the app menu's *About Laki* is a `laki://about` link, main's `openLink`);
  `Ready` (a workspace without tabs: its starts, `TIPS`; Body.tsx gives it the newest `READY_REOPEN` closed tabs closed within a day, text.ts `readyReopens`) and `StarLaki` (the repo, `REPO`); `Fun` (the status bar's
  smiley: `meme`, Next; a right click on it: copy (a PNG drawn on a canvas, the clipboard takes no other),
  download through an `<a download>`, open on Reddit). A PR's branch is `laki new --pr` (the CLI): the page has no PR field.
- **`links.ts`**: `parseLink` and `wsLink` (laki:// links, above).
- **`api.ts`**: the WebSocket client. In Electron the address comes from the preload bridge; in a browser,
  from the URL hash.

Laki was built twice while the stack was picked; the Go + Wails build is now its own repository
and nothing here keeps it in step. Many renderer files were
shared with it: some class and variable names in `looks/` and `themes.ts` are its, and harmless here.

Labs (U1): `settings.labs` and types.ts' `LABS` (specs, calendar, todoList, videoButton, fun,
timerButton). Workflows, My Desk (`desk`), Notes and the rail's Terminal and Browser (`railShells`, `railBrowsers`) are core: on unless false, and
`load` turns them on once (core.ts `CORE_ON`, each step once: `state.coreOn` counts them) where an install had saved them off. core.ts `load`: no state.json yet, each of them is saved `false` with
`labs: false` and `achievements: { off: true }` (U2); a state from before gets `labs: true` once and nothing else. Every
check stays the page's own *on unless false*; Settings › General › Pages' *Labs* switch writes them all at once. A test's
daemon is left alone unless `LAKI_TEST_LEAN=1` (`test/restart.test.ts`). ⌘K lists *Turn on <page> (Labs)* for the off
ones; Get started's steps are `stepsOf(settings)` (no Workflows step while it's off). Achievements on: one Unlocked toast
per `ACH_QUIET` (10 min), the rest count on the trophy (`+n`) until its page opens; off, `api.onCall` and the view's
`upsOf` do nothing.

The status bar (U3), left to right: the context meter, the branch, the codespace, the workflow run, the PR (number,
checks, conflicts or *linked PR*; `.pr-more`, its ⋯ and the right click: App's `prMenu`, the only place for the switches,
`AUTO_LABEL` items with `toggle` (ui.tsx' menu item switch: a `menuitemcheckbox`, `.menu-toggle`; menuModel's `checked`), the head counting those on, for an open GitHub PR that isn't linked; `.pr-more.on` while one is), Artifacts; after the
spacer the ports and the plan's limits (`UsageButton`), then Recording, remote access, the update, widgets, the trophy.

The Board's columns (U5): nextStep.ts `boardCol`, from `nextStep` and `needsTab` (the sidebar's Needs you rule, App's
`needsYou` without mute): Working, Answer (an ask, a secret, a failed agent), Review (a finish not looked at, look, ship),
Fix (check, CI, conflicts, changes asked for), Merge (a PR open: waiting or ready), Done. What Needs you counts is always
in Answer, Review or Fix (`test/next-step.test.ts`). An empty column is a 34px strip (`.board-col.empty`), wide under the
pointer or a dragged to-do.

A phone's review (≤640px, AppParts' `NARROW`): `.fr-thumb-bar`, a frosted capsule at its foot (review.css): Previous
file, Viewed (n/total: the file in view, then the next not viewed, as `mark` does under Unviewed), Comment (the file's
first change, as `c`), Next file; every file viewed, its middle is the Ship sheet's primary (`primary`), else Next
workspace (`next`). Gone while the keyboard is up (`html[data-kb]`) and on anything wider; above the home indicator only
when the phone bar's room (`--pbar`) doesn't hold it (test:ui `phone-review`).

The Review tab's room (U6): FullReview watches its own width (a ResizeObserver on its root). The diff keeps `DIFF_MIN`
(480px): short of it the comments fold to their strip (`autoOff`: not saved, `laki.reviewNotesOff` stays yours), then
`onTight` has App hide the side panel while the Review tab shows (`reviewTight`, back as you leave the tab); under
`HEAD_MIN` (720px) the head's count is `+a −d` without its "n files".

The head's two groups (FullReview's `caps`, Body: the Default design, unset or classic, and Frosted): the scope
segments and the actions, each a `.capsule` (V11's, `--cap-*`), the head's fill and line gone (`.fr-head[data-caps]`)
and the diff fading under it as it scrolls (a ScrollEdge in `.fr-diff`, as `.fr-files`); other designs: the groups are
`display: contents`, today's head. A file's head: its secondary buttons (pin, blame, open on remote, view as page,
show, editor) in `.fr-file-acts`, opacity 0 until its row's `:hover` or `:focus-within` (Tab still reaches them), shown
for a pinned file and the one the keys are on (`data-show`: `here`); `(pointer: coarse)`: one ⋯ (`.fr-file-more`) with
the same as a menu. `test/css.test.ts` holds it to opacity.

Sent comments (FullReview's `send`, `remind`): *Send to* sends only those with no `sentAt` and stamps them (`sentAt`,
`tab`, `state: 'sent'`) instead of dropping them; the daemon sets `changed` or `unchanged` as that tab's next turn ends
(docs/dev/api.md `reviewNotesSet`) and the workspace's `notesAt` makes the tab read them again (`notesAt` effect: what
it found onto this window's copy, by id and `sentAt`). Each sent one has a chip (`.fr-state[data-state]`), *What
changed* (`goLine` with an end: the turn's `hunk` lit, `fr-flash`), *Accept* (`done`: under the *Done n* fold, out of
the counts and of Post); *Remind the agent (n)* resends the unchanged ones to the tab they went to (the first agent if
it's gone). A note without the fields is drawn as before.

Walk through's ⋯ (FullReview's `walkSave`): walk.ts `walkDoc` as Markdown (copied, or a download) or one HTML page
(a CSP of `default-src 'none'`, no scripts, every word escaped), a download through `<a download>` (Electron's save
dialog); test/walk.test.ts. Its ▶ Play (`readStep`): each step's walk.ts `walkSpoken` (its place, title, why, at most three
files by the words of their names, what to read with care) through say.ts `utter` (a voice of its language; `hush`
first), the step picked as it's read (`pickStep`), the next on `onend`; `readPause` is speechSynthesis' pause and
resume; a new walk or the tab's close cancels it; the step read has `.fr-reading` (review.css).
Walk through (R13): the Review tab head's *Walk through* (ReviewApi's `walk`, App's `reviewApi`: the daemon's
`reviewSteps`, `review.steps` cap; `walkOff`: Laki AI is off, the button says so; on *PR #n* it says to pick Branch, the
daemon's diff being the branch's or Uncommitted's). The daemon (ai.ts `reviewSteps`) reads the diff (files.ts `diff`),
`shared/walk.ts` cuts what the model reads at `WALK_MAX` (200 KB, whole hunks: `walkInput`; a lockfile's and any hunk over
a quarter of it go last; one that doesn't fit is skipped and the smaller ones after it still read; `cut` and `skipped`, the
count, said: the prompt names each skipped file with its lines, `walkFold`'s `unread` keeps them out of the model's steps,
so all are under *Everything else*; nothing readable: that step alone, no call; the hash's `walk 2` prefix), one `aiOnce`
(`ask: 'Walk through'`, json; `WALK_SYSTEM`: 3 to 7 steps, every hunk once, `risky` on a migration, auth, a lockfile or
deletes; the diff as data), its answer read strictly (`walkCheck`: anything off, refused), then `walkFold` puts every
hunk of the whole diff in exactly one step (a hunk named twice: its first; one the diff hasn't: out; the missed: a last
*Everything else*, `rest`), `riskOf` flagging what the model didn't. A hunk is its file and the new side's first line
its @@ head names (`hunkKey`; 0: a deleted file's, or a file with none). Kept by the diff's hash in
`<data>/review-walks/<ws>.json` (dir.ts `walkFile`, the last 8, gone with the workspace; not the storage folder, which its agents write) and in memory; `kept: true` (the tab opening, the diff changing) reads only that, no
call; `again` (*Again*) asks anew. The files column then shows the steps (*Files | Steps*; `laki.reviewWalkSeen`: each
workspace's walk hash and the steps viewed): a step's click shows only its files and, in each, only its hunks (`inStep`:
the lines of the hunks it names, the hunks' indices kept for Revert and the expander), a bar over the diff says which;
a step's *Viewed* marks its files viewed (the files' `mark`, so GitHub's for a PR's) once every step with a hunk of
theirs is; unticked, only the step (a file viewed stays viewed: yours, GitHub's). `stale`: the diff's hunks aren't the walk's any more (a note, *Again*).

The type scale (B1): `--fs-1`…`--fs-5` (11, 12, 13, 15, 20px: counts and kbd, secondary, body, panel titles, page
titles) in styles.css `:root`; every `font-size` in px is one of them, but under 10px (badges) and over 22px (display
numbers); em, rem, a setting's variable and `calc()` stay (`test/css.test.ts`). Motion (B5, V7): `--t-fast`, `--t-mid`
(200ms), `--t-slow`, `--ease-out` (`--ease` its old name) and `--ease-pop` (a gentle overshoot), used by one block under
`prefers-reduced-motion: no-preference`, each selector in `:where()` so an element's own rule and Motion: high win. Only
`translate`, `scale` and `opacity` move (never a size: a list of many rows would lay out each frame; no `:has()`, so no
restyle of the whole window), nothing in the terminal: hover colors and a press's `scale: 0.985` on rows, tabs and
buttons; the side panel and the sidebar coming in; `.overlay` fading and `.menu`, `.modal` (⌘K is one), `.toast`
scaling in (`v-in`, 6px and 0.97); `.tip` fading; a Needs you card arriving; a row that starts to need you (`b-lit`); a
waiting glyph breathing (opacity, 1.8 s); a status mark's one-shot effect (V7b, Glyph.tsx `useFx`, glyphFx.ts `fxOf`: `data-fx` done, ask
or err for 400 ms as its status changes while it's drawn, never as it's first drawn or remounted; the sidebar's rows,
a tab's mark and the rest that draw a `Glyph`): done grows in with an overshoot (`fx-done`, a check draws itself:
`fx-draw`), and with Motion: high an ask nods 3px (`fx-ask`) and an error shakes 2px twice (`fx-err`); transform and
opacity only; test:ui's `flow-archive-undo` checks none is left a second on; a new row or tab growing in (`v-new`: motion.ts `fresh(id)`, an id
not seen since App's first view, `settle`; a drag reorders keyed elements, so nothing replays). Leaving: motion.ts
`exits` watches the body for a removed `.menu-backdrop`, `.menu`, `.overlay`, `.tip` or `.toast` (all `position:
fixed`, so a copy takes no room) and puts an inert copy back with `.leaving` (120 ms out, `!important` over Motion:
high's), removed by a timer. The side panel is in the flow: it only comes in. Motion: Off (`html[data-motion='none']`)
and the system's Reduce motion end it all (`exits` and `fresh` check both).

The system accent and the inactive window (V9): Settings › Appearance › Accent color: System is `accent: 'system'`
(its button only in the Mac app: themes.ts `macApp`). main's `accent` IPC (`from(e, 'new', 'ai', 'tab')`) answers
`systemPreferences.getAccentColor()` as `#rrggbb` (null off a Mac), and its change (macOS's
`AppleColorPreferencesChangedNotification`; Electron's `accent-color-changed` on Windows) goes to the app's own windows
as `accent`. themes.ts asks once as it loads and keeps it (`setSystemAccent`, `systemAccent`), painting the last
`applyTheme` again when that one asked for System; until it's known, the theme's. It's then a picked accent: its
`--accent-fg` and `--accent-ink` as for any. ponytail: terminals' cursor takes a new system accent at their next
repaint (the paint key is the settings'). Behind another app (`html.away`, main's `front`), styles.css' `html.away .app`
sets `--accent`, `--accent-fg` and `--sel` to neutrals of the text's color: fills, the picked row and focus rings go
grey; `--accent-ink` (resolved on `<html>`) and the status colors stay. V13: the tab colors (`--tc-*`, a tab's stripe, a
row's bar, a tinted icon) go 55% of the way to `--muted` (`--tca-*`, made on `<html>`; more contrast: kept). Frosted's
main card has a 2px light along its top rim in its workspace's status color at 14% (App's `.main` `data-ws-state`,
Glyph.tsx `wsState`: running, waiting, done or error; none idle, under a page, away or with more contrast), and a
finished turn's check draws itself in 260 ms on `--spring-soft`. ui-smoke's `inactive` step sends `front` false.
Its endless animations stop where they are (motion.ts `away`: `getAnimations()`' infinite ones, and each that starts
meanwhile); a finite one plays out, so a row or page that comes in meanwhile never stays at an unseen first frame (a CSS
pause of every animation did that: the filter's rows blank, a page there to type in but not seen). The page's `focus` is
front too: main says so only on a change.

The floating surface (V8): styles.css' `--surface-a`, `--surface-bg` (the panel at 72%), `--surface-blur` (`blur(24px)
saturate(1.6)`), `--surface-edge` (a 0.5px hairline of the text's color) and `--surface-lift` (`--lift-1` and `--lift-3`),
on one `:is(.menu, .modal, .finder, .tip, .help-card, .toast, .ach-toast, .shown-pop, .tunnel-pop, .ws-peek, .link-peek,
.nw-start-pop, .pi-complete, .key-strip)` rule placed before their own rules (they keep what's theirs: a peek's colored
edge, a tooltip's small corners); a new float joins the list, never a list's row (`backdrop-filter` costs per pixel).
themes.ts `surfaceAlpha` raises `--surface-a` in 4% steps where a theme's text or hints wouldn't reach 4.5:1 over the
window, the sidebar or a blurred busy terminal (`test/contrast.test.ts`); `OPAQUE_LOOKS` sets `html.opaque` (solid),
as do glass (components.css' own near-solid floats: a backdrop-filter over vibrancy flickers) and Reduce transparency.
The dim behind a dialog (`.overlay`) is 28% black.

Capsules (V11, macOS 26's glass): styles.css' `.capsule` (not `.glass`: that's `<html>`'s, the window's glass mode),
`--cap-bg` (the floating surface's fill, `--surface-a`: the same contrast holds), `--cap-blur` (`blur(20px)
saturate(1.7)`), the surface's hairline, `--cap-hi` (a lit top edge), `--r-pill` (square in the Square look). Opaque
in `html.opaque` and under Reduce transparency; in glass nearly opaque without a blur; inside `.term-wrap` never a
blur. The pointer's light (ui.tsx' one `pointermove`: `data-lit`, `--mx`, `--my` on the capsule, `.finder` or
`.modal.palette` under it): `::after` a 110px pool of `--glass-light`, `::before` the same light through a 1px ring
(`mask-composite: exclude`), on ⌘K and the finders too; none where `--glass-light` is (opaque, away, Motion: None,
Reduce transparency). Refraction's lens (`#laki-lens`) is on menus and ⌘K (`.modal.palette`), the finders: open a
moment, never the bars' always-on groups (each lensed surface ~1 ms of GPU a frame). On: TabBar's two `.actions` groups, App's `reader-switch`, the Reader's `.rd-box` (its field borderless in it,
its focus ring the capsule's, corners `min(--r-pill, 23px)` as it grows), and the status bar's two `.sb-group`s (left:
the workspace's; right: ports, limits and the rest; `:empty` draws none), the bar itself transparent. The scroll edge:
ui.tsx `ScrollEdge`, a 1px sentinel as the scroller's first child, one `IntersectionObserver` (root: the scroller)
sets `data-scrolled` (not a class: React keeps the scroller's className) once it's out of sight; `:is(.side-scroll,
.reader-scroll, .fr-files, .settings-main)[data-scrolled]` masks the top 20px; `.settings-head` lost its line. Frame
cost, measured 12 Nov 2026 in the dev renderer (Chromium 156, `npm run demo`, a shell printing `date; ls -la` in a loop,
4 s of `requestAnimationFrame` intervals each, capsules as they are against a style forcing them opaque without a blur,
twice each): mean 16.65 / 16.66 ms with the blur, 16.66 / 16.67 ms without, p95 17.5 ms in all four, no frame over 17.7
ms. None is over the terminal's canvas, so its repaints don't redraw a blur.

Continuous corners (V12): styles.css' last block, `@supports (corner-shape: squircle)` (Electron 45's Chromium 156 has
it): `--r-window`, `--r-panel` and `--r-control` × 1.25 (a squircle's corner looks smaller than a circle's of the same
radius), and `corner-shape: squircle` on a list of what takes them (floats, cards, fields, plain and primary buttons, the
picked row, menu and ⌘K items, the frame's tab and main card). A list: a pill (`--r-pill`) or a circle (50%) can't be
told by its value, and those stay round, as does a capsule and what's in it. The Square look's `--rs: 0` makes every
token 0. floater.html (its own sheet): the bubbles' menu, voice window, card and reply box.

View transitions (V13): ui.tsx `morph(fn, grow?)` runs fn in `document.startViewTransition(() => flushSync(fn))`, App's
`setDialog` (a wrapper over the state's setter: every page and dialog goes through it) with `grow` for Ship, New
workspace and a rename: 'open' names the focused button or menu item `morph` before and the newest sheet (`.overlay
.modal`, `.main > .settings-page`) after, so one grows into the other; 'close' the other way, while that button is still
there (`grewFrom`); names cleared once it's `finished`. styles.css: `:root { view-transition-name: none }` (nothing
else is snapshotted: the sidebar and a printing terminal stay live), `.main > .settings-page` named `page` (a page
cross-fades), `--t-mid` and `--ease-out`, `::view-transition` takes no clicks. `rowsMorph` (App's `state` event): a row
whose `pinned` changed gets `row-<n>` before and after, so it slides into Pinned or back (Needs you's are cards, not the
rows). Off (fn at once): no `startViewTransition`, a hidden window or one without the focus (a window that draws no
frames would hold the change until one comes: a daemon view, a page opened from elsewhere), Reduce motion, Motion: Off,
and ui-smoke (main's `uiSmoke` sets `data-smoke` on every load). A transition whose change hasn't run in 400 ms is
skipped (`skipTransition`: its change runs then; measured in a hidden browser page: the sheet at 432 ms).

Zoom: a picture opening large grows from its thumbnail and shrinks back into it. ui.tsx `openFrom(el, open)` names the
thumbnail's `<img>` (el or the one in it) `zoom`, runs open in a view transition, then names the large one (an `<img>`
under `[data-zoom]`); `closeTo(close)` the other way, only when the thumbnail it came from is still there and shows the
same picture (`currentSrc`), else close at once. Same switches as `morph` (`morphOk`) and one at a time (`zooming`).
Where: the artifacts gallery, the terminal's link card, an image diff (Changes, Review), Laki AI's thumbnails and the
Reader's pictures (a click on one not in a link opens it). styles.css: `::view-transition-group(zoom)` at `--t-slow` on
`--spring-soft`, the old and new pictures `object-fit: cover` so a cropped thumbnail grows without a stretch.

A dragged item lifts (ui.tsx `liftCopy`): a copy of it, `.lift` (scale 1.03, a 2° tilt, `--lift-3`, `--panel`'s fill so
glass never shows through, its own corners inline), hangs from where the pointer holds it (text.ts `liftAt`) while the
item is a gap of its height (`[data-lifted]`: `visibility: hidden`) until it's dropped; Motion: None and Reduce motion
keep only the shadow. A native drag (`useLift`: `onDragStart` then the element's own, `onDragEnd`) uses the copy as its
`setDragImage`, off screen and gone the next frame: the Board's to-do cards. A sidebar row (`useRowDrag`: workspaces,
groups, projects) is a pointer drag: its copy is appended and follows the pointer, removed on release, the row's glide
(`useFlip`) settling it. A tab's drag pill (Panes' `.drag-ghost`) is lifted too. Never a file dragged out to Finder
(its native file drag). Not yet lifted: Builder's blocks, Schedules' group rows, Settings' rail order, the toolbar
sheet, the diagram's tiles, Workflows' blocks and variables, the widgets' grid.

A Needs you card opening its tab (a click or Enter on the card: Needs.tsx' `api.open(t, el)`, Sidebar's `cardMorph`):
the card gets a name of its own (`need-<random>`, `view-transition-class: need`), the tab is opened in a view
transition, then the tab's ask bar (`.ask-bar`) or, when the ask shows only in the terminal (the sidebar's card has
its choices), the selected tab takes the name; motion.ts `namer` keeps what it named and clears it as the change ends
or is skipped, and a second click clears the first's before anything. A Board card opening its workspace is the same flight (Board.tsx' `api.open(id, card)`, Dialogs' `cardMorph(…, 'board-card')`): the card grows into the workspace's body (`.main > .body`), board.css' `::view-transition-group(*.board-card)` on the soft spring. Same switches as `morph` (`morphOk`: none in a
window away, ui-smoke, Motion: None, Reduce motion), and none over one still running (`carding`); a choice answered on
the card opens nothing and doesn't morph. styles.css: `::view-transition-group(*.need)` on `--spring-soft` at 90% of
`--t-slow`, both snapshots `object-fit: none` from the top left (they cross-fade, no text stretched). No layout at rest.

Springs (V14): styles.css' `--spring` (ζ 0.55, ω 16, 600 ms: an overshoot) and `--spring-soft` (ζ 1, ω 22, 350 ms),
`linear()` points from `scripts/spring.ts` (run once, pasted; times kept where a point on a straight stretch was
dropped), `--t-spring` and `--t-spring-soft` beside them; `linear` under Reduce motion (and the catch-all makes every
duration nil). `--spring`: the toggle's knob (`translate`, not `left` any more), `v-sel` on the picked row and the on
segment, `v-rise` on a Needs you card, the bubbles' stack (floater.html, its own copy). `--spring-soft`: the floats'
scale as they come in, by `@starting-style` (opacity 0, scale 0.96; opacity on a plain ease; `display` and `overlay`
`allow-discrete` for one that's hidden rather than removed), not keyframes; `:not(.leaving)`: motion.ts' exit copies
(React removes a float; CSS can't animate a node that's gone) keep their `v-out`. `v-in` and `b-in` went.

Follow the system (B3): `themeAuto`, `themeLight`, `themeDark` in `Paint`; themes.ts `themeFor(paint, dark)` picks the id
(your two; unset, the picked theme for its own kind, Paper or Midnight for the other), and `applyTheme` asks it with
`prefers-color-scheme`. A listener in themes.ts paints the last `applyTheme` again as the system turns (every window);
App's paint key has the system's side too, so terminals repaint. The bubbles and the cards on screen (main's
windows) are painted with the colors App reads after its own paint (`floatColors`, keyed on that paint key, sent with
`floats`), so they turn with it; the Dock icon is a picked picture (dock.ts), no theme's. A new install (core.ts `load`)
starts with `themeAuto` on the Laki pair (B2). With it on, the `glass` IPC gets no `light`, and main
leaves `nativeTheme.themeSource` at `system` (forced, the page's `prefers-color-scheme` would stop following the Mac).
ponytail: the bubbles, the cards on screen and the Dock icon keep what they had.

The accent is attention (V1): an agent waiting for you (Needs you's head and cards, the waiting mark, the rail's count,
a row's *Answer*) and a view's one `button.primary`. The Laki pair's `waiting` is its accent (Laki Light's a shade
darker, for AA on its raised color) and its `sel` a neutral. What's picked or on is `--neutral-strong` (styles.css'
`:root`, the text toward the background): a tab, a side panel tab and a preview tab all underlined in it (one idiom; a
tab's own color over it), a Settings subgroup's mark; a selected row's fill is `--sel-fill`. A switch that's on, a
ticked box, a picked `.seg` segment and the Settings section you're in take the accent (as the UI kit's `k-toggle`,
as Frosted): on and picked must read at a glance, never like a hover. Project heads are sentence case, 12px/600, in the text's color (*Accent* in Settings › Appearance still
picks it; a project's color is its bar). Rows are quiet: done, limit and ended marks muted (Needs you shows what's
done), a step that isn't waiting on you (`t-go`: Merge, Ship) neutral. Status marks (Glyph.tsx `MARKS`) are the icon
pack's shapes, not a font's characters: ◆ the pack's square on its corner and ● filled, ○ ✖ ✓ ◷ as lines; the PR's
*you commented* mark stays the 👀 emoji (asked for back). Other themes take the same rules; their own colors stay theirs.

Long lists (R10): `.sp-change` (a file's diff in Changes and Review), `.rd-agent` (an answer in the Reader) and `.board-card` have `content-visibility: auto` with `contain-intrinsic-block-size: auto <n>px`: off screen they're neither laid out nor painted, and keep the height they had once shown. They contain their paint, so nothing of theirs may hang outside their box; code that measures them asks the block itself, not a child inside one that may be skipped (FullReview's `spy`; the
change map's `at`: `checkVisibility({ contentVisibilityAuto: true })` false, its `.sp-change` instead, a comment its
top: 228 such children were 740 ms a measure).

Big diffs (R14): the Review tab's files and a commit's (Diff.tsx `Near`) draw their rows only within `NEAR_MARGIN` (1.5
screens) of the scroller's view, by an IntersectionObserver; off it, a box as tall as the rows were (before they're first
drawn, `ROW_H` a line) with `data-map` (its file's kind) for the change map. `on` draws one wherever it is: a line gone to
(`goLine`'s `goneTo`, looked for until drawn) and find's files (`DiffFind`'s `onWord`: the first 40 with the words, let
go as the bar closes). The word's count per file (text.ts `findHits`: the hunks' lines, not the @@ line or the +/-) is a
number on each file's row, and the files column's Matching files only (n) narrows the list to those as the filter does;
`first` the top three, with no empty frame. FullReview's `spy` sets the file in view once the scroll rests (120 ms): a new
one draws the whole page again. On 231 files and 19,427 lines (dev build): open 11.9 s, then 0.7 s; 110,000 nodes, then
12,000; a 36,000 px scroll 20 s of the main thread, then 0.45 s.
One long file (U125): over `CUT_OVER` rows (800), `DiffRows` draws blocks of about 400 (text.ts `blocksOf`: at a hunk's head
when one is near, never inside a pair of the two columns), each a `Near` with its line numbers in `data-span` while it's
only a box. What goes to a line (`goLine`, Ship's spot, a moved line, `[` and `]`, find) calls `openRows` first, then looks again.

V66: an empty workspace's page (panels.tsx `Ready`) shows the tabs closed there (its Reopen actions, icon undo) under a small Recently closed heading, apart from the start cards and quieter (`.ready-start.quiet`); each card is keyed by label and place, so two closed tabs of one name both show. Frosted fills the start cards as glass; with corner-shape they are squircles. ui-smoke's `ready-reopens` checks it.

V81: in Frosted Usage's tiles and chart are Settings' glass cards (`--f-fill`, `--f-edge`, 14px corners, the lit top), in usage.css; no blur.
