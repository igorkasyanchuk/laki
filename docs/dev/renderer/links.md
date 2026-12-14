### Links

`laki://` (electron-builder's `protocols`, `setAsDefaultProtocolClient` when packaged): main's `open-url` queues a
link until the renderer says `deep-link-ready` (preload's `onDeepLink`; a main-frame navigation resets it), then
sends `deep-link`. `links.ts` `parseLink` (tested in `test/links.test.ts`), App routes it once the view is in: a
workspace or tab, the new-workspace page filled in (`initial`: a prompt and a name, never a preset, L12; `linked`: the
page's *Filled in from a link* while the prompt is the link's), Scheduled tasks, the Board, Settings, Help, About, Get started (`onboard`: the Help menu's *Get Started Again…*), My Desk (`desk`), the UI kit (`uikit`, `/icons`: its icon gallery, `/can`: What it can do) and the starter picker (`starters`: App's dialog `'starters'`, UiKit.tsx' `StarterPicker`; a pick is `WidgetsApi.make`, its page with nothing behind). Links select and fill
in; they never create or run anything. `laki://ws/<id>/file?path=…&line=…` (and `laki open <file>[:line]`, the daemon's
`fileShow`, layouts.ts): the workspace selected, then `fileShow` checks the file's realpath sits in it (a CLI call
outside a tab: in any live workspace on this Mac; an agent's: its own) and says `ui` `file` to every window, whose
`openFile` shows it in the preview beside the tabs at that line (a second open moves the same view; the keyboard stays
where it was). `test/file-show.test.ts`, `test/links.test.ts`. `laki://specs/<project>/<spec|brainstorm>/<slug>` (U25, `specLink`): the
Specs page on it (appRoutes' `{ specs, kind, slug }`; Specs off: a toast).

@ in a spec (U25): SpecEditor's second `SuggestionMenuController` (`@`), its items from `mentions` (nodeState.ts
`specMentions`: live workspaces, their PRs, bots with Bots on; Specs.tsx adds its list's specs), grouped Workspaces,
PRs, Specs, Bots. A pick inserts a plain BlockNote link, text `@<name>`, href the laki:// link (a PR: its https URL):
README.md has `[@name](laki://ws/<id>)`, so an agent reads the exact id. ponytail: a link, not an inline content type.
BlockNote drops a scheme it doesn't know, so the editor's `links.isValidLink` (`linkOk`) keeps `laki:` (with
BlockNote's own list) and `links.onClick` opens every link through `openExternal` (laki:// through the app's router).
plans.css draws `a[href^='laki://']` in the editor as a chip. PlanView reads `api.mentions` through a ref (StillEditor
is drawn once). `test/node-state.test.ts` (the round trip), `test/links.test.ts`, test:ui's `spec-mention`.

With File › New Window's windows (Labs, main's `moreWin`), a link and a notification's tab (`show(tab)`: a card's
click, a bubble's, the menu bar's) are routed: each window's renderer says its selection (preload's `selected`, IPC
`win-sel`, App's tab and workspace as they change) and main notes when each was last in front (`seen`); guards.ts
`chooseWindow` picks the one showing that tab (else that workspace: `linkTarget` reads `laki://ws/<id>?tab=`), else the
one in front last, else the first, which `front` restores and raises (tested in `test/main-guards.test.ts`). Only the
first window's `deep-link-ready` holds links back; a New Window's is sent to at once. Laki forward with no tab (the
global key, the Dock) is the first window, as are the Dock's count, the menu bar, floated tabs, the side panel's window
and the agent browser.
