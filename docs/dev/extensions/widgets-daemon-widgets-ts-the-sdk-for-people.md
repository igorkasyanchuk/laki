### Widgets

`daemon/widgets.ts` (the SDK for people: `docs/extensions.md`): every one off until turned on (`onOf`: the store's `on`). A widget is a folder with `widget.json` (`Manifest`: name, `place` (`WIDGET_PLACES`: side, top,
status, rail, foot, more: an item in the foot's ⋯ menu, App's `footButtons`, …, none: nowhere, alone (`placeList` drops it beside another; the renderer's `nowhere`, `flipPlace`); the store's wins, `placeOf`), a button's `icon` (`iconOf`: a name, the renderer's `isIconName`, or an
emoji), `label`, `badge`, `tip` (templates over its data, `faceOf`: plain text, kept as the entry's `face`, filled at scan,
after each fetch and settings change) and `click` (`clickOf`: one of its `actions`); the view's `button`: a
`BUTTON_PLACES` place or no preview in widget.html (`preview`), size in cells (down 1–4 or 0.5: half a cell, `down`; the grid's
rows are half cells, `span size*2`), `every` minutes,
`view` (the full view's dialog: `s`, `m`, `l`, `WidgetSize`; `.modal.widget-modal.<size>`), `config` (each setting a
default or a `Spec`: `type` text, number, bool, choice, list, `label`, `hint`, `choices`; `optionsOf` gives the view's
`options`), `fetch` (a shell command) or `script` (a JS file run by Laki's node through `RUN_JS`: its default export
gets `{ config, last }`; what it throws goes to stderr as its message alone, and `lastLine` skips node's own
trailer), `actions`) and `widget.html`. A setting is kept and given to a fetch as text (`textOf`: a bool `1` or empty,
a list deduped and joined by commas; `configOf`, the view's `config`), and to a page or a script typed (`typedOf`: a boolean, a
number or null, an array). `scanWidgets` reads `widgetRoots()` (`<data>/widgets`,
`settings.widgetDirs`; none come with Laki since 0.44: links and my-prs are `test/widgets/`, tests' fixtures through
helpers.ts' `fixtureWidgets`; the first of an id wins) at start,
on `widgetReload` and when `widgetDirs` changes; only that list stays in memory. Each widget's storage,
`<data>/widget-data/<id>.json` (`Store`): the user's on, size, every, view, config and the last fetch's `data`, `at`, `error`.
`exec` runs a fetch or an action (`/bin/sh -c`: the widget's own scripts in any language, `python3 fetch.py`; the
guide says so) in the widget's folder with `$WIDGET_<NAME>` per setting, `$LAKI_WIDGET_CONFIG`,
`$LAKI_WIDGET_FILE`, `$LAKI_CLI` (`launcher`: `<data>/widget-data/laki`) and an action's `$WIDGET_ARG` (never in the
command); stdout must be JSON; a failure keeps the last data. `widgetTick` (30 s, and as the first client connects)
fetches what's due, only while a client is on the socket (the app is open) and within its working hours (`hoursOf(w)`: the
store's `hours`, `widgetSet` `hours` through `hoursText`, `always` none; else `settings.widgetHours`; `when.ts`
`parseHours`/`inHours`: `9am-9pm weekdays`, `no weekends`, overnight spans; a line that doesn't read: always; streams too).
Workspace facts (widget.json's `facts`, widgetSchema.ts `FACTS`/`SAMPLE_FACTS`, scope workspace only: `factNames`): `readFacts` per
instance (the PR from the scan, `stats`, `diff`'s files and text, `git log <base>..HEAD`, its agent tabs' status and last
answer, `procs`; the git ones read again only as `stats` or HEAD move), kept in `facts` (by `keyOf`); `factsTick` (main.ts,
10 s, `LAKI_FACTS_MS`; the API's for tests) reads each on-screen instance's again and, on a change, sets its `fx` (the view's
`inst[ws].fx`, Widgets.tsx' render key) and fetches it (reason `facts`, why the names); `factsFor` before a run (its
`$LAKI_FACTS`, a script's `facts`, a prompt's `{{facts.…}}`); templates and ui `facts` (`widgetRender`, `faceOf`). An
action's JSON `send` comes back to the app (App's `widgetDo` send: asked, then `send` `whenIdle`); a JS page's
`laki.send`/`laki.ai` are `do`'s. widget.json's `tip: false` (and the store's `hide.tip`): no tooltip (Widgets.tsx' `tipOf`). An action that prints
JSON (all of stdout, or its last line) with `toast`/`modal`/`close` (`shared/widget.ts` `sayOf`: a modal's `title`,
`text`, `ui` (a kit element, 64 KB) over its own `data` (512 KB), `size`, `id`; up to 6 buttons, each `run` (an action,
`arg`), `open` (http(s), mailto, laki://) or nothing, `style` primary/danger/quiet, `close` false or `'done'`; `[]`: none;
`close`: true or an id) returns them; a JS page's `laki.toast`/`laki.modal`/`laki.close` post the same (`say`). The
renderer shows a busy toast while an action runs (the button `data-busy`, cleared by a `done` message to the frame), then
the result: App's `widgetApi.say` (a close first: true, the widget's dialog, else the one with that id; then a modal: one
with the shown one's widget and id keeps its key, `extModal.n`, drawn in place) and Widgets.tsx' `WidgetModal` (z 35:
over pages, under asks; its kit body in a shadow root with `uiBehave` through `act`, full; Esc in the capture phase,
before a full view under it; Enter: the primary button; a button closes it first, `close: false` runs it with the
button busy and stays, `'done'` closes it after a result that isn't false, only while that modal is still shown).

`shared/widget.ts`: the template language (`render`: `{{a.b}}` escaped, `#each`/`#if`/`#unless` with `else`, `date`,
`ago`, `spark`), `viewOf` (`<template preview>` / `<template full>`), `WIDGET_CSS` and `pageOf`. A widget whose HTML
has a `<script>` (`js`) is a page the daemon serves at `GET /widget/<id>?key=<its view's key>` with a CSP of `sandbox
allow-scripts; default-src 'none'` (no network, an opaque origin), the theme's variables from its `theme` query,
`window.laki` and a click bridge that posts `open`, `refresh`, `full` and `run` to the app; the store's `net` (Settings'
*Network access*, a JS widget's only, never widget.json's; shared/widgetNet.ts) adds `connect-src https:` and https images and fonts, or (S114) only the origins listed: `netOf` checks and canonicalizes them, `netCsp` writes the policy, an empty list is Off; the list is in `filesHash` and the frame's address (`netKey`). The renderer's
`Widgets.tsx`: `WidgetStrip` (`place` top: the tab bar after its spacer; status: the status bar's end; each `Cell` as wide
as its cells across, `--widget-cell`, a line high), `WidgetButtons` (rail: `rail-kind` buttons after the pins; foot: `ib`
buttons after Timer, the rail's too without the rail; a `button` widget in a `Cell` is `CellButton`; a click: `click`'s
action, else the full view, else a fetch), `WidgetGrid` (the sidebar's, `place` side or unset: plain values, no tiles, no head; a line between widgets: each `.widget` draws its left and top border over its neighbour's, the grid clips the outer ones), `WidgetDialog` (the full view), `WidgetBody`
(a template widget in a shadow root after `clean`, the sanitizer: no scripts, frames, forms, `on…` attributes or
non-http links; a JS one in an iframe `sandbox="allow-scripts"`, whose messages count only from its own window);
Settings' `WidgetsSection` (the app's word is *Extensions*; the files, ids, CLI and skill keep *widget*; `WidgetList`:
`Group`s, *Yours* (its head's `act`: *New extension*, `WidgetsApi.page('')`) and each repo's, of Scheduled tasks'
`.sched-row`s, each with its switch, a click `page(id)`; past 3 a search (`hay`: name, id, places and their words,
project), the `failing` first in each group (a `devError`, or one that's on with an `error`, a `missing` setting or a
`logErr` in the hour) with a red `.widget-dot` on its icon, `failWhy` its tip; `WidgetCard`: a head (its switch, name, buttons), then `WcSec`s of `WcRow`s (a title and what it does, its control):
Where it shows (places as pills, size, full view, the hide switches), Updates (every, network, the last fetch and Fetch
now), Its settings (`WidgetOptionField` per
setting, a list's `ChipsInput`), Tools for agents; its folder button is App's Open in menu with `widget`). `Extension.tsx`
`ExtensionPage` (App's dialog `{ extension: id ('' a new one), back, start, key }`, `extOf`, keyed by `extKey`; the one
place to make, change and set one up: Settings' rows and New ▾, ⌘K's *New extension…*, links.ts' `extension` and
`studio` (`laki://settings/widgets/new`, `/<id>/studio`), Remix, the Desk's *Build with AI* (`start`: its first ask);
closing, its crumb or Esc with nothing typed: `back`, so Settings › Extensions comes back; a widget's full view,
`{ widget, back }`, and its logs do the same; `WidgetApi.settings(id)`: the page): `Preview` (its first place: a
sidebar cell at its size, a bar, a button or a Desk tile; its full view under it; *Live* / *Sample*, the page's `pick`:
sample by default while it's off or not fetched yet, again at each `rev`), `WidgetCard`, and Laki AI's chat beside
them (`Chat`, `widget:<id>`; '' a new one's until its first ask: `widgetSlug` names it, `onNamed`, Dialogs.tsx' `nameExt`
moves the dialog and its history place to it, `extKey` kept: not drawn again; one of yours: `widgetSet` `ai` first;
its head *New chat* is `aiNew` on that chat; empty: `STARTERS`' chips, `EXAMPLES`, `StudioSessions`' *Where you left
off*; one not yours: *Remix it*; a turn's *Undo to here*; its box focused as it opens, not on a touch screen); the head: *off*, a failed check's chip (`cfg.check`, no run, each `rev`),
*Undo* (yours: `widgetUndo`), *Try it live* and *Turn on* (off: `TrySheet`, below; a repo's or an agent-linked one's
*Turn on* is `extCfg.set`'s `repoSheet`, every file it runs, and no *Try it live*: `widgetRun` `once` refuses it), *Manage ▾* (`manage`: Rename… through `askText` and `widgetSet` `name`, not a repo's or a one-file one's; Edit settings, Edit files, Open folder (`WidgetsApi.folder` at the button's rect), Logs, then `extMenuItems` less its first, Turn on/off: Show in, Size, Remix, Delete). Overview puts *Settings* (`WidgetCard`, its own Remix, folder, log and a red Delete: `.ib.danger`) first, then Preview and Everywhere. A new one's page has `Start` (the
steps, the UI kit's card (SettingsExtensions.tsx' `KitHero`, Settings › Extensions' too: `WidgetsApi.kit`, its crumb back the page's name), and, with Laki AI off (no chat beside it), *Copy the prompt*: `widgetPrompt`, which the laki-widget skill's SKILL.md shares as `widgetFormat`); with
its name and no files yet, *Not saved yet* (a failed first ask, a starter's or Remix's before the next view). App hides the floating chat there. The test fixtures `test/widgets/links` (a JS page, a `links` chip list) and
`test/widgets/my-prs` (shell, gh `--jq`, its `ui` and `sample`) are tested on the fake gh's `pr list` (`$FAKE_GH/prlist.json`) in
`test/widget.test.ts`. The browser pane doesn't paint cross-origin frames: check a JS
widget's page in Chrome (headless `--screenshot`).

The UI kit (`shared/widgetUi.ts`; the SDK's words: `docs/extensions.md` › The UI kit): widget.json's `ui`, one element
(both views; the full one without row limits) or `{ preview, full }`; a view widget.html has wins (`widgetRender`'s
`own`), `ui` fills the other (`uiTree`; scan's `full`/`preview` count it). `UI` (each type's group of
`UI_GROUPS`, by kind: Layout, Navigation, Text, Code, Numbers, Charts, Status, Lists, Media, People, Developer, Buttons,
Inputs, the table in that order: the gallery's sections and chips; blurb, `rows`: it
repeats rows itself with `each`, and its props: the guide's catalog, `laki widget kit`, the checker), `COMMON` (`if`,
`unless`, `each`, `tip`, `tone`: `hidden`, on items and accessories too), `uiHtml(spec, ctx, { full, cells })` (only
`esc`'d values in fixed markup; strings are `fill`'s templates over `{ …data, data, config, at, error, full }`, a path
prop is `valueAt`'s; an error with no data: the error block; one element's throw: a `.k-chip-err`), `uiCheck` (unknown
types and props with `near`'s guess, wrong kinds, a run not in `actions`, a row field not in the data), `UI_SAMPLES` (one
per type: the gallery's, the guide's catalog, the tests'). Rows a preview fits: `cells` down × 64 px (`data-line` at ½:
the first row, a bar's line). `UI_CSS` (`shared/widgetCss.ts`, in `WIDGET_CSS`, so a JS page has it): `.k` is a container
(`kit`), container queries per element, `[data-line]` for the bars, tones last (`.k .t-*`). Icons are `shared/icons.ts`
(`ICONS`, `iconSvg`; ui.tsx's `Icon` reads it). `uiBehave(root, send)` (`shared/widget.ts`, no outer names: `pageOf`
embeds `String(uiBehave)`): +N more, `data-run` (`data-arg`, `data-confirm`, `data-submit`: the nearest `[data-form]`'s
fields as JSON), `data-copy`, links, `data-open`, `data-laki`, `data-filter`, else a click opens the full view;
`Widgets.tsx` `act` asks a confirm (`ask`) and copies through the app. A JS page's `laki.ui(spec, data)` /
`laki.mount(el, …)` post `{ laki: 'ui', req }`, answered with `uiHtml` before the click checks (it only computes HTML).
`UiKit.tsx` `UiKitPage` (App's dialog `{ uikit, icons, back }`, Settings › Extensions › *UI kit* and *Icons*): a card per sample at 1×1,
3×1, 3×2 or full and as a status bar item, its JSON to copy; *Typography* (`TypeView`, `TYPE`: headings, sizes, weights,
styles, inline, blocks, each drawn by the kit beside its JSON, a click copies it) and *Colors* (`ColorView`: the tones,
the palette and `THEME_VARS` as `Swatch`es, each as this theme paints it, read off a canvas pixel; a click copies how an
extension names it; *In use*); *Icons* (`IconGallery`): every `ICONS` name in `GROUPS` (Laki's own, the app's, then
`icons.ts` `ICON_GROUPS`: 252 generic ones for extensions, drawn on the same 16 grid), a filter (`wordsOf`: ciFail is
"ci fail", a group's name too), a click picks it and copies its name, the picked one at four sizes, in each tone, and
as JSON (the icon element, a button, the rail); the CLI's `laki widget kit icons`. Tested in `test/widget-ui.test.ts`.

Dev mode (`laki widget dev`, the CLI's `dev`: `widgetDev` `folder`, then `widgetRuns` every 500 ms, a line per new run
and each `devError` change; `off`, `list`): `settings.widgetDev` (`SETTINGS_KEPT`; `settingsSet` rescans as it changes,
like `widgetDirs`), `devRoots` first in `widgetRoots` (a dev copy shadows the installed one of its id, sharing its
store), linking turns its widgets on and fetches them (`dev`, why `linked`). An agent's link (N10, `agentCaller`; a folder with an id you have installed outside dev refused, *it would cover your …*, its other ids' stores written off before the scan):
`settings.widgetDevAgent` (`SETTINGS_KEPT`; only `widgetDev` writes it: `settingsSet` `own`), its widgets off and an
`Entry`'s `agentDev` (the nearest linked folder's: yours inside an agent's stays yours), trusted as a repo's (`guarded`: on
only with `seen`, `trusted`/`files` over every file of its folder (no git listing, whose .gitignore it writes; hidden ones
and node_modules too), `untrust` as they change, `repoBad`; one that shadows an installed one that's on goes off at its scan, never inheriting it; the view's `agentDev`,
App's `repoSheet`); your own link of it makes it yours again. `watchDev` (from `scanWidgets`):
`fs.watch` recursive per root (a one-file root: its folder, for its name: a save by rename ends a file's watch), 300 ms debounce, `devChanged`: `scanWidgets` again, then each of its widgets fetched
(reason `dev`, why: the files). `scanWidgets` keeps the entry it had (`before`) when a dev widget's `manifestOf` or
`templatesError` (shared/widget.ts `templateError`, widget.html's and every `ui` string) fails, with `devError` (the
view's; Settings' *dev* tag, the tooltip, the page's banner). `widgetsStop` at shutdown. `devKeep` (core.ts): `devLog`
keys kept without dev mode (a dev widget's). Runs: `ran` per fetch and action (`RUNS`, 20, newest first, in memory:
`WidgetRun`, reason `RUN_REASONS` or `action:<name>`, `why`, stderr's `tail`), `exec` keeps stderr and the exit code (stderr, the error, a failure's stdout through `masker` as it ends);
`$LAKI_REFRESH_REASON` (`envOf`: one env for exec and `widgetRuns`' `env`, a secret and `SECRET` setting names masked, in
`LAKI_WIDGET_CONFIG` too); `widgetTick`'s reason `schedule`, the first client's `open`. `widgetMock` (`data`, a
`fixture`: `fixturesOf`, `fixtures/*.json`, or `off`: fetched now): the store's `mock` (the view's; Widgets.tsx'
`.widget-mock` chip), `fetchable` false meanwhile and `widgetRun` skips all but `manual`, whose data clears it; a
stream stops first (`stopStream`: its last line saved, not over the mock); `widgetSet` turning one on (off to on) drops it.
`widgetRm` refuses a dev widget (your code). The inspector is `Extension.tsx`' tabs (`ExtTab`; App's dialog
`{ extension, tab }`): `InspectHead` (Run now, Reload, the watching dot, `devError`'s banner), the head's *Edit* (Overview,
the Settings card scrolled to and lit, `spot`), Overview (`Preview`: *Sample* with a picker of widget.json's `sample` and
the view's `fixtures`, `widgetRender` `sample: <name>`, nothing kept; its *Everywhere* card: a sidebar cell of any size,
both bars, the button), `Inspector` (Data: Source (`SourceField`), its data (`widgetRuns` `data`, Apply `widgetMock`,
Live), `Examples` (the sample and each fixture: *Show it with this*, *Use as its data*: a static source); Runs, every 2 s
while shown; Env; Files: `widgetFiles`' texts, editable (`FileView`: ⌘S, Esc, *Save anyway*; the draft is
`ExtensionPage`'s, asked before it's lost) through `widgetFileSave` (`path` one of `widgetFiles`' names, `was`: refused
as "changed since you opened it" unless `force`; JSON parsed first; never a repo's (Remix it), a link or a file over
256 KB, `FILE_MAX`, as widgetFiles shows; the history's `snapshot` first, so Undo has it; then `scanWidgets` and a `reload` fetch), Open folder). A
widget's right click (`WidgetApi.menu` over `items`, App's: Fetch now, Inspect, Logs, Edit, then SettingsExtensions.tsx' `extMenuItems`: Turn on/off, *Show in ›* its places ticked, *Size ›* for a cell (App's *Edit* opens its page, Laki AI's chat there), Remix (not one file), *Delete…* (`WidgetsApi.rm`: asked, Undo; not a repo's or a dev link's); on a cell, a `CellButton`, a rail or foot button, a panel, and after a Desk tile's own items, its head's right click and ⋯) and `laki://settings/widgets/<id>[/inspect]`
(links.ts `extension`) open it. Tested in `test/widget-dev.test.ts`.

C2–C4 (`test/widget-build.test.ts`): `Builder.tsx` `DataTree` (the Data tab's *Paths*, Files' *Its data* while widget.json is edited, the Build tab): a key or value's path, `{{items.0.title}}` for a value, the bare path for a list or object, a value inside a list its each form (`{{title}}`, `{{this}}`); `bindable` (an input's or textarea's onFocus) makes it the target: a click there (its mousedown prevented, so the field keeps the focus) types at its cursor (`execCommand insertText`), else it's copied. `Builder`, the page's *Build* tab (`ExtTab` `build`, yours and not one file: `InspectHead`'s `build`): the kit's elements by `UI_GROUPS` (a click adds after the picked one, into it when it's a layout element (a `children` prop: `kidsKey`), a second one at the top wraps both in a stack; each starts as its `UI_SAMPLES` spec, `fresh`), the preview (the kit's HTML over widget.json's sample, a fixture or its live data, each element's `tip` set to its path in that copy only, then `data-bk`: hover, a click picks it; ponytail: an element whose HTML takes no tip isn't marked), the outline (`outline`: drag to reorder, onto a layout element to nest, Delete; `uiCheck`'s problems by its `where`), the props (`Field` per prop of `UI`'s and `COMMON`: an enum or bool a select, a list or object JSON, else a line; saved on blur or Enter). Every change is widget.json written whole through `widgetFileSave` (`was`: the text before it, one after another: `chain`), so a history snapshot (Undo) each. Hover links both ways through `widgetUi.ts` `readsOf` (an element's own props' template names and path props under its `each`, `items.*.title`). UiKit.tsx' `KitCard`: its ui and sample in textareas, drawn 300 ms after a key (`DRAW_AFTER`), `uiCheck` under it, Reset, *Make an extension from this* (the `widget.ui` cap): `widgetNew` `ui`, `sample` (widget.json with a static source of the sample, yours, on), its page opened.
K3 (`test/widget-table.test.ts`): widgetUi.ts' `table` in the full view only: `sortable` (a column's `sortable: false` out) makes `th[data-sort=<j>]` and each of its cells' `data-v` (`sortBy`'s path, a lone template's path: `{{ago updated}}` sorts by `updated`, else its words); `select` a `.k-sel` column (`data-sel` boxes valued by the row's `id`, `data-sel-all`) and the `[data-bulk]` bar (`bulk`'s buttons with `data-bulk-run`); rows past `LAZY` (200) `data-lazy hidden` with a `[data-lazy-more]` mark. widget.ts' uiBehave: a header's click (Enter, Space) sorts the tbody (numbers, ISO dates, then words; again reverses), every row shown after (its filter still holds), kept by the table's place in the view (`sorted`) and done again as it's drawn anew (a MutationObserver on the root, `drawn`); a box's change updates the bar (`picked`), a bulk button's arg is `{ ids }`; a captured `scroll` near the full view's table end shows 200 more. A rows box opened by *+N more* or a sort is `data-unfolded` (it was `data-open`, which a click took for a link to open). CSS: the full view's table scrolls in itself under a sticky header.

K6 (`test/widget-chart.test.ts`): widgetUi.ts' `chart`: every point's tooltip is a `data-tip` (a line's, a bar's: a `.k-ch-slot` rect across the plot, a line's from halfway to the point before to halfway to the next, `data-px`/`data-py` its point; a slice's circle, an hbars row, a scatter dot), no SVG `<title>`; widget.ts' uiBehave (`chartTip`, in `hover`: one mouseover listener, the tests' fakes keep one per type) puts a `.k-ch-tip` in the `.k-chart` by it (a small mark's centre, else the pointer) and a `.k-ch-hov` dot at a line's point (`data-hc`, the first series' color), gone on a mouseout to anything that isn't a point. `ticks`: `stepOf` (1, 2 or 5 × 10ⁿ, the nearest), lo and hi widened to it unless min or max is given, a grid line and an absolutely placed label each (`.k-ch-w`, the widest, holds the column's width). `threshold`: `thresholdsOf` (a number or { value, label, tone, color }), a dashed `.k-ch-th` and its `.k-ch-thl` label, the values in lo and hi. `at` (a row's own `at` or the template): when every row of a line or area has a time, `xAt` places it by time and `order` sorts the polyline, the slots and the head's last value; `whenOf` labels a time (its hour within two days, else its day). `xticks`: `.k-ch-xt` in the plot (the body's `xt` leaves room under it), evenly in time or by row. The full view (a chat's, a Reader's, an extension's): `ticks` 4 unless given (0: the top and bottom only), a line's `xticks` each point up to 8, else about 6, and bars and stacked (up to 24) each with its label under it (`cat`: `.k-ch-xt > .c`, every 2nd past 16, clipped to its slot, its whole name its tooltip) and its number over it (`vals`: a `.k-ch-val`, a stack's total; `values: false` none; `.k-ch-body.vals`' top margin holds the top one's, a scale under 0 12% lower for the lowest's, and no last value in the head: each bar says its own). `run`: `data-run` and `data-arg` (the row as JSON) on each slot, slice, row or dot; not in a line. uiCheck: run against the actions, a threshold's value.

K4 (`test/widget-diagram.test.ts`): widgetUi.ts' `diagram` draws its code (filled, escaped) as `<div class="k-diagram" data-diagram><pre class="k-diagram-code"><code>`; the window draws it after the sanitizer (WidgetBody and KitBody call MarkdownView's `diagramsIn`): MarkdownView's mermaid queue and cache (securityLevel strict, an `<img>` of its SVG: nothing in it runs), a `%%{init}%%` directive first with the theme's variables as mermaid's `base` theme (`themeLine`: each read through a 1×1 canvas over `--panel`, to hex: mermaid parses no oklch or display-p3). One mermaid can't draw keeps its code, the error as its title. A JS page (laki.ui) and the daemon's HTML show the code. `qr` is qr.ts (moved to src/shared for it: the daemon draws the kit) as an inline SVG, dark on white whatever the theme, `size` 16 to 1000 px; past version 40's 2,331 bytes it says so; uiCheck: a code, a value, a literal too long.

K1 (`test/widget-terminal.test.ts`): widgetUi.ts' `term` (UI, its sample, uiCheck: a run, no `{{`) draws `<div class="k-term" data-term="<termKey>">` with `<slot name="term-<key>">` and the command as its fallback; `termKey` (FNV-1a of run and cwd), `termsOf` (every term element in a ui). widgets.ts `widgetTerm { id, key, ws }` (an on one's; the element found by its key in widget.json, so neither data nor a page names a command): a core `Session` (`ext-<id>-<key>[-<ws>]`, `sh -c`, envOf and wsEnv, its cwd under the workspace or its folder), not a tab: `attach`, `input`, `resize` by its id; resources.ts `ownPid` lists it (`term:<id>`, main.ts' resourceStop: `termStop`); `termTick` (widgetTick) keeps `seen` while a client is attached, stops it TERM_IDLE after; off (widgetSet) and widgetRm stop its own (`termsStop`). AGENT_NO, REMOTE_NO; API 191, the `kit.term` cap. widgetTrust's `widgetWhat` lists the commands. Renderer: WidgetBody collects `.k-term[data-term]` after drawing (not for a sample or a turn's data) and portals a `TermSlot` per key into the host's light DOM (`slot="term-<key>"`: shown in the kit's slot, styled by the app's CSS, xterm's too): `WidgetApi.term`, then Term.tsx (`readOnly` in a cell and a peek, `still`; live in the full view).

R372 (`test/widget-dev.test.ts`): `watchDev` hands `devChanged` every changed path of the 300 ms batch: only the linked extensions they're in fetch again; one in none of them (a shared file) or unknown: all under that folder.
R371: the git facts (`diff`, `changed_files`, `commits`) are kept while the counts and HEAD stand, a minute at most (`GIT_AGE`, `LAKI_FACTS_GIT_MS`, from their last good read): a line replaced by another of its length shows then; a read that fails keeps the last ones. Text the same: no fetch.
R370: a store's two writers (`widgetStore` and a script's helper in `RUN_JS`) take turns by a lock beside the file (shared/kvFile.ts), held only while it's read, changed, checked and replaced; a dead writer's lock is taken over; a file that isn't JSON is refused, never started over.
M1 (`test/widget-store.test.ts`): widgets.ts `widgetStore` (`op` get, set, delete, keys, all; an on one's; `kvPath`: `widget-data/<id>.kv.json`, a per-workspace one's `widget-data/<id>/ws/<ws>.kv.json`; `KV_MAX`; `writeAtomic`; a key 1 to 200 characters, never `__proto__`; an agent's set or delete through `approve`, ask always; AGENT_OK, REMOTE_OK, FROM, ANSWER_NO; the `widget.store` cap, API 190). `RUN_JS`' `store` writes the same file (`$LAKI_WIDGET_KV`, envOf's and wsEnv's: a temp file of its own, then a rename). A JS page's `laki.store` (shared/widget.ts `stored`): a `store` message to the app, Widgets.tsx' handler (any time, its frame's own id; a sample's: reads only) calls `WidgetApi.store`, the answer back with its `req`. `laki widget store` (cli/main.ts: `$LAKI_WIDGET` or `--widget`, `$LAKI_WORKSPACE`). widgetFiles' `keptOf` takes it to the trash. Extension.tsx `StoreCard` (the Data tab: `storeAll`).

P6 (`test/widget-annotate.test.ts`): widgets.ts `annotate` keeps an action's JSON `annotations` (in the action's workspace, else its ctx's) or a per-workspace fetch's data's (only when the key is there: `[]` clears, a run without it leaves them) in `annots` (workspace → extension), `annotOf` checking each (inside the workspace, an absolute path made relative; line ≥ 1; text; level; `fix`), `ANNOT_MAX`; turning it off drops its own. core's `annotAt` (the view's `annotAt`) changes with them; `widgetAnnotations { ws }` (AGENT_OK, REMOTE_OK, a read) lists the on ones' by extension. Renderer: PanelApi's `annots`/`annotAt` (App's panelApi, only with `annotAt`), Diff.tsx `useAnnots` (read again as `annotAt` changes, by file and new-side line), `annotsOn`, `annotClass` (the line's edge, its worst level), `AnnotRows` under the line; FullReview and Changes (not a PR's or a turn's diff), the Review tab's *Add to comments* and *Add N extension notes* (each a `ReviewNote`, `quote` its line). Manifest `annotates`: the Settings card's *diff notes* tag.

Background (`test/widget-background.test.ts`): `"place": "none"` shows it nowhere (Extension.tsx' Preview says so, no
*Everywhere*); it runs as any other. widgets.ts `tell`: an action's JSON's `notify` (a `widget-say` with `notify`, App's
notification and toast) and `alert` (alerts.ts `alertShow` with the origin `the extension <name>`, its `limit` key
`widget:<id>`: 5 a minute even though the daemon calls it), from widgetAction itself, so a click, an event (`Ev.of`: the
event's workspace, a global one's too, for Recording mode's `hidden`), a schedule and a workflow all say it. UiKit.tsx'
*What it can do* (`CAN`, `CanView`): each capability's snippet and a Try with made-up words (the app's toast, api.ts
`notify`, a `Modal` with `KitBody`, an alert card through `notify`'s card with a `try-<n>` id), Make one through
Dialogs' `start` (`widgetNew` `kind`). Starter `background`.

U346 (`test/widget-state.test.ts`): `WidgetBody` draws a template's or kit's view anew at each fetch; what you did in it since (`did`, set by its events) is read off before (widgetState.ts
`viewState`) and put back after (`viewRestore`), by kind and place, ticks by the row's id, fields by name, a form's or box's in a repeated row by that row (`data-of`, widgetUi.ts `ofRow`: its item's id, else all of it), focus on a button only to one that does the same, only what differs from how it was drawn, for the same extension, workspace, view and sample. A form whose action went well
(uiBehave `formSent`: `data-sent`, or emptied when it was redrawn meanwhile) starts empty; a secret shown (`.k-sc`) closes.
F126 (`test/widget-ui.test.ts`): a JS page's `laki.onData(fn)` says `live` once; `WidgetBody` then keeps the frame's address while only its fetch moves (widgetFrame.ts `frameNext`), asks `widgetContext` (API 490; the context `widgetRender` bakes into the page: `viewCtx`) and posts it as `{ laki: 'data', ctx }`; `rev`, `net`, theme, cells, sample, settings or workspace: loaded again. A page that loaded with no layout (its body has no box: two loads within a moment, Chromium's swap of the frame; about 1 in 5 cold starts of the walk's `widget-live`) says `blank`, and `WidgetBody` draws its frame anew, once per address.
U361: a button's Sample (`CellButton` with `sample`, `useSampleFace`) asks `widgetFace` (API 506): label, badge and tip filled by `faceIn` from `sampleCtx`, the context a sample's view is drawn from; the button is disabled, no click, menu or key.
P5 (`test/widget-turn.test.ts`): the `turn` place (per workspace, as `row`: widgetSet and manifestCheck refuse it otherwise; Check warns without a `turn.done` handler). widgetEvents' `Job` carries the event's tab and time; `handle` notes its data's `at` before a `turn.done` handler and, after it, `turnMark` keeps any newer data with its `faceOf` (none when hidden) in the tab's runtime (`rtOf(tab).marks`, by the event's `at`, the last `TURN_MARKS` turns), in memory as Proof cards are; R20: a mark's data past `TURN_MARK_MAX` (64 KB of JSON) is a placeholder (`markData`), its face worked out from the whole first, and its full view refused with why. The tab's view has them without their data (`marks`); `widgetRender`'s `turn` (`{ tab, at }`; a JS page's `&turn=<tab>:<at>`) draws one on its data, in the tab's workspace. The renderer: Widgets.tsx `TurnChips`; Reader.tsx puts each turn's under it (before the first prompt of yours said after it, `Said.at`; the rest at the end), Needs.tsx' finish card the last turn's; a click is the dialog `{ widget, turn }` (WidgetDialog, WidgetBody `turn`). Starter `turn`: `git diff --numstat HEAD` in awk.

P3–P4 (`test/widget-layout.test.ts`): the store's `order` (`widgetSet` `order`: rounded, ±1e6, null clears; the view's, the `widget.order` cap); each place's renderer sorts by it (`Widgets.tsx` `byOrder`: none last, else as listed). Edit layout is Widgets.tsx' module store (`setLayoutEdit`, `useLayoutEdit`): App sets a `layoutEditor` (over the live list: a move across places is `widgetSet` `place` with the one it left swapped for the one it's in, then the place's ids numbered again in tens, only the changed ones written; ponytail: one order per extension, shared by its places), Dialogs draws `LayoutBar`; Esc ends it unless a resize is going (`.ext-resizing`). `editOf` makes a WidgetGrid, WidgetStrip or WidgetButtons item draggable (`laki/ext`: its id and place), focusable (arrows: `nudge`) and a drop target (before it); `zoneOf` the place itself (its end) and `Zone` its *Drop here*; clicks are taken in the capture phase and its insides take no pointer (CSS `[data-edit] *`). `resize`: a sidebar cell's corner, pointer captured, its span drawn as it goes, `widgetSet` `size` on release, Esc puts it back. P4's peek: `peekOf` on a bar's cell, a rail or foot button, a row mark (350 ms, `PEEK_MS`; not without a full view, with a setting unset, `hide.tip`, while editing, under reduced motion), one `WidgetPeek` in Dialogs: the full view's `WidgetBody`, pointer-less, a click opens it (`api.full`).

C1 (`test/widget-term.test.ts`): a shell tab's *Make a tile from this command* (menus.ts `tabMenu`, the `widget.term` cap) calls `widgetFromTerm` (`tab`, `text`: Term.tsx `xterms`' selection; AGENT_NO, REMOTE_NO, ANSWER_NO): the selection's first line is the command (`PROMPT` dropped), the rest its output; none: session.ts `lastRun`, OSC 133's B, C and D marks (`mark`: the command's line from B's column, the output from C to D, wrapped lines joined, 64 KB). `widgetNew`'s `made` (a function: never over RPC) writes widget.json (`script: fetch.mjs`, `sample`: widgetStarters.ts `shapeOf`, `ui`: `uiFor` by its shape: rows of objects a table of their first 6 keys, a number a stat, lines a list, else json; `needs.bins` from `binsIn`) and `fetch.mjs` (the command through `/bin/sh -c` in the tab's folder, `shellCwd`, its JSON or `{ lines }`), store off. The page opens on it; its chat offers *Improve with AI* (`IMPROVE`) while its description says *From a terminal*.

Starters, the schema, the checker, one file (Part 3; `test/widget-check.test.ts`): `shared/widgetStarters.ts` `STARTERS`
(`STARTER_KINDS`; each `files(id, name)`: widget.json with `$schema`, `fetch.sh` that cats `fixtures/sample.json`, the
real fetch in its comments, `fixtures/empty.json` and three more made-up variants (`variants`; not launcher's nor onefile's), a README; `panel`'s `laki.d.ts`; `onefile`'s `<id>.5m.sh`; `context`'s three menu actions, no fetch, `summary.sh`, `file-stats.sh`, `branch-note.sh`). `widgetNew`:
the id slugged and made unique (`taken`: a widget, a store, a folder or file of it), `<data>/widgets/<id>` (`dir`: an
empty folder of yours; `onefile` in the folder itself), the store `on`, fetched (reason manual, why made); the CLI's `new`,
Settings' *New ▾* (`WidgetsApi.make`: App opens its page on Overview; `ExtensionPage`'s `seen`: one not in the view yet isn't
"deleted meanwhile"). `shared/widgetSchema.ts`: `MANIFEST` (widget.json's keys, each described), `WIDGET_SCHEMA` (draft-07:
`ui`'s elements a `oneOf` by `type` from `UI`'s words), `LAKI_DTS` (`window.laki` and `UiElement` for a JS page),
`manifestCheck` (unknown keys with `near`, kinds, places, sizes, `click`, `config` specs); `WIDGET_SCHEMA_URL` from
`types.ts` `REPO`; `scripts/widget-schema.ts` writes `docs/widget.schema.json` (the test fails while they differ).
`widgetCheck` (`checkOne` per `foldersIn` source): `manifestCheck`, a one-file's `seconds`, `script` inside the folder,
`templatesError`, `uiCheck` alone, then against `sample`, each `fixtures/*.json` and (with `run`) the fetched data, only
what the data adds (`against`); `run` is `widgetRun(…, true)` (`force`: an explicit run of an off one of the user's, never
`by: 'ai'`) and needs the widget in Laki at that path; a renamed one-file's old store said. `UiProblem` `level` ok, warn,
error; the CLI prints ✓ ! ✗ and exits 1 on an error; the inspector's Check tab (`Check`, `WidgetsApi.check`); MCP's
`laki_extension_check` (never runs). One file (`ONE`, `isOne`: `<id>.<n><s|m|h>.<ext>`, executable or `#!`, 256 KB): a
`Source`'s `file`, `oneFile` parses `<laki.*>` tags (`VAR`: xbar's settings) into a `Manifest` whose fetch runs the file
(its shebang when it isn't executable); `pathOf` is its path, `widgetFiles` gives the file only, `widgetRm` removes it
only. `widgetWrite` and `widgetFiles` take `fixtures/<name>.json` (`FIXTURE`; the folder not a link).

Per workspace (Part 4; `test/widget-ws.test.ts`): widget.json's `scope: 'workspace'` (`scoped`) makes an instance per
workspace (`instOk`: live, not Terminals' or Browsers', not on a host: ponytail), its data `<data>/widget-data/<id>/ws/<ws>.json`
(`Inst`: data, at, error, mock; `readInst`/`writeInst`), its meta and face in the entry's `inst`; the store keeps the
settings. `keyOf` (`<id>@<ws>`) keys `running`, `again` and `runs`; `wsOf` resolves a call's `ws` (required when scoped,
refused when not, never an archived one); `keep` writes a fetch's or a mock's result to the store or the instance.
`wsInfo` (core's `wsVars`: `agentVars`' values, as `varsIn`) is templates' and `ui`'s `workspace`, a script's
`workspace` (`LAKI_WIDGET_WS`) and `wsEnv`'s `LAKI_WORKSPACE`, `_NAME`, `LAKI_PROJECT`, `LAKI_BRANCH`, `LAKI_BASE`,
`LAKI_PATH`, `PORT`, `LAKI_PR`, `LAKI_STORAGE_FOLDER` (once `ws.storage`), and `LAKI_WIDGET_FILE` its file; `SAMPLE_WS`
a sample's. Fetched only on screen (`onScreen`: each shown client's `view.ws`, else its tab's workspace): `widgetTick`
per instance (`due`), `select` (core's `setView` as a window's workspace changes) only the scoped ones; `refetch` (dev,
settings, reload, linked) does the same; `AT_ONCE` (4) per extension, more refused; `soon` queues one or
runs it (F129: agent-runs.md). `instView` gives the view's `inst` (the ones fetched, live). `widgetsGone` (core's `dropWs`) deletes
a workspace's files; `widgetRm` the `<id>/` folder; archive keeps them (not in `inst` while archived). `checkOne` warns
when a scoped one uses nothing of the workspace (`WS_USE`) and wants `ws` to run; `manifestCheck` refuses another scope.
The renderer: App's `wsHere` (none under a page over every workspace: `covered`, nor a terminal's, a browser's, a
host's) is the view's `ws` and `Widgets.tsx` `inWs` (an instance over the widget, `here`: null is *Select a workspace*,
`NO_WS`, dimmed `.no-ws`); `WidgetApi`'s render, run, action and say and `WidgetsApi`'s run, runs, mock and check take
`ws` (`w.here`); `ExtensionPage`'s `spots` and `here` (the selected workspace's instance, else the first; the inspector's head names it, `.ext-ws`); Settings' row says *per
workspace*. The `workspace` starter (*This branch*). The `pullmain` starter (*Pull main*): a status bar button per
workspace (no `ui`: a button), its badge the base's commits not in the branch (`fetch.sh`: `git fetch origin <base>` once per repo every 15 minutes,
20 s at most, its mark `laki-fetched-<base>` in the common git dir (FETCH_HEAD is per worktree), a failure said in its
`tip`), its `pull`
action by `how`: `agent` (`laki send <ws> --when-idle`: an action picks by its setting, which the kit's `do: send`
can't), `git` (fetch, merge; conflicts to `claude -p`), `ai` (`claude -p`); `claude -p` runs in the background (an
action has 2 minutes), its last line pushed back as `last` (`laki widget push --merge`), which `notify` says; tested in
`test/widget-check.test.ts` with the fake claude's plain `-p`.

C13: the `composer` place (per workspace, as `row` and `turn`: widgetSet and manifestCheck refuse it otherwise): Widgets.tsx `ComposerMarks` (`composerOn`: on, scope workspace, not hidden, with a click action, a badge or a label), the Reader's `ReaderApi.composer` above its box (App's), its badge or label (else its own label or name) and one button for its `click` (`runClick`), never a page; none: no strip. It fetches as any per-workspace one on screen (`shownIn`'s `onScreen`).

F131, its history: widget.json's `history` (`shared/widgetHistory.ts`: `historySpec` reads it, `historyBad` says what's wrong, `pointAdd`,
`samplePoints`), kept by `keep()` after data with a new `at`, no error and no mock, in `<data>/widget-data/<id>.history` (`daemon/widgetPoints.ts`; a
workspace's `<id>/ws/<ws>.history`, gone in `widgetsGone`; no `.json`, as the runs file's; `keptOf` takes it to the trash). In the render and face
contexts (`histIn`), `$LAKI_WIDGET_HISTORY` (a script's `history`, RUN_JS), `laki.history`. `lookup`'s `columnOf`: `history.open` is a column. The Data
tab's `HistoryCard`: `widgetStore` ops `history` and `historyClear` (an agent's: refused).
