# Links, the preview and the renderer: how they work

Split by topic, word for word: read the file for the part you change, and keep it up to date with the change.

- [Links](renderer/links.md): `laki://` (electron-builder's `protocols`, `setAsDefaultProtocolClient` when packaged):
- [The app's pages: app://laki (S9)](renderer/the-app-s-pages-app-laki.md): The built pages (`index.html`, `ask.html`, `floater.html`, `annotate.html`) load from `app://laki/`, not `file://`:
- [Preview](renderer/preview.md): The side panel's Preview:
- [The memory budget for hidden Browsers pages](renderer/the-memory-budget-for-hidden-browsers.md): `settings.browserBudget` (MB;
- [Renderer (1 of 6)](renderer/renderer-what-loads-when.md): What loads when; Cost of a redraw; Structural sharing
- [Renderer (2 of 6)](renderer/renderer-app-tsx.md): `App.tsx`; Linux's head
- [Renderer (3 of 6)](renderer/renderer-phones.md): Phones; A prompt box's @; Names cut in the middle; Screen readers; Needs you's finished turns as rows; Sticky project heads …
- [Renderer (4 of 6)](renderer/renderer-the-talk-pill.md): The talk pill; Route by first words; A floated tab; The side panel in its own window; The global hotkey; `Find.tsx` …
- [The maps beside a diff](renderer/change-and-review-maps.md): the change map (Changes, a review of one file) and the review's map (V30, a segment a file)
- [Renderer (5 of 6)](renderer/renderer-artifacts-in-files.md): Artifacts in Files; `text.ts`; `PromptInput.tsx`; `Info.tsx`; `ui.tsx`; `Project.tsx` …
- [Renderer (6 of 6)](renderer/renderer-usage-tsx.md): `Usage.tsx`; `Help.tsx`; `src/shared/qr.ts`; `panels.tsx`; `links.ts`; `api.ts`
- [Visits: ⌘K's Recent and ⌃Tab](renderer/visits.md): `laki.visits`, App's `visited` and `flipWs`, `paletteGroups`' visits;
- [The quick bar (Q1)](renderer/the-quick-bar.md): Main's `quickWin` (its global hotkey `quick`:
- [Word marks in diffs](renderer/word-marks-in-diffs.md): Diff.tsx `DiffRows` marks what changed inside a line (`wordMarks`):
- [Display P3](renderer/display-p3.md): themes.ts `p3Sheet`, at the end of `applyTheme`:
- [Numbers that slide](renderer/numbers-that-slide.md): ui.tsx `Num { value, format? }`:
- [Folds](renderer/folds.md): styles.css: with motion (not Motion:
- [Capsules' depth](renderer/capsules-depth.md): styles.css `.capsule` (the class is `capsule`, not `glass`:
- [Concentric corners](renderer/concentric-corners.md): styles.css: a container sets `--r-out` (its radius token) and `--pad` (its padding);
- [My Desk](renderer/desk.md): `Desk.tsx`: extensions as tiles on a grid, its tabs, a held tile's drag and landing, Expand
- [Desktops (Labs)](renderer/desktops.md): `settings.desktops`, shared/desktops.ts, daemon/desktops.ts, desktops.tsx: projects grouped into desktops, the sidebar's head switching them;
- [Sidebar on the right](renderer/sidebar-on-the-right.md): `settings.sideRight` reverses `.app`'s and `.body`'s rows in CSS (nothing remounts), mirrors the handles and edges, keeps the traffic lights' room
- [Bulk Delete and Archive](renderer/bulk-delete-and-archive.md): the sidebar's picked rows asked about with a row each (`chooseRows`, `AskRowView`, wsRow.ts), `bulkRisk` over them, Archive instead, Undo, one ask for what the trash couldn't keep
- [The sidebar behind a rail page](renderer/the-sidebar-behind-a-rail-page.md): Sidebar.tsx' `<aside>` is `hidden` only when the sidebar is shut (`!sideOpen`:
- [A page's head turns to glass](renderer/a-page-s-head-turns-to-glass.md): A list's scroll edge (ui.tsx `ScrollEdge glass`:
- [Native menus](renderer/native-menus.md): Settings › Layout › Menus (`settings.menus`:
- [Start-up snapshot](renderer/start-up-snapshot.md): `snapshot.ts` `snapshotOf(view, ui)`:
- [Skeleton rows](renderer/skeleton-rows.md): A list or table that loads (Usage, Workflows' list and history and a run, Specs, a project's settings, To-dos, Ship's files, the side …
- [The talk pill: held turns, a no with its reason, other agents' asks](renderer/the-talk-pill-held-turns-and-other-asks.md): B11, B12, B14:
  `heldSpoken`, `heldAlerts`, `spokenNo`, `sayWhy.ts`, `convoTake`.
- [The menu bar's Inbox](renderer/the-menu-bar-s-inbox.md): Settings › General › Menu bar click (`settings.menuBarClick`:
- [Density, cursors, scrollbars, edges](renderer/density-cursors-scrollbars-edges.md): - **Density** (Settings › Theme & type, `settings.density`, themes.ts `applyTheme`:
- [Toasts and submenus](renderer/toasts-and-submenus.md): - **A menu grows out of its control** (ui.tsx `growFrom`, `Opened.from`):
- [The README's stills and the contact sheet](renderer/the-readme-s-stills-and-the-contact.md): `LAKI_DEMO_RICH=1 npm run test:ui` takes the README's six stills (main's `uiSmoke` readme steps) in a demo world whose fake agents talk like the real ones:
- [One Laki at a time, and Settings › Notifications](renderer/one-laki-at-a-time-and-settings.md): `src/main/single.ts` is index.ts' first import:
- [The title bar (main window)](renderer/the-title-bar.md): The main window's material follows it (`visualEffectState:
- [Sheets, the Reader's polish](renderer/sheets-the-reader-s-polish.md): The running answer grows softly (`.rd-growing`:
- [Motion and contrast (Dec 2026)](renderer/motion-and-contrast.md): - **Increase contrast** (macOS's, `prefers-contrast:
- [Glass, folds and the phone (Dec 2026, second batch)](renderer/glass-folds-and-the-phone.md): - **The pick slides in the tab bar and a project's rows** (slide.ts):
- [Profile rows (Settings › Agents & profiles)](renderer/profile-rows.md): Each profile is a `ProfileRow` (renderer/ProfileRow.tsx): its switch, its name
- [Artifacts by kind: chips, the filter, From Laki (U26)](renderer/artifacts-kinds.md): renderer/artChips.ts, pure: `artPick(files, links, chip, filter)` gives the
- [What agents put on your screen](renderer/agents-windows.md): popups in turn, a live page's answer, forms, web pictures
- [Broadcast mode, workspace drags, Lend to agent, Run in background](renderer/broadcast-drag-lend.md): what's covered while you share, a sidebar row onto a prompt box, a Browsers tab an agent drives, ⌃B.
- [Prompts, PDFs and follow-ups (Dec 2026)](renderer/prompts-pdfs-and-follow-ups.md): an attached secret, Blocked issues, Continue on a fresh branch, Send all, PDF notes, a name from a picture, the Reader's prompt list
- [Tokens, checks and polish (Dec 2026, second batch)](renderer/tokens-and-polish.md): every style sheet in the CSS tests, undefined variables caught, and the polish of that batch
