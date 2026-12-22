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
    Settings › Appearance) saves each change. The tabs over the terminals are in `.tab-list` (flex 1, `overflow: clip`; empty, with no workspace open: hidden, its room kept):
    `fitTabs` (each `--tab-min`, 152px, its CSS min-width too, each its name's width up to `.tab`'s 240px max-width, a short one never stretched to `--tab-min` (`calc-size`); the Review tab its icon's width; the selected one always shown, the rest behind `.tab-more`'s
    +N ▾, which reserves its own measured width, 58px at least, U24; its mark the hidden ones' `rollup`, `data-tone`
    waiting or done; its menu every tab, Hidden (n) then Shown, `tabSays`, MenuItem's `close`: an × that runs and closes
    the menu); a strip under the terminals fits the same way, one beside them scrolls as before. Tested in `test/units-more.test.ts`; `npm run
    test:ui`'s `tab-overflow`.
  - ⌘K's preview (`palettePreview.ts` `previewOf`, pure, the highlighted item's only, from the view: no daemon call as the
    arrows move): a workspace's or tab's agents (status, time running), plan (`planCount`, `planNow`), PR, diff, One next
    step, its focused agent's `last`; a command's words (Settings › Keys' `KEYS` label, else its label after the colon),
    key and `on` (the workspace an item of `if (ws)` acts on). At `(min-width: 720px)` (`useSyncExternalStore` on
    `matchMedia`) `.palette-body.two`: the list at 45%, `PreviewPane` beside it; ⇥ from the box focuses its buttons
    (an item's `acts`: Changes, Ship; *All actions* is the old ⇥ list), Esc back; the box is `aria-describedby` it, not
    live. Recording mode's private workspaces: `null`. Tested in `test/units-more.test.ts`.
  - Ship (U5): `Ship.tsx`' sheet, Dialogs' `ship`: `shipDraft` and the `diff` (uncommitted) as it opens (`load`), a
    file's diff on a click (`diffByFile`; a file changed in place with more than one hunk: a box on each hunk's head, the
    ones left out sent as `hunks`; every one out: the file out), Diff.tsx' `RiskMark` after a file's name from walk.ts `risksOf` (`fileRisk`:
    every hunk's `riskWords`, each once; the Review tab's files and its *Read with care (n)* chip too (beside it Diff.tsx'
    `useHideTests`: walk.ts `isTestPath` files out of Review's and Changes' lists, `laki.hideTests` per project, `OnlyTests`
    when that's all; test/walk.test.ts; `useHideSpace`: Hide whitespace, `laki.hideSpace` per project, ⌘K's item and the
    head's toggle through `laki-hide-space`, `spaceless` binds the PanelApi's diff calls to `noSpace` (files.ts `git diff -w`),
    `spaceOnly` a file in the list but not in the text, `useRevert`'s `noSpace` turns hunk and line Revert off;
    `useGenerated`: files.ts `genMark`'s `gen` files folded (Review: as viewed ones are, with Show; Changes: out of Expand
    all), `laki-show-generated` (⌘K) or the head's Show generated opens them, in memory;
    test/hunk.test.ts), `useMemo` on the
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
    - `laki.visits`: the workspaces opened, newest first: [visits](visits.md).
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
      (`loose`: the palette closes anyway). A `Modal` is a native `<dialog>` opened with `showModal()` (the page behind
      inert, its dim `::backdrop`; `modeless`: `show()`, the Ship sheet's Peek), always in `.app`: one over another needn't be inside it (the newest `showModal()` is on top, the
      only one not inert), and the one under it may go in the same render (the gallery as an artifact opens from it: inside
      it, the viewer was out of the document and `showModal()` threw). ui.tsx' `layer()` (the top `dialog:modal`) is where a
      menu, an ask and a toast portal while one is open, else they'd sit under it, inert.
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
    each, the dirty ones asked once, Undo restores all; Mute; Move to group, `groupMoves`, when they share a project
    with groups; Delete, asked once, ⌫ or ⌦ too while any is picked outside a field, a terminal, a menu or a dialog, with
    *Also delete their artifacts* when they have some), a drag of a picked row moves them all (`moveIds`); Esc or a plain click clears.
  - Back and forward (`settings.history`, on unless false; Settings › Appearance › Rail): `hist` (a ref: `Place`s, `{ d: dialog, ws }`, `HISTORY_MAX`
    back) gets each new place (`isPlace`: a page, `PAGES`/`PAGE_KEYS`, or none; a dialog over them isn't), what was
    ahead dropped (Workflows' index, a workflow, a run are too: its dialog's `nav`, `WorkflowsPage` `onNav`); `travel(j)` selects its workspace (gone: the one you're in; its view skipped) and page, `going` so that isn't new. `histNav` (‹ ›, a right click: `histMenu`, `placeName`) at the rail's top,
    else after the side head's hide button; ⌘[ ⌘] outside a text field or in a `.composer` (a draft). Bots: `botsAt` (bots-more.md).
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
    effect on the selected workspace sets the kind (`lastIn`: each kind's last, where `railTo` goes back: termLinks.ts `railPick`; none open: no workspace, the empty view, never another kind's, U126); below `.rail-sep`,
    `railPins` (`pinButton`: `initials` in the workspace's color, a terminal's or browser's icon, `needsYou`'s count; never lit, its kind's button is; a
    right click is `wsMenu`); `moveWs`
    keeps to the list; `SideHandle` `at`. Its settings: `railLabels` (off, the default:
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

Hide the rail (`settings.railAutoHide`): App.tsx sets `--rail-w` 0 (`--rail-real` its width, for the slide-out),
and Chrome.tsx wraps the rail in `RailAuto`: a fixed strip at the window's left edge (`.rail-edge`, with what needs you
counted) slides the rail out over the page on pointer enter or keyboard focus, back 400 ms after the pointer leaves;
its pin (`.rail-auto-pin`) sets the setting back. The rail's right click has *Hide the rail* / *Keep the rail docked*.

The Reader's Send reads *Queue* (a clock, *Goes after this turn*) when `types.ts sendQueues` says a send would wait, as
queue.ts `send` decides: an agent tab not idle, at a limit, with a queue or asleep, unless it's running, `steers`
(the view's, API 275: claude and codex take a follow-up mid-turn) and nothing else holds it.
