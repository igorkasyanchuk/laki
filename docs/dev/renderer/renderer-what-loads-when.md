### Renderer

`src/renderer/src`:

- **What loads when** (E8): `main.tsx` imports `App` (the app window) or `NewWindow.tsx` (a floated one) as the fonts
  load, so each loads only what it draws. Dialogs.tsx' `PRELOAD` and `lazyPage`: Settings (its sections with it), an
  extension's page, the UI kit, Help, a project's page, the AI page, the board, the Calendar and Scheduled load as they
  open (Customize toolbar, the drafts and the conflicts' sheets with nothing meanwhile), in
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
  The main window past the first load is held too (`lakiSize.window`, KB): scripts/size.ts `windowLoad` finds the
  chunk the entry imports dynamically as `App-*.js` (else the one whose source map holds App.tsx), walks its static
  imports, adds the stylesheets `__vite__mapDeps` preloads with it (indexes into `m.f`), and leaves out what the first
  load counted; over budget, it names the five largest chunks of that measure. 1,998 KB on 7 Dec 2026 (App 588, the
  chunk it shares with floated windows 1,259, Info 113).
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
- F268: the UI kit (widgetUi.ts, its styles, a laki-ui block's check: 200 KB) is a chunk of its own (kitAll.ts): `useKit` (kit.ts) loads it as the first
  extension the app draws, laki-ui block or `laki.ui` asks for it; till then that place is empty, at its own size, and a failed load says so with *Try again*.
  `test/kit-lazy.test.ts` walks App.tsx' static imports: none reaches widgetUi.ts. What the window needs before is in widgetDo.ts and widgetWords.ts.
