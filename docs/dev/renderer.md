# Links, the preview and the renderer: how they work

### Links

`laki://` (electron-builder's `protocols`, `setAsDefaultProtocolClient` when packaged): main's `open-url` queues a
link until the renderer says `deep-link-ready` (preload's `onDeepLink`; a main-frame navigation resets it), then
sends `deep-link`. `links.ts` `parseLink` (tested in `test/links.test.ts`), App routes it once the view is in: a
workspace or tab, the new-workspace page filled in (`initial`: a prompt and a name, never a preset, L12; `linked`: the
page's *Filled in from a link* while the prompt is the link's), Scheduled tasks, the Board, Settings, Help, About, Get started (`onboard`: the Help menu's *Get Started Again…*), My Desk (`desk`), the UI kit (`uikit`, `/icons`: its icon gallery, `/can`: What it can do) and the starter picker (`starters`: App's dialog `'starters'`, UiKit.tsx' `StarterPicker`; a pick is `WidgetsApi.make`, its page with nothing behind). Links select and fill
in; they never create or run anything.

With File › New Window's windows (Labs, main's `moreWin`), a link and a notification's tab (`show(tab)`: a card's
click, a bubble's, the menu bar's) are routed: each window's renderer says its selection (preload's `selected`, IPC
`win-sel`, App's tab and workspace as they change) and main notes when each was last in front (`seen`); guards.ts
`chooseWindow` picks the one showing that tab (else that workspace: `linkTarget` reads `laki://ws/<id>?tab=`), else the
one in front last, else the first, which `front` restores and raises (tested in `test/main-guards.test.ts`). Only the
first window's `deep-link-ready` holds links back; a New Window's is sent to at once. Laki forward with no tab (the
global key, the Dock) is the first window, as are the Dock's count, the menu bar, floated tabs, the side panel's window
and the agent browser.

### The app's pages: app://laki (S9)

The built pages (`index.html`, `ask.html`, `floater.html`, `annotate.html`) load from `app://laki/`, not `file://`:
main registers `app` as a privileged standard scheme (`registerSchemesAsPrivileged`: standard, secure, fetch, code
cache, stream) and serves it on the default session only (`serveApp`, `protocol.handle`): guards.ts `appFile` maps a
URL to a file of `out/renderer` (another host, `..`, a NUL or a bad escape: 404), `net.fetch` of its `file:` URL gives
the type. The preview, Browsers and the agent browser have no `app:` scheme. `pageURL(file, query or hash)` is what
each window loads (dev: the dev server's URL instead). Why: on `file://` the CSP's `'self'` is any file on the disk,
so an HTML injection could load a script an agent wrote into its worktree beside the preload's bridge; on
`app://laki` it's out/renderer alone. The CSP (electron.vite.config.ts' `csp`, the build only) also says
`script-src 'self'` and `object-src 'none'`.
- guards.ts: `appPage` (the built origin by its prefix: node's URL gives a custom scheme's origin as `null`),
  `fromApp`, and `tokenPage`/`fromTokenPage`: `conn` (the daemon's port and the app's token) answers index.html's
  pages only (the app window, `?window=` new, ai, tab, sim, quick), never a card's, the bubbles' or the editor's.
- The daemon takes Origin `app://laki` (not `file://`) or none (the CLI). A daemon from before (API < 167, still
  running after an update) would refuse the window, which then can't see it's stale: main's `daemon()` pings it once
  and asks it to `shutdown { keep: true }`, then starts this bundle's.
- localStorage moved with the origin, once (`moveStorage`, userData's `storage-moved` marks it): a hidden window reads
  the `file://` origin's on an empty page, then writes what `app://laki` lacks on `icon-192.png` (no app script runs
  there). `moving` keeps that window's close from quitting on Linux (`window-all-closed`).

### Preview

The side panel's Preview: a `<webview>` (`webviewTag`) made by hand in `SidePanel.tsx` `PreviewTab`. Its address bar
is `text.ts` `previewUrl` (a path on the port, `:5173`, `localhost:…`, a site, a URL) and `previewAddr`; a size
(`SIZES`, `parseSize`, the devices bar) gives `.web-host` that width and height and `transform: scale()` down to
`.web-body`. Main's
`will-attach-webview` drops any preload, forces no node, sandbox and context isolation, and refuses a `src` that
isn't `http://localhost` or `127.0.0.1` (the first page; after it, the address bar and links go to any website: `go`'s
`SITE`, a bare `example.com`, is https), or a partition other than `persist:preview`, whose session grants only
`PREVIEW_OK` permissions (Electron grants all by default). No `allowpopups`: its popups are blocked. `capture` (IPC) takes a webview of the
asking window by its `webContentsId` and returns a PNG (base64); `ShotBox` saves it (`imageSave`) and sends its path to
the agent. The crosshair (F5's design mode: `pick`, the app only, a local page only: `LOCAL`, the button shown and the pick
refused elsewhere; ⌥⌘P, `KEYS`' `previewPick`: keydown.ts with the focus in `.web-tools` or `.web-body`, or main's
`before-input-event` on a `persist:preview` guest, sent as `browser-key`; both fire `laki-preview-pick`) runs
`pickElement`'s source in the page (the webview's `executeJavaScript`, the guest's webContents': no preload, no bridge):
it outlines what's under the mouse and resolves the clicked element (a short unique CSS selector, its opening tag, id,
classes, text up to 200 characters, size, its outerHTML up to 1,500 characters, the computed CSS of `CSS_KEYS` that
isn't a default, its rect and the page's width, the URL), or null on Esc (`window.__lakiPick(null)` cancels it from
outside); the app then captures the webview and `crop`s it to the element (a canvas, scaled by the image's width over
the page's) and opens `PickBox` over `.web-body` by the element (`pickAt`: under it, above when there's no room): the
selector, size, text, the screenshot, `sourceGuess`'s files (daemon files.ts: `git grep -l -F` of `pickWords`, its id,
hand-written classes and text's start, the first in one or two files, 3 s a word), your words; *Send to* the first of
`PanelApi.agents` (`toAgent`, as its turn ends). text.ts `pickPrompt`: your words, then the element in a fence
(shared/fence.ts `fenced`, `untrusted`: the page's own text, data), the saved screenshot's path, `Likely source:`. In a browser on the Mac it's an iframe (the CSP's `frame-src`); elsewhere, a note.

A new, empty Browsers page (nothing loaded: `blank`, till a page or an address) lists *Running dev servers* (`DevServers`;
text.ts `devServers`: each workspace's `ports` but a Browsers one's, `portNames`' name, `procs`' process, by project),
the webview under it at no height (`.web-body.gone`); a click loads `http://localhost:<port>` there.

