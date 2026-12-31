- **Phones** (`App.tsx`, `NARROW`): `narrow` (≤640px, under the window's minWidth) puts `.narrow` on `.app` (styles.css' last block: the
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
  tray.ts `quietChoices`; U69: a modal sheet, `aria-modal`, its first row focused, Tab kept in it by ui.tsx `trapTab`, More
  focused again as it closes); the bar is a floating capsule (the floating surface's `--surface-bg`, `--surface-blur`,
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
- **A chat says one line** (U149): no thread is a live region (Laki AI's, a bot's, a brainstorm's, an extension's, a room's: `role="region"`); aiChat.ts
  `followChat` (`say`: whose, and its thread, only while on screen) gives `chatSaid` its state before and after: *Reviewer answered*, *needs you: …*, *stopped: an
  error*, through `chatHeard` (not in Quiet or Recording mode: `hush`, set by the window's `SayRegion`). AppParts.tsx has `SayRegion`: App's, each floated window's, and
  a room's own (its dialog is modal: the window's isn't read).
- **Screen readers** (`announce.ts`, App's `SayRegion`: one `#say` element, `.num-sr`, `aria-live="polite"`,
  `aria-atomic`): useDaemon's `turn` event, where Needs you hears of it, says a new ask still open 800 ms on
  (`<workspace> needs you: <its first 4 choices>`) and each finish; `announcer` says the first at once, then a line at most
  every `SAY_EVERY` (5 s), what came meanwhile merged by `sayLine` (asks one by one, finishes counted: *2 agents
  finished*; C34: a turn an error, a usage limit or a sign-out ended, *api-fix stopped: usage limit*, more counted; the
  `turn` event's `failed`: `error`, `again` when Laki goes on by itself and `you` after your Esc, both unsaid); each line a new node (its `key`), so the same words are read again. Nothing in Quiet (`view.dnd`), with
  the window hidden (`visibilityState`), for a muted tab or workspace, and never a private workspace's in Recording mode
  (`hid`: its turn events never get there). Needs you's cards are `role="group"`, labeled with the workspace, the tab
  and what it asks (its question, else its command; a secret's label). `test/announce.test.ts`; test:ui's `say-asks`.
  U193: a toggle says its state: `IconButton` `on` is aria-pressed, `page` (the page it opens is shown) aria-current; one of
  several is `Seg` (ui.tsx: a group, aria-pressed, arrows); test/a11y.test.ts finds a button that only changes color.
  U70: a role's keys: ui.tsx `useRoving` (roving.ts `rovingNext`: arrows step and wrap, Home, End; one item's tabIndex 0)
  on Board's Look radiogroup (an arrow picks) and Conflicts' file tablist; a bot card (role button) opens on Enter and
  Space; Full review's Viewed box is named `Mark <path> viewed`. `test/roving.test.ts`.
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
  M5: a phone's status bar (StatusBar.tsx `narrow`: `.sb-phone`) is the branch (`MidText`, cut to fit), its PR's
  number and checks (`PRStatus` with no ⋯) and a ⋯ (`sb-more`) with the rest as menu items (context, cost, behind,
  conflicts, a stuck PR's, Artifacts, $PORT, Plan limits, Quiet, Recording, Remote, an update); smoke.ts' sheet facts
  report an item past the bar's or its capsule's edge (`layout`). StatusBar's `sbSay` (*Copied N lines*, 2 s). test:ui's `osc52` flow prints one in a shell tab and reads main's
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
  <tab>:* (*your output* from its own), the quote fenced, the words). Your quick replies (`settings.selReplies`, nextStep.ts `selReplies`: 5
  at most) sit in the same pill after *Reply* (SelPill.tsx `quick`, `onQuick`; the Reader's `ReaderReply` too): a click is the pop's ⏎ with those words, ⌥-click its ⌘⏎. A link's hover card (`LinkPeek.tsx`, 400 ms on,
  500 ms to reach it; `peekOf`: a GitHub PR or issue link, `ghCard`, a PR's checks in a word (`checks`), an issue link that
  is a PR the PR's card; the Reader's answers too: markdown.ts `ghRefs` splits their text (#812, owner/repo#12, PR 812,
  PRs 812 and 815, issue 12; not *PR 12, 2024*, never in code or a link's words: the `GhRepo` context, the project's
  `ghRepo` through `ReaderApi.repo`) into MarkdownView `GhLink`s; an image, by extension; a Markdown file, `MD`, or
  a plain text one, `TEXT` (JSON, pretty-printed by `textShown` when it parses; logs, CSV, YAML, TOML, XML, a diff; no
  `.env`), a local path only, drawn by MarkdownView's `Markdown` or as text in a `<pre>` (never HTML; 30,000
  characters at a time, more as its end comes near: peek.ts `partTo`; the card 540 wide, a picture up to 504 × 360; App's `peekDoc`, `peekFile` as
  `peekImage`'s, but no file outside the workspace and its storage folder; one over `PEEK_TEXT`,
  500 KB by `fileRead`'s `size`: its start and Open), on the pointer's side with more room and never higher than it (`peekPlace`), also from the `CODE` provider's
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
  its size again, so a look is enough to get it back after a phone. Links: a plain URL (WebLinksAddon) opens on ⌘-click (U126, termLinks.ts
  `urlOpens`: a plain click only takes the keyboard; with the mouse captured, `?1000h`…, a ⌘-press on a link (`over`, the link providers' hover) is kept from the
  app's mouse report by `.xterm-screen`'s listener: codex opens its links itself, two tabs otherwise; in a browser
  elsewhere, no `bridge`, a tap too); an OSC 8 http(s) one only on ⌘-click (L13: its words aren't its address; a tap
  with no `bridge`); every link's address in the `title` on hover; `file://` (or a
  bare absolute path) on ⌘-click (⌃ too, unless the mouse is captured) (`allowNonHttpProtocols`): App's `openPath`, a file of the
  tab's workspace in the preview, else main's `open-path` (the app window's only: a folder in Finder, a document of
  `DOCS` in its app (not HTML: L11), anything else, bundles (`BUNDLE`: an Xcode project and a playground too) too, revealed). Files dropped on it (`bridge.pathOf`) are
  pasted as their paths, shell-quoted when they need it; its `preventDefault` keeps the window's folder drop out.
  V107: a narrow window's bar: `FitBar` measures as its words or width change (a MutationObserver, a ResizeObserver) and marks what goes with `data-folded`, `FOLDS`' order; toolbar.ts `statusFit` picks (24 px of slack before one is back).
  An item not in `FOLDS` never goes. The ⋯'s lines are the phone's (`its`, by id); one without a line there is put back in the bar and clicked.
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
- B20, the island at rest (floater.ts `pillRender`): one agent running and none waiting, its color's dot, its workspace's
  name and its last line (`Float.last`) on one line cut to the pill (`.isl-one`, floater.html), the pill as tall; else
  the bars as before.
- B19, the menu bar's title beside its icon (shared/tray.ts `trayTitle`, main's menu.ts `setTitle`): someone waits or is
  blocked, the count and `!` as before; else one agent alone at work (`stateOf`'s `who`, its tab's name; none in
  Recording mode), that name cut at 12 and the Dock bar's percent (`dockProgress`) when it's known; two or more, `n
  working`. Words only: the icon stays a template image, a click opens the Inbox as ever.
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
  the pill closes, `null`); floater.ts `wingRender`: the left wing a red dot and one wave of the 5 levels (B22, `waveOf`: a closed path, its `d` set as a CSS property so it moves on a transition, never made anew; reduced motion: the dot alone), the right the target's name, the
  pill's own `.isl` hidden meanwhile (`#bar.winged`); under reduced motion the dot alone. The talk pill itself is as it was.
- **The island** (`settings.floaterAt` `notch`; unset `edge`, the drop above; its screen `settings.islandOn`, main's
  `islandScreen`: `islandDisplay`'s built-in one when unset, `main` the primary display, `pointer` the one under
  `getCursorScreenPoint` as it's placed): shared/island.ts (its pure parts:
  `hasNotch` by a built-in screen's menu bar over 24 points, `pillRect` (`NOTCH` 200, ponytail: Electron doesn't say the
  notch's width; Settings' *Notch width*, `settings.notchWidth`, `notchOf`: 160 to 240), `cardRect`, `cardQueue` (asks first, then finished ones, newest first by the float's `at`, its
  `needAt`), `atWorkOf` (B29: a workspace's shown agent, then its other waiting ones, `extra`: a card and a talk pill's name, `extraName`, no bubble; `capFloats`: Bubbles at most counts bubbles alone), `lifeStep` (an ask folds only on Esc; a finished one `DONE_FOLD` 6 s after it showed unless the pointer is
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
  `.isl-flow`: App's opts `flow`, shared/island.ts `flowChip`, amber when one asks you; B8: with its `ask` (the runs of nextStep.ts `flowWaits`, as
  `FlowAsk`s, checked by `flowAsksOk`) a button: `island-ev` `flow`, main's `islandFlow`, floater.ts' `flowCard`; a
  choice is `flow-pick` with the question as shown, `flowAnswer`'s `q`; another question drawn in its place holds its
  buttons 600 ms, for a double click to end. The talk pill's yes or no answers one with no agent's ask waiting: `run`,
  talk.ts `flowSpoken`, an *Ask you* of two choices that `quick` allows, never a confirm's; shown 2 s, then `flow-pick`,
  which checks it all again) and `islandPage` (`#island`: a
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
  B35: a workspace's agents that wait (`askersOf`, by the float's `ws`): a count on its circle (`.fl-n`, no names), the
  others `sibs` of the pinned card, a tab each (`floater-pin` with that tab, checked against the list); `askerAfter` is
  `pinStep`'s next: the card goes on with it as one is answered, here or elsewhere; Esc and a blur close it.
- **A drop on a bubble** (Q9, edge): the bar's `dragover` on a circle or the + lights it (`.hot`) and names where it
  goes in the card window (`floater-tip`); `drop`: each file by its path only (preload's `pathOf`: Laki never reads or
  uploads it), a picture with no file of its own saved first (`floater-image`: `imageSave`), else the text or the
  first link (`text/uri-list`, `text/plain`), then `floater-drop` (main's `dropOk`: absolute paths that exist, 50 at
  most, no control characters). On a circle main pins its card with the drop (`dropFor`; it stays while that bubble
  does: `list`), floater.ts `dropCard`: the names, the text, a line for what to do; ⏎ is `floater-drop-send` with
  text.ts `dropText` (the words, the text, each path on a line, as `withPaths`): `send` `agent: true` (never a shell) and `whenIdle` (after its turn or its ask: never keys into a menu).
  On the +: `quickWin` with it (pictures as their paths; ponytail: a folder there is a path, never a project). Tested
  in `test/island.test.ts`; `npm run test:ui`'s `bubble-drop` drops a synthetic DataTransfer.

R100: GitHub's Viewed marks (Diff.tsx `useGhViewed`) number each click per file (ghViewed.ts `viewedMarks`): a failed call puts back only the files no later click changed, so on, off, on with the first call failing ends Viewed; after a failure the PR's files are read from GitHub again.
