- **`App.tsx`**, on (its first part: renderer-app-tsx.md): picked rows, back and forward, toasts, timers, tabs, the head, the rail
  - Picked rows (`picked`, ⌘-click and ⇧-click, `pickRow`, `anchor`; `pickable`: a project's live workspaces, not
    terminals' or browsers'; not on a phone): `.ws.ws-picked`, `.pick-bar` over the list (Message: the `{ message: ids }`
    dialog, panels.tsx `MessageManyDialog`, each workspace's first agent tab (as `resolveTarget` picks one) sent `send
    { whenIdle, steer }` through `api.call` (no toast: the failed ones stay, with why, the text kept; no model picker:
    nothing switches a running agent's model); Archive: `wsArchive` `ifClean`
    each, the dirty ones asked once, Undo restores all; Mute; Move to group, `groupMoves`, when they share a project
    with groups; Delete, asked once, ⌫ or ⌦ too while any is picked outside a field, a terminal, a menu or a dialog, with
    *Also delete their artifacts* when they have some), a drag of a picked row moves them all (`moveIds`); Esc or a plain click clears.
  - Back and forward (`settings.history`, on unless false; Settings › Appearance › Rail): `hist` (a ref: `Place`s, `{ d: dialog, ws }`, `HISTORY_MAX`
    A page's own tab is said to the place it's at (`Dialogs.tsx` `keepHere`: a Settings section, an extension page's tab, a bot's: U157), so Back opens it there; it's no place of its own.
    back) gets each new place (`isPlace`: a page, `PAGES`/`PAGE_KEYS`, or none; a dialog over them isn't), what was
    ahead dropped (Workflows' index, a workflow, a run are too: its dialog's `nav`, `WorkflowsPage` `onNav`); `travel(j)` selects its workspace (gone: the one you're in; its view skipped) and page (V89: one `pageMorph`, slid that way: `data-travel`), `going` so that isn't new. `histNav` (‹ ›, a right click: `histMenu`, `placeName`) at the rail's top,
    else after the side head's hide button; ⌘[ ⌘] outside a text field or in a `.composer` (a draft). Bots: `botsAt` (bots-more.md).
    A page's own levels: Workflows' and Specs' (`onNav`: the list, each spec or brainstorm open, its templates; the
    dialog's `of`, `kind`, `slug`, `templates`) are places; Settings' section and an extension page's tab only rewrite
    the place they're at (Dialogs.tsx' `keepHere`, a microtask after the effects), so Back comes to where you left it.
  - Out of Settings (U172: Escape, ×, ⌘, again): `leaveSettings` steps back in `hist` to the last place that isn't Settings and is still there
    (`settingsBack`, text.ts; `placeGone`), with its bot's tab; none: the workspace; the history off: `beforeSettings`. A bot's chat comes back where
    it was scrolled, its box's caret too (chatLeft.ts), unless something new was said.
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
    effect on the picked one sets it (`lastIn`: each kind's last, for `railTo`; none open: `railPick`); below `.rail-sep`,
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

keydown.ts, off a text field: ⌘Z runs `recent.ts`' `lastUndo` (U179: two minutes; never in a terminal, under a dialog, or with an editor open that has its own: `ownUndo`, marked `data-own-undo`); ⌘F on a page
focuses its `data-page-find` input (U181), or sends `laki-find` to its `data-find="page"` text (U304: Diff.tsx `DiffFind`; roving.ts `pageFindAt` picks; `laki-unfold` opens BotSteps.tsx'), or goes on where there's neither. The toasts' time (U180) is text.ts' `toastsHold`, `toastsGo` and `toastsDue`:
one timer in `useToasts`, still while `Toasts`' `onHold` or a hidden window says so.
