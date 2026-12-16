- **Artifacts in Files** (`SidePanel.tsx` `Files` `root`, App's `artsIn`): with a storage folder, Files has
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
  passes them when `hasCap(view, 'art.hosts')`; Settings › General › Storage lists the setting's hosts (settings.css); *Open in the browser*
  (App's `inBrowser`, the gallery's and the right click's too: an HTML one by `asFile`, main's `open-file`: a file inside the storage folder as `file://` in the browser, asked once per file, so the CSS, scripts and pictures beside it load; the daemon's `/artifact/` page only without the app's bridge), *Show in Finder*; Markdown through `fileRead`. The gallery's big view frames HTML the same way (`ArtifactsApi.page`), and
  its right click has *Open* (the viewer) and *Open in the browser*.
- **`text.ts`**: `actionsFor` (Run ▾'s actions as it opens: `settings.actions`, then the project's `config.actions`,
  which replace a global one of the same name and target; an agent's only with a live tab of it (`any`: any
  agent's), the focused one first; a shell's to the focused shell at its prompt (`ActionTab` `busy`: a command in
  front, vim, a server, an agent it runs), any other at its prompt, or none: each app's `runAction` opens one),
  `SHELL_SPIN`, `shownStatus`, `spins` and `spinsUntil` (a shell's or Run tab's command spins its first 5 s only, then
  shows idle; an agent, and one a shell `runs`, its whole turn; App draws again as one crosses it, and `tabGlyph`,
  Glyph's `rollup`, the rail's dots and the filter's *Working* go by it), `parseMails` (a tunnel's who-gets-in: `@team.com` and `team.com` become `*@team.com`) and
  `MAIL_OK` (what the daemons take: kept in step with their `MAIL`); prompt templates (`templated`, `fillTemplate`, from `shared/types.ts`: the daemon's `prPrompt` uses it too; `{{prompt}}`, `{{project}}`, `{{base}}`;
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
  what GitHub gets, counted); an image, `IMAGE`, is `ImageDiff` (`imageSides`: a rename's before by its `old` path;
  both there: `ImageCompare`; a lock file, `lockReadable`, has `LockCard` over its diff: `PanelApi.lock`, fileRead's
  `lock: { manifest }`, shared/lockDiff.ts in the daemon): `PanelApi.read` with `base` for before, as `<img>`, SVG too, a click for full size), Review (`PRSection` from `Info.tsx` with the open
  threads' count; `ThreadCard`s: file:line, a click previews it there, each comment's author, `ago` of its `at` and its
  body as `Folded` Markdown; resolved ones in a `<details>`; a ```` ```suggestion ```` block (`text.ts` `suggestionOf`: 3+
  backticks or tildes, the first one) as `Suggested`, a small diff of the file's lines now (`linesAt`, `PanelApi.read`
  per file with one) and the suggested ones, with Apply (`editOf`: an open thread, not outdated, `side` RIGHT, `hunk`
  given; what the review saw is `reviewedLines`, the hunk's new-side lines ending at `line`, `startLine..line` long) and
  *Apply all n in <file>* (each open thread's newest, those still as seen): App's `PanelApi.apply`, `fileRead`, then
  `applySuggestions` (bottom-up; refused as "changed since the review" unless each range is what was seen, overlaps
  refused; the replaced lines' endings, the file's last newline as it was), `fileWrite` with `was`, a toast whose Undo
  writes it back the same way; no commit, push or resolve. Tested in `test/suggest.test.ts`), Preview (above; the tabs' words that don't fit go, measured (SidePanel's `fit`: `data-fit` others, then all; how many fit depends on how many tabs there are, so no one width; measured again as Appearance's text size, font or density changes, its `look` prop, a frame later and once `document.fonts.ready`), and `slideAgain` puts the pick's underline back); `FilePreview` (a click in Files, or a thread's line; App keeps several, `openFiles`, a tab each over it, `.pv-tabs`,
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
  V35: a tile held follows the pointer by its own `translate` (a render only as its cell, types.ts `deskCell`, changes; `haptic('alignment')` then), its
  cell outlined (`.desk-slot`), and lands on `animateSpring` from where and how fast it was let go. V36: *Expand* is spring.ts `popoverExpand`, back
  `popoverCollapse` (the same element in the top layer, popBig.css; a bot's page card too), so its frame never loads again. V37: `.desk-tabs` slides
  in Frosted (slide.ts, desk.css).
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
  workspaces (not Terminals' or Browsers') in columns by `boardCol` (`rollup` from `Glyph.tsx`, then the PR's state), cards that open one (a right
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

Artifacts into a prompt: `artifactPick` (API 276, `artifact.pick`; refused to an agent, read-only, remote's answer)
lists the workspace's artifacts, then other live workspaces' (no host, no private one in Recording mode), then kept
ones of deleted workspaces (`keptList`), each group newest first, 400 at most. ArtPick.tsx' `ArtPicker` (search,
ticks, *Add n*) opens from PromptInput's ＋ › *Artifacts…* (its `artifacts` prop: New workspace, NewWindow, the
Reader's files button); the ticked ones go as chips when the box keeps files, else as paths. *Add to prompt* on an
artifact's right click (PanelApis' `artMenu`, not a host's) and on a deleted workspace's file in Settings › Resources.

A file too big to attach (PromptInput `keepFile`: over 25 MB, a picture over 20 MB) goes as its own path when the
agent is on this Mac (`local`: no host or codespace; the bridge's `pathOf`), a `far` chip with its size; else it's
refused as before.