A Browsers page's camera (`BrowserPane` `shot`, preload's `pageShot`, main's `page-shot`: the app window's own webview
only; what's in sight by `capturePage`, the whole page by `wholePage`, DevTools' protocol `Page.captureScreenshot`
`captureBeyondViewport`, 16384 CSS pixels tall at most, refused with its DevTools open), copied (`ClipboardItem`) or
saved as `~/Downloads/<host>-<date>-<time>.png` (`-2`… when taken), its path back for App's toast (*Open*).
A Browsers workspace's page (`Browser.tsx` `BrowserPane`, over `.term-wrap` in place of the terminals; App's `browsed`:
ones opened since start stay mounted, `visibility: hidden`) is a `<webview>` in `persist:browser`: main's
`will-attach-webview` lets it start on any http(s) page, `did-attach-webview` turns a link to a new tab into a load in
place and gives a `window.open` popup (`disposition` new-window: a sign-in's) a small sandboxed window in the same
session, its opener kept (`allowpopups` plus `setWindowOpenHandler`), a link to a new tab (`disposition` background-tab: a middle click or ⌘-click, or the menu's *Open Link in New Tab*;
foreground-tab: target=_blank, selected) goes to the app as `browser-tab` (preload's `onBrowserTab`), App's `quickNew`
with its `url`: a Browsers workspace of its own (a page that plays sound: main's `audio-state-changed` as `browser-audio`,
App's `sound` by workspace, a speaker on its sidebar row, `.ws-sound`, that mutes it through `browser-mute`; muted, it
keeps the speaker till unmuted), named by its host until its title (⌘T or the tab bar's + there: an
empty one; ⌘W: App's `closePage`, `wsRm` at once, the next one of the project selected; Undo or ⇧⌘T on a Browsers page (`reopenPage`, `closedPages.ts`: the last 10) a `quickNew` of its URL, then its name (one you gave it), color and pin (`wsSet`) and its group (`reorder`);
from inside the page, main's `before-input-event` takes ⌘W and ⌘T from it and sends `browser-key`, preload's
`onBrowserKey`, App's keys as if typed there); a right click is main's `pageMenu` (link, image, selection or field, back, forward, reload, Inspect Element: `inspectElement`; the toolbar's `</>`: the webview's `openDevTools`), its session gets `PREVIEW_OK` permissions only and Chrome's user
agent without Laki's and Electron's names; on accounts.google.com (main's `googleSignIn`, every webContents of the session: the page and a sign-in popup) Firefox's (`FIREFOX`, the request's header too, no `sec-ch-ua*`), which Google lets sign in; its rejected page opens the sign-in in your browser (`shell.openExternal`, its `continue`), a popup closed, and `BrowserPane` says so. `text.ts` `browserUrl` reads the address bar (a URL, a site, else a
DuckDuckGo search).

The agent browser (`browse` above) is main's: hidden `BrowserWindow`s per workspace, its tabs (`AgentWin.tabs`, ops on
`at`'s; `AGENT_TABS` 5 at most; `tabs close` of the last leaves a blank one) (1280×800, a partition of
its own, `AGENT_BROWSER`, in memory: S12, never the Preview's cookies; `PREVIEW_OK` permissions; sandboxed, no popups, navigation and redirects kept to local URLs), destroyed after 10 idle minutes; #4: each tab's page log (`PageLog`,
a `WeakMap` by its webContents): every `console-message` and, through its `debugger` (attached as the tab opens, `watch`;
`Network.enable`), each request (`netEvent`: requestWillBeSent, a redirect ending the one before, responseReceived,
loadingFinished, loadingFailed), `LOG_MAX` (500) of each, each with its page (a main-frame `did-start-navigation`
starts the next); headers, a URL's query and a body (`maxPostDataSize` `BODY_MAX`) redacted as they come
(`shared/pageLog.ts`: Cookie, Set-Cookie, Authorization, API keys; JSON's and a form's password, token, secret and key
fields). The `console` and `network` ops read it (`pageLog`: this page's unless `keep`; `failed`, 4xx, 5xx and failed
loads; `n`, one request whole, its response body asked for then, `Network.getResponseBody`, binary as its size); the CLI
and batch print `logSays`;
click and fill run in the page (`pageJs`: the first match, scrolled into view; fill sets the value through the
native setter and fires input and change), then wait 300 ms (`settle`: and a load it started, 5 s at most). Open,
click and fill answer with what they caused (shared/types.ts `BrowseDid`): `nav` (moved), `errors` (`console-message`
errors), `blocked` (popups, and navigations off localhost, refused), 20 of each, this op's only; click and fill also
`changed`, `pageChanges` over the page's innerText lines before and after (+ added, - gone, `CHANGED_MAX` 20, then
how many more); an op (not fill) that changed nothing on the same page looks once more a second later (a fetch's answer). The CLI prints `browseSays`; MCP's `laki_browser` gives it as JSON.
select, check and scroll run in the page too (select: the option by its text, else value, else a text that has it,
through the native setter; check: a checkbox, a radio, a label's control or a `role` checkbox/switch/radio, clicked
only when it isn't so already; scroll: the element or the page by `px`, a screen, or to an `edge`, answered with
`scrolled`). Hover, press and drag are trusted input through the window's `debugger` (`cdp`: attached once, focus
emulated, as a hidden window has none): `Input.dispatchMouseEvent` to the element's middle; press's `keyEvent`
(shared/types.ts) as `Input.dispatchKeyEvent`; drag presses, moves in 10 steps and releases, with
`Input.setInterceptDrags` on, so an HTML drag (draggable) is caught as it starts and dropped on the target
(`dispatchDragEvent` enter, over, drop) while a pointer-events list just follows the mouse. back, forward:
`navigationHistory`. ponytail: main's code, no test drives it (Electron); `pageChanges`, `browseSays` and `keyEvent`
are tested in `test/units-more.test.ts`.
upload (#2): files.ts `uploadFiles` first (no SSH host or codespace, no home-folder project; 1 to 20 paths, each resolved
against the worktree, then `realpath`: inside the worktree's or its storage's real path, a file, `FILE_MAX` at most, so
a symlink out is refused), then a copy of each (opened `O_NOFOLLOW`) in `<data>/uploads`, kept a day, to main: Chromium
reads a picked file only when the page does, outside any sandbox, so the path itself, swapped later for a link to a file
the agent's sandbox won't read, would hand that over. Main checks the selector is an `input[type=file]`, enabled,
`multiple` for more than one, then `DOM.setFileInputFiles` on it (by `objectId`, through `cdp`), and answers the names
the input then holds (`BrowseDid.uploaded`). The page sees real `input` and `change` events.

### The memory budget for hidden Browsers pages

`settings.browserBudget` (MB; unset or 0: off; Settings › Resources, in the app only). Every 15 s App calls `unloadStep` (`shared/browserBudget.ts`, pure): main's `browser-mem` adds up the guests' processes, each once (`app.getAppMetrics`), and over budget the oldest hidden page goes, one a step, the way Resources' Stop does (out of `browsed`; opening it loads `w.browser`). Never the current workspace (asked again after each await) or the two last used (`KEEP`). `browser-guard` holds a page for what main sees itself, per guest (`guests`, `did-attach-webview`): media playing, a download, `debugger` attached or DevTools open, a key typed since it navigated, and the form check in an isolated world; a check that fails or takes over 1.5 s holds it too. `budgetSaid`: why nothing went, shown in Resources. ponytail: a box ticked with the mouse in a cross-origin frame isn't seen; Browsers workspaces only, not the Preview or agent browsers.

### Renderer

`src/renderer/src`:

- **What loads when** (E8): `main.tsx` imports `App` (the app window) or `NewWindow.tsx` (a floated one) as the fonts
  load, so each loads only what it draws. Dialogs.tsx' `PRELOAD` and `lazyPage`: Settings (its sections with it), an
  extension's page, the UI kit, Help, a project's page, the AI page, the board and Scheduled load as they open, in
  their frame meanwhile (`Waiting`), or as the pointer comes over their rail button (App's `railButton`); App's
  FullReview and the floating AI chat as they first show. What the rest reads of Settings is `settingsBase.ts` (fonts,
  the terminal's look, designs, the rail, row marks, `isSection`) and `extMenu.ts` (an extension's menu); a type from a
  page is `import type` (`verbatimModuleSyntax` keeps `import { type X }`'s module in the bundle). Measured with
  `npm run test:ui` (its first load and `first-row`): the window's first load 3,900 KB of JS in 7 files before, 3,021
  KB in 12 after; the first sidebar row painted at 177–219 ms before, 179–210 ms after (the parse saved is within the
  noise). The board's own chunk is 11 KB, but its import of the AI page's `Thumbs` kept that one in the first load.
  Their CSS too (`npm run size`): a styles.css rule that only one lazy page draws is in that page's own file
  (`ai.css`, `extension.css`, `uikit.css`, `schedules.css`, `board.css`, `review.css`, `settings.css`, `project.css`), imported by it, so it loads
  with its chunk, after styles.css, components.css and looks-base.css (a look's file may come after). A rule moves only when no rule of the same
  specificity after it styles the same element (Glass's `:is(input, select, textarea)` beat `.kit-edit textarea` only
  by coming later; `.ai-shimmer`'s reduced-motion override follows it): those stay in styles.css. `test/css.test.ts`
  (`PAGES`) holds the page files to styles.css' checks.
- **Cost of a redraw** (E7, 2026-11, 60 workspaces, 140 tabs): a state event from the daemon to React's commit, built
  app: 3–5 ms (dev React: 25–35 ms; App and the sidebar's rows, every one, each time; a hover card two of those;
  typing in the Reader box only the box). Under a frame, so no memo work: memo on `Icon` and `Glyph` measured no gain
  and went. To measure again: a world (`npm run demo` with more workspaces), and `window.__REACT_DEVTOOLS_GLOBAL_HOOK__`
  defined before React loads (its `onCommitFiberRoot(id, root)`: `root.current.actualDuration` in dev; the fibers with
  flag 1 rendered).
- **Structural sharing** (2026-11): a `state` event's view keeps the last one's objects where nothing changed
  (`viewShare.ts`: workspaces, tabs, projects and widgets by id and JSON, other top-level fields by JSON;
  `test/view-share.test.ts`), so a memo'd part sees the same object unless something of its own changed. A patch (P2:
  api.ts applies it onto its last view, `viewPatch`, before any listener: they all read a whole view) keeps every
  object it didn't name already, so App skips viewShare for it (`m.patched`). Three parts are
  kept (ui.tsx `Kept`: a render function and its deps, each compared by `Object.is`): a sidebar row (`Sidebar.tsx`
  `wsRow`), a tab of the tab bar (`TabList`) and a pane's body and foot (`Panes`' `deps`, App's `paneDeps`). Their deps
  list what they draw from (a row: its workspace, its tabs one by one, the settings, projects, widgets, flows, whether
  it's open, picked, dropped on, its step, clashes and radar as text…); add one there when a part starts reading
  something new, or it won't redraw. What they call on an event goes through the latest app, never the closures of the
  render they were kept from: `app.cur` (the `AppCtx` of App's last render; Sidebar's and TabList's `L()`), App's
  `paneNow` and the proxies over it (`readerLive`, `turnLive`), Sidebar's `widgetLive` and `dropLive`. A tab's status
  change then redraws its row, its tab and its pane (when it shows), and the status displays; measured with React's
  `Profiler` over one fake turn (dev React, `npm run demo` with `LAKI_DEMO_MANY=30`): 30 workspaces 94 ms of commits to
  26 ms, 3 workspaces about 57 ms either way (the open workspace's own parts, Needs you and the status bar).
- **`App.tsx`**: the state, effects, toolbar, send bar and status bar. Its parts read it through `appCtx.ts` (`AppCtx`,
  built each render): the sidebar (`Sidebar.tsx`), the tab bar (`TabBar.tsx`), the menus (`menus.ts`), the palette and
  its items (`Palette.tsx`), the keys (`keydown.ts` `onKey`), the pages and dialogs (`Dialogs.tsx`).
  - The tab bar's toolbar (`toolbar.ts`, pure, `settingsBase` re-exports `TOOLBAR_ITEMS`): its buttons by group (view,
    open elsewhere, workspace, `ext:<id>` an extension's top bar ones), `toolbarOf(settings.toolbar, items,
    settings.toolbarSeen)` (unset: the default, today's bar; an unknown id dropped; one new since `seen` at its default
    place); TabBar's `toolbarHere` the ones that apply, `ToolGroup` (role group, a `.capsule` each: the look's glass or
    flat; the sidebar's top row too), `capsulesOf` joins a group of one to the next (the last to the one before: no capsule of one icon; the Terminal |
    Reader switch and the extensions' strip stay their own), `collapseOf` folds groups from the right into ⋯ by the bar's width (one
    ResizeObserver); a hidden or folded button's `BTN[id].item` is in ⋯. ⋯ and Run are fixed, never items.
    `ToolbarSheet.tsx` (Dialog `toolbar`, `laki://toolbar`, main's View › Customize Toolbar…, the bar's right click,
    Settings › Appearance) saves each change. The tabs over the terminals are in `.tab-list` (flex 1, `overflow: clip`):
    `fitTabs` (each `--tab-min`, the selected one always shown, the rest behind `.tab-more`'s +n, its menu, its mark the
    hidden ones' `rollup`); a strip beside the terminals scrolls as before. Tested in `test/units-more.test.ts`; `npm run
    test:ui`'s `tab-overflow`.
  - ⌘K's preview (`palettePreview.ts` `previewOf`, pure, the highlighted item's only, from the view: no daemon call as the
    arrows move): a workspace's or tab's agents (status, time running), plan (`planCount`, `planNow`), PR, diff, One next
    step, its focused agent's `last`; a command's words (Settings › Keys' `KEYS` label, else its label after the colon),
    key and `on` (the workspace an item of `if (ws)` acts on). At `(min-width: 720px)` (`useSyncExternalStore` on
    `matchMedia`) `.palette-body.two`: the list at 45%, `PreviewPane` beside it; ⇥ from the box focuses its buttons
    (an item's `acts`: Changes, Ship; *All actions* is the old ⇥ list), Esc back; the box is `aria-describedby` it, not
    live. Recording mode's private workspaces: `null`. Tested in `test/units-more.test.ts`.
  - Ship (U5): `Ship.tsx`' sheet, Dialogs' `ship`: `shipDraft` and the `diff` (uncommitted) as it opens (`load`), a
    file's diff on a click (`diffByFile`), Diff.tsx' `RiskMark` after a file's name from walk.ts `risksOf` (`fileRisk`:
    every hunk's `riskWords`, each once; the Review tab's files and its *Read with care (n)* chip too (beside it Diff.tsx'
    `useHideTests`: walk.ts `isTestPath` files out of Review's and Changes' lists, `laki.hideTests` per project, `OnlyTests`
    when that's all; test/walk.test.ts), `useMemo` on the
    diff's text, per window), `gated` around `ship`; the banner's *Update from <base>* (AppCtx `updateWs`, the status
    bar's ↓n merge: `wsUpdate`, its toast; meanwhile the sheet's buttons wait, then `load(true)`: the files and secret
    finds anew, the words and picks kept; a failure in its error line) and *N overlaps* (Dialogs' `setOverlapsAt`, Check
    overlaps over it: Modal's Esc closes only the top `.overlay`); after an Open PR, the sheet's Merge when green and Send CI failures as
    `wsSet` (no second ask: the box was it). ⌘↵ is Open PR. In a short window each column scrolls (`.ship-cols`' one
    `minmax(0, 1fr)` row); on a phone the files sit over the words, scrolling as one. The secret check's finds (the
    draft's `secrets`, then a stopped ship's) over the columns, a ticked file's only: *Untick*, or *Not a secret* (its
    hash in the next ship's `allowSecrets`; the last one of a stopped ship ships it again at once).
  - ⌘K commands' keys: `shared/keys.ts` `COMMANDS`, `settings.cmdKeys`; `keydown.ts` builds `paletteItems` only when a press matches and runs the item with that `id` (one that doesn't apply now lets the key go on).
  - Keys are handled in a capture-phase `keydown`; xterm never sees ⌘ keys. Settings › Keys' (`shared/keys.ts` `KEYS`:
    17 actions, an id, words and a default each; `settings.keys` over them, `keyMap`: '' none, one `keyOk` refuses (no
    ⌘, ⌥ or ⌃) the default) go first, after the picker's: `kb`, `keyFor` (the layout's character, `keyLabel(e, true)`,
    then the physical key: Dvorak's ⌘K, Cyrillic's, ⌥'s) into `bound` (false: not now, the key goes on: ⌘[ in a
    field); a rebound one's old keys do nothing. `keys.current`'s `force` runs one by id (`browser-key` with an id: the
    menu bar's, a Browsers page's). The rest (`FIXED`: ⌘1…⌘9, ⌘↑ ⌘↓, ⌘O, ⌘E, ⌘D, ⌘⇧N, zoom) are the `act` map's. `kh`
    and `kt` put the keys in use in menus' hints and tooltips; `bridge.keys` sends `settings.keys` to main. ⌘⇧N clicks the tab
    bar's + (`.newtab-btn`): a menu opened by a key's click (`detail` 0) has its first item picked (`Menu` `first`).
    ⌘⇧A is `toggleArtifacts` (the status bar's Artifacts strip, `gallery`); ⌘L is Send later (`canLater`); ⌘⇧⏎ is
    `toggleFull` (the tab bar's ⋯ › Full screen): `.app.full` hides the chrome (styles.css), `.full-exit` brings it back, and main's
    `full-screen` IPC puts the window full screen (`focusFull`: whether it was, restored after, and what `saveWin` keeps).
  - Per-viewer UI state is in `localStorage`:
    - `laki.ws`: the selected workspace;
    - `laki.tabs`: the selected tab per workspace;
    - `laki.groups`: each workspace's tabs, each a split tree of sessions (the daemon's `layouts`, kept here for the first paint);
    - `laki.sideW`: the sidebar's width per `RailKind` (`sideKind`: the rail's kind, projects without the rail; `laki.side`, the
      one width before, seeds each); `laki.sideOpen`: whether it's shown;
    - `laki.rail`: the rail layout's kind (`RailKind`: projects, shells, browsers);
    - `laki.folded`: the projects whose workspaces the sidebar hides (a click on the project's head; `rows.dragged`
      keeps a drag's click from folding it), and the seps whose workspaces up to the next sep it hides (`shownRows`);
    - `laki.panel`, `laki.panelTab` (`info`: ⌘I's), `laki.panelW`: the right panel; `laki.previewW`: the file preview's
      width (null: it shares the room with the terminals; a double-click on its edge goes back to that) (both
      `Panes.tsx` `PanelHandle`: no cap but the terminals' 280px, also `max-width` in styles.css);
    - `laki.theme`: the last `Paint` (theme, glass, font), painted before the daemon's settings arrive.
    - `laki.active`: when each agent tab last worked or waited (ms), for the bubbles' recent ones; closed tabs drop out.
    - `laki.runsSeen`: the newest run the Scheduled tasks page showed (the clock's dot: a failed one after it).
    - `laki.needsEarlier`: `1` while Needs you's Earlier row (stale finishes) is unfolded.
    - `laki.limitsTold`: each plan limit window's reset it was told for (`limitsCrossed`: once per reset).
    - `laki.recent`: the palette's last 30 picks, by label: first in it, and ahead of a close match.
    - `laki.md`: the file preview's Markdown mode, `raw` or `rendered`.
    - `laki.zoom`: each tab's ⌘± text size, in points over `settings.fontSize` (App's `sizeOf`; ⌘0 drops it; closed tabs'
      go); Settings and Help zoom with `pageZoom` instead.
    - `laki.diffSplit`: Changes in two columns (`split`, `text.ts` `splitRows`) or one (`unified`, the default). T18:
      Diff.tsx `useSplit` (Review's and Changes'): one column under 900px of the element given as `room`, whatever
      was picked (`SplitToggle` says why); Settings › Keys' `diffSplit` (⇧⌘D, keydown.ts' `laki-diff-split` event while a
      `.sp-diff` shows); a cell's `data-side`, and a press in one sets its grid's `data-pick`, so the other side is
      `user-select: none` and a selection copies one side. test:ui's `review-split`.
    - `laki.diffRendered.<ext>` (#3, `MdDiff.tsx` `useRendered`, `RenderedToggle` on a Markdown file's row in Changes and
      the Review tab; not a PR's files, not a turn's): `on` draws `MdDiff` instead of `DiffRows` (`DiffOrMd`). It reads
      the file (the expand's read), undoes the diff on it (`shared/mdDiff.ts` `oldOf`; none when the file moved on since:
      a note), cuts both into blocks with their lines (`mdBlocks`: a heading, a paragraph, a list item, a table, a
      quote, a fence), matches them (`mdDiff`: common head and tail, then an LCS; a gone and a come block of one kind,
      alike by their words, are one changed block) and marks a changed block's words (`wordOps`, its text plain:
      `cellText(inline(…))`). Each block's diff lines give its comments (`after`) and its first changed line's `row`
      (a click comments there). `.mdd-b` has `content-visibility: auto`. Tested in `test/md-diff.test.ts`.
    - `laki.changesScope`, `laki.reviewScope`: Changes' and the Review tab's *Branch* or *Uncommitted* (Diff.tsx `useScope`).
    - `laki.reviewUnviewed`: the Review tab's *Unviewed n / m* (`text.ts` `reviewList`: the filter's files not viewed,
      one just marked kept a frame (`leaving`), then the cursor on the next); its `]` / `[` (`hunk`: each hunk head's
      `<span data-hunk hidden>` in `head`, only the sections near asked, `text.ts` `hunkNext`; smooth unless Motion none
      or Reduce motion).
    - `since` (R11): Changes' *Since I reviewed · n files*, never kept; only while the workspace has a `reviewed` mark.
    - *Since ▾* (ChangesTab's `from`, never kept): Branch narrowed to what changed after a commit of the branch (`PanelApi.commits`' list; `commitChanges`: `diff { since: <sha> }`, files.ts `diff`'s `since`, a commit HEAD has behind it); read only as `since`; `prHeadOf` marks another workspace's PR head.
    - `laki.video`: the sidebar's video (an embed URL), back after a reload without autoplay.
    - `laki.timers`: the sidebar's timers (`id`, `end`, `ms`, `then`, `left`: paused, its ms left, kept as it is;
      `note`: its message, Go out: on its bar, the end dialog's title, the notification's); ones that ended while the
      app was closed are dropped.
      Send later (⌘L, the toolbar's clock and ⋯, a tab's right click, ⌘K, the AI page's clock (`onLater`, dialog `back`);
      `SendLaterDialog` in panels.tsx, `text.ts` `parseLater`: a length or a time of day; `picks`: Run ▾'s agent actions,
      `mergeActions`) to an agent tab is the daemon's (API 270, daemon/later.ts: `laterAdd`, `laterSet`, `laterRm`; the
      view's `laters`), drawn as a timer with `then: 'send'`, `kept`, `failed` (App's `timers` adds them to `ownTimers`):
      Send now is `laterSet` at now, Edit `laterSet`, Cancel `laterRm` (`setTimer`), in its menu and its tab's pane foot
      (panels.tsx `LaterStrip`, beside the `QueueStrip`); the `later` event's notification and toast say it went or why
      not (useDaemon). One kept here from before (`then: 'send'` to an agent tab, still due) goes to the daemon once
      (`moving`). `tab: 'ai'` stays here: Laki AI (`askLater`: `aiAsk` with the text stamped, tried every 15 s for an hour
      while it's busy, a notification as it answers); one due while the app was closed is dropped with a toast (`missed`).
    - `laki.watches`: the stopwatches (the timer menu's *Stopwatch*, `StopwatchBar` in panels.tsx): `ms` counted before,
      `from` running since.
      A reminder (a workspace's *Remind me…*, `RemindDialog`) is one with `then: 'remind'` and `ws`: it notifies about
      the workspace (the click: its first tab) and toasts *Open*; one due while the app was closed rings as it opens.
    - `laki.previewSize`: Preview's size (`{ w, h }`, null: the panel's).
    - `laki.aiFloatAt`: where the floating Laki AI chat was dragged (App's `AiFloat`: `right` and `bottom` in px, held
      8px inside the main area as it changes size; a double-click on its head drops it and the size); `laki.aiFloatSize`:
      its size, from its edges and corners (`.ai-grip`s; the window clips, so they reach past the round corners).
    - `laki.aiDock`: the chat button minimized into the status bar, unset (the default) or `true`; `false`: floated at the
      bottom right (App's `dock`: `fly` down, `DOCK_MS`; `.sb-ai`, sticky at the bar's end; its right click, or ⌘K where no
      status bar shows it, floats it again; `.ai-fab-min` minimizes it).
    - `laki.checkOffered`: projects Done check was offered for (its toast, once each).
    - `laki.reader`: each claude or codex tab's Reader view or terminal (`reader`, `term`; unset: Reader on a phone).
    - `laki.radarHide`: Collision radar's overlaps you hid (`radarKey`: both sides' lines; a change shows it again), the newest 200.
    - `laki.branchFull`: the status bar's branch (`.sb-branch`) whole, with its base; else short: no branch prefix, cut at 24ch, all of it in the tip.
    - `laki.aiDrafts`: Laki AI's composers' unsent text and images (paths, shown again through `aiImage`), by chat:
      PromptInput.tsx `useDraft` (the AI page, floating chat and AI window share `ai:<chat>`; an extension page's `widget:<id>`,
      `widget:` a new one; a brainstorm's chat; `desk:build`); kept by Reset the interface (`UI_KEEP`).
    - `laki.newDrafts`: the new-workspace page's drafts, one per project (`Draft`: the form, images, race, template; text.ts
      `draftPut`: the 10 edited last; `laki.newDraft`, the one slot from before, moved in as it's read), saved as it changes
      while something's typed, dropped as it's made (back if that fails) or *Clear*ed; picking another project with
      nothing typed brings its draft back, with something typed it goes along; `laki.scheduleDraft`: Scheduled
      tasks' open form (Cancel asks when it changed); `laki.settingsSec`: Settings' last section. Their forms don't
      submit on Enter (`onSubmit` prevents it; ⌘⏎ or the button), and `Page`'s and `Modal`'s Esc is `escapes` (not one
      a menu or field took, nor an IME's; a `Modal` takes the keyboard as it opens unless a field of its has it, and gives it
      back as it closes: a terminal that kept it took Esc to its agent; its title has a ✕; the AI page's `Page` has `esc` false); a `Modal` with something typed in it nods at a click outside instead of closing; `sheet` (Ship, Tools, Check overlaps: a workspace's own) is `.modal-sheet` in `.overlay.sheet`: hung from just under the toolbar, its top corners square (looks/frosted.css too), sliding down in on `--spring-soft` (`@starting-style`) and up out (`.leaving`'s `v-sheet-out`); 640px wide or less, a drawer up from the bottom
      (`loose`: the palette closes anyway).
    - Settings › General › Development › *Reset the interface* (`resetUi`): the daemon's `uiReset` (core.ts: every setting
      but `SETTINGS_KEPT`, what the user set up or wrote (`specs` and `workflows` too: on unless false), back to unset, the experimental ones too; `widgetsOff`: every
      extension off), then removes every `laki.*` key but `UI_KEEP` (timers, stopwatches, drafts; Get started shows
      again), then reloads: add a key that holds what the user made there, and a setting that's set up or written to
      `SETTINGS_KEPT`.
    - `laki.dockCleared`: the workers dock's cleared failed workers, per orchestrator tab (`panels.tsx` `WorkersDock`;
      its rows and summary `workers.ts` `dockRows`, `dockSum`, its head's spend and bulk buttons `dockFleet` (Allow N
      safe: `shared/ask.ts` `bulkOk`, as Needs you's, answered by `Needs.tsx` `bulkAnswer`; Archive N done: done and
      not dirty, `wsArchive` with `ifClean`; Stop all: `stopAll` per tab; Body.tsx asks first), tested in
      `test/layout.test.ts`; the workers are `WsActions.tsx` `workerAsks`: the workspaces whose `fromTab` is the tab,
      with their stat's `dirty`), the last 100.
    - `laki.onboard`: Get started (`panels.tsx` `Onboarding`, `STEPS`): `done` (ticked, or seen done by App's
      `onboardDone`: a project, a workspace, Settings' sections through `SettingsPage` `onSection`, Shells or Browsers),
      `seen` (it opened once by itself, after the first project: Welcome's checks come first), `off` (Don't show again:
      no `OnboardBar` at the sidebar's foot either). What it ticks that Achievements' Getting started has too (a project,
      a workspace, Settings) is earned there quietly (no toast), so the two agree; the status bar's trophy shows from
      the first unlock.
    - `laki.newWs`: the new-workspace page's last choices (`LastNew`: project, preset, cmd, local, model, effort,
      base, place (that project's), template name, and Settings' default agent then: a new default wins; never the prompt, name, PR or a race); its More starts closed.
  - The Dock's menu (`bridge.dockMenu`, main's `dock-menu`: `from(e)`, guards.ts `dockAgents` checks it, `dockMenu` its
    items, `app.dock.setMenu` again as the list or Quiet changes): `recorded(view)`'s waiting tabs that `needsYou`, five,
    `{ ws, tab, name }` (the workspace's name only). Its recent items: the open project's folder (`bridge.recent`, main's
    `recent`, `recentOk`: this Mac's absolute paths, `app.addRecentDocument`); one opened from there or with Laki (main's
    `open-file`, `onFolders`' `openFolders`) goes to that project's workspace open last (`laki.ws`) or its first, as a
    `laki://ws/` link (none: `laki://new?project=`); another folder is added as a drop is. Start Laki at login
    (`bridge.loginItem`, `setLoginItem`: main's `login-item`, `login-item-set`, `from(e)`, macOS only, `app.setLoginItemSettings`);
    opened at login (`wasOpenedAtLogin`, guards.ts `showAtLaunch`) the window is made hidden (`create(true)`), so the
    menu bar's item and notifications go on. A scheduled task on with it off: one notice (`noticeShow`, *Start at login*,
    *No*), `settings.loginAsked` after (`loginOffered`: once per window).
  - The Dock's count (`bridge.badge`, main's `app.dock.setBadge`): tabs waiting, or done unseen, outside muted tabs,
    muted and archived workspaces. The same message carries the menu bar's item (`badge(n, items, tray)`: main's
    `Tray`, `trayIcon` drawn in code as a template image (Q8: one per state, `shared/tray.ts` `trayBitmap`: idle the mark's
    outline, working the outline and a dot, waiting filled, blocked filled with a bar; App's `stateOf(view)` with the
    badge, `settings.trayState` (*Show state*, on unless off): blocked (a plan limit not yet reset, a turn ended on an
    error) over waiting (`needsTab`) over working (an agent tab running), muted and archived aside; its title the count
    and ! when blocked, its tooltip in words (`trayTip`); a change swaps the cached image, nothing animates; off: the
    filled mark always; `test/tray.test.ts` draws the four to PNGs; U8's quiet slashes it, Q12's drop frames it);
    Q12, drops on it (macOS only, `trayDrops`: Linux's tray has none): `drag-enter` the drop picture, `drag-leave` and
    `drag-end` back; `drop-text` and `drop-files` go to `dropIn`: each file stat'ed (a plain-text one under
    `DROP_TEXT_MAX` read, `plainText`), shared/talk.ts `dropPayload` with the projects' paths (the deepest first): text
    quoted (`selectionOf`), a picture's path to draw (`nativeImage`, 2,400 px wide at most, a PNG), a project's file by
    its relative path, an outside plain-text one fenced and masked, the rest refused (`DROP_NO` in a notification).
    Then `quickWin(prompt)`, and the pictures as `quick-tell` with `quiet` (as if pasted, no mic: NewWindow's `onTell`)
    once its page is up (`dropPngs`, `tellSend`). None while `touchOpen` (Touch ID's prompt) or an ask's card shows
    (`dropBusy`); no new IPC; the count as its title, a menu of those tabs, waiting first
    with what they ask from `turn` events, `show(tab)` on a click, then *New Workspace…* (`newWsWin`), the screenshots and *Open Laki* (the global hotkey as its `accelerator`, `registerAccelerator: false`; the `hotkey` IPC builds the menu again); `settings.menuBar === false` destroys it: Settings › General › *Menu bar icon*). `TurnTime` (`ui.tsx`'s `Elapsed`, ticking each second) on a tab and a row, with
    `settings.timers`.
  - The theme is applied during render (`applyTheme`), before the terminals' effects read the CSS. Glass also
    goes to main (`bridge.glass`: `setVibrancy`) when it changes.
  - The toolbar's ⋯ (`wsActions`) has *Copy path* (the full one, `host:` first; `shortPath`'d as its hint); the status
    bar has no path. A Terminals workspace's leaves out `$PORT` (its listening ports as any), a Browsers one's bar has only the foot
    buttons (on a phone none, unless the daemon is stale or the connection is down).
  - Resting on a row (`peek`, 550 ms; 120 ms once one shows) shows `peekCard` beside the sidebar instead of a
    tooltip: state and agents, the last answer or the ask, the PR (avatar, state, title, author, checks, review,
    conflicts, size), `statText`, ports and marks, *Open*, the PR, ⋯; it stays while the mouse is on it (250 ms to get
    there), a wheel, a key or the window's blur hides it; not on a phone or with a pointer other than a mouse, nor for
    a Terminals or Browsers row (`kind`: no port, PR or agent to tell of).
  - A workspace with a PR gets GitHub's mark in the sidebar (`.ws-pr`, its `prState` as colors; an open one's failing
    checks a red mark of their own before it, `.ws-pr.ci`, as conflicts get theirs: a red GitHub mark is a closed PR),
    unless `settings.prIcon === false`. Projects show `fork` (a repo) or `folder` (`git: false`), or their own `icon` in
    their `color` (ui.tsx `ProjectMark`, `.p-mark`: an emoji with a line in it; none (#5): the view's `picture`, the
    daemon's `pictureOf` (a new Rails app's red-circle stand-in skipped: `PLACEHOLDERS`), else `.p-letters`, `setBadges`'
    `badgeLetters` on `autoColor`; Settings › Layout › *Project badges* off (`settings.projectBadges` false, `setBadges`'
    second argument, from App and from NewWindow.tsx' `useView` for the floated windows): neither, the plain mark (`or`), and the sidebar's mark no button; a click on the sidebar's badge: `projectActions(p, true)`, `badgeItems`: what it shows,
    that one checked, a pick making it shown, then the color of its letters or icon (*Color: auto*: the auto one picked); also the new-workspace page's project
    menu (a menu item's `mark`), the palette's workspaces and tabs (`PaletteItem` `mark`), Settings' nav, a rail pin's
    corner); App's `tint`: a workspace's color, else its project's (the peek card, rail pins, the bubbles).
  - A project's workspaces are in `.project-ws` (indented on a guide line; a line between projects). Rows are inset and
    rounded (hover and selection one item each), the selected one with a short bar (`--ws-bar`: its color, its project's
    (`--proj-c`, set inline: every row's bar, no tint) or the accent; a
    look's `.ws.sel` background replaces it), `.needs` (a tab of `needsYou`) a bold name; a project with none shows
    *New workspace* (`.ws-new`). A row shows
    `stat` (`.ws-stat`, with `settings.diffStat`), while one of its agents runs `.ws-files` (*n files*: `stat.files`, the
    diff scan's, so a row the scan reads: `diffStat` on, or the workspace on screen; a click selects it and opens Changes;
    not on a phone or a sidebar under 220 px) and, on hover, `.ws-acts` (its ⋯ menu) growing in after its marks, which slide left. The PR mark is red
    for a closed PR only: a merged one stays purple.
  - The sidebar's filter (`find`, the head's funnel, ⌘K): `shows` (words in a name, branch, PR title, author or
    `#n`, and `ONLY`: needs you, working, with a PR; `find.projects`: the project chips, text.ts `pickProject`, a
    click one, Shift several); matching rows only, flat (no seps), no drag meanwhile.
  - A PR's author's picture (`Avatar`, Info.tsx: `avatars.githubusercontent.com/<login>`; the CSP's `img-src` allows `*.githubusercontent.com` and `github.com`, for these and the Issue tab's pictures) before
    the row's PR mark and in the PR section, unless it's `mine`; `settings.avatars === false` (Settings › Appearance's
    *GitHub pictures*, `showAvatars`): none loaded.
  - ⌥⌘⏎ Send and next (keydown.ts `sendNext`): in the Reader's box (`textarea[data-send-next]`) a cancelable
    `laki-send-next` event (Reader.tsx sends and lets it through, or `preventDefault`s when nothing went: hint's guard,
    an empty box); in an agent's terminal (`.term[data-tab]`) a `\r` to it; then `nextNeed(sent)`, which skips the tab
    just answered and says *That was the last one* when it was the only one. The Reader's Send ▾ (`api.next`) has it.
  - ⌘J (`nextNeed`): the next tab of `needsYou` (the Dock count's rule) in text.ts `needsSorted`'s order, as Needs you
    lists them: waiting ones, the oldest first; then done ones, the newest first, fresh before stale (`isStale`: done
    `settings.staleAfter` minutes ago by its `needAt`; unset `STALE_AFTER` 30, 0 never; waiting never). Needs.tsx folds
    the stale ones under *Earlier · n* (`laki.needsEarlier`: unfolded; *Seen all*: `seen` each, Undo `unread`), dimmed,
    one line; each card's chevron shows or hides its detail (open but for a stale one), the rest of it opens the tab.
    Its ✕ and clock (NeedsApi `snooze`, Sidebar's: core.ts `tabSnooze`, the user's, AGENT_NO): `tab.snoozed` (none:
    `SNOOZE_NEXT`, till it asks something new) and nextStep.ts `snoozeTimes`; `needsTab` leaves a `snoozedNow` tab out,
    turn() clears it on a new ask (not a repeat of the one waiting) or a turn's start, `snoozeTick` (a minute) at its
    time. *Probably done · n* (`probablyDone`: finished a day ago, `DONE_DAY`, unopened) is listed but `counted` leaves it
    out of the Dock's, the menu bar's (tray.ts `stateOf`), the rail's and the page's badge (`badgeOf`). Unit test:
    test/units-more.test.ts; the gate: test/agent-gates.test.ts.
    Waiting on… (menus.ts' wsMenu, `laki wait-on`: wsSet's `waitingOn`, one line; core's turn() ends it on a turn's start or
    a new ask): nextStep.ts `heard` leaves its workspace out of Needs you and every count, the row a `.ws-waiting-on` ring
    and a hover line, the Board its own column (`boardCol`'s `waiting`).
    U8: its head's *Allow all (n)* / *Deny all* take shared/ask.ts `bulkOk`'s asks (claude's PermissionRequest: `tool`
    and `what`, the menu's first a yes and last a no or none read; never `risky`, a cut `what`, a secret, `steps`, or a
    file tool's path outside the worktree unless the tab's `sandbox` is on and not bypass), two or more; Sidebar's
    `needsApi.bulk`: Allow's confirm lists `bulkGroups` (one line per tool and text), then `answer` each one after
    another (`n` and `label`, or `pick`), the ones refused named in the toast. ⇧A (`KEYS` `allowAll`): keydown.ts
    clicks it, only with the focus in `.needs-list`.
    One ask in several workspaces of a project (shared/ask.ts `groupAsks`: the same `streakOf` kind, the same `what` and
    the same menu; never risky, chained, outside the worktree, a question, `steps`, a plan or a secret) is one
    `NeedGroup` card: its words once, ×n, each workspace a link (`open`), each choice but a standing one (`standing`:
    don't ask again) *for all n* through `needsApi.answerFor`, one tab after another; a failure keeps that tab out of
    groups with its card's `need-err` line (`errs`, by its id and `needAt`). *Separately*: `apart`, by the group's key
    and tabs (a change groups it again). Not on a phone (`api.phone`: its swipe rows). Allow all and 1–9 act per ask.
    App's `minute` tick moves one across while nothing else changes. The Dock's count is all of them.
  - Picked rows (`picked`, ⌘-click and ⇧-click, `pickRow`, `anchor`; `pickable`: a project's live workspaces, not
    terminals' or browsers'; not on a phone): `.ws.ws-picked`, `.pick-bar` over the list (Message: the `{ message: ids }`
    dialog, panels.tsx `MessageManyDialog`, each workspace's first agent tab (as `resolveTarget` picks one) sent `send
    { whenIdle, steer }` through `api.call` (no toast: the failed ones stay, with why, the text kept; no model picker:
    nothing switches a running agent's model); Archive: `wsArchive` `ifClean`
    each, the dirty ones asked once, Undo restores all; Mute; Move to group, `pickedGroups`, when they share a project
    with groups; Delete, asked once, ⌫ or ⌦ too while any is picked outside a field, a terminal, a menu or a dialog, with
    *Also delete their artifacts* when they have some), a drag of a picked row moves them all (`moveIds`); Esc or a plain click clears.
  - Back and forward (`settings.history`, on unless false; Settings › Appearance › Rail): `hist` (a ref: `Place`s, `{ d: dialog, ws }`, `HISTORY_MAX`
    back) gets each new place (`isPlace`: a page, `PAGES`/`PAGE_KEYS`, or none; a dialog over them isn't one), what was
    ahead dropped (Workflows' index, a workflow and a run are places too: its dialog's `nav`, `WorkflowsPage` `onNav`); `travel(j)` selects its workspace (gone: the one you're in; a gone one's workspace view skipped) and
    page, `going` so that isn't a new place. `histNav` (‹ ›, a right click: `histMenu`, `placeName`) at the rail's top,
    else after the side head's hide button; ⌘[ ⌘] outside a text field.
    A page's own levels: Workflows' and Specs' (`onNav`: the list, each spec or brainstorm open, its templates; the
    dialog's `of`, `kind`, `slug`, `templates`) are places; Settings' section and an extension page's tab only rewrite
    the place they're at (Dialogs.tsx' `keepHere`, a microtask after the effects), so Back comes to where you left it.
  - The window's title (winTitle.ts `useWinTitle`: `document.title` and the bridge's `title`, main's `win-title` setting
    it on the sender's own window, both cleaned by shared/title.ts `titleOf`: control characters out, 120 at most,
    `Laki` when empty, Recording mode's private names (`hiddenNames`) as `Laki`; Mission Control, the Window menu, Stage
    Manager, a screen share's picker, Linux's title bar, a browser's tab; the hidden title bar stays hidden): `placeName`
    of the last page (`titleAt`: a dialog over it keeps it), else `<workspace> — <project>` (the project's emoji first);
    a floated tab `<tab> — <workspace>`, the side panel `<its tab> — <workspace>` (NewWindow.tsx); the new-workspace and
    simulator windows set their own.
  - `toast(text, undo?, label?, ok?)`: one message at a time (a newer one restarts the timer; `ok`: done, a check
    and no red); `archive` asks first (`peekWs`, `rmFacts` with `archive`: the storage folder kept, a codespace
    stopped), then `wsArchive` with `ifClean` unless it was dirty when asked (`loses`: uncommitted files, a
    submodule's, ignored files of its own), and offers Undo (`wsRestore`); one dirty since is asked again, with
    `peekFacts` of what the daemon found; `asked`: the caller asked once for several (`pickedArchive`, the Board's `archiveAll`). Deleting a
    workspace and removing a project say so too. `busyWith` puts `going` on the rows meanwhile (a spinner and
    *archiving…* / *deleting…*), Compare's *Keep this one* too.
  - A new workspace stays in sight (`showNew`, from the new-workspace page, a fork, a restore): `reveal` unfolds the
    project and sep holding it, and the one selected before it, once the view has them.
  - The menu bar's screenshot (`bridge.onShot`): `imageSave`, then the new-workspace page with it (`newImages`, a
    `Shot` each: its editor note goes in the prompt as it arrives, the page kept).
  - `making`: workspaces the new-workspace page is making, a row each (`makingRows`, a spinner, *creating…*) where
    `place` puts them; Esc closes the page and they stay until `wsNew`/`wsFan` answers (a dialog opened meanwhile stays).
  - No project: `Welcome` (panels.tsx) with `doctor`'s checks. `settings.dimPanes` (unset: on): `.dim-panes` on `.app`.
  - While a video plays, a closed sidebar is hidden (`hidden`), not unmounted, so it plays on. The video (`Video` in
    panels.tsx, the status bar's play button and ⌘K, the `video` dialog): `text.ts` `youtubeEmbed` turns a link into a `youtube-nocookie.com/embed` URL
    (else refused), an iframe sandboxed without top navigation; the CSP's `frame-src` allows that host, and main sets a
    `Referer` on its requests (`dev.laki.app`): from an `app://` page YouTube's player refuses to play (Error 153).
    `min`: only its bar (the iframe `hidden`, playing on). Its src has `enablejsapi=1`: `videoCommand` (panels.tsx)
    posts `playVideo`/`pauseVideo` to it.
  - Timers (App's `timers`, any number: the foot's button and `startMenu` add one; each a `TimerBar`, panels.tsx, over
    the foot, its time left ticking, its `timerMenu`: more time, start over, what happens as it ends, stop; the `timer`
    dialog, `{ timer: id }` for one's new length, with `text.ts` `parseDuration`): as one ends (`ring`), `TIMER_THEN`'s
    action (pause, play or close the video; with no video, only the notice; `command`: `tabNew` `custom` with the
    timer's `cmd` in its `ws`, the workspace selected when it was picked, not focused; gone or archived, only the
    notice), then `settings.timerSound` (Glass unless set; main's `sound` IPC: `afplay`) and `choose`'s dialog (*Again*:
    the same timer over), or with `settings.timerAlert` `notification`, `notify` with that sound (no tab: it shows the
    window) and a toast. `pause` (the bar's ⏸, its menu): `left` instead of a running `end`; `ring` isn't set for it.
  - Tabs (`tabList`) go in the top bar, or a `.tabstrip` (`data-tabbar`, a drop target too) under or beside the terminals:
    `settings.tabsAt`, top on a phone. `settings.hoverFocus` (unset: on): a pane the mouse enters (no button held, window focused)
    gets the keyboard (`Panes` `onPointerEnter`).
  - `.side-head` (top): hide, open a project, help; App's `footButtons` (Schedule, Board, Video (`settings.videoButton`),
    Meme (`settings.fun`), Timer (`settings.timerButton`; each on unless false, a running video or timer keeps its own),
    Settings): off a phone the full-width status bar's start (`.sb-foot`, `wideBar`), on a phone or with
    `settings.statusBar === false` (`noBar`: no status bar at all but while disconnected, as a phone's; the AI button
    then can't minimize into it) `.side-foot` (pinned at the sidebar's bottom), with words (`IconButton` `label`) unless `settings.sideLook.labels === false`; one row: App's `fit`
    (a `ResizeObserver`, and the theme's font) sets `data-bare`, how many buttons from the right lose their words, until
    it fits.
  - The project and workspace order is the daemon's (`reorder`).
  - The rail (`rail`: always, but on a phone, whose sidebar is a drawer; Settings › Appearance › Rail) puts `railBar`
    (`.rail`, `railW` as `--rail-w` on `.app`, `.rail-on`) left of the sidebar: a `railButton` per `RAIL` kind (a project's
    `kind`, none: projects) with `railSays` (`needsYou`'s count, a dot while a tab `spins`), Board and Schedule (`runFailed`: a
    red dot) right after Projects, and AI (when on) over Settings at its bottom, which leave the list's `.side-foot` (Video, Meme, Timer stay, under App's `footButtons` ⋯ menu; one in use, a video or a timer, its own button too); Schedule's and Board's pages hide the list (`listOff`: the aside `hidden`, `.list-off`); the list is `listed`, that kind's projects, and `inList` its pinned (a filter: all). An
    effect on the selected workspace sets the kind (`lastIn`: each kind's last, where `railTo` goes back); below `.rail-sep`,
    `railPins` (`pinButton`: `initials` in the workspace's color, a terminal's or browser's icon, `needsYou`'s count; never lit, its kind's button is; a
    right click is `wsMenu`); `moveWs`
    keeps to the list; `SideHandle` `at`. Its settings: `railLabels` (off:
    `data-bare`, icons only, `railW` 52), `railShells` and `railBrowsers` (off: `railOf` makes that kind `projects`, no
    button, its project in Projects' list; `rawKind` still gives a pin its icon and leaves out *Run ›*). With words, past
    `RAIL_FIT` buttons above the pins, `RAIL_MORE`'s (todos, calendar, workflows, specs, board: the least used first; the default
    pages: workflows and specs) go into a ⋯ More menu, lit while its page is open. `settings.railOrder` and `railHide` (Settings › Appearance › Rail's
    `RailField`: `RAIL_ITEMS`' boxes, an HTML5 drag; `railSorted`; AI fixed at the foot): the order and the ones put
    into More; a right click on the rail (`railMenu`) colors one (`settings.railColors`, by its `data-rail` key, a pinned spec's `plan:<project>/<kind>/<slug>`; `.rail-icon.tinted` in `--tab-c`) or moves one there, More's foot shows them all again or opens it. A new install's (core.ts `NEW_DEFAULTS`):
    `railHide` board and browsers, `railColors` schedules red, desk lime, ai pink.
- **Linux's head** (`own-head`): main makes the window with `frame: false` unless `userData/system-title-bar` exists
  (`ownHead`, read as it's made; Settings › Appearance › Window's *Use the system's title bar*, settings `systemBar`, Linux
  only: App's effect sends `systemBar`, the `system-bar` IPC writes or removes that file, so it takes from the next
  start) and passes `--laki-own-head` to the preload, which only then gives `winBtn`, `winMaxed` and `onWinMaxed`. App
  puts `.own-head` on `.app` and draws Chrome.tsx `WinButtons` (minimize, maximize or restore by `win-maxed`, close:
  `win.close()`, which quits there as the system's ✕ did) fixed at the top right over the bars; `.tabbar` and
  `.settings-head` keep `--win-btns` (112px) at their right end. The bars are `.drag` already (the head moves the
  window), a double click on their empty room is `titleDbl` (main's `dblClickAction`: zoom off a Mac), and Chromium's
  frameless view keeps resizing at the edges. All of it under `.own-head`, which a Mac and a phone never get.
- **Phones** (`App.tsx`, `useMedia`): `narrow` (≤640px, under the window's minWidth) puts `.narrow` on `.app` (styles.css' last block: the
  sidebar as a drawer, one pane per tab, panels and pages over the main area, terminal font at most 11px);
  `touch` (`pointer: coarse`) shows `KeyBar` (Esc, Tab, ⇧Tab, ⌃C, arrows, ⏎ to the focused pane, ⌨ focuses
  xterm's textarea; its buttons never take the focus). Traffic-light paddings are `.electron` only, and App leaves `.electron` off while narrow (a phone-sized window has no room to keep). The drawer:
  `drawer`, its own state (closed as it starts; 481–640px, `SMALL` not matching, as left in `laki.drawer`),
  `setSideOpen` routes there while narrow; `main` is `inert` under it, and ≤480px (`SMALL`) the drawer is 100vw and the
  main area `visibility: hidden` (no tab reported in view meanwhile: `drawerOver`). Phone.tsx: `useDrawerSwipe` (pointer
  events, not a mouse's; `.drawer-edge`, a 20px strip at the left, to open; the sidebar or its scrim to close; the
  direction settled at 10px; sideways the drawer follows the finger, an inline transform on `.sidebar` and the scrim's
  opacity, no render per frame, `.app[data-dragging]` holding off its transition and entry animation; let go, past 35% of
  its width or a 0.45 px/ms flick opens or closes it and `--spring-soft` carries it there, a close's glide ending in
  `setSideOpen(false)`; an opening drag opens it at once to have it to follow), `PhoneBar` (App's `phoneItems`: Projects with `needing`'s count, the rail's
  pages in `railOrder` then the hidden ones, AI, Settings; `BAR_FIT` 4 shown and More's sheet, with Quiet's choices:
  tray.ts `quietChoices`); the bar is a floating capsule (the floating surface's `--surface-bg`, `--surface-blur`,
  `--surface-edge`, `--surface-lift`: solid with Reduce transparency, a flat look or glass), `--sp-5` in from the sides
  at `--pbar-at` (the larger of `--sp-5` and `--safe-b`), 49px; its `--pbar` (49px, `--sp-3`, `--pbar-at`) pads
  `.app` (the last row and the terminal end clear of it: a terminal can't scroll under it) and ends the drawer, scrim,
  status bar and toasts above it. As any scroller (a capture-phase passive scroll listener, each scroller its own
  baseline; not the bar's or More's) goes 24px down it folds (`data-folded`: icons only, narrower, its items' names and
  44px kept; text.ts `barFold`, test/units-more.test.ts), unfolding on any scroll up, at the top or a focus inside it;
  the soft spring, none with Reduce motion or Motion: None; `html[data-kb]` or an `.overlay` in the app hides it. The histNav arrows and the foot's Schedule,
  Board, AI and Settings aren't drawn on a phone (the bar has them). `.app.narrow` clips: a row wider than the phone
  (the side panel's tools now scroll) would widen the layout viewport and take fixed bars off screen. Needs.tsx'
  `phone`: `phoneGroups` (asks, `failedNeed`, the rest), the head's counts (under 460px, the `needs-head` container: a line of their own under the name, whole; Allow all and Deny all stay at the right; under 280px those are icons), finished ones always rows, `one` open at a
  time, `useSwipe` (40% of its width: `seenUndo`, App's toast with a 4 s Undo; else it springs back, no spring with
  reduced motion), *Mark all finished as seen* under them (`ask` past 3). test:ui's `phone-bar`, `phone-drawer` (the counts' scrollWidth within their width, the sidebar's button at its left),
  `phone-more`. `:root` has `-webkit-text-size-adjust: 100%` and `text-size-adjust` (the shared tab's
  page and the offline page too; test/css.test.ts): iOS Safari never inflates text in landscape, while Page zoom and the browser's
  zoom still work (no `user-scalable=no` or `maximum-scale`). T8, a notched
  phone (index.html's `viewport-fit=cover`): `:root`'s `--safe-t/r/b/l` are `env(safe-area-inset-*)` (0 on a Mac); the
  narrow block pads what touches an edge with them (the main area's top and sides, the status bar's and the sidebar
  foot's bottom inside the bar, the sidebar's top and left, toasts, overlays, the widget sheet, `.splash`: the lock
  screen and pairing). main.tsx sets `html[data-kb]` while the visual viewport is 120px or more short of the layout's
  (iOS's keyboard), which zeroes `--safe-b`: the keyboard covers the home indicator. test:ui's `phone-safe` sets the
  four as inline custom properties (a 34px bottom, a 20px left) and checks the bottom bars' buttons end 34px over the bottom and the tab bar's sidebar button starts at the left inset.
- **A prompt box's @** (T17, PromptInput.tsx `useComplete`, text.ts `triggerAt`, `completions`): @ at a word's start, not
  in an email and not inside `code` or a ``` block (an odd count of backticks before it); the workspace's `files`
  (20,000 at most, read once a minute) and, once something's typed, their folders with a slash (`foldersOf`), ranked
  by `findFiles` (the name before the path; 50 ms a key at most, `fuzzyFiles`' budget), the matched letters bold; the
  pick is `@path` as plain text. The listbox's rows have ids, the box `aria-activedescendant` and `aria-controls`.
- **Names cut in the middle** (T6): ui.tsx `MidText` (text.ts `midCut`: whole segments first, a head ending before a
  dash, space, dot, slash, underscore or camelCase step and a tail starting after one, the pair showing the most when
  that's 60% of the room, else 60/40; never under 3 a side; by code point) for sidebar rows, Needs you's card heads,
  tab titles and the status bar's branch. Its `floor` (a workspace row's: 10 characters, or the whole of a shorter name)
  sets `data-tight` on the row (`[data-floor]`) when the name has fewer, a frame later: the One next step chip shows
  its icon alone (`STEP_ICON`, its word as `aria-label`), back once there's room for 8 characters more; marks stay.
  the cut over the whole name (transparent, so a screen reader reads it whole; its title too) in one grid cell, so the
  box is as wide as the whole name until its room is less; one ResizeObserver for every MidText (a box resized or its
  name changed is measured, nothing else). Needs you's head never cuts its title: under 280px (a container query,
  `needs-head`) Allow all and Deny all become an icon with the count; a card's agent name is whole, and under 170px
  (`need`) goes to a line of its own; the workspace's name is cut first.
- **Screen readers** (`announce.ts`, App's `SayRegion`: one `#say` element, `.num-sr`, `aria-live="polite"`,
  `aria-atomic`): useDaemon's `turn` event, where Needs you hears of it, says a new ask still open 800 ms on
  (`<workspace> needs you: <its first 4 choices>`) and each finish; `announcer` says the first at once, then a line at most
  every `SAY_EVERY` (5 s), what came meanwhile merged by `sayLine` (asks one by one, finishes counted: *2 agents
  finished*); each line a new node (its `key`), so the same words are read again. Nothing in Quiet (`view.dnd`), with
  the window hidden (`visibilityState`), for a muted tab or workspace, and never a private workspace's in Recording mode
  (`hid`: its turn events never get there). Needs you's cards are `role="group"`, labeled with the workspace, the tab
  and what it asks (its question, else its command; a secret's label). `test/announce.test.ts`; test:ui's `say-asks`.
- **Needs you's finished turns as rows** (`Needs.tsx` `NeedCard`, `settings.finishedRows`, on unless false, never on a
  phone): one line, `.need-row`: the done mark, the workspace (`MidText`), its last line muted, how long ago (the name and
  the line in `.need-row-line`, one line high with `flex-wrap`: the line, `flex: 1 1 12ch` and `min-width: 12ch`, wraps to
  the hidden second line rather than show a stub; the name first, cut only where it alone is too long; test:ui's
  `projects` checks none visible shows under 8 characters before its …); Changes and
  Seen in the same grid cell, shown on `:hover`/`:focus-within` (the height kept): the line goes (`display: none`) and the
  cell keeps the buttons' width (`min-width: max-content`), so the name is cut instead of the buttons reaching over it
  (a layout change, not a cover: a see-through look hides nothing; no wrap then, the name shrinks). A click or Space opens its card
  (`opened`, by tab and `needAt`, until it leaves); Enter opens the tab as a card's does. An ask, an API error, a plan
  limit, a sandbox's stop or a failed Done check stay cards.
- **Sticky project heads** (`.side-scroll .project-head`): each project is a section (`.project`), its head
  `position: sticky` (`--z-sticky`); while stuck (a scroll-driven animation, `view-timeline: --ph` on the section,
  `exit-crossing`) it gets the sidebar's color blurred and a line under it, at rest none (a look's picture or glass
  sidebar shows no band). Collapsing a stuck one scrolls its section's top into view (`stuckFold`).
- **The AI button's corner** (T7, App.tsx `FabCorner`): `--fab-r`, what's right of the terminals, and `--fab-b`, how far
  up from the main area's bottom the top of what's docked under it reaches (`data-dock="bottom"`: each pane's strips,
  `.queue-strip` and the turn strip, and the ask bar); the button sits 16px over it (34px at least), a spring on
  `bottom`. One ResizeObserver: the main area, the terminals and each pane's body (a strip that comes, grows or goes
  resizes it). Over a plain terminal, no chat open and not a page, it fades to 55% (`.far`) while the pointer is over
  120px away (back on approach or focus; Motion off, never). Pages keep `--fab-room` at their bottom
  (`.page-body`, `.settings-main`). test:ui's README run checks it meets no `data-dock` element on the Done check's still.
- **Row swipes** (`swipe.ts` `useRowSwipe`, Sidebar's): one listener on `.side-scroll` for its workspace rows
  (`data-row` ws:…) and Needs you's cards and rows (`data-swipe-tab`): a trackpad's sideways wheel (`deltaX` over
  `deltaY`; none within 300 ms of a vertical one: a scroll under way stays one; the fingers off after `SWIPE_IDLE` with
  no wheel) or a finger (touch, pen: pointer events, its lift's click eaten) moves the row by `transform` from `--swipe`
  (no React state a frame). `swipeMove` settles the direction after `SWIPE_LOCK` (10px, Phone.tsx' drawer's);
  `swipeAct`: past `SWIPE_ARM` (64px) left Snooze (an hour: `needsApi.snooze`, not a running tab's), past `SWIPE_ARM2`
  (160px) Archive (App's `archive`: its confirm and Undo), past 64px right Seen (a finished turn's: `seenUndo`); short
  of them it springs back (`--spring-soft`; Motion: None or Reduce motion at once). The strip it uncovers is a fixed
  element over the row's first place, clipped to the uncovered part, styled inline (the first load's CSS has no room):
  the action's name in `--waiting`, `--error` or `--accent`. A drag (`data-lifted`) cancels it. Settings › Layout ›
  *Swipe on rows* (`rowSwipe`, unset: on on a Mac), off on a phone (its own swipes) and with Motion: None. Tested in
  `test/swipe.test.ts` and test:ui's `row-swipe`.
- **Page titles** (`ui.tsx` `usePageTitle`, `pagetitle.css`): `Page`'s `big` (Schedule, Board, Usage, Notes, an
  extension's page, and Workflows' and Specs' lists: their index only) draws its title large
  at the top of its body (`.page-title-l`) and small in its head (`.page-title-s`); Settings' are its section's h2 and
  its name after *Settings* (`.page-title-sub`). One passive capture `scroll` listener on the frame sets `data-scrolled`
  while `.page-body` or `.settings-main` is past 40px; the large one fades and shrinks over those 40px on the `--page`
  scroll timeline (a transition on `data-scrolled` without one), the small one fades in; Motion: None and Reduce motion
  at once. Only with a glass head: `.app[data-design]` (not Classic, a phone or full screen), not `html.opaque`,
  `.glass-full` or Reduce transparency. A page with a head of its own marks its small title: `page-title-s` on a child
  of the head (Notes) or on its crumb trail's current crumb and the › before it (Workflows, Specs, an extension); its
  buttons stay. The CSS is each page's own import (lazy); Usage's page is in the first load (the status bar's), so it
  imports pagetitle.css as it opens, and styles.css hides `.page-title-l` until then. test:ui's `schedule-scrolled`
  (under Soft) and the sheet's page of that name.
- **`Term.tsx`**: one xterm per pane. OSC 52 (a program's copy: vim's, tmux's, one over ssh): `registerOscHandler(52)`
  hands `shared/osc52.ts`' parse (`<targets>;<base64>`: c, s or none, at most `OSC52_MAX` 100 KB decoded, else
  dropped silently; a read, `?`, never answered) to `onClip`, only in the app's own window (`bridge`: a phone's page
  never writes the Mac's clipboard) and a view with keys (`readOnly` ones don't: one write a window); always swallowed.
  Body's `clipCopy`: Settings › Terminal › *Programs may copy to the clipboard* (`termClip`: `ask`, unset: a shell tab
  asks once, *Allow* or *Not now*, kept on the tab, `tabSet`'s `clip`, never an agent's (main.ts agentNo); an agent tab
  never; `all`: shells and agents; `never`), then the bridge's `copyText` (main's `copy-text`: the app window's
  sender only, a string of at most `OSC52_MAX`; the window focused or not, which `navigator.clipboard` needs) and
  StatusBar's `sbSay` (*Copied N lines*, 2 s). test:ui's `osc52` flow prints one in a shell tab and reads main's
  clipboard. The paste guard: once copied, Body keeps `clipped` (`clipHash` of the text, its tab, when; in memory);
  Term's `onPasteCapture` asks its `pasteGuard` first, and `pasteAsks` (shared/osc52.ts: that text, another tab, a
  line break; `test/osc52.test.ts`) makes it a `choose` with the first 20 lines and the source tab's name: *Paste,
  don't run* sends `pasteSafe` (the last line break gone, inner breaks as ⏎, bracketed with any bracket in the text
  taken out) by `term.input`, as typed; *Paste as is* `term.paste`; *Cancel* nothing. Recent pictures (`TermPics`, `pictures`: settings.termPictures unless false): the
  last `PICS` (4) dropped or pasted pictures' paths as chips at the top right (`.term-pics`, hidden while find is open),
  a hover card with the picture (LinkPeek's `image`, the daemon's `imageRead`), its path, size and time, *Open* (the big
  view), *Copy path*, *Reveal in Finder* (main's `reveal` IPC: an absolute path that exists). A paste of a picture alone
  (`onPasteCapture`, before xterm, which pastes text only) is saved by `savePicture` (App: `imageSave`) and its quoted
  path typed in, as a drop's; a failure writes a dim line. Reply (`onReply`, given while `replyTo` finds an agent: the tab's own, an agent
  tab or a shell running one; a plain shell has none): a pill (`.term-reply`) where the mouse let go of a selection, gone
  at a key, a press, a scroll or an empty selection; it opens panels.tsx' `ReplyPop` (the quote, your words, a pick of
  agents; ⏎ `send` `enter: false` into the prompt, ⌘⏎ `send` (`whenIdle` for an agent tab); ⌥ held (`alt`, `USES`,
  `onSelection`: App's `selectionTo`): *New workspace* (`newWs` with the text as its prompt), *New tab here* (`tabNew`
  with Settings' agent), *Ask Laki AI* (`aiAsk` with `whereNow`), the pill shown with ⌥ alone when no agent can be
  replied to), text.ts `replyText`: *From
  <tab>:* (*your output* from its own), the quote fenced, the words). A link's hover card (`LinkPeek.tsx`, 400 ms on,
  500 ms to reach it; `peekOf`: a GitHub PR or issue link, `ghCard`, a PR's checks in a word (`checks`), an issue link that
  is a PR the PR's card; the Reader's answers too: markdown.ts `ghRefs` splits their text (#812, owner/repo#12, PR 812,
  PRs 812 and 815, issue 12; not *PR 12, 2024*, never in code or a link's words: the `GhRepo` context, the project's
  `ghRepo` through `ReaderApi.repo`) into MarkdownView `GhLink`s; an image, by extension; a Markdown file, `MD`, or
  a plain text one, `TEXT` (JSON, pretty-printed by `textShown` when it parses; logs, CSV, YAML, TOML, XML, a diff; no
  `.env`), a local path only, drawn by MarkdownView's `Markdown` or as text in a `<pre>` (never HTML; its first 30,000
  characters; the card 540 wide, a picture up to 504 × 360; App's `peekText`, `peekFile` as
  `peekImage`'s, but no file outside the workspace and its storage folder, nor one over `PEEK_TEXT`, 50 KB by
  `fileRead`'s `size`: no card), also from the `CODE` provider's
  hover): from the OSC 8 handler, the
  WebLinksAddon and a link provider of its own for a picture's path in plain text (`PIC`, relative to `cwd`, the
  workspace's folder); App's `peekImage`: `fileRead` (the workspace, else its storage folder), else `aiImage` (pasted
  ones only); a web picture's link shows no card (`peekOf`: files only, and GitHub's cards); a click anywhere on an image's, a Markdown's or a text's card (not its own links and buttons), or its ⤢ (`.lp-open`), opens it larger: Term's `big` (`kind`: the picture, the Markdown drawn, the text), panels.tsx' `Modal`, which outlives the card. No native title over a link that peeks.
  Any other file's path (`CODE`: one with a folder, or a bare name with `:line`; not a picture's) is a link too: ⌘-click
  (⌃ unless an app has the mouse; a plain click would open it as you select it) is `onCode`, App's `openCode`: a file of the workspace in the preview at its line,
  or `openIn` `editor` (`settings.fileClick`, ⌥ the other; `codeTo` for the hover's words); any other path `openPath`'s. In any tab (claude started in a terminal tab too; a shell runs the line on ⌃J), ⌘⏎ and ⇧⏎ send ⌃J (`\n`): a new line in claude's,
  codex's and opencode's prompt, where xterm would send ⏎. It attaches on mount and detaches on unmount, and swallows terminal
  queries unless it is the responder. xterm takes `allowTransparency` only as it opens, so App keys each
  `Term` on `transparent()`: turning glass on or off remounts the terminals. A keypress whose keydown it didn't see is dropped: Enter that closed a
  dialog (and so focused the terminal) would type a stray ⏎. On window focus or a page turning visible it sends
  its size again, so a look is enough to get it back after a phone. Links: a plain URL (WebLinksAddon) opens on a click (with the mouse
  captured, `?1000h`…: only on ⌘-click, and a ⌘-press on a link (`over`, the link providers' hover) is kept from the
  app's mouse report by `.xterm-screen`'s listener: codex opens its links itself, two tabs otherwise; in a browser
  elsewhere, no `bridge`, a tap too); an OSC 8 http(s) one only on ⌘-click (L13: its words aren't its address; a tap
  with no `bridge`); every link's address in the `title` on hover; `file://` (or a
  bare absolute path) on ⌘-click (⌃ too, unless the mouse is captured) (`allowNonHttpProtocols`): App's `openPath`, a file of the
  tab's workspace in the preview, else main's `open-path` (the app window's only: a folder in Finder, a document of
  `DOCS` in its app (not HTML: L11), anything else, bundles (`BUNDLE`: an Xcode project and a playground too) too, revealed). Files dropped on it (`bridge.pathOf`) are
  pasted as their paths, shell-quoted when they need it; its `preventDefault` keeps the window's folder drop out.
- **`shared/layout.ts`** (the daemon's too): tabs, tmux style. A UI tab is a split tree whose leaves are daemon tabs (sessions), so a
  session is in exactly one tab and nothing nests. Pure functions: `groupsOf` (stored tabs minus ended
  sessions, plus one tab per unplaced session), `move` (a pane or a whole tab to a `Spot`: beside a pane,
  onto its center to trade places with it, or into the tab bar at an index, its own tab; no change: `groups` itself), `insert`, `keep`, `resize`, `place`. Tested in `test/layout.test.ts`.
- **`Panes.tsx`**:
  - panes are absolutely placed siblings keyed by tab, so splitting never remounts a terminal;
  - `useTabDrag`, VS Code style, pointer-based (not HTML5 DnD): a drag starts past 4px (less is a click); a pill
    (`.drag-ghost`) follows the pointer; `overAt` finds the target with `elementFromPoint`: a pane's edge band (`ZONE`,
    30%) or its center, shaded (`.drop-zone`), or a tab bar (`[data-tabbar]`, its `.tab[data-gi]` (the group's index: some
    may be behind +n), `.tab-more` the end, the
    flex direction for top/bottom or left/right) and the index between tabs, a line there (`.drop-line`); App's `ok`
    (the drop changes the groups) hides the rest. Esc, a release elsewhere, the window's blur end it with nothing;
    `.tab-dragging` on `<html>`: grabbing, no selection. After a drop the pane's terminal gets the keyboard. Off on a
    phone;
  - `SideHandle` resizes the sidebar.
  - Snap points: every resize edge while dragged (`SideHandle`, `PanelHandle`, a split's bar, ui.tsx `Edge`: the full
    review's columns, Notes' list) goes through ui.tsx `snapped`, text.ts' pure `snap(px, total, points, 8)`: the
    nearest point within 8px (a point of 1 or less is that part of `total`). Points: the edge's default width; the side
    panel and the preview add a third, a half and two thirds of the room they share with the terminals, a split's bar
    those of its box (`THIRDS`). ⌥ held: none. Onto a point or off it the edge jumps, so `snapped` sets
    `html[data-glide]` for 350 ms and styles.css gives the sized elements a `--t-spring-soft` transition then (Motion:
    Off and Reduce motion: nil, the snap stays). `snapStart` (pointer down) forgets the last drag's point. Arrow keys
    (Edge) move without a snap; Enter and a double-click still reset.
- **`annotate.ts`** (`annotate.html`, electron-vite's second renderer entry): the menu bar screenshot's editor, a
  window main keeps on top (`annotate()` in main, `bridge.annotate`): crop, arrow, text, rectangle, pen, six colors,
  ⌘Z, a note; *Add to prompt* sends the PNG and note to main (only from that window), which sends `shot` (png, note)
  to the app: the new-workspace page with the image and the note as its prompt. Vanilla TS; in a browser (the dev
  server) a stand-in picture. A prompt box's picture too (PromptInput's pencil, `bridge.drawOn`, main's `annotate-edit`
  from Laki's own pages: the window, New workspace's, Laki AI's, a tab's own, the side panel's; the one that asked comes
  to the front at Done): `annotate-image`'s `edit` hides the note and names the button *Done*, whose PNG goes back
  as the call's answer (closed without: null) and replaces the picture (`keepFile` again, as if pasted there).
- **`floater.ts`** (`floater.html`, the third renderer entry): the floating bubbles (Settings › Appearance;
  `settings.floater`, unset: on). App's `floats` (each workspace whose agent tab works or waits, waiting first, then
  `floaterRecent` (0-5, 3 unset) workspaces whose agent worked last, by `laki.active`, as `idle` or `done` (a fresh done first:
  a stale one, `isStale`, is drawn and kept as idle, no fill; idle
  longer than `floaterRecentHours`, 4 unset, 0 never: out, a minute's tick ages them); at most `floaterMax`:
  `tab`, name, project (`projWords`: its emoji first; ponytail: an icon by name isn't drawn there), status, its color
  (`tint`), what it asked or last said, and `floatMore`'s branch, agents, PR and
  lines for the card), the theme's colors and the options (`style`:
  `floaterStyle`, `cards`: `floaterCards`, `add`: `floaterNew`, `menu`: `floaterMenu`, `voiceTo`: `floaterVoiceTo`) go to
  main (`bridge.floats`);
  10c: every floating window (the bar, the island too, its card, + menu and voice window, ask.html's cards, the Inbox,
  the quick bar, the talk pill) is `setContentProtection`'d by guards.ts `protectedKind` as it's made and as `floats`'
  `hide` (settings.hideFloats: true for a new install, core.ts `NEW_DEFAULTS`) or the badge's Recording mode changes
  (main's `guardFloat`, `protectFloats`); the app's window, the annotate editor and a floated tab never.
  main's `placeFloater` shows the bar while Laki isn't in front (`front`: one of its own windows has the focus, not the
  drop, its card or the voice window: a press on the drop makes Laki the active app, and the drop would hide under the
  pointer), and with + on even with no circles; `type: 'panel'` windows over every Space and
  full-screen app: `#bar` (labels: `text.ts` `initials`, two letters, unique, `pr`/`issue`/numbers skipped; a drop against the screen's left or right edge, never the top or bottom (`snap`; a row along them is still in the code, unreached: `data-side` from main's `floater-side`; `across`: the page's offsets and length along the row, main's `beside` puts the card, menu and voice windows below or above it):
  `.shape` with its flares, a slow wobble, a round blob while dragged; the circles; `.fl-btns`: the + (×, `.on`, while
  open) and `ACTS`, the menu bar's: New task, Say it, Screenshot area, Whole screen, and Ask Laki AI while
  `aiOn` (`actsFor`, the floats' `ai`; the menu a row taller: `menuH`); `menu` stack: `.fl-acts` over the + in
  the drop (`floater-size` `up`: main moves `home` so the + stays under the mouse; a hover's name and hint go to the card's
  window, `floater-tip`, cards on or not), card: `#menu`, a focusable panel beside the drop (`MENU`, its foot by the +'s,
  `floater-menu-at`; keys 1-5, arrows, ⏎, Esc; closed on blur, the bar told by `floater-menu`: a press on the + while
  open, or just after a blur closed it (`menuShut`), closes it); its picks are `floater-act` (`new`, `ai`: `aiWin`, `area`: `screenshot`,
  `screen`: `screenPick`, with more than one screen a menu of `screenItems` at the pointer, as the menu bar's submenu; `mic` from the menu: `floater-voice`, the bar opens `#voice`, the stack's opens it itself); New task is
  `new` (Q1: main's `quickWin`, the quick bar below; its *More…* is `quick-more`: `newWsWin`, the renderer's `?window=new`, `NewWindow.tsx`, the new-workspace page alone in a `type: 'panel'`
  window, compact (`.new-window` in styles.css; as tall as the page: `new-fit`, a `ResizeObserver` on the form), pinned over every app and Space, focused without bringing Laki's window forward (`own` leaves it out, so the
  bubbles stay); one at a time, a voice prompt to it is `new-prompt`; it closes itself (`window.close()`) once `wsNew`
  answers, or on Esc), Say it opens `#voice`; a click on a circle is `floater-open`: `show(tab)`; a drag from
  anywhere on it past 4px is `floater-drag` start/move/end with the pointer's screen offset, so its cursors (grab,
  pointer) work, which macOS's drag regions take away (macOS shows them only while Laki is the active app: a hovered
  circle grows instead: `.hot`, set by `pointerover`, not `:hover`, which outlives the bar's hiding as a click brings Laki in front); at the end main's `snap` sticks it to the side (left or right) nearest the pointer, animated (another orientation: centered there, its length kept until the page says its own), and
  `floater.json` in userData keeps where (`home`, with its `side`; an older one's: left or right by where it is: a screen gone puts it on the main one, `barAt`, and leaves `home` for
  the screen's return), `#card` (a hover's card, beside the bar toward the screen's middle, click-through: its own
  window so the bar never moves under the mouse; the card window holds the island's `#island` too: a card emptied it,
  as the island's empties `#card`, else one left from the notch showed cut under it; `floater-hover` and `floater-card` show it only while the cursor is
  over the bar and Laki isn't in front: a bar shown again keeps the circle it had under the mouse) and `#voice` (the
  microphone's: a focusable panel, `focus()` makes it key without bringing Laki's window forward; dictation 150 ms
  after the focus; `voiceTo` pick: a "Pick who gets it" row first, nothing sent until one is; new: no list, always a
  new session; `voice-send`: `rpc('send', { whenIdle, agent: true })` to a tab of the list, or `newWsWin(prompt)`). The card
  and voice windows are the bar page's `window.open` (main's `setWindowOpenHandler` allows only `#card` and `#voice`
  of the same page, one each; `did-create-window` pins them, `pin`'s `to`: their own page's load is a navigation too,
  which `will-navigate` would block): one renderer process, one row in Settings › Resources.
  `floater.css`: the circles' styles (`[data-fstyle]`: glow; gradient, the default; arc; bricks, box-shadow pixel bars stepped behind the initials; comet; wave, two turning rounded squares as a tide; still; idle and done dimmer; `[data-done='on']`: a done one filled green with a slow pulse, `floaterDone` unset or true: App keeps an unseen done one a bubble past `floaterRecent` and its hours),
  also Settings › Appearance's live previews.
- **The island's wings** while the talk pill is open: its page sends its level and target (`talkWing`, 20 a second at
  most) to main's `talk-wing`, which passes them to the bar as `island-wing` while `floaterAt` is `notch` (else, and as
  the pill closes, `null`); floater.ts `wingRender`: the left wing a red dot and 5 bars, the right the target's name, the
  pill's own `.isl` hidden meanwhile (`#bar.winged`); under reduced motion the dot alone. The talk pill itself is as it was.
- **The island** (`settings.floaterAt` `notch`; unset `edge`, the drop above; its screen `settings.islandOn`, main's
  `islandScreen`: `islandDisplay`'s built-in one when unset, `main` the primary display, `pointer` the one under
  `getCursorScreenPoint` as it's placed): shared/island.ts (its pure parts:
  `hasNotch` by a built-in screen's menu bar over 24 points, `pillRect` (`NOTCH` 200, ponytail: Electron doesn't say the
  notch's width; Settings' *Notch width*, `settings.notchWidth`, `notchOf`: 160 to 240), `cardRect`, `cardQueue` (asks first, then finished ones, newest first by the float's `at`, its
  `needAt`), `lifeStep` (an ask folds only on Esc; a finished one `DONE_FOLD` 6 s after it showed unless the pointer is
  on it, and as it leaves after being on it), `fullScreen` (ponytail: a screen with no menu bar; main's `menuBarHides`, `_HIHideMenuBar`: never then), `coversScreen`
  (with `_HIHideMenuBar`: the front ordinary window on the island's screen covers it; floater.ts `fsCheck`, osascript's JXA
  `CGWindowListCopyWindowInfo` once per Space or front-app change (`subscribeWorkspaceNotification`), never a timer:
  `fsApp`, no card opens on its own, the pill stays), `plainLines`,
  `tookText`, `replyOf`); main's `islandAt` puts the bar at the pill (no drag, no snap; `home` and floater.json stay
  the edge's), `islandFloats` opens a card as a float turns waiting, or done within the last minute with `floaterDone` (an ask over a finished
  one; the same card again isn't redrawn, `islSent`: its reply box keeps what's typed), `island(tab, list)` sends it to the #card window (`island` IPC; its height back as `island-size`, then
  clickable and focusable: `island-ev` `focus` as the pointer presses on it (a pass leaves the keyboard where it was), its keys 1-9, ←→, Esc), `islandEv` the
  pointer's `enter`/`leave`/`esc`/`next`/`prev` and the 500 ms tick; a hover on the pill (`pill`) the session list,
  folded once the pointer is on neither. floater.ts' `pillRender` (bars, `.isl-*`; the workflow runs going as a chip,
  `.isl-flow`: App's opts `flow`, shared/island.ts `flowChip`, amber when one asks you) and `islandPage` (`#island`: a
  command ask's ? and E (`explainEl`, main's `island-explain`), an
  ask's options through `floater-answer` with n and label, a permission's `permVerb` and command, a finished one's
  `plainLines`, `tookText`, `replyBox` (`voice-send` from the card window), *Review changes*: `floater-open` with
  `changes`, main's `show(tab, panel)`, App's `onFocusTab` → `showPanel('changes')`). A float's `agent`, `at`, `ask`,
  `answer`, `took` (App's `islandOf`; `turnAt`: each tab's last `runAt`). Replies (edge too): a circle's right click
  is main's native menu (`floater-menu-tab`: *Reply…*, *Open tab*, a done one's *Seen*), ⌥-click and *Reply…*
  `floater-reply` → `replyTo`: #voice with `replyFor` (`sendVoice`: no pick row, its last answer, a waiting one's
  options as buttons; text refused while it shows a menu; queued: *Queued*, then it closes); the hover card's *Right-click or ⌥-click to reply*, once
  a session. Tested in `test/island.test.ts`.
- **A pinned card** (Q4, edge): a circle's click is `floater-click`, main's `pinGo` (shared/island.ts `pinStep`): a
  waiting one's card is pinned (`pinned`: the card window takes clicks and the focus, `card` with `pinned` true;
  floater.ts `pinnedCard`: its options as the island's buttons, keys 1-9, else a line for an answer in words,
  `floater-reply-send`: `send` now, as your answer (not `agent: true`: it refuses a tab that asks; a menu's tab is refused, its options are the answer); a permission's `pinWhat`, its first `PIN_LINES` lines, cut: no buttons,
  only *Open tab*); a click on the pinned one again (a double click: two) or one that doesn't wait opens its tab
  (`openTab`), as before. Esc (`floater-pin`), the card's blur (a click elsewhere; `PIN_GRACE`: the bar's press blurs it
  before its click), the answer (`floater-answer`, `floater-reply-send`) or its ask gone (each `floats`: `list`) unpin
  it. While pinned, hovers don't move the card. `npm run test:ui`'s `bubble-answer` answers a waiting demo tab there.
- **A drop on a bubble** (Q9, edge): the bar's `dragover` on a circle or the + lights it (`.hot`) and names where it
  goes in the card window (`floater-tip`); `drop`: each file by its path only (preload's `pathOf`: Laki never reads or
  uploads it), a picture with no file of its own saved first (`floater-image`: `imageSave`), else the text or the
  first link (`text/uri-list`, `text/plain`), then `floater-drop` (main's `dropOk`: absolute paths that exist, 50 at
  most, no control characters). On a circle main pins its card with the drop (`dropFor`; it stays while that bubble
  does: `list`), floater.ts `dropCard`: the names, the text, a line for what to do; ⏎ is `floater-drop-send` with
  text.ts `dropText` (the words, the text, each path on a line, as `withPaths`): `send` `agent: true` (never a shell) and `whenIdle` (after its turn or its ask: never keys into a menu).
  On the +: `quickWin` with it (pictures as their paths; ponytail: a folder there is a path, never a project). Tested
  in `test/island.test.ts`; `npm run test:ui`'s `bubble-drop` drops a synthetic DataTransfer.
- **The talk pill** (Q2, `settings.talkOn` with the cloud engine, `talkKey`, unset `TALK_KEY` ⌃⌥⌘M; App's `talkKey` to
  main's `talk-hotkey`, `bindKey('talk')`; Allow / Deny the newest ask: `answer-hotkey`, `bindKey('allow' | 'deny')`, main's
  `hotAnswer`: the newest waiting tab by `needAt`, shared/ask.ts `hotkeyAnswer` (refused: a card *Open Laki to answer this
  one*, a private workspace's in Recording mode named by nothing; `veiled`), else an ask card (`HOT`) for `HOT_MS` 600 ms
  with a global Esc registered meanwhile, then `answer` (first option or last) unless Esc or its × came first;
  Settings' fields with keys.ts `hotkeyClash`): main's `talk()` opens `floater.html#talk` as a focusable panel window of its
  own at the pointer (`TALK` 320 by 78), or, open already, sends `talk-key` (the second press). The page (floater.ts
  `talkPage`) records at once (`getUserMedia`, stopped with the recording: the mic is open only while `#talk.rec`'s dot
  is red), an `AnalyserNode` on the same stream for the level, `talkTime`; who gets it: shared/talk.ts `talkDefault`
  (the newest waiting one, else `talkLast`, else a new task) over `talkList` (the floats' `talk`: App sends the bubbles'
  list there while the talk key is on, the bubbles off too), Tab `talkNext`. The key again or ⏎: `talk-text` (main's
  `rpc('voiceText')`), then `talk-send` (`send` `whenIdle` `agent: true`, only to a tab the pill offered, `talkTo`; '': `newWsWin`);
  queued: `talkUndo`, *Undo* (`talk-undo`: `queueSet` without it, refused once it went). Esc drops it;
  On this Mac (Settings › Voice › Talk key's *Writes it down*, `voice.talkEngine: 'mac'`, `voice.locale`; SettingsAgents.tsx
  `TalkEngine`, its languages from main's `speech-locales`): App's floats `speech` (the locale), main's `talk` payload
  passes it on only while `speechBin()` (Contents/MacOS/laki-speech: native/laki-speech.swift, built by after-pack.cjs
  `speechHelper` with swiftc; none on Linux, in a dev run or without swiftc). The pill's `listen` asks main
  (`talk-listen`): main spawns it with the locale (so the microphone and speech grants are Laki's, Info.plist's
  NSSpeechRecognitionUsageDescription), its stdout's JSON lines read by shared/speech.ts `speechLine` and sent as
  `talk-heard` (level, partial words in the note, final, error; `end` as it exits). Stopped: `talk-listen-stop` (keep: a
  line on its stdin, its final text; else killed), then `talk-fix` (the daemon's `voiceText { text }`: Cloud's cleanup,
  fillers and word fixes, nothing to OpenRouter) and `heard` (routing, sending) as Cloud's. A locale the Mac doesn't
  recognize on device: its `no-on-device` error, and Settings says so with *Use Cloud*.
  Q11, the selection (`voice.selection`, on only if true; App's floats `selection`): main's `grabSelection` runs as the
  key is pressed, before the pill takes the focus; the pill shows once it's back. Laki's main window focused: its
  `window.lakiSelection` (App: `getSelection()`, else the shown tab's xterm selection); another of Laki's windows:
  none; another app: `SEL_JXA` through osascript: the front app's bundle id (talk.ts `selSkip`: `SEL_SKIP`'s password
  managers, Keychain Access, Passwords), its pasteboard's items kept (every type's data), ⌘C posted (CGEvent, keycode
  8 with Command: Accessibility for Laki, else nothing lands), up to 150 ms for `changeCount` to move, the string read,
  the items written back. `selectionOf` masks it (secrets.ts `SECRETS`, Ship's) and cuts the middle past `SEL_MAX`
  (4,000); `talk` gets `selection: { label, head }` (`selLabel`: *+ selection · n lines*), and its × sends without it
  (`talk-send`'s fourth argument). Main keeps the text (`talkSel`, until the pill closes) and adds it with
  `withSelection`: quoted for an agent, a new task and the Voice note, fenced as data for Laki AI, none for a to-do.
  tell.ts `handOff`'s `selection` does the same for the quick bar's targets.
  A spoken yes or no (shared/talk.ts `spokenAnswer`: the whole transcript one of a few words a language, fillers and
  punctuation aside; Settings › Voice › Talk key's *Answer asks*, `voice.answers`, unset on; App's floats `noAnswers`)
  with an ask waiting (the pill's target's, else the newest: `talkList` carries a waiting one's `ask` and `held`, its
  secret or plan) is that ask's answer: `answerAsk` shows *Answer Yes to: <tool: first line>*; shared/ask.ts
  `spokenMode`: `auto` (what an auto-answer rule could take: a plain yes … no permission) answers in 1.5 s, `enter` (a
  chained command, a path outside, another tool) on ⏎, `laki` (a question, plan, secret, several questions, a cut one,
  a risky command) never from the pill. ⏎ or the key again: main's `talk-answer` (only a tab the pill offered), the
  cards' `answer` with the first option (yes) or the last (no); Tab sends the words as a message; Esc drops it.
  Answer cards first (Settings › Voice › Talk key's *Answer cards*, `settings.talkCards`, on only if true; the user's
  alone: AGENT_SETTINGS_NO and REMOTE_KEYS; App's floats `talkCards`, the pill's `cards`): with an ask card on screen
  (cards.ts' `cards`, the newest with a tab), main's `talk-card` maps the words to one of its tab's choices (talk.ts
  `cardPick` on floats' `ask` and `held`: a number, said or as a word (SPOKEN's `n`, after `lead`'s option / number),
  the label's exact words, a yes word to the first allow that isn't `standing`, a no word to `denyOf` with the words
  after it as `say`, else nothing; refused: a secret, a plan, a cut or `risky` command, a standing choice), and the
  card says *Heard "…": 1. Yes* (a 2 s bar, HEARD_MS) then answers as its click does (`answer` by n and label, with
  `say`), or *click to answer (why)*, or that it's no choice. The pill shows the same; any key there or the talk key
  sends `talk-card-stop`, and the card's own click or × stop it too. Unit test: test/ask.test.ts.
  `VOICE_MAX_MS`/`VOICE_SHORT_MS` as voice.ts'. Q10: Settings › Voice › Talk key's *It goes to* (`settings.talkTo`:
  `ai`; App's floats `talkAi` while Laki AI is on) makes Laki AI (`AI_TO`) the pill's first target, and Tab goes on to
  it either way while it's on (`talkNext`'s `ai`); sent to it, main's `aiTalk`: words that ask for the screen
  (`talkShot`: screen, скрін, екран, Bildschirm…) take the screen under the pill (`screenshot` `-R`, the pill hidden
  meanwhile, `imageSave`) as the ask's image; no Screen Recording: asked without it, said on the pill. macOS's own microphone prompt the first time (`mic`
  `not-determined`: the pill says why first). ponytail: press to start and to stop: globalShortcut has no key-up, a
  hold mode needs a native helper. `npm run test:ui`'s `talk-pill` opens it (`smoke`: no microphone). Tested in
  `test/talk.test.ts`.
  Q14, a conversation (Settings › Voice › Talk key's *Conversation*, `settings.talkConvo`, on only if true; the user's
  alone: AGENT_SETTINGS_NO and REMOTE_KEYS; App's floats `talkConvo`, never in Quiet or Recording mode; Settings'
  `ConvoSwitch` with Cloud's price, SettingsAgents `useVoicePrice`): main's `talk` payload carries `convo` and its first
  target is Laki AI (`AI_TO`) while it's on (`talkDefault` else); `aiAsked` sends `talk-speak` and keeps Laki AI's window
  shut. The loop is `talkPage`'s: `listenNow` (Cloud's `record` or this Mac's `listen`, `mic` so only one at a time),
  each level through talk.ts `endpoint` (`convoEp`: speech of `VOICE_SHORT_MS` at least, then `UTTER_END_MS` under
  `FLAT` ends it: `stopRec(true)`, `VOICE_MAX_MS` still caps it), `convoTick` (nothing heard: `CONVO_IDLE_MS` ends it, a
  queued note stops the listen to be read). `heard` shows the words in `.t-heard`, `convoEnd` (en, uk, ru) ends it, else
  `turns` goes up and it's sent as before (routes, `spokenAnswer`, cards); then `after(ms)`: `next()` (a queued note,
  else listen) instead of `close`. Laki AI's answer: `speakOut` (say.ts `utter`); an agent's: phase `agent` until its
  finish, the app window's useDaemon `convoTell` on a turn's `done` (or `check`) and a `waiting` (800 ms on, still
  waiting) → preload `talkNote` → main's `talk-note` (only while a conversation's pill is open, with `talkList` as it is
  now) → the pill's `onTalkNote`: the talked-to tab's finish (`convo.agent`), any tab's ask (its target then, so a yes
  answers it), the newest three queued while busy. The words: shared/speak.ts `convoNote` (`spokenNote` read whatever
  Speak asks / Speak when done say: '' in Quiet, Recording mode, a private workspace's, Only on headphones on speakers,
  and the pill says *finished (not read out)*). `spokenMode`'s `laki` asks are said and left; its `enter` ones listen on
  (`asking.word`) and the same word said again answers (anything else drops it). A turn a usage limit or a sign-out
  ended is the agent's finish too. On headphones
  (`personalOutput(outputLabel())`, say.ts `watchOutput` once the mic's allowed) it listens while it speaks, and
  `talkingOver` cancels the speech; else the mic opens after. Esc or the key (but in an `answer`): `endConvo`. Nothing
  kept: each utterance goes through `talk-text` as the single message's. `test:ui`'s `talk-convo`: one turn (the smoke's
  utterance ends by itself), counted, sent, listening again. Tested in `test/talk.test.ts` and `test/speak.test.ts`.
- **Route by first words** (Q5, `settings.voice.route`, unset on; `aiWord`): shared/talk.ts `routeOf` (pure, tested
  in `test/talk.test.ts`). Q5b first, the talk pill's only (`note`, `todo`: `voice.routeNote`, `routeTodo`, unset on;
  the Say it window passes them off): `NOTE_WORD` (note, нотатка, замітка) and `TODO_IN` / `TODO_AT` (to-do, todo,
  справа, зробити; `in|for|on|в|у|для <project>` then a colon or comma) at the very start → `@note` / `@todo` (its
  project, else `last`); main's `voiceNote` (the note `settings.voiceNote`, else `noteNew` Voice; a paragraph block
  `voice-<ms>` and its Markdown line, `noteSave`) and `voiceTodo` (`todoAdd`), each leaving `talkTakeBack` for the
  pill's Undo. Then the words before the first comma, colon, spaced dash or pause (…, a sentence's end), 4 at
  most (a new task's project 4 more), after the word fixes (`voiceFix`: the Say it window's macOS dictation; the
  cloud's voiceText has them in): Laki AI's word (`aiWord`, else Laki; while it's on) → `@ai` (main's `aiAsked`:
  `aiAsk` in the background); `new task [in <project>]` → a new workspace there (`newWsWin(prompt, project)`: the
  new window's `?project=` and `new-prompt`'s); a workspace's name or a tab's `alias`, `norm`ed (marks off, Cyrillic
  in Latin letters, `- _ . / @` as spaces) and compared without spaces, exact first, else `dist` 1 (2 past 5
  letters); two candidates: none. App's floats carry `pid` and `alias`, `floatOpts.route` the projects, `aiWord`
  and `fixes`; main's `routeFor` adds `aiOn`, `last` (`talkProject`) and `lastTab`. The talk pill shows the match
  (`.t-to.moved`) `ROUTE_MS` 1.5 s, `ROUTE_FAR_MS` 3 s into another project than the last; Tab another, ⏎ or the key
  now, Esc not at all. Say it (voicePage): ⏎ routes once (`decided`): the text without its address, the select on
  its target, *sends in a moment* unless Esc, a keystroke or another pick stops it; no match with nothing picked:
  `talkDefault`'s. Only the floats' agent tabs, never a shell; nothing it routes runs a command.
- **A floated tab** (main's `tabWins`, `tab-float` IPC through App's `floatTab`: the tab's menu › *Float in its own window* (`popOut`), ⌘K, and the
  pane's *Show it* / *Bring it back*): `panelWin` `?window=tab&tab=<id>`, `NewWindow.tsx` `TabWindow` (its head the
  title bar; a `Term` of its own at the tab's ⌘± size: one more client of the session, the PTY sizes to whoever typed last;
  its ⌘-clicked files through main's `open-path`, which takes these windows too), closed when the
  tab goes. Main sends `floating` (the ids) as one opens or closes; App's `floated` shows `.floated` in that pane
  instead of a `Term`.
- **The side panel in its own window** (L5; main's `panelOpen`, `panel-float` / `panel-floating` IPC from the app window
  only, `onPanelFloating`): SidePanel's `float` (its head's `popOut`, ⌘K's *Move the side panel to its own window*) asks
  main for a plain window (not a panel: it can go to another screen) loading `?window=panel`, `NewWindow.tsx`
  `PanelWindow`. Its bounds, and `open` (true at quit: reopened as the app window asks `panel-floating` on load), in
  userData's `panel.json`. `panelWin.ts`: the app window's `usePanelHost` posts `{ say: { ws, info (infoOf), git, sim,
  turn, active } }` (active: its agent tab on screen) on a BroadcastChannel (`laki.panel`) after each render it changed, answers the window's `hello`, and runs its
  `do`s (`act` prAct, `fix`, `log`, `auto` setAuto, `rename`, `attach`, `go`, `sees`; an extension's `ext` full view or
  page, `extDo` Laki command, `link` laki:// link, through its `widgetApi`) with `window.focus()` first;
  `showPanel` while out switches that window's tab (`tab`). App's `panelShown` is false while out; main's `closed` sends
  `panel-floating` false and App opens its panel again. The window's own panelApi (`PanelWindow` `papi`: the daemon's
  calls, its own toasts, asks and a small file menu, a file's preview in place of the panel), its tab
  `laki.panelWinTab`. Main lets it `open-external`, `quick-look`, `drag-out`, `reveal`, `open-path`, `menu-popup`,
  `accent` and `scrollbars` (`from(e, …, 'panel')`), and `capture` (shots.ts: its own Preview's webview, `from(e,
  'panel')` and the webview's host checked). Its extensions' panel tabs as the app window's (`ext`, `extApi`: the
  daemon's calls, the rest `do`s; a dialog an extension says shows only its toast there), and the Preview's Pick and
  screenshot go to `active` first (`agentTabs` sorted). test:ui's `panel-window` and `panel-back` steps.
- **The global hotkey** (`settings.hotkeyOn`, unset on; `hotkey`, unset `HOTKEY` ⌃⌥⌘L, keyLabel's text): App sends it
  to main's `hotkey` IPC once settings come (main's `accelOf`: two of ⌃⌥⌘, or one with Space or an F key, else refused; → `globalShortcut`
  through `bindKey`, `keys.open`; it shows the app's window), Settings' `HotkeyField` too, which says when another app (or
  the other hotkey: `grab` never puts both on the same keys, and gives one the keys it asked for once the other lets go,
  `wants`) has it (`register` false); the Keys page shows the same group (`globalKeys`), and Help the keys in use
  (`GlobalKeys`: App's `hotkey` and `shotKey` once main took them, `held`). Screenshot to Laki AI (`settings.shotAsk`, on unless false, only while `aiOn`, a Mac only: preload's `shotKey`;
  `shotKey`, unset `SHOT_KEY` ⌃⌥⌘S): App's `shotKey` to main's `shot-hotkey` (false: off, `shotOn`; `keys.shot`), and the
  menu bar's *Screenshot to Laki AI…* while on: `shotAsk`, `screenshot` `-i` (one at a time: `shooting`), then `aiWin`
  with the PNG (`ai-shot`, or `aiShots` until the page's `ai-shot-ready`, `did-navigate` its reset: preload's `onAiShot`); `AiWindow` hands it through `AiPage` to PromptInput's
  `shot`: added as a pasted image (`add`), then the mic on (cloud's `voiceStart`, else macOS dictation) as the window gets
  the focus (5 s at most).
- **`Find.tsx`**: the ⌘F bar (`@xterm/addon-search`). Matches are `--find` (yellow); while it's open the
  terminal's `minimumContrastRatio` keeps their text readable. In a diff (Changes' `sp-body`, the full review's
  `.full-review`, each `data-find`), Diff.tsx' `DiffFind` instead: App's `findIn` sends `laki-find` to the `[data-find]`
  the pointer went down in last (`lastDown`), or the full review while it's shown; the lines' text found by a
  TreeWalker (not `.dl-n` or `.dl-blame`), marked by the CSS Custom Highlight API (`laki-find`, `laki-find-on`),
  found again as the diff changes (a MutationObserver); a folded file's lines aren't drawn, so aren't found. The
  Reader's `.reader-scroll` is a `data-find` too. ⌘F seeds the box with the selection (`text.ts` `seedOf`: one line, up
  to 1,000 characters): the terminal's (`getSelection`, not the match the bar itself selected, `hit`), else the page's
  inside the `[data-find]`.
- **HDR glow** (Labs, settings.hdrGlow, on only if true; Settings › Appearance under Motion, with its probe: the
  accent beside `color(srgb-linear 4 4 4)` under `dynamic-range-limit: no-limit`, white where there's no HDR):
  App's `.app[data-hdr]` (text.ts `hdrOn`: the setting, `(dynamic-range: high)`, neither Reduce motion nor Reduce
  transparency); styles.css draws the edge glow's line and the newest Needs you card's ring in `--hdr-wait`, the
  waiting color ×2.5 in linear light (relative color syntax), under `dynamic-range-limit: no-limit`, inside the same
  media guards. Electron 45 (Chromium 156) supports both; tried here on a Liquid Retina display only (it reports
  `dynamic-range: high` with little headroom), so whether it's visibly brighter is for an XDR display's eye. The
  floating bubbles keep their look.
- **The edge glow** (settings.edgeGlow, on only if true: a new install's, core.ts `NEW_DEFAULTS`; Settings › General ›
  Notifications): App's root `.app` gets `data-glow` while nextStep.ts `waitsElsewhere(view, tab, front)`: an ask or a
  secret request waits in a tab that isn't the focused one, the window in use (`front`, as `html.away` goes), no Do not
  disturb, Recording mode's hidden workspaces (`veiled`), muted and archived ones aside; never `narrow`. styles.css'
  `.app[data-glow]::after`: one fixed, `pointer-events: none` layer at `--r-window`, an inset ring and glow of
  `--waiting` (color-mix), its opacity alone moving (`edge-glow`, 2.6 s, `--ease`), under dialogs
  (`calc(var(--z-dialog) - 1)`); reduced motion or Motion's none: a still 1px line; none in a flat look (`:root.opaque`)
  or with a coarse pointer. The small windows (NewWindow.tsx) have no App root, so none there.
- **The change map** (Diff.tsx `ChangeMap`, Changes' `sp-body` and the full review's `.fr-diff`): a `--cmap-w` strip at
  the scroller's right edge (a sibling, absolutely placed by the scroller's offsets; the scroller gets `cmap-on`, its
  padding for it). Each hunk (`hunkSpans`: a `.dl-hunk` head to its last row before the next, adding, taking out or
  both), `.fr-inline` (a comment not sent yet: `--waiting`) and `.fr-thread` (a review thread: `--hunk`) measured as the scroller resizes or its DOM changes (a ResizeObserver, a MutationObserver,
  one frame each; never on a scroll), then text.ts `marksOf`: scaled to the strip, at least 2px, a lane's marks closer
  than 2px one (a hunk with both: `cmap-both`, two halves); past `MAP_MAX` (400) each lane's marks merge two by two
  until it fits. A frame shows what's in view; a click or a drag scrolls there (pointer capture, when the pointer is
  still there). None while it all fits, in a window under 600px or with a coarse pointer (a phone); `aria-hidden` (the
  keys and ⌘F do the same). test:ui's `review-map`: the demo's diff drawn 4× tall in a 460px window, a press near the
  strip's bottom scrolls.
- **Errors** (ui.tsx `Boundary`): main.tsx wraps every window's root and App's `Lazy` each lazy page (`Waiting` its
  Suspense fallback): a throw while drawing, or a page's code gone (remote access after an update), says so with
  *Reload* (and *Close* for a page) instead of a blank window. Main's `render-process-gone` reloads the window, at most
  once a minute.
- **`themes.ts`**: `THEMES`, `applyTheme` (sets the CSS variables on `<html>`, some also under the names Laki
  Go used; `default` leaves the stylesheet's; then `gateRules`: a rule whose every selector starts with another look's
  or motion's `[data-look="x"]` gets the selector `#laki-off` until that one's picked, its own text kept: Chrome tried
  all 500 on every element, `[data-look] :is(…)` can't be filed under a class), `paintTheme` (a theme that really
  changes, by `themeKey`: its id and look, cross-fades in a view transition of 200 ms while `html.theme-fade` gives the
  root its snapshot; Settings' `paint`, App's paint and the system's light/dark turn; `morphOk` as ui.tsx' morph (it
  lives here now); not the first paint, a hover's preview (`applyTheme`) or the same theme again; a call while one
  waits joins it), `termTheme` (xterm colors from `--ansi-0…15`). Gradient themes set `--app-bg` and a
  transparent `--term-bg` (xterm runs with `allowTransparency`). A theme after a game or film has an evocative name
  and its `aka` (the game's or film's words), which Settings' theme finder also matches. `--accent-ink` is the accent as text (every `color:`
  of it; fills and borders keep `--accent`): `readable` darkens it (lightens, on a dark theme) to 4.5:1 on the theme's
  background and panels, so a light theme's bright accent stays bright where it fills; the selection is the accent at `--sel-a` (`::selection`;
  `selAlpha`: `SEL_A`, 30%, a light theme's `SEL_A_LIGHT`, 24%, less where its text wouldn't read 4.5:1, 7:1 in High contrast, on those same backgrounds;
  `test/contrast.test.ts`), grey while the window isn't in use (`html.away`), and every field's caret is the accent
  (`:where(input, textarea, [contenteditable])`, a rule's own winning: a PIN's boxes); `--on-waiting`/`--on-error` are
  labels on those fills (`onAccent`). `test/contrast.test.ts` holds every theme to WCAG ratios (text 4.5; hints, status
  marks and terminal colors 3, a mark on the selection 2.5 (its shape tells it too), the dim grey 2.5; on the main area,
  the sidebar, the rail, panels and the selection; a gradient theme's on both ends): a new theme or color must pass it. A look that fills a selected tab or row gives its marks the text's
  color (looks-base.css' last rules).
- **E9: a look's file** (`themes.ts` `lookCss`, `lookStart`): `looks/<look>.css` holds every rule for that look, in
  looks.css' old order: its own, each rule several looks share (an `:is()` of them, a list), and looks-base.css' rules
  that came after its first one, again in their places, so whatever applies under a look keeps its order. looks-base.css
  (first load) has the rest: rules no look's alone (the interface font's, ones under `:not()`), `@keyframes`. A file
  loads by `import.meta.glob` as `applyTheme` sets `data-look` (Settings' theme cards preview on hover, so they load
  it then), one at a time, each file's new `document.styleSheets` kept as its own; every look file loaded but the
  current look's is `disabled`, so one left from a preview, later in the page, never reorders the cascade.
  `laki.look` (localStorage, every window's and the phone page's own) is the look set last: main.tsx loads its file
  (`lookStart`) with the fonts, before the first render. ask.html and floater.html draw no look.
- **`fonts.css`, `components.css`, `looks-base.css`, `looks/<look>.css`** (V2: in that order after `styles.css`, main.tsx; E9: each look's own rules a file of its own, loaded as it's set: below): the bundled fonts (Inter, JetBrains Mono, the other terminal fonts and the interface ones, `themes.ts` `UI_FONTS`; `fonts/NOTICE.md`), syntax colors (`.hl-*`), a look's tab bar
  line as `--tab-line` (a gradient across it as `--tab-line-bg` and `--tab-line-w`, one down it as `--tab-line-img`):
  styles.css' real tab draws it beside the selected tab (the bar's `::before`/`::after`, CSS anchor positioning on the
  tab's `--laki-tab`) and as the tab's border, never under it; not on a phone or the pill looks), glass
  (`html.glass`; Design's Frosted: `paintOf` forces glass, `applyTheme` sets `data-look` to it over the theme's, main's `glass` IPC moves the traffic lights 8px in, to the title row over its panels (the rail, the list and a left strip cards under it, as Cards' top row, a gap apart, the list's head row up in that row past the buttons; a page beside the rail a card from the top past them, `--f-clear`, its head row level with them), and `window.json` keeps that for the next start, looks/frosted.css) and the creative themes' looks (`[data-look=…]`, from a theme's `look`; their own fonts only with `uiFont` `theme`, `html.theme-font`:
  else looks-base.css' last rules give them `--ui-default`, SF Pro, Inter off a Mac), some selectors also name
  Laki Go's classes. `applyTheme` takes a `Paint` (theme, `uiFont`, glass and its sliders `glassWindow`/`glassSide`/
  `glassTerm` and `glassGlow`, and `sideClear`, and `motion`: `html[data-motion]`, Appearance's Motion, styles.css'
  last block: none ends every animation and transition at once, high adds entrances, a stagger and presses; `vertText`:
  Appearance's Vertical text, `--vt` on <html> (`sideways-lr` up, `vertical-rl` down), which every sideways label's
  `writing-mode: var(--vt, <its own>)` takes (`.fr-vert`, the Board's empty columns, plans.css' `.sd-lane .sd-label`);
  `diffLook`: Appearance's Diff style, `html[data-diff]` (`quiet`, else `filled`): styles.css' Quiet rules over `.sp-diff`
  (Changes, Review) and `.ask-diff` (an ask's card), the line's text `--fg` on 9% of `--add`/`--del`, `inset 3px 0` of
  it, its sign `.dl-mk` (Diff.tsx `sign`) in full color, word marks as Filled's; test/contrast.test.ts checks both; `paintOf` picks them from the settings, `paintKey` is what terminals watch). An empty page's background (`settings.backdrop`, Appearance's Empty page background: `BACKDROP`, stars, unless set; its tiles are live `Backdrop`s, counts by area): `Backdrop.tsx`, a 2D canvas under `.empty` (App's `.empty-wrap`; none behind a Browsers page) and under the New workspace page's body (ui.tsx `Page`'s `backdrop`: a `.page-frame` around `.page-body`, the canvas at z-index -1 over the frame's fill; a chrome design's card is the frame, so the stars are in the card, never under the head), the pointer on its parent stirring it; what the parent holds see-through (a fill, a blur, a border; not one covering it) is cut out, looked at again once a frame at most on a resize, a scroll anywhere in it or a DOM change; Motion high animates it at 30 fps at most, low only while the pointer moves or it settles, none draws it once; `--fg` and `--accent` read through a pixel (any CSS color), again on any change to <html>'s attributes (a theme, `html.away`). Glass sets
  see-through `--app-bg` (with the glow's radial gradients), `--side` and `--rail-bg` (`glassSide`) and `--term-bg` (`#rrggbbaa`: xterm reads only
  that), each surface text sits on (the floating surface, the sidebar and rail, the window's tint the tab bar is on) at
  least as strong as `glassOf` needs for it to read over any desktop: themes.ts `glassInk` takes the worst one (pure
  white under a dark theme, pure black under a light one) and finds the least strength from the slider's at which `--fg`
  reads 4.5:1 with `--muted` mixed toward it by at most `GLASS_MIX` (60%, so hints stay a step below the text), and
  `--muted` is that mix on glass (High contrast and More contrast set their own after); `test/contrast.test.ts` checks
  every theme's text, hints and inactive tabs 4.5:1 and the faintest hint (`--muted` at 80%) 3:1 there. The README's
  stills (smoke.ts `readme`) are taken over a bright wallpaper (`WALL`, `html[data-wall]`), a capture having no desktop,
  Glass › Strength (`settings.glassLevel`: clear, regular, tinted; themes.ts `GLASS_LEVELS` 56, 72, 88, `glassLevelOf`:
  anything else regular; Reduce transparency: regular) is where `--surface-a` starts (`surfaceAlpha`'s and `glassInk`'s
  `from`) and `html[data-glass-level]`'s `--glass-blur` (Clear 30px, Regular 24, Tinted 20; `--surface-blur` and
  `--cap-blur` from it); glass's capsules and Frosted's menus and tips follow `--surface-a` (+18%, +22%, +24%: Regular's
  90, 94, 96) rather than an alpha of their own; Frosted's menus, dialogs and toasts in a glass window share it more
  (+8%: Regular 80, Clear 64, Tinted 96; no blur of their own; Reduce transparency or no glass: the +22%). An agent may set it (gates.ts `AGENT_SETTINGS_OK`); Reset the
  interface drops it. and `glassGrain` (on unless false) `html.grain`: styles.css' `::after` of `--glass-grain` (a 120px SVG noise tile; not `--grain`, which the Noir, Workshop and E-Ink looks set as their own texture)
  at `--grain-a` (0.04, `html.light` 0.03), `overlay` (`soft-light` on a light theme), under the text of the floating
  surfaces (`.menu`, `.modal`, `.finder`, `.toast`: isolated, `z-index: -1`) and the splash, over the sidebar's and the
  rail's (their pop-ups must stay over the main area); none with `.opaque`, `.narrow`, Reduce transparency or a coarse
  pointer, nor on topo's menu or darkroom's sidebar (their `::after` is their own); `sideClear` (Settings' *Sidebar see-through*, without glass) only `--side` and `--rail-bg`, with `html.side-clear`
  (a clear body, `.main` alone on `--app-bg`; glass in the app too: the sidebar's slider is over the desktop, not the Window one's background) and the window's blur (`blurred`; the new-workspace window never: `NewWindow`'s paint); what floats is nearly opaque, never `backdrop-filter` (over the see-through window Electron repaints it badly:
  flicker, stale tooltips, rectangles around menus); the window's own blur is native
  (V5) *Translucent sidebar* (`translucent`, on unless false; `themes.ts` `material`: macOS's app, the Classic design, no
  glass, not Reduce transparency): `sideClear` there is its tint (unset or 0: `MATERIAL`, 85% of the sidebar's color, its
  own alpha dropped), main's vibrancy the `sidebar` material (`glass`'s 4th argument, `side`; glass keeps `under-window`),
  `html.material`: the tint once on `.app`, the rail, sidebar and status bar clear over it, `.main` a card (inset, `--r-panel`,
  a hairline, `--lift-2`); `--side-fg`/`--side-muted` (`materialInk`: `readable` over the tint on white and on black, the
  worst a wallpaper can be; `test/contrast.test.ts` checks every theme) for the words there. A Mac with it off: solid.
  (`setVibrancy` over IPC, App's `glassed`; `themes.ts` `LESS_CLEAR`: macOS's Reduce transparency turns glass and `sideClear` off in `applyTheme` and `blurred`, Settings notes it under Glass; `MORE_CONTRAST`, Increase contrast: `--muted` and `--line` halfway to `--fg`; the Paint's `highContrast`, Appearance's *High contrast mode*, off unless true: most of the way, and `--accent-ink` `readable` at 7:1; App repaints as either changes). `main.tsx` loads the fonts
  before the first render: a terminal measures its cells once.
- **`highlight.ts`**: the file preview's syntax colors, a regex per language family, up to `HL_MAX` (50 KB), and a
  workflow file's (`highlightWorkflow`, a line at a time: the Workflows editor's File view);
  tokens become React text, never HTML.
- **Sidebar styles** (`settings.sideStyle`, `SIDE_STYLES` in Settings.tsx): `.sidebar[data-style]`; status: `wsRow`'s
  `data-state` (its rollup) colors the row's bar, `.ws-line` fills to `--p` (its agents' highest `progress`); Sidebar.tsx' `wsRow` adds
  `.ws-sub` (branch, `STATE_WORDS`, progress, PR, diff) for extended and cards, `.ws-last` (the agent's last answer)
  for cards; compact is CSS only. Extended and cards keep the ⋯'s place (`visibility`) and the marks on hover: rows as tall
  as their first line's marks would jump. `sideLook.icons` is `--ws-icon`, every row mark's size (avatar and GitHub's alike).
- **CSV** (`SidePanel.tsx` `CsvTable`, `text.ts` `csvSep`/`parseCsv`/`toCsv`): a `.csv`/`.tsv` preview's Table (or
  Raw, `laki.csv`); editing a cell rewrites the file through `toCsv` (`parseCsv`'s `quoted`, cell by cell: a quoted cell stays quoted, a
  new row's like the row above, a new column's like the cell before; LF only: FilePreview's save puts CRLF back), saved like the
  text edit. An Excel workbook (`.xlsx`, `.xlsm`): fileRead's `sheets` (the daemon's `sheet.ts` `readSheets`: the zip
  through node's zlib, each sheet's values; dates by their cell's number format, the 1904 system too; `SHEET_ROWS`,
  `SHEET_COLS`, `SHEET_CELLS`, 20 MB, a part inflated past 64 MB refused, 96 MB inflated in all; each part inflated and
  read once per call (20 sheets that point at one part: one read), shared strings no more than `SHEET_CELLS`; one pass
  over each part's tags (`walk`), no pattern that can run to the end per start; no table on a host: a file card). It
  runs in a worker (`files.ts` `sheetsOf`, the entry `sheetWorker.ts`, `out/main/sheetWorker.js`): 256 MB of heap, 3 s,
  past either or a limit a file card with *Too big to show as a table* (`why`), so a crafted workbook never stalls the
  daemon, shown read only by
  `CsvTable`'s `grid`, a `.seg` tab per sheet (`.pv-sheets`). A SQLite database (#1: `.sqlite`, `.sqlite3`, `.db`,
  `.db3` with SQLite's header, 2 GB at most; `daemon/db.ts`) comes with its tables (`fileRead`'s `db`; each count stops
  past `DB_COUNT_MAX`, 10,000: `more`, *10,000+ rows*), and `DbView`
  asks `dbRead` (FilePreview's `db`, the `file.db` cap) for a table's rows (`DB_ROWS`, sorted by a column's head,
  filtered by words in any column: `LIKE` with `%` and `_` escaped), its schema (its CREATE, indexes and triggers) or a
  query (SELECT or WITH only, one statement, `DB_QUERY_ROWS`), opened read-only, in a worker (`files.ts` `dbOf`,
  `dbWorker.ts`: 256 MB, 5 s); Copy as CSV. ponytail: no editing yet, nor a host's database. Math: `shared/markdown.ts`
  reads Pandoc's dollar rules (`inline`'s `math`, `display` for `$$…$$` in a sentence; `parse`'s `math` block for `$$`
  on lines of its own, no blank line inside: `mathBlock`; `texOf` as written, what `markdownHtml` and `cellText` give);
  `MarkdownView.tsx` `MathTex` draws it with KaTeX (`katex`, the copy mermaid takes, named in package.json's devDependencies at the same version; its CSS and its fonts, bundled files, and
  `katex/contrib/copy-tex` imported on the first formula: out of the first load), `trust: false`, `throwOnError` (an error:
  the TeX as written, the error its tip); `MathBlock` is the card (`.md-math`, Copy LaTeX). ```` ```mermaid ```` blocks: `MarkdownView.tsx` `Mermaid`, the `mermaid` package imported on first use
  (`securityLevel: strict`), each chart an `<img>` of its SVG (inline, a brainstorm's 50 were 18k nodes that every
  next chart laid out again), in `FONT` (an image has no web fonts), drawn once ui.tsx' `useNear` says it nears the
  screen, one at a time with a yield between (`turn`), kept by theme and text (`pics`, 200). Drawn, it's ui.tsx' `ZoomPic`: ⌘-scroll
  or a pinch (a wheel with ctrlKey, a non-passive listener; a touch screen's two pointers) zooms 1× to 8× about the pointer (a `transform` on the
  `<img>`), a drag pans once zoomed, a double click zooms 2× there or fits it and drops its height, its corner's + − Fit (`.zoom-ctl`); CSS `resize: vertical` is its grip.
  A picture shown big (`BigPic`, `.zoom-pic`: the artifacts' big view, the Reader's, Laki AI's, a terminal link's card) is the same, a plain scroll panning it, + − Fit always shown. `useNear` also holds back
  diagram.tsx' `DiagramView` (a React Flow each) until scrolled to; a prototype's frame is `loading="lazy"`.
- **`shared/markdown.ts`**: `markdown` (blocks) and `inline` (shared: a shared tab's page renders it too): a Markdown file as a tree (GitHub's common subset; `html`: GitHub's text and a repo's files, `fromHtml` reads its tags into the same tree, `<details>` a `details` block, unknown tags and code left as text; never for what people and agents say), which
  `MarkdownView.tsx`'s `Markdown` (and `Folded`: a few lines, Show more) renders as React nodes (a table as `MdTable`: its hover
  button's menu copies shared/markdown.ts `tableAs` as Markdown, CSV or HTML, the HTML with the Markdown as its plain text;
  code blocks through `highlight`; links open in the browser,
  images show as links: the preview fetches nothing). `FilePreview` switches Rendered / Raw (`laki.md`; a jump to a
  line opens Raw); its *Outline* (⌘⇧O on `.preview`) is `outlineItems`: the rendered page's `h1`…`h6` as a `useMenu` menu under its filter box, a pick `scrollIntoView`s it (the artifacts' big view's and `ArtifactView`'s too). Tested in `test/markdown.test.ts`.
- **Quick Look** (U14): Space on a focused file row (Changes, the full review's list, Files, Artifacts: ui.tsx `act`'s
  `space`) or a file menu's *Quick Look* (menus.ts `fileMenu`) calls `PanelApi.look`, App's: the workspace's `path` (an
  artifact: `storage`) joined with the row's path, never typed text, then `bridge.quickLook`, main's `quick-look` (`from(e,
  'tab')`; a regular file after `realpath`; macOS only: `BrowserWindow.previewFile`). None for a deleted file (`D`) or a
  workspace with a `host` (SSH, a codespace).
- **Drag a file out** (C10): the same rows (Changes, the full review's list, Files, the Artifacts bar's tiles, the Reader's
  turn files) are `draggable` while `PanelApi.drag` (`ArtifactsApi.drag`, `ReaderApi.drag`) is set: App's, only with
  `bridge.dragOut` (the app, not a phone's page) and no `host`. `dragstart` is cancelled and `bridge.dragOut(<root>/<path>,
  root)` sends main's `drag-out` (`from(e, 'tab')`), which runs at once, while the mouse is down: `realpathSync` both,
  guards.ts `dragOk` (inside root, never `/` or home as one; test/main-guards), a regular file, none of the data folder's
  own (only its `storage/`), then `webContents.startDrag` with the kind's icon (`app.getFileIcon`, cached by extension
  after its first drag; a generic document's meanwhile). A deleted file (`D`) and a kept link aren't draggable.
- **Artifacts in Files** (`SidePanel.tsx` `Files` `root`, App's `filesRoot`): with a storage folder, Files has
  *Workspace* / *Artifacts* (`PanelApi.artifacts`: `artifactList` as the tree, the preview's `storage` (read-only,
  `openLabel` Open: App's `openArt`), a right click: Open, Show in Finder, Copy path; no new files). The status bar's
  *Artifacts: n* toggles `ArtifactsBar`; its ⋯ (`ArtifactsApi` `reveal('')`, `files`: `artifactsInFiles`) and the big
  view's buttons go to Finder or there (one shown big: the list again every 2 s, a file written anew read again by its
  time; `ArtifactView` looks at `fileRead`'s `stat` every 1.5 s, a change reads it or loads the page again). An HTML
  one's *Comment* (#3, panels.tsx `useArtComment`, the viewer's and the gallery's): the page again with `?pick=1`
  (shared/artPick.ts' picker, added by the daemon to the file's bytes), each click a numbered mark under `<html>`, outside
  the body (`pickOf` checks the frame's message), a note each, `artNotes` into the agent's prompt (`toPrompt`; a worktree's
  page named as the workspace's, not the storage folder's); a reload's numbers go on (`artBase`). *View as page* is the same viewer on a worktree's HTML file (`artView.wt`; `PanelApi.page`, Diff.tsx `canPage`, menus.ts' `fileMenu`): `GET /worktree/<the workspace's wtKey>/<ws>/<path>` (files.ts `worktreeFile`: `inside`, nothing of `.git`, never a host's nor a Terminals or Browsers workspace's, whose folder is your home: `pageable`, no `wtKey` in the view then; the viewer's *Reload* for a change to its CSS or script, the stamp being the HTML file's; the artifacts' CSP without any `connect-src`, no CORS for its JSON, and only at the daemon's own address: `artPage` gives none over remote access). An HTML or Markdown one (`VIEWED`) opens in `ArtifactView` (panels.tsx, a
  `Modal`; App's `artView`) unless `settings.artifactsIn` is `browser` (Settings › General › Storage; then main's
  `open-path`, as any other): HTML in an iframe `sandbox="allow-scripts"` from the daemon's `GET
  /artifact/<the workspace's artKey>/<ws>/<path>` (main.ts `artifactPage`: core's `artifactFile`, the storage folder through
  `inside`, never a host's; a CSP `sandbox allow-scripts`, its own files, scripts, styles and fonts from cdnjs, jsDelivr
  and unpkg, pictures and media from its folder, data: and blob: (S18: shared/artHosts.ts `artCsp`, with the hosts allowed:
  `artifactAllow`'s for that page, settings.artifactHosts' for all), `connect-src 'self'`: its JSON beside it, CORS null;
  50 MB a file); `ArtifactView`'s `hosts` (the daemon's `artifactHosts`: `artBlocked` on the page's HTML, `artLoads`' tags,
  srcset and CSS url()/@import) draw `.art-hosts` over it, *Allow for this report* (`artifactAllow`), *Always allow*
  (`settingsSet` artifactHosts, then the same allow) loading it again (`n`), *Keep blocked* hiding it; Dialogs' `artView`
  passes them when `hasCap(view, 'art.hosts')`; Settings › General › Storage lists the setting's hosts (settings.css); *Open file* and the right click's *Open the file*
  (App's `asFile`, main's `open-file`: an HTML file inside the storage folder as `file://` in the browser, asked for), so the CSS, scripts and pictures beside it load; Markdown through `fileRead`;
  *Open in the browser* (App's `inBrowser`, the gallery's and the right click's too), *Show in Finder*. The gallery's big view frames HTML the same way (`ArtifactsApi.page`), and
  its right click has *Open* (the viewer) and *Open in the browser*.
- **`text.ts`**: `actionsFor` (Run ▾'s actions as it opens: `settings.actions`, then the project's `config.actions`,
  which replace a global one of the same name and target; an agent's only with a live tab of it (`any`: any
  agent's), the focused one first; a shell's to the focused shell at its prompt (`ActionTab` `busy`: a command in
  front, vim, a server, an agent it runs), any other at its prompt, or none: each app's `runAction` opens one),
  `SHELL_SPIN`, `shownStatus`, `spins` and `spinsUntil` (a shell's or Run tab's command spins its first 5 s only, then
  shows idle; an agent, and one a shell `runs`, its whole turn; App draws again as one crosses it, and `tabGlyph`,
  Glyph's `rollup`, the rail's dots and the filter's *Working* go by it), `parseMails` (a tunnel's who-gets-in: `@team.com` and `team.com` become `*@team.com`) and
  `MAIL_OK` (what the daemons take: kept in step with their `MAIL`/`mailRe`); prompt templates (`templated`, `fillTemplate`, from `shared/types.ts`: the daemon's `prPrompt` uses it too; `{{prompt}}`, `{{project}}`, `{{base}}`;
  `settings.templates` and a project's `config.templates`, merged by `templatesFor`: the project's first, replacing a
  global one of the same name; filled in by the new-workspace page; `nameOf`: a templated workspace's name from the typed
  prompt, the daemons' first-4-words rule) and `shortPath` (the ⋯'s *Copy path* hint).
- **`PromptInput.tsx`**: `useComplete` (@ a file, # a PR or issue, / a template; the box's `complete`, `completeOf(view, …)`:
  each kind read as its menu first opens, a minute; Esc keeps the word, a space or the caret out of it opens the next);
  a prompt with pasted/dropped images (saved by the daemon) and dictation (the mic's ⌄: where
  macOS picks the microphone and languages, `dictationSettings`); `tools`: the page's pickers at the toolbar's end; `send`: its send button, last (never in `tools`:
  Voice's *Stop and send* takes its place while it listens);
  `saveFile` (`fileSave`; the new-workspace page's and the board's, never Laki AI's): any other file (HEIC, SVG too) a
  `FileChip` (icon, name, size, ✕; an `Img` without `url`), refused past `FILE_MAX` before it's read (the socket would
  drop); `files`: the caller's own (Desk's). A folder dropped in is its path typed at the cursor (`pathText`, Term.tsx's
  drop), never read (`webkitGetAsEntry`). `withImages` appends their paths (`text.ts` `withPaths`: a line each, in
  JSON's quotes when one has a space, a quote or a backslash). The mic keeps the text box focused and starts dictation 150 ms later: macOS
  learns the web view's text field a moment after focus, and dictation started before that stops at once.
- **`Info.tsx`**: the right panel's Info tab (`InfoTab`, App's `SidePanel` `info`; ⌘I and ⓘ open the panel on it): the
  workspace's name with a rename pencil (`.info-name`), then `.info-facts`: a card of one-line `Row`s, the whole value in `data-tip`, a
  copy button on hover, a row's `acts` beside it; the path and storage `shortPath`'d, `$PORT` opens `localhost`, each
  public link: `WsInfo.tunnels`, `onCopy`; *from* and *started*, the workspaces `from` ties (`onWs`: it selected), and
  *related* (`refLabel`: PR #n · repo; a PR's *Make it this workspace's PR*, `onPrimary`: `prAttach`; ✕, `onUnrelate`:
  `wsSet` `unrelate`; the PR shown below left out); the PR ⋯'s *Not this workspace's PR* for a linked one, `onDetach`: `prDetach`) and the status bar's PR (`PRStatus`, `AutoToggles`, `ciText`);
  each app maps its workspace to `WsInfo`. `PRSection` (Info's and Review's): title, a muted meta line, one row
  of Merge ▾ (`.split.green` when nothing `blocked` it: conflicts, failing or running checks, changes requested, `ready`
false), Approve, then GitHub and ⋯ (checks, files, *Close pull request…*) square at the end (neither Merge nor Approve:
  *Open on GitHub* and ⋯ first in the row), the
  body as `Folded` Markdown (MarkdownView.tsx's: 6 lines, Show more), `Checks` (failing, running, passing, skipped, each
  with `took`, the daemon's seconds, and its URL; a summary line), *Let the agent fix*: `AutoToggles` with `row`, a
  switch per row and *Send now* (`send`) only when there's something to send (failing checks, `threads` open, an
  older daemon's or Info's unknown, or conflicts).
- **`ui.tsx`**: line icons (`Icon`, `IconButton`), `Switch` (every on/off: the auto toggles, Settings' rows as
  `switch-row`), popup and right-click menus (`useMenu`: the open one is `MenuSlot`'s state, one element for good, so opening or closing
  draws the menu alone, never its caller (App); a button's menu is placed by CSS anchor positioning (the button's
  `anchor-name` for a moment, `.menu.anchored`: `position-area`, `position-try-fallbacks: flip-block, flip-inline`), then
  pinned there by the edges nearest the button and the anchor let go (a button shown on its row's hover hides as the
  backdrop takes the pointer); placed by hand when it can't fit or the engine lacks it, as a right click's and a submenu
  always are; not the top layer: the menu's tooltips and submenus are siblings that must draw over it; color swatches;
  each item has a key: its own `key` or a free initial, `menuKeys`; `sub`: a line under the label, `pill`/`tone`: a tag at
  its end, `mono`, `foot`: under a line at the bottom, its icon at the end; `tip`: its tooltip (Run ▾'s actions: their text); `items`: a submenu beside it (a hover, a click, → or ⏎; ← or Esc back), as the ⋯ menus' *Open in*; a picked item (`hint` `ON`) is in the accent
  with a check; `{ filter }`: a box on top, letters go to it, ⏎ runs the first label match (else the picked one), Esc
  clears it first, its `typed` an item for what's typed itself, first; such menus are `.menu.rich`; one flipped above its button is held by its bottom),
  tooltips (`Tips`: any element with `data-tip`, after 350 ms, or at once within a second of the last one going (text.ts `tipDelay`, macOS's warm-up: `data-warm` on `.tip`, which then has no entry fade, its `@starting-style` and Motion high's `m-fade` skipped); the keyboard's focus (`focusin` on a `:focus-visible` element) shows its tip after 600 ms, `focusout` or any key hides it (a Tab's keydown hides the last before the focus moves, so the new one starts after it); one `show(el)` places both, in the top layer (`popover="manual"`, `showPopover` as it renders: over a modal dialog, a diagram's full view, and Settings' help cards too, where there's popover; components.css `.tip[popover]` undoes the popover's own box), a plain one where CSS anchor positioning puts it (`.tip.anchored`: under the element, centered, kept in the window, flipped above with no room; the element's `anchor-name` `--tip-at` only while it's measured, then pinned there as Menu's are), a menu item's, one CSS can't keep inside the window or no anchors (`ANCHORS`) by hand; a pressed one shows none until the pointer leaves it, a menu it opens stays clear; none starts over a view transition's picture; `IconButton` `tip={false}`: an `aria-label` only; `data-tip-card` beside it: a card, `tipCard` over text.ts `tipParts`: a title with a dot, "Label: value" rows in two columns, a section's head, the hints a muted foot, a `· NN%` share in its level's color, the element's `--tab-c` as the bar on its left edge, solid over any look, its top set each time it shows (the element is reused) and kept in the window; a name with `: ` stays a name (text.ts `tipName`); a tab's (TabBar.tsx `tabTip`: its name, Now, Model, Account, Context, Used, Progress, Time, Queued, Runs, Alias, Shared; a split's: a head per tab), the Usage page's chart and a workflow's runs), tab colors (`TAB_COLORS`, shared/types.ts' (the daemon checks a project's), `colorVar`: CSS `--tc-<name>`),
  `iconItems` (*Icon…*: every `ICONS` name by `iconWords`, an emoji typed or pasted, `emojiOf`; *Emoji…*: icons.ts `EMOJIS`,
  a menu item `{ emojis }` drawn as a grid its filter narrows, ⏎ the first; *No icon*: a Desk tab's, a
  project's), `ProjectMark`,
  sidebar rows dragged into a new order (`useRowDrag`, `moveId`; rows carry `data-row="kind:id"`), `Page`
  (a page over the main area, like Settings: the new-workspace form), and `ask` (a yes/no in the app's own dialog,
  `AskHost` in App: never `confirm()`, the OS's sheet; its keys stay in it (`stopImmediatePropagation`: not the page's Esc too), Esc or outside is no; a newer one covers it, `waiting`, and it comes back as that closes; `unchoose(tag, i)` closes one on screen or waiting).
- **`Project.tsx`**: a project's page (a click on its name in the sidebar, its ⋯ › *Open project page*; dialog
  `{ project, tab? }`: its ⋯ › Settings opens that tab, else the last one, `laki.projectTab`); its top (`Hero`, Page's
  `big` as a node; `project.css`): its mark, its name (pagetitle.css' large one), the host, the folder as a chip (a click
  copies it), *Show in Finder*; from the top on every tab (`.pp-hero`'s `margin-top: 0`: styles.css' `.page-body > *` centers a
  page both ways, and gave a short tab's hero all the room above). Its tabs: Notes (panels.tsx' `NotesView`, also the ⋯ › Notes dialog's:
  an edit saved as it unmounts), Scheduled tasks (Schedules.tsx' rows, a switch each; changes on that page: *Scheduled tasks →*, and *New task*,
  the page on a new task's form at this project, dialog `{ schedules, make: true }`; with none yet, on the empty card), Memory
  (`Project.memory`, `{ id, text, at, edited, auto, by }`, the whole list through `projectSet`: *Yours* and *Learned by
  agents*, `MEMORY_MAX` each, a learned one's pin keeps it as yours; never in MCP's state or `ls --json`; `MemoryList`, also Settings' Global memory with `global`: yours only) and Settings (SettingsProject.tsx' `ProjectSection`, `noNotes`). The sidebar's
  arrow folds; Terminals and Browsers have no page.
- **Design tokens** (V2, styles.css `:root`): `--sp-1…6` (2, 4, 6, 8, 12, 16px), `--r-xs…xl` (each `var(--rs, n)`: Settings'
  Corners over all; a look's `[data-look]` root sets its own from its `--radius`) and `--r-pill` (`--r-xl` × 999: a capsule,
  square where every corner is, a square look's or Corners' Square), `--radius` = `--r-m`; a Design's cards' `--d-r` takes the
  look's `--r-xl` when smaller (Llama Amp's Winamp look: square cards, tabs and dialogs alike),
  `--lift-1…3`, `--h-s/m/l` (22, 28, 34), `--z-dialog` 10 < toast < page < ask < pop < drag < tip < `--z-top` (a raw
  z-index only within a part, under 10). Chrome: heads and the tab bar 40px, rows and bars 28. A toast is neutral;
  `err` (App's `fail`, `toast(…, err)`) gives it the red edge. `test/css.test.ts` checks styles.css; looks-base.css and every look's file next.
- **Concentric corners and inset selection** (V6): `--r-window` (dialogs, menus, popovers, the peek card), `--r-panel`
  (cards: Needs you's, a settings group), `--r-control` (buttons, fields, rows, tabs), `--r-chip` (counts, status chips); a
  nested one is its parent's minus the gap (`.menu`'s `--mp`). Sidebar rows, palette and menu items sit inset (a margin
  each side) on `--r-control`: hover a neutral fill, selected the accent at 20% (a row's own color bar stays). Classic's
  tabs (no Design traits: `.app:not([data-dz], .narrow)`, not the pill looks) are segments, the open one a soft fill and its
  color a line under it, out of the joined-tab rules' `:not()` lists. css.test: no raw px corner in any sheet but a look's.
- **Keyboard and screen readers** (U11): the sidebar's `.side-scroll` is a `role="tree"` (Sidebar.tsx `treeKey`, `rove`):
  project heads, Pinned and Needs you's head are treeitems at level 1 (`aria-expanded`), groups and rows at 2
  (`aria-selected`), each `.project-ws` a `group`; every treeitem is `tabIndex={-1}` in JSX and a layout effect keeps one
  at 0 (the selected row, else the first) unless the focus is in the tree. Keys go to the focused treeitem only (a
  button inside keeps its own). A click on anything that isn't a control goes through ui.tsx `act` (role button,
  tabIndex 0, Enter and Space) or carries a role of its own (a backdrop's `presentation`): `test/a11y.test.ts` `mute`.
  Inputs ring on `:focus-visible`; a PR's mark has a shape per state (merged, ×, dashed draft) and an `aria-label`;
  the context meters say their level in words (Usage.tsx `levelWord`).
- **Settings › Notifications** (`notifications`, after General): Quiet (`p.quiet`), `notify`, `notifySound` and `needsSound` (a waiting turn's), then
  `.nt-table` (settings.css: `.nt-wrap` scrolls it sideways on a phone): a row per event, a cell per place bound to the
  setting there is (`notifyOn` waiting, done, limit, usage with `usageAt`; CI failing is `notifyOn.waiting` too;
  `longTurn` in its row's words; `timerAlert` as macOS, `timerSound`; the phone's `webhook.waiting`/`done`, disabled
  with *Phone* a link to Phone pushes until `webhook.url` or webpush), empty where none (cards on screen are a
  workspace's); `edgeGlow`, `dockBounce` under it. Basic's Notifications head shows its card. An old link's spot under
  General (`laki://settings/general?spot=Quiet`) opens it: settingsMap.ts `spotSection` (FIND's section, the old cards'
  titles in `MOVED_CARDS`). `continueOnError` stays in General's *Turns*.
- **Settings' Basic view** (U10): `view` (`laki.settingsView`; unset: Basic with no projects, else All; a `section`/`spot`
  or Find a setting: All). Basic's nav is settingsMap.ts `BASIC` (four heads, each `[section, card title]`s, `*` all of
  one); `on(id)` renders those sections, SettingsKit's `Shown` context makes `Group` return null for a card not named,
  and `.settings-main[data-basic]` hides the sections' own h2 and notes (anything not a `.set-group`). `isBasic` marks
  Find's hits and `laki_settings_find`'s `basic: true`. Appearance is `appearance` (Theme & type: old links land
  there), `layout` (Design, then *Window*: glass, its sliders with Reset, the translucent sidebar, the background
  picture; Theme's hint links there) and `extras` (bubbles, Dock icon, Custom CSS). A new install on a Mac starts on the
  Frosted design (core.ts `load`, with the theme pair; unset stays Classic).
- **`Settings.tsx`**: the settings page (⌘,; its sections' parts in `SettingsKit.tsx` (`Says`, `Group`, `Scope`; a card's one select or number goes in `Group`'s `act`, beside its title and hint (`.set-head.with-act`, a grid; a phone's under them), and a field's words with its select are a `label.row`, not `.form`'s stacked field; a row written words-first (an add row, a webhook's) is `.switch-row.in-order`, not a switch row's control-first row-reverse), `SettingsAgents.tsx` (AI, Voice, the skill and accounts), `SettingsProject.tsx` (a project's section and the fields the global ones share), `SettingsConnect.tsx` (phone pushes, remote access, simulators), `SettingsResources.tsx` and `SettingsExtensions.tsx`, which it re-exports), autosaved, zoomed by the terminal font size times `settings.pageZoom`
  (`PAGE_ZOOMS`, Appearance's *Settings & Help size*; ⌘± while it or Help is open; Help takes the same zoom; its
  preview cancels that); the nav's sections under a head each (`SECTIONS` `group`: Laki, Agents, Connect); each section's settings in
  `Group`s (a titled card, `.set-group`: a new block of settings goes in one, or a new one); `VarChips` under a
  template (`TEMPLATE_VARS`) and a preset's args or command (`ENV_VARS`) put a variable in at the cursor of the field
  just before them (in a `.preset` card, shown only while it has the focus); presets, `EnvField` (KEY=value lines), fonts,
  `termLook` (line height, weight, cursor… as xterm options; Term takes it as `look`, the floated tab's and the phone's too; `smoothScrollDuration`: text.ts `smoothMs`, 90 ms unless *Smooth scrolling* is off, Motion: None or Reduce motion; output at the bottom follows at once anyway: xterm 6's `Viewport._sync` sets the position without the animation), `termPad` (*Padding*: `.app[data-pad]`, the `.term`'s inset and the preview's padding; tiny on a phone too, roomy not) with a live preview
  (`TermPreview`, keyed on `transparent()` like `Term`), Actions (`ActionsField`, also in each project's section: a duplicate button, a *Show* filter by target), Appearance (themes, the current one outlined and checked, a name filter that stays in sight, a ☆ on each (`favThemes`: Favorites, a group first, each one still in All themes too);
  accent color and corners: `accent`, `radius` in `Paint`, set by `applyTheme` over the theme's and its look's (`radius`
  also as `--rs`, which every fixed px radius in looks/ and styles.css takes first, `var(--rs, 10px)`: keep new ones so;
  pills (999px, or half their height: `.pr`, `.tag`, the switch's track) and circles (50%) stay),
  `--accent-fg` by `onAccent`; `tabsAt`;
  `PROJECT_LOOK`: the sidebar's project names over the theme, `settings.projectLook`, App's `phAttrs`/`phVars` put them
  on `.sidebar` as `data-ph-*` and `--ph-*`, styles.css overrides any look with `!important`; its `color` (`data-ph-color`,
  unset `auto`): `--accent-ink` in every theme but the looks whose head is a band of their own (starship, luna, mission,
  islander), `own` the project's color, `theme` none; `SIDE_LOOK`,
  `settings.sideLook`: the sidebar's lines and rows as CSS values, App's `sideVars` sets `--ws-guide`, `--proj-divider`,
  `--ws-indent`, `--ws-h`, `--ws-font` on `.sidebar`, nearer than the looks' own, set on `[data-look]` in looks-base.css' last rules;
  `sideLook.labels === false` hides the bottom buttons' words; interface font, glass: `paint` applies
  them at once, before the save), Prompt templates (`TemplatesField`: `settings.templates`, and each project's; the global sections, it and Actions, open with a `Scope` note, `.set-scope`: Global, everywhere, and where a project's own go; a project's two say *This project*: only there, with the global ones, counted (`mergeActions`, `templatesFor`), and a link to the global list), Keys (`KeysSection`: a `KeyField` per `KEYS` action, Reset all, `keyClash` against the global hotkeys and the picker as `others`; `settings.keys` only the changed ones), Remote access (`RemoteSection`, shown when App.tsx
  passes `remote`: the email, 1h…72h or Forever, then the QR code and link), and `ScriptsField` (a project's
  setup/teardown/run scripts, Import from a file), Resources (`ResourcesSection`: `resources` every 3 s while open,
  Laki itself and each tab by RSS with its processes, Sleep/Open/Wake, `settings.sleepAfter`; App.tsx passes a
  `ResourcesApi`), Pull requests (`PR_KINDS`: the PR switches' prompts over `PR_PROMPTS`,
  each with Reset; `prScan`, `prTries`), and General's Export/Import (`laki-settings.json`: `{ laki:
  'settings', version: 1, settings }`; text.ts `exportable` leaves `PRIVATE` out (env, webhook, remoteMail, tunnelMails,
  flowVars, presets' env) and `importable` never takes them; an import goes through `paint`, so it's painted and autosaved like typing, after
  `KINDS` refuses a field of the wrong kind: add a new list, object or number setting there). *Find a setting* (`FIND`: section, the title as the page writes it, more
  words; add new settings there) opens a section and lights (`.spot`) the first label, row or heading that starts with
  the title. FIND is also what's *new*: settingsMap's `freshOf` against `laki.settingsKnown` (every entry at a fresh
  install), the nav's `.set-new` by a section, SettingsKit's `Fresh` context a chip on its rows (Says) for that visit. Settings' `spot` (App's dialog `{ settings, spot }`: Run ▾'s *Edit the run script…* → Scripts, *Edit actions…* → Actions)
  opens at that `Group`'s card, lit the same way (a ring, a halo and a tint, 2.6 s). Hovering a theme paints it (`applyTheme`), the chosen one again as the mouse leaves `.themes` or the page closes. A
  setting back at its default is saved as that value: an unset key wouldn't replace the saved one. Projects
  are sections of it, under the nav's *Project settings* head (`ProjectSection`: name, a Memory row (its counts;
  *Manage*: `onMemory`, App's `{ project, tab: 'memory' }`), scripts, env; saved 400 ms after typing and on leaving).
  Global memory (`memory`: `settings.memory` through Project.tsx' `MemoryList` `global`); Release notes only with
  `devMode`; General's Storage has `artifactsIn`, its Pages My Desk, Bird view, Specs & Brainstorms and Workflows (on unless false), Settings › AI the glow's; Appearance's
  Rail `railShells` and `railBrowsers`.
- **`SidePanel.tsx`**: the right panel (⌥⌘B): Info (`PanelTab` `info`, first, any project: App passes `InfoTab` as
  `info`), Files (tree from the daemon's file list, search, new
  file/folder, changed files marked; the eye, `laki.filesIgnored`, ⌘K's too by `laki-ignored`: git's ignored ones dimmed,
  `.ign`, an ignored folder's entries a level at a time as it opens, `files`' `under`), Changes (the diff by file, each file's row sticky over its diff as it scrolls, Expand all / Collapse all (one button: collapse while any is open), each line with its old and new numbers from the
  hunks (the Files preview's own: FilePreview's `comment`, a line number's click or a selection's *Comment*: `FileNote`,
  Body's `add` into `reviewNotesSet`'s list with side RIGHT, `send` as `fileNoteText` through `toAgent`); a click opens `CommentBox`: the PR, or the agent (a paste or drop: PromptInput's `keepFile`, imageSave or
  fileSave, its path a `📎 ` line of the text, reviewNotes.ts `attachments` drawn as chips; `forGitHub` leaves them out of
  what GitHub gets, counted); an image, `IMAGE`, is `ImageDiff`: `PanelApi.read` with `base`
  for before, as `<img>`, SVG too, a click for full size), Review (`PRSection` from `Info.tsx` with the open
  threads' count; `ThreadCard`s: file:line, a click previews it there, each comment's author, `ago` of its `at` and its
  body as `Folded` Markdown; resolved ones in a `<details>`; a ```` ```suggestion ```` block (`text.ts` `suggestionOf`: 3+
  backticks or tildes, the first one) as `Suggested`, a small diff of the file's lines now (`linesAt`, `PanelApi.read`
  per file with one) and the suggested ones, with Apply (`editOf`: an open thread, not outdated, `side` RIGHT, `hunk`
  given; what the review saw is `reviewedLines`, the hunk's new-side lines ending at `line`, `startLine..line` long) and
  *Apply all n in <file>* (each open thread's newest, those still as seen): App's `PanelApi.apply`, `fileRead`, then
  `applySuggestions` (bottom-up; refused as "changed since the review" unless each range is what was seen, overlaps
  refused; the replaced lines' endings, the file's last newline as it was), `fileWrite` with `was`, a toast whose Undo
  writes it back the same way; no commit, push or resolve. Tested in `test/suggest.test.ts`), Preview (above; the tabs' words that don't fit go, measured (SidePanel's `fit`: `data-fit` others, then all; how many fit depends on how many tabs there are, so no one width), and `slideAgain` puts the pick's underline back); `FilePreview` (a click in Files, or a thread's line; App keeps several, `openFiles`, a tab each over it, `.pv-tabs`,
  by `fileKey`, each with its own `edit`; `shownFile`: each workspace's in front; ⌘W or a middle click closes one, an
  edit asked first; its left edge is a `PanelHandle`, `previewW`), `FileFinder` (⌘P, `findFiles`: a
  basename match first; ⇧⌘P's Text with `searchAll`: *This workspace* / *All in the project*, `laki.searchAll`, the
  daemon's `fileSearchAll` grouped by workspace, `.ff-ws` heads with counts, `.ff-changed` on a file that differs from
  its base, Enter `onPickIn`: Dialogs.tsx selects that workspace, then its preview at the line); a right click in Files is menus.ts' `fileMenu` (`PanelApi.menu`: default app, browsers for `WEB` files, Open in, Copy path); `RunButton` and `actionMenu` (Run ▾'s Agent and Shell actions, each item's `tip` its text, cut at `ACTION_TIP`; App's `runMenu(w)`, the toolbar's and a sidebar row's *Run ›*). App.tsx passes a `PanelApi` over the daemon.
- **`Tunnel.tsx`**: Expose to the world: the status bar's globe next to each port (`TunnelButton`), `$PORT`'s alone
  (`main`: its popup's first line is the port, its name, listening or not, and *Open localhost:n*), and its
  popup: install instructions when cloudflared is missing, who can open it (anyone with the link, the default,
  or only some emails and `*@domain`s), then a QR code and the link; with emails, chips of who gets in, the bad ones flagged, a webmail domain too (`text.ts` `webmail`: anyone can get an address there, a warning line); *Anyone with the link* says localhost-trusting dev tools are reachable. `portsOf`: listening ports plus tunneled ones. App.tsx passes a `TunnelApi`. `QR`: a code
  as SVG, also Remote access's. `SharePop`: Share a tab's popover (for how long, `SHARE_FOR`; then the QR code, the
  link, `timeLeft`, Stop sharing).
- **`Shown.tsx`**: a workflow's Show you window (`ShownDialog`, App's `shown` queue): HTML in a sandboxed `srcDoc`
  frame with a CSP and the app's colors, else Markdown; Close or Next, the run's button.
- **`Compare.tsx`**: a race's page (`Page` `wide`; dialog `{ compare: <race> }`: a race workspace's menu, ⌘K, and
  right after the new-workspace page's *Race* makes one): a column per live workspace of the race with its status,
  diff size, the agent's last answer and the files `diff` lists (again as `stat` moves); *Keep this one* archives
  the others (`wsArchive`, after a confirm) with *Undo* (`wsRestore`). App.tsx passes a `CompareApi`.
- **Laki AI's glow** (`settings.aiGlow`, on unless false, Settings › AI): Laki AI's looks (`shared/tools.ts`' `aiRpc`: its tools' `screen` and
  `browse` with `by: 'ai'`; the OpenRouter backend's `toolsFor`, the claude/codex one's `laki mcp` with `LAKI_AI=1`; the
  chat's `whereNow` screen too) make core's `screen`/`browse` broadcast `peek` (ws, tab). App's `PeekGlow`: over that
  tab's `[data-pane]` when shown, else the window (`.ai-peek`, a conic `--peek-a` edge turning once and inset shadows,
  2.6 s, its own `animationend` clears it); none while `html.away`.
- **`Calendar.tsx`**: Calendar (`settings.calendar`, on unless false; the rail's Calendar after Flows, ⌘K; dialog
  `'calendar'`): a week (Monday first) or a month (`laki.calendar`), scheduled tasks' times to come (`occurrences`: a rule
  with more than `MANY` a day is one line; a once task its `next`), the runs' log in the past, reminders (a tick: done,
  a click: its workspace, ✕ on hover); a day's click or *Reminder* opens the form (`datetime-local`, a workspace). The
  rail's count: rung reminders not ticked off. `Page` `esc={false}`; `.cal-bar` on the page (‹ *Today* ›, the title,
  Week / Month, *+ Reminder*); a day's click: `sel`, `aside.cal-side` (that day's tasks, runs and reminders, *Remind me
  this day*). App.tsx passes a `CalendarApi`.
- **`Desk.tsx`**: My Desk (the user's word; the code's is Desk: `settings.desk`, on unless false (Settings › General › Pages); the rail's My Desk, ⌘K; dialog `'desk'`): the extensions with `desk`
  among their `places` as tiles in a 12-column grid (`DESK_COLS`, rows `DESK_ROW`), `settings.deskTiles` their order and
  sizes (`SETTINGS_KEPT`; one placed here without one: `DESK_TILE`, last), and tabs: `settings.deskTabs` (`DeskTab`,
  `SETTINGS_KEPT`; none: one, `MAIN`), a tile's `tab` (none, or a tab gone: the first), the one shown `laki.deskTab`;
  the tab bar (`.desk-tabs`, shown once there's a tile or a tab): + (`addTab`, its name typed at once), a double-click
  renames, a right click (`tabMenu`) moves it, removes it (its tiles to the first of the others, under the tiles there, in one `save`) or gives it
  an icon (`DeskTab.icon`, before its name: an `ICONS` name, or an emoji typed or pasted in the filter, `emojiOf`, its
  `typed` item *Use 🚀*; ui.tsx' `iconItems`: *Icon…*, a submenu, `setIcon`; *No icon*) or a color (`DeskTab.color`, `TAB_COLORS`,
  `setColor`: its icon in it, else `.desk-dot`), a
  head dropped on a tab moves the tile there (`moveTo`: no cell, so under the tiles there), a tile's ⋯ › *Move to tab*
  too (or *A new tab*); Add puts one on the tab shown; *Fetch* only that tab's. Cells: a tile's `x`, `y` (`shared/types.ts`
  `deskLayout`: the one dragged or resized first, then the placed ones top to bottom, each pushed down past any it
  overlaps, then the unplaced as CSS grid's sparse flow would, under the placed ones: a gap left stays; Desk's `at` pins
  the tab's tiles where they are before one moves, so a tab never arranged keeps its flow); the head's pointer drag
  (`move`, 4 px, `track`: capture, blur, edge scroll, Esc back where it was; none on a phone's one column, `.narrow`) to the cell under it,
  onto a `[data-desk-tab]`: that tab; every tile of the tab saved in its cell after (`keep`, through `ends`: the tiles
  as they are at the drag's end); rendered in the saved order, placed by `grid-column`/`grid-row`, `order` for a phone's
  one column; the corner resizes it (pointer, snapped to cells; it ends at `lostpointercapture`, which a
  release, a cancel and a release the page never got (outside the window, over its title bar: Chromium drops the
  capture at the next move, no pointerup) all bring, or the window's blur or Esc: the size kept; on a phone, its height only); a tile shows the full view when there is
  one (`WidgetBody` `full`), else the preview; Add: the others, turned on with `desk` added; *Take it off*: its only
  place goes to `side`, off. Laki AI's off ones placed here show too (`byAi`), dashed, with their sample and
  `.desk-off` (*Look*: its page, *Turn on*). *Build with AI* (`DeskBuild`, a `Modal`: `PromptInput` with `files`, text files
  inlined by `deskAsk` (`FILE_MAX`), a screenshot through main's `shoot` IPC (`screenshot` with `then`); `DeskApi.build`:
  App's `{ extension: '', back: 'desk', start }`, the page's `Chat` sends `start` once (`started`), back in the box
  if it fails); `whereNow` names the Desk's tiles by id. `pending`
  (and `pendingTabs`): the tiles and tabs just saved (`DeskApi.save`, one `settingsSet`), shown until the settings
  bring them back.
- **`Picker.tsx`**: development mode's element picker (the rail's *Pick*, `data-rail="picker"`, else the side head's
  crosshair beside Help; `settings.pickerKey`, unset: `PICKER_KEY` ⇧⌘C, '' none, App's capture-phase keys (`keyLabel`)
  before everything, so over dialogs too; Settings' `KeyField` records it; `settings.devMode`): a
  shield over the window (`.picker-shield`: frames, webviews and hovers get no pointer; `elementsFromPoint` under it),
  capture-phase listeners (`html.picking`), a box over the element under the pointer with its component and size;
  a click: `inspect` (`selectorOf`, `componentsOf`: React's fiber on the node, classes, attributes, text, box, styles,
  HTML), main's `capture-rect` (the app window's pixels there, after two frames without the box) saved by `imageSave`;
  the dialog (`.overlay:has(.picked)`: over a page too, the Desk's, Settings') with *Copy the context* (`pickedText`,
  Markdown) and *Copy the screenshot* (`copyFile`); the press's own mouseup and click are swallowed too (`swallow`: they'd
  click what was picked). Esc or a right click stops.
- **`Bird.tsx`**: Bird view (`settings.birdView`, on unless false (Settings › General › Pages); the side head's eye beside Help, ⌘K; dialog `'bird'`):
  every live tab (not exited) of each live workspace, Browsers' left out, by workspace in project order, a card each
  with the daemon's `screen` (40 lines, every 2.5 s while open and the page is visible; a `<pre>` whose newest lines
  show), *All* / *Working* / *Needs you* (App's `needsYou`); a click is `selectTab`. App.tsx passes a `BirdApi`.
- **`Watch.tsx`** (dialog `'watch'`: ⌘K, View › *Watch*, `laki://watch`; lazy, its CSS `watch.css`): `watchTiles.ts`
  (pure, `test/watch-tiles.test.ts`) picks a tile per live workspace: asking > failed > working > done (`needAt` within
  `DONE_STAYS`, 10 minutes), asks first by `needAt`. Only reads the view; a 1 s tick for times. The board portals to
  `.app` (a look's chrome hides any child of `.main[data-pages]` but Page's), with a hidden `usePageMark` marker left
  in main so the tabs stop drawing. Each tile is a button with an aria-label `<name>, <state>: <ask>`.
- **`Achievements.tsx`** (dialog `'achievements'`: the status bar's trophy at its end, `.sb-trophy`, ⌘K,
  Settings › Achievements' *Open achievements*, `laki://achievements`): `shared/achievements.ts`' 54 (`ACHIEVEMENTS`, in
  `ACH_GROUPS`), each with its `how` and `go` (Dialogs.tsx' `achGo`: a page, Settings' section, the right panel's tab; an
  experimental page that's off: where it's turned on). App's `earn` unlocks one once, only for what's done from now on: a
  call that went well (api.ts `onCall`, `earnedBy`: its `rpc` and `ok`; a `{ held }` or `{ dirty }` answer isn't), a page
  opened (`pageEarns`), a number or value of the view that moved since the last view (`upsOf`/`wentUp`; the first view,
  and the first after a reconnect, only notes them; a value back to unset isn't), or by id (⌘J, timers, the sidebar's
  filter, Changes or the Simulator once it wasn't on screen, a line's comment, a profile: Settings' save with more
  presets than in use, Settings' Resources and Simulators sections, a video played; main's `earn` IPC, preload's `onEarn`:
  the global hotkey, a bubble's click);
  a hidden one never. Kept in `settings.achievements` (`AchievementsKept`: `got`, `hidden`,
  `off`; `SETTINGS_KEPT`), written whole by App (`achSet`; `sent`, shown and built on until the view has it); Settings' own save leaves it out, so an
  unlock while it's open stays. The unlock toast (`.ach-toast`, over pages) groups one action's unlocks. Tested in
  `test/achievements.test.ts`.
- **`Board.tsx`**: the Board page (`Page` `wide`; the rail's Board or the status bar's columns icon, ⌘K, `laki://board`): the
  workspaces (not Terminals' or Browsers') in columns by `columnOf` (`rollup` from `Glyph.tsx`, then the PR's state), cards that open one (a right
  click or `.board-more`: `BoardApi.menu`, App's open, archive, delete; Merged's ⋯: `archiveAll`, one by one), and To
  do (`view.todos`): ▷ or an HTML5 drag onto a column runs `wsNew` with the default agent, then `todoRm`.
- **`Schedules.tsx`**: the Scheduled tasks page (ui.tsx's `Page`; the rail's Schedule or the status bar's clock, ⌘K, a project's ⋯ menu:
  App's `schedulesOf`, the dialog `{ schedules: <project> }`): `.sched-hero` (icon, what it is, filter, New task),
  `.sched-stats` (tasks, on, the next run `soon`, runs ok), a project filter (`only`, starting at `project`, a chip's menu), the form (the
  new-workspace page's `.nw-composer` with the agent's `.nw-pick`, a When field (`.sched-when`; `EXAMPLES` until
  `parseWhen` reads it, then its reading and the next runs), and `.nw-chip`s: project (*Another folder…*: `pick`, the
  folder picker, or a typed path in a browser, then `projectAdd`), where (`WHERE`, or a workspace) and name; the dated
  names), the tasks (`.sched-list`, a row each: its where's icon, name, the rule and a `.sched-next` pill, tags for project,
  agent and where; ▷ and delete on hover; its switch last), the runs' log (`RUNS`, a round mark, `ago`, then
  *Show all*; a click goes to the run's workspace). App.tsx passes a `SchedulesApi`; the clock has a dot (`.ib.dot`) when a run failed after
  `laki.runsSeen` (localStorage: the newest run the page showed). T4: *Or on an event* swaps the When field for
  `.sched-event`'s chips (`EVENT_WORDS`' menu, a branch or a label, by whom; `triggerWords`), such tasks under *On
  events*, a held run's *Run it* (`release`). T5: the *keeps its last* chip (`KEEPS`, emptyGone in its menu), a row's
  kept tag. T6: `.sched-paused` on top for a task off after failing, *Fix* (`fix`: its form, `spot` focusing the
  `data-field` of `pausedField`).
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
  `Ready` (a workspace without tabs: its starts, `TIPS`) and `StarLaki` (the repo, `REPO`); `Fun` (the status bar's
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
grey; `--accent-ink` (resolved on `<html>`) and the status colors stay. ui-smoke's `inactive` step sends `front` false.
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

### The quick bar (Q1)

Main's `quickWin` (its global hotkey `quick`: `bindKey`, Settings' `quickOn` and `quickKey`, off until turned on,
`QUICK_KEY` ⌥Space suggested, `quick-hotkey` IPC; the menu bar's *New Task…*; the bubbles' New task; `laki://quick`,
which main opens itself): `panelWin({ window: 'quick' }, …, down 0.16)` (it, the new-workspace window, a tab's own window and a floated simulator get macOS's
`popover` vibrancy (a tab's: its head tinted, its terminal solid on it, `.tab-win-body`; a simulator's: `.sim-win-body` tinted too, the device on the glass), `visualEffectState: 'active'` and rounded corners unless Reduce transparency; NewWindow.tsx sets
`html.panel-glass`: the page a 62% tint of `--panel` with a lit top edge; the talk pill's window too, floater.ts' `talk`,
its page `body[data-os='mac'] #talk` a 62% tint of `--bg` with the window's 12px corners under
`prefers-reduced-transparency: no-preference`), a `type: 'panel'` near the top of the screen
with the mouse, one at a time. `NewWindow.tsx` `QuickWindow`: `targetsOf(view)`: a new workspace in `LAST_NEW`'s project
(else the first), each agent tab that waits or is idle (`send` with `whenIdle`, `agent`), Laki AI when `aiOn`; Tab or ⇧Tab
in the box, or `@word ` at the start, turns the chip; `PromptInput` (⏎ sends: `wsNew` with the last picks when it's
the same project, `send`, `aiAsk`), then `window.close()`, so the app you were in keeps the keyboard; a failure leaves
the text and says why. Its mic (⌘⇧M: cloud voice, else macOS dictation) and screenshot (⌘⇧S: `quick-shot`, main's
`screenshot` with the bar hidden; its PNG into the box as `PromptInput`'s `shot`); *More…*: `quick-more`, the bar closed
and `newWsWin(text)`. Its height follows the page (`quick-height`). Every IPC checks its sender (the quick window's
webContents, `from(e, 'quick')`). ui-smoke's `quick-bar` step: the link, a line typed, Send, one more workspace.

Show and tell (Q7): main's `tellShot` (its global hotkey `tell`: Settings' `tellOn` and `tellKey`, off until turned on,
`TELL_KEY` ⌃⌥⌘T suggested, `tell-hotkey`; the menu bar's *Show and Tell…*; the bubbles' + › *Show and tell*,
`floater-act` `tell`): `screenshot(true)` (the bubbles out of it), its PNG kept (`tellPng`) and `quickWin()`; the page's
`bridge.onTell` says `quick-tell-ready` as it's up (`quickReady`, false again on a new window or a reload) and main sends
`quick-tell` `{ png, mic, dictation }`: Laki's Microphone access (`getMediaAccessStatus`) and macOS dictation on
(`defaults read com.apple.HIToolbox AppleDictationAutoEnable`). `QuickWindow`: the picture replaces any before it, into
`PromptInput` as its `shot` (cloud voice starts with it); macOS dictation once the bar has the keyboard; neither: the box
to type in (its placeholder says which). ⏎ sends both (`tell.ts` `handOff`, the quick bar's own send: the path in the
words as a pasted image's for `send` and `wsNew`, an image for `aiAsk`); E in an empty box, or ⌘E, is `quick-annotate`:
the bar hidden, `annotate(png, 'quick')`, whose Done sends `quick-tell` back (`edited`, its note added to the words) and
whose close shows the bar again; Esc drops both. Screen Recording refused (`screenOff`: denied or restricted before the
shot; not granted after one that brought no picture): `privacySay`, a notification naming it, a click opening its pane
(`x-apple.systempreferences:…Privacy_ScreenCapture`); a cloud-voice Microphone refused: the bar says so with a link
(`privacy-pane`). Never tried again by itself. Tests: `test/tell.test.ts` (`handOff`, and a path and words reaching an
agent tab and a new workspace through the daemon); ui-smoke's `show-and-tell` step skips screencapture (the app's icon as
the picture) and checks the bar has it.


## Word marks in diffs

Diff.tsx `DiffRows` marks what changed inside a line (`wordMarks`): in each hunk, a run of deleted lines and the run of
added lines right after it, paired by index up to the shorter, 200 pairs a file at most; text.ts `wordDiff` splits
each into tokens (words and numbers, one punctuation mark, a run of spaces), takes their longest common run, and gives
each side `[text, changed]` spans, or none when over 60% changed or a line is over 500 characters. A changed span is a
`<mark class="wd wd-add|wd-del">`: the page's `--fg` on 15% of `--add`/`--del` (`test/contrast.test.ts` checks it in
every theme). DiffRows has no syntax highlighting to combine with. Tests: `test/template.test.ts`.


## Display P3

themes.ts `p3Sheet`, at the end of `applyTheme`: a `<style id="laki-p3">` with `@media (color-gamut: p3) { body { … } }`
setting `--accent`, `--running`, `--waiting`, `--done` and `--error` to `oklch()` values of the theme's own (color.ts
`p3Boost`: chroma up to 15%, as far as Display P3 holds it, lightness and hue kept). On `body`, so `css()` (it reads the
root: the terminal's theme, canvases) and `test/contrast.test.ts` keep the sRGB hex. Not for `OPAQUE_LOOKS` (flat and
bitmap looks: the sheet goes), and not the accent when you picked one in Settings (statuses only then). color.ts is pure
(`hexToOklch`, `oklchToHex`, `inP3`), tested in `test/units-more.test.ts`.


## Numbers that slide

ui.tsx `Num { value, format? }`: digit by digit. text.ts `rollCols` lines the old and the new string up from the right
(a number grows on its left) and says which positions roll: a digit to another, or one coming or going (a blank); a
dot, a sign or a currency mark swaps in place. Each position is a column (`.num-col`: one grid cell, `1lh` tall,
tabular figures), a rolling one with its old digit sliding out and its new one in (up as the value grows, down as it
shrinks) on `--spring` over `--t-spring`; the columns are as wide as the wider string until it settles, then the plain
text. None as it first draws, within a second of its last change, with Motion: None, Reduce motion or the window away
(motion.ts `moving`; the CSS stops the animation too). Its name is the value (`aria-label`, and `.num-sr`, a visually
hidden copy); the columns are `aria-hidden` (`test/a11y.test.ts`). Used for the rail's counts, Needs you's count, a
row's plan n/m and +/−, the Review tab's +/− per file, and the status bar's context % (it shows no cost of its own: a
chat's cost is in its context's tooltip).


## Folds

styles.css: with motion (not Motion: None, not Reduce motion) the root has `interpolate-size: allow-keywords`. A fold you
open by a click (main.tsx sets `html[data-unfold]` for 400 ms on a click of an `[aria-expanded]`, `.rd-more` or
`.help-q`) grows from 0 to its height (`@starting-style`): a project's rows (`.side-scroll .ws`), Needs you's cards and
Earlier's, a ? card; the Reader's Show more moves `max-height` from 10lh to `max-content`. `.fold-chev` turns -90° when
shut on the same spring. Closing is at once: folded content isn't drawn, so it stays out of the tab order.


## Capsules' depth

styles.css `.capsule` (the class is `capsule`, not `glass`: `html.glass` is the window's glass mode): `--glass-hi`,
`--glass-lo`, `--glass-rim` (from `--fg` and #000 by color-mix) as inset shadows, and `::after`'s radial light at `--mx`,
`--my` (`--glass-light`), shown with `[data-lit]`. ui.tsx: one passive `pointermove` on the window marks the capsule under
the pointer and moves its light once a frame; leaving the window unlights it. All four tokens go transparent in
`html.opaque` (flat looks), `html.away` (the window behind another app) and Reduce transparency; the light also with
Motion: None.


## Concentric corners

styles.css: a container sets `--r-out` (its radius token) and `--pad` (its padding); one rule declares on each
`--r-in: max(var(--r-xs), calc(var(--r-out) - var(--pad)))`, which what sits at its edge inside uses. Containers: `.modal`
(Ship, ⌘K), `.palette-list` (the modal's padding plus the items' margin), `.menu`, the tab bar's and Terminal / Reader
capsules, the status bar's groups, a Needs you card, the sidebar and the side panel (a row's 8px inset), Settings'
groups, a Board column, a Reader turn's card. Frosted sets its sidebar's `--r-out` to its panel's `--f-r` and `--pad: 8px`,
so a workspace row's corners are the panel's less its inset. The --r-* tokens go through `--rs`, so Square stays square.
`test/css.test.ts` checks the inner rules use `var(--r-in)`.


## The sidebar behind a rail page

Sidebar.tsx' `<aside>` is `hidden` only when the sidebar is shut (`!sideOpen`: opening it plays its slide-in). Behind a
rail page (`listOff`: Board, Schedule, AI…) or a strip it's `data-away`: `visibility: hidden` (styles.css) and a right
margin of minus its width (inline), so it keeps its own box and the main area lies over it. Not `display: none`, which
restarted every CSS animation in it on the way back (`.sidebar`'s `m-row`, Needs you's `v-rise`, a waiting row's
`b-lit`, the picked row's `v-sel`); not `position: absolute` either: out of the flow it's as tall as its rows, so
`.side-scroll` had nothing to scroll and came back at the top. Its endless animations (a running row's line, the spinner, the
waiting glyph) are paused there. The UI walk's `board-sidebar` step checks the box.

The page going is a view transition (ui.tsx `morph`): its picture, `::view-transition-old(page)`, is as wide as the page
was, so a rail page's faded out over the sidebar's rows, already live under it. `morph` measures `.main`'s left edge
before and after its change and sets `--vt-cut` on the root for the transition; styles.css clips the old picture by it,
so it fades only over the main area.

A transition's pictures belong to the root: while one runs the pointer is over `<html>`, and as it ends a `pointerover`
comes for the button under it again. Tips' `over` (ui.tsx) skips the root as a target, else a rail button just pressed
showed its tip again 350 ms later, over the sidebar's corner.

The main window is `transparent: true` on a Mac (main's `create`), for the see-through looks (Glass, Frosted, the
translucent sidebar, Sidebar see-through: `blurred`). Made opaque and given its blur and a clear background later (the
`glass` IPC), it never cleared what it had drawn where the page is see-through: the sidebar kept copies of its earlier
rows and of a rail page that had been over it (plain at Sidebar see-through near 100%), a translucent tint redrawn
piled up to solid, and while a view transition's picture faded, the desktop behind the sidebar and the rail faded to
flat grey with it and snapped back as it ended, the whole panel flashing on every page change. None of it is in
Chromium's own frames (`capturePage`, a frame subscription): look at the real screen (`screencapture`, `-v` for a
recording of a page change), the page's capture beside it.

How these were seen: `webContents.beginFrameSubscription` in main for every frame Chromium draws (the sidebar's area
of each compared with the one before; a preview pane draws none, and the UI walk turns `morph` off). The glass flash
isn't in those frames: only a recording of the real screen shows it (`screencapture -v -R` on the window's bounds,
`ffmpeg` for its frames).

## A page's head turns to glass

A list's scroll edge (ui.tsx `ScrollEdge glass`: the Reader, the sidebar's list with Needs you, a menu's bottom past the
window) gets `.edge-glass`: sticky, 48px, its height given back by a margin, three `<i>` layers of `backdrop-filter`
blur at 0.15, 0.45 and 1 times `--glass-blur`, each masked shorter, the first with a fade to `--surface-bg`; shown while
the sentinel says content is under it (`data-glass-top` + `data-scrolled`, `data-glass-end` + `data-more`), the list's
own mask fade off then. html.opaque, full glass, Reduce transparency and Increase contrast: none, the mask fade. Never
over a terminal's canvas (WebGL under a backdrop-filter repaints every frame).

styles.css: `.settings-page` (ui.tsx `Page` and Settings) is `timeline-scope: --page`; its scroller (`> .page-body`, Settings'
`.settings-body > .settings-main`) is `scroll-timeline: --page block`. Inside `@supports (animation-timeline: scroll())`,
over `animation-range: 0 60px`: `page-head` (`--edge-o` 0 to 1: the head's `.edge-blur` coming in). The title is
one size on every page (a large one that shrank, `page-title`, showed only where the page's body scrolls: Schedule and
Settings, not Board: gone). Motion: None and Reduce motion: the glass head always. Settings'
scroll-edge fade (`mask-image`) is off, this replaces it. Only one scroller per page names `--page` (two would make the
timeline inactive: a project's embedded `.settings-main` doesn't).
The workspace's tint (settings `wsTint`, Extras' *Tint with the workspace's color*; a new install: on, core.ts
`NEW_DEFAULTS`): App puts `--ws` (`var(--tc-<its color>)`) and `.ws-tint` on `.main` when the open workspace has a color;
a capsule's fill and the selected tab's are `color-mix(in srgb, var(--ws) var(--ws-mix), <the fill as it was>)`, a
capsule's rim mixes `--ws-rim`. `--ws-mix` (8%) and `--ws-rim` (20%) are 0% unless `.ws-tint` (and not
`[data-pages]`, `html.opaque`, Reduce transparency; the rim not in `html.away`), so the fill is exactly as before
otherwise; never in a text color, but a tinted capsule's `--muted` goes 35% toward `--fg` so hints still read
(test/contrast.test.ts `WS_MIX`, `WS_HINT`, every theme and color). The three are `@property` (a color, two
percentages), so a workspace switch cross-fades them at `--t-slow`.
The project's tint (settings `projTint`, Appearance › Window's *Tint with the project's color*, under Glass; unset:
on): Chrome.tsx `projTint` is the open project's badge color, or `autoColor` of its id for a letters badge with none
picked (a picture or an icon with no color: none); App puts `--proj` (`var(--tc-<color>)`) on `.app` and `.proj-tint`.
The sidebar's fill and every capsule's (the head's, the status bar's at rest and on a hover) are
`color-mix(in srgb, var(--proj) var(--proj-mix), <the fill as it was>)`, under the workspace's own mix. `--proj-mix` is
5% on `.app.proj-tint` except in `html.opaque` (the flat looks), `html.glass-full` and Reduce transparency, else 0%, so
every fill is exactly as before; never a text color. A tinted capsule's `--muted` goes 35% toward `--fg`, as the
workspace's; a capsule the workspace tints zeroes `--proj-mix` (two tints stacked failed contrast on Forest).
test/contrast.test.ts `PROJ_MIX`: the sidebar's text and hints, and a capsule's hints, on every color's tint in every
theme. Both are `@property`, so a project switch cross-fades at `--t-slow` (Motion: None: at once).
`.edge-blur` (macOS 26's scroll edge): on a page's head (ui.tsx `Page`, Settings, Help), the Review tab's sticky file
rows and the side panel's tabs. No background or rule of their own; two layers behind their content (`::before`: a
`--edge-blur-1` blur and `--edge-tint`, the floating surface's color, fading over its upper two thirds; `::after`: a
`--edge-blur-2` blur fading over the whole; the side panel's tabs' `::before` is their sliding underline once they've slid, so only `::after` there), reaching `--edge-fade` below the box (the layers, not the box: a head's drag
area and clicks unchanged), `--edge-o` their opacity (`@property`, a number, so the page head's scroll animation
moves it). Solid `--panel` and the rule back where the floating surface is: Reduce transparency, `html.opaque`,
`html.glass-full` (themes.ts: glass in the app with the Window slider over 0, the main area see-through over the
window's native blur, where a backdrop-filter flickers; at 0 the main area is an opaque canvas and every blur stays:
the floats' `--surface-blur`, the lens, capsules, these heads). Not on the tab bar: under it is a terminal's WebGL canvas, which a blur would repaint each frame.

## Native menus

Settings › Layout › Menus (`settings.menus`: `'macos'`, unset Laki's; shown only in the app on a Mac): App's `wsTabMenu`
opens a workspace's menu (a row's right click and ⋯, the rail's pins, the Terminals and Browsers strip) and a tab's (the
tab bar's right click, a pane's) through macOS. `menuModel.ts` turns Laki's `MenuItem`s into a plain list: a head is a
disabled item, `null` a separator (no doubles, none last), `hint` the sublabel (`ON` a check), `off` disabled, `items` a
submenu, a color grid a Color submenu (the picked one checked); each run gets an id, kept in the renderer. A menu with an
emoji grid or a filter field has no model and stays Laki's. Main's `menu-popup` (from(e): the app window only) checks
the list with guards.ts `menuModelOk` (only id, label, sublabel, enabled, checked, separator, sub; strings 200, ids 40,
depth 4, 300 items: no role, no accelerator, nothing that runs in main), pops it up at the point and answers the picked
id, or nothing once it closes. A browser (remote access, `npm run dev:web`) has no bridge: Laki's menu.

## Start-up snapshot

`snapshot.ts` `snapshotOf(view, ui)`: the window's last layout as `laki.snap` (version `SNAP_VERSION`, 20 KB at most): the
sidebar's width, the side panel's width and whether it's open, the rail's choice, up to 30 rows (name, color, project
name), the open workspace's tab names (Laki's, never a terminal's title) and the picked one, the theme's id. A Private
project or workspace never goes in (and the view's veiled first), nor a prompt or a path. App keeps it on `pagehide` and
every minute, the app's main window only (`bridge`: not remote access or `dev:web`; the small windows are NewWindow.tsx,
not App). As App starts with one of this version (`snapOf`), panels.tsx `SnapSkeleton` draws it with the real classes
(`.app`, `.sidebar`, `.ws`, `.tabbar`, `.tab`: the theme's look), `aria-hidden` and `inert`, dimmed by `.snap-skel`
(`--snap-dim`); the first view fades the real one in (`.from-snap`). No view in 5 s, the daemon's problem, a PIN or a
lock: the splash, as before.

## Skeleton rows

A list or table that loads (Usage, Workflows' list and history and a run, Specs, a project's settings, To-dos, Ship's
files, the side panel's Changes, a commit's files and PR comments, the Review's comments and conversation, Settings'
skills, agent calls, trusted clients, devices and the push log, an extension's files) shows ui.tsx `Ghosts` with
`loading={n}`: n rows of the empty page's ghost (`.ghosts.skel`), two bars each in `--fg` at 16%, `.ai-shimmer` on each
row, in place of the *Loading…* or *Reading…* line it had. Its frame is `role="status"` and `aria-busy`, with a `.num-sr`
*Loading* for the screen reader, its rows `aria-hidden`. Under Reduce motion (`.ai-shimmer`'s override) and Motion: None
(the global animation rule) the bars stand still. Not a skeleton: a single text that loads (a note, a spec, a file's
preview, an output's text, a button's busy word, a lazy page's Suspense), which keeps its word.

## The menu bar's Inbox

Settings › General › Menu bar click (`settings.menuBarClick`: `'inbox'`, unset the menu; macOS): App sends
`shared/tray.ts` `inboxOf(view, said, explain)` with the badge (the view as drawn: Recording mode's private workspaces already
out): the agents waiting on you, the oldest first, each with its question (else its last waiting turn's words) and its
menu's choices (9 at most; a standing one's `scope`, its words whole: the card draws its rule, broad in the warning
color), its Edit's or Write's `diff`, `explain` for a command with Laki AI on and the `ask.explain` cap (main's
`inboxCards` cuts the diff to 4,000 characters and keeps an explanation over the list's updates while its ask is the
same; `ask-explain` takes the Inbox's sender as the cards'), then 3 at work, then 3 finished (`kind: 'done'`: done and
idle, the newest `needAt` first; main's card: tone `ok`, `reply`); muted and archived workspaces aside. The badge's `sum`:
`today` (costs on, not in Recording mode) and `quiet` (the view's `dnd`); main adds `voice` (`floats.cloudVoice`). Main (`barInbox`) then sets no context
menu on the tray: its `click` opens `inboxOpen`, its `right-click` pops the menu (`trayBuilt`). The panel is the cards'
page, `ask.html?window=inbox` (`&solid` with Reduce transparency: a solid window, else the `popover` vibrancy), a
non-activating panel under `tray.getBounds()`, hidden on blur and on Esc (a click on the icon that blurred it doesn't open
it again: `inboxHid`). ask.ts in that mode: no ×, no Close all, "Nothing waits on you", then New task… (`inbox-new`: the
quick bar with the words). Over the cards a Quiet row (`inbox-quiet`: the daemon's `dndSet`, 30 or 60 minutes, 0 `{ off }`;
on: until when, End). A finished card's Reply opens a one-line box (`inbox-reply`: the card must be `reply`, the text 20,000
characters at most, the daemon's `send` to its tab: Laki's window isn't shown or focused), with a mic when `voice`
(voiceRec.ts `recordMic`, then `inbox-voice`: the daemon's `voiceText`, only with Cloud on; the mic is let go on blur).
What's typed survives the list being drawn again; a ResizeObserver keeps `ask-size` on the page's height. Its IPC is
ask.html's (`ask-act`, `ask-open`, `ask-size`, `ask-close`) and these, each checked by
`inboxSender` (its window, and `from(e, 'inbox')`: guards.ts `pageIs`); a choice goes through `answer`, as a card's.

## Density, cursors, scrollbars, edges

- **Density** (Settings › Appearance, `settings.density`, themes.ts `applyTheme`: `--density` on the document, Compact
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
  language's. The Calendar's weeks start on `weekStart()` (the Mac's `AppleFirstWeekday`; unknown: Monday).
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
  row drag: `useRowDrag` marks its list) and `.v-new`. A menu sets `--ox`/`--oy` as it's placed (its button's middle, the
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

## Toasts and submenus

- **A menu grows out of its control** (ui.tsx `growFrom`, `Opened.from`): a menu opened from a control marked
  `data-grow-menu` or `.grow-menu` (a workspace row's ⋯, Run's capsule, the new-workspace page's model; a key's open
  too, from the focused control) animates by script (Web Animations): from the control's size at the menu's corner by
  it (`scale`, `transform-origin`) and its corners (`clip-path: inset(0 round r/sx / r/sy)`) to the menu's own
  (`inset(-48px round …)`: its shadow unclipped), over `--t-spring-soft` on `--spring-soft`; its `.menu-list` fades in
  over the second half. `data-grow` keeps the first frame: `motion.ts` `exits` plays its leaving copy backwards (120 ms).
  The opener has `data-menu-open` while it's open (dimmed to 0.55). None under Motion: None or Reduce motion (`still`).

- **Toasts** (ui.tsx `Toasts`, App's `notes`): a list, each with its own timer (6 s, 8 s with an action); the same
  words again replace the older one, a busy one (an action running) goes as the next comes. `text.ts` `stackOrder`:
  errors first, then an Undo's (a deadline), then the rest, the newest first within each. Past two, `.stacked`: the
  front whole with `+n`, two behind it (`--i`: smaller, lower by `--sp-3`, fainter), the rest hidden; all but the front
  `inert`. The mouse on it or the keyboard in it opens the column with *Close all*, closing 600 ms after it leaves. A
  polite live region (each read once as it comes); Motion: Off, the plain column. Tested in `test/units-more.test.ts`.
- **A submenu's safe triangle** (ui.tsx `Menu`, `text.ts` `inAim`): with a submenu open, the menu's pointermoves
  (capture) keep the last two positions; an item's hover or highlight while the pointer is inside the triangle from
  the last position to the submenu's near edge's corners (its side: left where it flipped) waits, run when the pointer
  leaves it or rests 300 ms, dropped as it enters the submenu. Touch and the keys never wait; macOS's own menus aren't
  Laki's. Tested in `test/units-more.test.ts`.

## The README's stills and the contact sheet

`LAKI_DEMO_RICH=1 npm run test:ui` takes the README's six stills (main's `uiSmoke` readme steps) in a demo world whose
fake agents talk like the real ones: `scripts/demo.ts` writes `scripts.json` (per workspace: tool lines and the summary
its finished card shows) and sets `FAKE_SCRIPT` to it (`test/fakes/script.cjs`; not `LAKI_…`, which the daemon keeps
from tabs). Each still fails when its words, or the screens of the two workspaces it shows (a canvas: not in its words),
have `fake`, `/private/tmp` or `laki-ui-` (`leftovers`). A row's click scrolls the sidebar; the stills scroll it back,
since a capture doesn't advance the sticky heads' scroll timeline (`ph-stuck`), and the cards would pass over a clear head.

`npm run test:sheet` (`scripts/ui-sheet.ts`, after `npm run build`): the same walk with `LAKI_SHEET` (`{ looks, themes }`):
its pages in every look × the dark and light defaults (`LAKI_SHEET_THEMES=all`: every theme), at 1440×900 and then the
phone's 390×844 for `SHEET_PHONE`'s pages; no flows. Each page (`src/shared/sheetPages.ts` `sheetSel`) names what must
show (some match visible) and what must not (none visible: what the page before it can leave over it, the Review tab on
Projects and the Reader once did), checked before its picture; a page that fails either fails the run, its page, look
and theme named (`test/sheet-pages.test.ts` holds every page to both). Projects again (`back`) closes a rail page by its
× and the Review tab by its agent's tab, as you would, before the workspace's row and its Terminal. `dist/ui-sheet/<look>-<theme>-<page>.png` and `index.html`: looks as
columns, pages as rows, lazy thumbnails, a click for full size, arrows to step, a filter by page, and each picture's
layout facts (`facts`: words cut short under `text-overflow: clip`, boxes past the window's sides), a report, not a gate.
Each picture against the last run's (`dist/ui-sheet/prev`) or, with `LAKI_SHEET_BASE`, a folder's (release.sh: the last
release's): the same bytes are unchanged, else `pixelDiff.ts` `fileDiff` reads both (`pngPixels`) for the share of pixels moved.

### One Laki at a time, and Settings › Notifications

`src/main/single.ts` is index.ts' first import: a second start of Laki (its Dock icon while another copy runs, `open`, a
launcher) hands over to the one running (its `second-instance` brings the window forward) and ends there, before the rest
of main loads (only the shared chunks): `app.exit()` before the message loop runs ends it in ~110 ms, where `app.quit()`
waited for ready and loaded all of main (~350 ms). macOS may still front it for a moment: floater.ts' `did-resign-active`
waits that out. A start as node or `--headless` takes no lock (index.ts' own).

`SettingsNotify.tsx` (`NotifySection`, out of Settings.tsx for `SETTINGS_MAX`): Quiet, macOS notifications and their
sounds, the per-event table (macOS, card, phone, sound), the window's edge glow and the Dock's bounce; it saves through
Settings' own `set` (settingsSet), Quiet through the `quiet` it's handed.

### The title bar (main window)

The main window's material follows it (`visualEffectState: 'followWindow'`: inactive with the window, as macOS's own);
the floating panels' stay `active`. A double click on the tab bar's or a page head's empty room (ui.tsx `titleDbl`: not
on a control, a tab or a field) sends `titlebar-dblclick` (main, `from(e)`: the app window only), which does what
macOS's *Double-click a window's title bar to* says (`AppleActionOnDoubleClick`, guards.ts `dblClickAction`: Minimize,
None, else zoom); off a Mac, zoom. ponytail: the talk pill keeps its solid pill: vibrancy fills the window's rectangle,
and its 39px-round pill would show it as a frame.

### Sheets, the Reader's polish

The running answer grows softly (`.rd-growing`: the last message while its tab runs, no other): each block added (p, li,
pre, table, blockquote, a heading) fades up 4px over 200 ms by `@starting-style`, the ones there stay put (Markdown keys
its blocks by place); a finished chat has no `.rd-growing`, so a scroll or a load never animates. At the bottom, the
stick-to-bottom glides while it runs (`glide`: a requestAnimationFrame ease-out over `--t-spring-soft`), at once
otherwise or a page or more away; its own scrolls keep it pinned (`glide.at`), one of yours ends it. None under Motion:
None or Reduce motion.

#4 Your prompts in a long chat: `Reader.tsx` `promptJump` (⌥⌘↑ / ⌥⌘↓, Settings › Keys' `prevPrompt`, `nextPrompt`; the
faint ▲▼ `.rd-jump` once you've sent two): up goes to the `.rd-you` cut off at the top or the one before, down to the next
below the top. Which Reader: the one with the focus, else the first in sight; none, the keys go on. #8's Tools… is
`WsTools.tsx`, #1's card `Elicit.tsx`.

- **A sheet's push-back**: `panels.tsx` `Modal` counts the open ones in `sheets` and sets `html[data-sheet]` (not for a
  Modal inside `.app > aside` or `main`: it would sink with them); styles.css scales `.app > aside` (toward its right
  edge) and `.app > main` (toward its left) to 0.992 with `brightness(0.92)` on `--spring-soft`, inside the
  no-preference media and off with Motion none. The side panel's and the sidebar's entrances take `--spring-soft` too.
- **The Reader**: a folded run of tool calls is `.rd-tool-pill` (`text.ts` `toolSummary`: each tool once, a count or
  its file's name, three at most); open, a search step's results (a line's `found`, share.ts `foundOf`: claude's
  WebSearch pages, Grep's and Glob's files) are `FoundList` rows under it: a page opens in the browser, a file in the
  side panel at its first match (`openAt`); `ai-shimmer` on the last row while the tab runs; a chat's code block
  (`MarkdownView.tsx` `Code` with `InChat`) has `.md-code-head` (its language, lines, ▷ Run, Copy with a check; a whole
  HTML page, Code | Preview: `.md-code-page`, `sandbox=""`, `text.ts` `sealed`); its paths (`pathAt`, `BARE_PATH`; none
  in a link's words) are `.md-file` links where `FileRefs` knows the files (the Reader's `ReaderApi.files`, read again
  every 15 s at most as it says more), a click opens the Preview at the line (`openAt`), ⌘-click the editor; a new
  `.rd-agent` or `.rd-you` comes in by `@starting-style` (180 ms); prose keeps 68ch (`.rd-agent .md` p, li…).

## Motion and contrast (Dec 2026)

- **Increase contrast** (macOS's, `prefers-contrast: more`): styles.css' one block of tokens: glass solid as Reduce
  transparency makes it (`--surface-*`, `--cap-*`, `--glass-*`), `--disabled-o` 0.7 (a disabled button's opacity, 0.5
  otherwise), a 2px focus ring (`:where(:focus-visible)`); `--muted` and `--line` toward `--fg` stay themes.ts'
  (`MORE_CONTRAST`, html.contrast). Statuses are shapes (Glyph.tsx), a Quiet diff keeps its signs. test:sheet's
  `<page>-contrast` pictures (shared/sheetPages.ts `SHEET_CONTRAST`: Projects, Reader, Settings) emulate it through the
  DevTools protocol (smoke.ts `contrast`, `Emulation.setEmulatedMedia`).
- **Status marks** (V7b, Glyph.tsx `data-fx`): done grows in (a stroked check draws itself), needs you bounces 3px on
  `--spring`, an error shakes 3px twice, all three at the default motion.
- **A PR merged** while its row is drawn: `motion.ts` `sweepNow` (a row's first state only noted), Sidebar's `.ws-sweep`
  for 700 ms: a narrow diagonal `--fg` light across the row's background inside its corners; a fine pointer only.
- **The Board's drag** (ui.tsx `useLift`, native drag): its image the `.lift` copy (scaled, turned 2°, `--lift-3`), the
  card itself a dashed slot (board.css `[data-lifted]`), and as it's let go it settles on `--spring` (`data-settle`).
- **The bubbles' plan ring** (floater.ts `plan`, App's from the tab's plan: done and total, not a stale one): a conic ring
  to its share in its status's color, gliding on `--fl-spring-soft` (floater.css' copy of `--spring-soft`); asking, the
  waiting color with a soft pulse; a turn that just ended (`planWas`), full in the done color for 4 s (`planFin`). Over
  the turn's ring (`usual`). `body[data-still]` (Motion: None, App's `still`) and Reduce motion: no pulse, no glide.
- **Smooth cursor** (Settings › Terminal, `termCursorGlide`, off unless true; `termCursor.ts`): Term's `glide` puts a
  `.term-cursor` in `.xterm-screen`, a cell in size (the screen's size over cols and rows: no private xterm fields),
  moved by `transform` on `onCursorMove`, `onRender`, `onScroll`, `onResize`, 70 ms ease-out, snapping when moves come
  under 30 ms apart; `glideTheme` makes xterm's own cursor transparent (its accent the foreground, the letter under it
  readable; the block is blended by `difference`). Hidden without the focus (the textarea is `document.activeElement`),
  after CSI ?25l (a parser hook that doesn't swallow it) and when scrolled away. Off under Motion: None and Reduce
  motion. By hand: at a fractional device pixel ratio it may sit a hair off the WebGL canvas's grid; alternate-screen
  apps (vim, claude's UI) draw their own cursor or hide it. test:ui's `term-cursor` step.
- **Tried, not shipped: vibrant hints on glass** (Dec 2026): Frosted's muted text on a glass surface blended into it
  (`mix-blend-mode: plus-lighter` with a gray in dark themes, `multiply` in light ones), as macOS's vibrant labels.
  Measured as test/contrast.test.ts does (every theme × glass level, the surface and the sidebar, over white, black and
  three wallpaper colors: 3,120 cases): with `--muted` itself as the gray it's never less readable than plain `--muted`
  (better in 3,063) but the hint is as bright as the text (fg over it under 1.1:1) in 943; a darker gray that keeps it a
  step below (`--muted` less 16, 32, 48 a channel) is less readable than plain `--muted` in 305, 683, 871. No gray does
  both, so the hints stay `--muted`. Tried again on the sheet (Dec 2026): `LAKI_SHEET_WALL=bright|dark` paints a
  desktop under the glass (a capture has none: the window's vibrancy isn't in it); with `--muted` as the gray on the
  list's branch, PR and project lines and counts, the status bar's cost and a menu's hints, the frosted sheet's text
  contrast (each changed pixel against its neighborhood's background, the 90th percentile per picture) fell on both:
  to 0.69× on the dark desktop (Settings), 0.91× on the bright one (Settings, light), as well as rising elsewhere. Not
  shipped again.

## Glass, folds and the phone (Dec 2026, second batch)

- **The pick slides in the tab bar and a project's rows** (slide.ts): `.tab-list` and `.project-ws` are groups too,
  their pick `.sel`; a project's rows in the default look and Frosted (`LISTS_IN`: every other look styles `.ws.sel` its
  own way), not with the sidebar's cards; the tab bar's in Frosted only (the default's open tab is an underline in the
  tab's own color, no fill to slide). The fill is the group's `::before` (styles.css; Frosted's capsule in
  looks/frosted.css, with the stretch as it travels), its corners the pick's own (`--ind-r`). A tab or row come, gone or
  moved (a drag, another workspace's tabs) puts it back without moving, once rows gliding there (useFlip's animate())
  have landed, so it never flies across lists.
- **Liquid thumb** (Frosted, looks/frosted.css `f-drip`): mid-move (slide.ts' `data-moving`, 180 ms) the segmented
  control's and Settings' sections' thumb leaves a drop of the accent where it was (a box-shadow at `--ind-dx`/`--ind-dy`,
  slide.ts' old place less the new, on the same spring as the move, so it stays put while it shrinks); main.tsx'
  `#laki-goo` (the thumb's alpha blurred 3px and cut back to a hard edge, the accent through it, the thumb over it) on the
  `::before` alone, never the labels over it, joins the two within a few px and they snap apart. At rest there's no
  filter: test:sheet's frosted stills are as before (the same 7 of 37 differ by under 0.2% between two runs of one
  build). Off with Motion: None, Reduce motion, the window away, Reduce transparency and Increase contrast. Not the tab
  bar's capsule (ponytail: a see-through fill, alpha ~0.15, under the threshold; its own gain once measured with 12 tabs).
- **Edge to edge** (Frosted, glass, a frame that isn't tiles or inset): `main[data-edge]` (App: one pane, a Reader in it,
  no Review) lets the Reader go on up under the tab bar, which turns to blurred glass over it; the body's clip opens
  40px up (clip-path) and only the Reader moves (`top: -40px`), so the terminal under it keeps its size and the agent's
  rows never change with the switch. `.reader-scroll` and `.page-body` fade at an edge once there's more past it
  (scroll-driven `--fade-t` / `--fade-b`, `@property`). Reduce transparency: none of it. Review has its own head under
  the bar, so it stays as it was.
- **The specular rim** (looks/frosted.css `--lg-rim`, 135°, `light-dark()`): the sidebar and main panels, menus,
  dialogs, capsules (not a terminal's or the status bar's, which have fills of their own) and primary buttons draw it
  as a second background on the border box under the fill's padding box. Kept with glass-full; Reduce transparency:
  the flat edge.
- **Folds** (ui.tsx `Fold`): Needs you and a project's workspaces open and shut on `--spring-soft` (a grid row 0fr to
  1fr: 260 ms open, 180 ms shut), their rows kept while it shuts; between folds `display: contents`, nothing clipped. A
  Reader tool run is a `<details>`: `::details-content` with `interpolate-size`. The side panel slides out in 160 ms
  before it's gone (App's `useKept`, `data-leaving`, inert meanwhile). Motion: None and Reduce motion: at once.
- **Sheet scale**: toasts and tips render beside main, menus and popups in `.app` (ui.tsx Backdrop), so the 0.992 scale
  behind a sheet never moves them.
- **Resize edges**: the sidebar settles on 240, 280 and 340px and its default, the side panel on 380, 480 and 600px, its
  default and thirds, within 6px (⌥: none); a double-click resets; a glass grab pill on hover. The window not the key
  one (`html.away`): the rail, sidebar, side strip and tab bar at 0.72, as a Mac dims its chrome; the status bar as it is.
- **Type**: `font-optical-sizing: auto` on the body; large titles at -0.025em; the agent's prose in the Reader at 1.55
  in full ink, its tool runs' pills muted with tabular numbers.
- **The bubbles' windows** (floater.html): Motion: None reaches the card, menu and voice windows through the bar's
  `data-still` (floater.ts `calmAsBar`, its `window.opener`) and ends every animation as styles.css' catch-all does; the
  idle wobble is a `scale`, the compositor's (a border-radius one repainted every frame); a card, the menu and the voice
  window grow on `--spring-soft` (a card once per tab), with a 135° rim; the island too.
- **Cloud Say it**: voiceRec.ts holds the recorder (the mic, the WAV, the level) for voice.ts and floater.ts. With
  Settings › Voice › Engine: Cloud (App's floats `cloudVoice`), the bubbles' Say it records in its window, main's
  `talk-text` (the voice window allowed beside the talk pill) has the daemon's voiceText write it down, and it goes in
  at the cursor; its mic's ring follows the level. Device: macOS dictation as before.
- **A phone's Reader**: quick replies over the empty box (≤640px; shared/nextStep.ts `quickReplies`: by how the turn
  ended, Laki AI's guess first, none while it works or asks, never a `!` command), and the remote page's outbox inline at
  the end of the chat, *Sending…* or *Queued offline* with Cancel (outbox.ts `sending`); the strip (OutboxStrip.tsx)
  leaves those out while that Reader shows.
- **Haptics: not shipped.** Electron has no haptic binding, and NSHapticFeedbackManager plays only for the frontmost
  app's own process: osascript or a helper as laki-speech can't, a native addon would (a new dependency). The swipe's
  detent (swipe.ts `swipeDetent`: once per crossing) shows instead: the strip's word gives a little as an action arms.
- **Continue on phone** (pwa.ts `continueLink`, `spotOf`): docs/dev/remote.md.
