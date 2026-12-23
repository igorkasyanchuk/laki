## Density, cursors, scrollbars, edges

- **Density** (Settings › Theme & type, `settings.density`, themes.ts `applyTheme`: `--density` on the document, Compact
  0.82, Roomy 1.18; the phone page never Compact): `--sp-1…6` and `--h-s/m/l` are `round(nearest, calc(var(--…-base) *
  var(--density)), 1px)` on `:root`, a sidebar row's `--ws-h` and a project head's `--ph-h` too; type, hairlines,
  corners and icons never (`test/css.test.ts`: no `--fs-*` times `--density`). The 40px tab bar keeps its height (the
  traffic lights). A look sets a `-base` if it changes one.
- **Cursors** (`--cur-act`): controls take it (`cursor: var(--cur-act)`), links (`a[href]`, `.link`, `.md a`) the hand.
  The hand unless *Pointing hand over buttons* is off (`settings.pointerHand` false: themes.ts sets it to `default`,
  macOS's habit). A control with the arrow needs a hover state:
  `test/css.test.ts` checks every `--cur-act` selector has a `:hover` (its own, an `:is(…):hover` list's, its element's
  base one) or a reason in `NO_HOVER`. The UI kit's base CSS (`shared/widget.ts`) uses `var(--cur-act, pointer)`.
- **Times** (`clock.ts`, re-exported by text.ts): `clock(t, { seconds? })` and `dayClock(t)` (weekday, day, month,
  time) for every time shown; `hc()` spread into any other `toLocale*String` with an hour. The hour cycle: Settings ›
  Appearance › Time (`settings.clock` '12' or '24', App.tsx `clockPrefs` each render) over the Mac's (main's `clock`
  IPC, `AppleICUForce24HourTime` / `AppleICUForce12HourTime`, sent again on `did-become-active`; main.tsx) over the
  language's. A floated tab's window takes the setting too (NewWindow.tsx `useView`); the cards and the menu bar's
  Inbox (ask.ts) take the app window's resolved cycle, `hc()`, with each list (App.tsx' floats `cycle`, cards.ts).
  The Calendar's weeks start on `weekStart()` (the Mac's `AppleFirstWeekday`; unknown: Monday).
  `test/clock.test.ts`.
- **Overlay scrollbars** (`html[data-scrollbars='overlay']`: main's `scrollbars` IPC, macOS's `AppleShowScrollBars`
  unless Always, `AppleShowScrollBarsSettingChanged` sends it again; off a Mac and on the phone page the thumb always
  shows): `--sb`, a registered non-inherited color, is a scroller's own on `:hover`, `:focus-within` or `data-scrolling`
  (main.tsx: one passive capture scroll listener, removed 900 ms after the last scroll, a `WeakMap` of timers); its thumb
  takes it (`--sb: inherit`) and fades through a `:where(*)` transition (none overridden: no specificity), out after 600
  ms. The terminal's own (`.xterm-viewport`) is untouched. ponytail: the 8px gutter stays (Chromium draws a custom
  scrollbar in its own room).
- **The selection slides** (`slide.ts`, `.slid`): the Terminal | Reader switch and the side panel's tabs draw their
  pick's fill or underline as the group's `::before` at `--ind-x/y/w/h`, set by one MutationObserver (class and aria
  changes on a group's items) right after React's commit; a group slides only from its first change on, from the old
  pick (`data-still` for its first placing), and a resize places them again without moving. The rects are the screen's:
  divided by the group's zoom (its rect's width over its `offsetWidth`: Settings' text size, Pages size, ⌘+), else the
  px set inside a zoomed page land short; the size is the pick's `offsetWidth`/`offsetHeight` and its place its rect's
  center, so a button scaled by its press (`:active`) as the click picks it doesn't shrink the fill. A look that fills the
  side panel's pick its own way (`filled`: the pick's own background, read with its transition off, not every
  button's) keeps its fill and nothing slides there: an underline over it would be a second mark. A segmented `.seg`
  group (and Settings' sections) slides only in Frosted (`SLIDES_IN`); elsewhere its pick is a solid fill of its own
  (`.seg button.on`, a look's fill wins; an underline drawn square over its rounded ends stuck out). Motion: Off, the
  catch-all. The rail's buttons are one group too, down it
  (`.rail-list` inside `.rail`: the rail's own `::before` is the window's edge line, its `::after` the glass grain): the
  fill is the pick's `.rail-icon`'s box, not the whole button, `.rail-kind.on .rail-icon`'s fill until the first change
  (then `background: none` on it); pins and extension buttons are in the list, never lit. Frosted slides its own fill
  (looks/frosted.css), no accent bar by the item (the accent is for what needs you: `.rail-count`). A window away (`html.away`) places it without the slide. The
  contact sheet (`npm run test:sheet`) has no rail: it was checked at rest in a browser (the fill's box, color and
  corners those of the icon's).
- **Edges** (`--pane-x`, the terminal's text's inset: 10px, 18px in a lineless Design or Roomy padding, 4px Tiny or a
  phone, set on `.app`; `--pane-x2` = it + `--pane-icon` (14px) + `--sp-3`, where words after a strip's leading icon
  start; `--pane-r` the strips' right): `.term`'s left inset, the queue and Done check strips' head and rows
  (`.check-mark` is `--pane-icon` wide), the turn strip and the ask bar. `npm run test:ui`'s README step checks the
  terminal's text, the tab bar's first icon and the check's icon and marks start within 1px.
- **Laki's own lines in a terminal** (`[process exited]`, *waiting for the setup script*, …) are bright black (SGR 90),
  not dim (SGR 2): xterm's WebGL renderer draws a dim glyph over an opaque cell, a dark patch on a gradient or glass
  panel (an agent's own dim text still can).
- **A bubble's ring** (floater.ts `rings`, floater.css): App gives a running agent's float item `started` (its `runAt`)
  and `usual` (its view's `usual`, in ms), main keeps them only when `guards.ts` `floatTimes` takes them; the dot gets
  `.ring` and `--turn` (`island.ts` `turnRing`: the share of its usual turn gone, `long` past 2 × usual and 5 minutes:
  the waiting color), one 5 s timer for all, none without a ring; its card's words: *about n min left*, *almost done*,
  *running long*. The island (notch) pill: unchanged (more than a line there).
- **Scroll edges** (ui.tsx `ScrollEdge`): a 1px sentinel first in a scroller sets its `data-scrolled` once it scrolls
  out (IntersectionObserver, no scroll listener); `end` puts it last and sets `data-more` while more is below. Top
  fades: the sidebar, the Reader, the Review tab's files, the side panel's Files (`.sp-tree`) and Commits
  (`.sp-commits`; not Changes, whose file heads stick), Notes' list, a workflow's runs; bottom fades: ⌘K's list and a
  menu's. The pages (Board, Schedules, Usage, Help…) have their head's scroll-driven glass instead. Reduce
  transparency: a 1px line.
- **Motion: rows that move, menus, presses** (V18 to V20). `useFlip(ref, within)` (ui.tsx, Sidebar's `.side-scroll`): rows
  marked `data-flip` (a workspace row, not a pinned copy; a Needs you card by its key) glide to a new place (FLIP: `el.animate`
  translate on `--t-spring`/`--spring`), each placed against its closest `.project-ws` or `.needs-cards`; every commit reads
  only their ids in order, a new order reads their places once (≤0.3 ms with 200 rows) and diffs them with `flip.ts`'
  `flipMoves` (none over 40 moved); skipped with Motion: None, Reduce motion, `data-away`, `[data-swiping]` (a swipe, or a
  row drag: `useRowDrag` marks its list) and `.v-new`. V12: the tabs too (TabList's `.tab-list`, TabStrip's: axis x, a
  left strip's y; `soft`: `--t-spring-soft`/`--spring-soft`): the others slide aside as one is dropped, which lands where it
  was let go (`flipDropped`, Panes.tsx useTabDrag's, half a second). A menu sets `--ox`/`--oy` as it's placed (its button's middle, the
  pointer, a submenu's item on the side it touches), as do LinkPeek (the pointer) and the sidebar's peek (its row's middle):
  their `transform-origin`. Menus' items and ⌘K's first screen stagger in (CSS `sibling-index()`) only while
  `data-opening` (their first 250 ms), Needs you's cards under `html[data-unfold]`. A switch's knob widens by half on a
  pointer press (`--knob`, not from Space: `:focus-visible`); a segmented fill gives to 0.97. V21: a keyboard focus ring
  (`:focus-visible` on a button, link, summary, `[tabindex]` or a button-like role; not a text field, `.swatch` or
  `.ob-themes`, whose rings are box-shadows) settles in by `focus-in` (from `outline-offset: var(--sp-3)` and a clear
  color: each control's own rule is the end), `--t-fast`; all in `:where()` and first in the reduced-motion block, so any
  animation of the control's own wins (none replaced, none replayed on blur); off with Motion: None and Reduce motion.
- **Frosted's floating sidebar** (V16, looks/frosted.css, on the window's glass): the main area's background moves to `.app`, so it
  spans the window; the rail, the list and Terminals' strip are one glass panel on it (`--lift-2`, a lit top, the window's
  corners less `--sp-2`, squircle where `corner-shape` is, `clip-path` cutting each shadow where two meet). `.main` keeps
  its box (its border transparent, not gone), so xterm's columns and the side handle's `at` are as before. A
  `backdrop-filter` only without `html.vibrant` (over the native blur it flickers); Reduce transparency or no glass: the
  cards as before.
- **Frosted's status bar** (looks/frosted.css): no outline or fill of its own, its two groups the capsules (one level), an empty
  `.sb-foot` (the rail has the buttons) not drawn; the context meter's track `--fg` 18%, its fill green, amber past 70%,
  red past 90%.
- **Frosted's selects and stuck heads**: a select is a customizable one (`@supports (appearance: base-select)`,
  looks/frosted.css): its list (`::picker(select)`) a menu's glass, corners and lift in the top layer, its choices
  pills concentric with it, the picked one filled, the one under the pointer or the keys in the accent, opening on the
  spring; styles.css' chevron kept (no `::picker-icon`); near solid under Reduce transparency or Increase contrast.
  Settings' theme search, a Board column's head, a spec's head (title and actions), and the Schedules and Workflows
  pages' section heads stick at the top as they scroll (sticky, flush): a `scroll-state` container, glass with a soft
  shadow only once stuck (`@container scroll-state(stuck: top)`; the heads' own glass is their `::before`, which
  queries its own element), each in its page's own file (board.css, plans.css, schedules.css, workflows.css).
- **Frosted's terminal well, light and rail** (looks/frosted.css): `.term-wrap` (every pane's box) clipped to the card's
  corners (squircle where `corner-shape` is), no blur over the WebGL canvas, the fit and padding untouched; with no
  Reduce transparency a 6px inner shade at its top and each `.term` masked 3px in at its top and bottom. The rail and
  the list on the glass take ui.tsx' pointer light (`LIT`: the same one listener as the capsules', `--mx`/`--my` on the
  panel, never a row) as their own `background-image` (`--glass-light`; not with Reduce motion). The selected rail icon
  (Chrome.tsx `railButton`, `bolder`) is drawn at the next of `ICON_WIDTHS` past Settings › Icons' width, the same pack.

## A rail page's button (U23)

A rail page's button (Chrome.tsx `go`: the rail's, its More menu's, a phone's bottom bar's) goes through text.ts
`railPage`: its page, or, on it already, the dialog as it is (`{ bots: 'b1' }`, `{ section: 'voice' }` kept), never
null; Projects (`railTo`), Terminals, Browsers, Back, Esc and Close leave it. The foot buttons with the rail off, the
status bar's AI and Settings and ⌘, have no Projects beside them, so they still toggle (`pageToggle`). `PAGES` holds
each page's test and its dialog, one place for both. The buttons say `aria-current="page"` (Pick, a real toggle, keeps
`aria-pressed`). Tested in `test/units-more.test.ts` (`railPage`); `npm run test:ui`'s `bots-again`.

V56: ⌘K's pick slides too (slide.ts: `.palette-list` in `GROUP`; its rows sit in `.palette-group`s, so `pickOf` finds
`.palette-item.sel` anywhere in the list and `groupOf` maps a row to its list, the rows observed with their subtree):
the list's `::before` is the pill (styles.css; Frosted's own glass pill, looks/frosted.css), on the spring, the row's
own fill giving way to it. The filter changing the rows puts it back under the pick at once (or off, with none); the
palette's height never animates. Motion: None and Reduce motion: no transition (styles.css' catch-all, `data-still`).

V57: in Frosted, a Review diff (`.fr-diff`) or a dialog (`.modal`, not ⌘K) scrolling lights its glass edge toward where
it goes: ui.tsx' one capture `scroll` listener sets `--sheen` (1 down, -1 up) on it and 0 180 ms after the last, an
`@property` number so it eases out (looks/frosted.css); the diff's edge is a 1px gradient line, its sticky `::before`
(top) and `::after` (bottom), a dialog's its rim masked to the 1px ring (`mask-composite: exclude`, the pointer sheen's
way; Grain on: none, its `::after` is Grain's). No backdrop-filter; never a terminal; Motion: None and Reduce motion: none.
