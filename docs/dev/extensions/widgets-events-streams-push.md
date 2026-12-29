Events, streams, push (Part 5; `test/widget-events.test.ts`): `types.ts` `WIDGET_EVENTS`; core calls `widgetEvent(name,
fields, ws?, tab?)`: `turn()` (`turn.start` as a turn begins, F136: turns.ts; `turn.done` with `last` and `seconds`, `turn.failed` on a failure or limit, `turn.long` from `longTurnTick`, `turn.waiting`
800 ms later with `askOf`'s options), `prEvents` after each `scanPR` (`prSeen` per workspace: the first scan only notes it,
null for "no pull requests found"; `failHead`/`passHead`: checks once per head; new logins in approved/changes;
MERGED/CLOSED as the state changes), `makeWs`'s end (`workspace.new`; an agent's, `from.agent`, when an agent made it:
`NewWs.agent`, `byCaller`'s `callerAgent` (its tab's preset; else what the RPC says, `agentIn`: MCP's `agent` or `Laki AI`,
adding one, never taking one off), a run an agent started (`r.by`), else `from` alone: `agent`; its setup and agent tabs'
`tab.new` too, as `addTab` `agent` is for main.ts' `tabNew` from an agent and a run's agent blocks, and `replaceTab`'s for
an agent's `run` (in `CALLER`) and `ship`, whose `ship.done` is the agent's too, as `workspace.archived` is for its
`wsArchive`; a run's ship, dev and archive pass `GateOpts.agent`; `fromAgent`), `wsArchive`, `wsRestore`, `dropWs`
(`workspace.removed`, every way one goes), `runSchedule` (`schedule.ran`), main.ts' first client (`app.open`), `ship`'s
tab's `onExit` after a `scanPRs` (`ship.done`: `ok`, `exit`, `pr`), workflow.ts `finish` (`flow.ended`), `checkLimit`
(`limit.hit`, once per limit: `limitSent`, a reset within a minute the same), `addTab` and `replaceTab` (`tab.new`; not
`restoreAll`'s), `scanPorts` (`port.open`: a port not in the last scan's, `rootTab` its tab; a tab `restoredAt` in its
first `RESTORED_QUIET` minute only notes), artifacts.ts `news` (`artifact.new`, F60: a counted path not in the workspace's
last scan, 20 a scan and the rest a log line; the first scan since the daemon started, or since it was restored, only notes), `suggest` (`suggest.new`, F73), bots.ts `botEvent` (W72: `bot.done` from `doneUp`, `bot.asks` from `botTurnEnd`, `bot.task.done`; `from: { agent: 'bot' }`). `widgetEmit` (`laki widget emit`, MCP's `laki_extension_emit`): `custom.<name>`
(`CUSTOM_EVENT`), `data` (`EVENT_MAX`), `from` (`widget`: the CLI's `LAKI_WIDGET`; `tab`; `agent`: `agentCaller`'s, or
`ai` Laki AI's; MCP's `laki_extension_emit` always an agent's, `LAKI_TAB` or not), `hops` (the handler's `LAKI_EVENT_HOPS`
+ 1, past `HOPS_MAX` 3 dropped and logged), `agent` (an emit `from.widget` while `handling` has that extension at an agent's
event, the daemon's own, else the handler's `LAKI_EVENT_AGENT`: an emit made handling an agent's event is the agent's; the
input adds an agent, never takes one off); a `Job` keeps `agent` and `of` (the event's workspace); `handle` asks before an
action handler of an agent's event (`approve`, `ask: 'first'`: Always is a grant, `grant`, as a tool's, in `of`, listed in the view's `tools` as *On an agent's event* to Revoke; no window,
no answer or Deny: not run, a warn line), a `refresh` unasked; an agent's run (`FlowRun.by`: `flowStart` `by: 'agent'` or
`agent`, an agent's event's) sends `flow.ended` `from.agent`; `handlerOf`:
`on[name]`, else `on['custom.*']`; never to `from.widget`. `sent` (`SENT_MAX` 50, `EventSent`: what each reached,
`refused`) is `widgetEvents` (`laki widget events`). `eventHooks.flows` (workflow.ts): workflows with `on` (`listening`,
read again every 10 s or as `flowFiles.at` moves) start (`flowStart` `event`: `eventVars`, `{{event.<path>}}`) in the
event's workspace's project (`runs in: here`: that workspace, `ws`), a project's own in its project only; refused: no workspace, problems, `byAgent`,
`untrusted`, past `HOPS_MAX` (its 5th argument, `hops`: widgetEvent's, checked here too; a run keeps it as `r.hops`, and
`finish`'s `flow.ended` is `hops + 1`, so A's end starting B and B's starting A stops there; #5: so is every other event a
run causes, with its `run` (core's `Cause`, workflow.ts' `cause`: `wsNew` `hops`, `addTab`, `replaceTab`, `ship`'s and
`wsArchive`'s `GateOpts`: its `workspace.new`, `tab.new`, `ship.done`, `workspace.archived`, `tidy`'s archive too; never an
RPC's: `byCaller` and `tabNew` drop them), so an `on: workspace.archived` run archiving its own worktree is its own), an
agent's event to one with run, webhook, extension or `OUTWARD` blocks, the event of its own run (`r.ws`, or the worktree's
`ws.flow`: `wsNew` `flow`, set in `makeWs` before its `workspace.new` and its setup tab's `tab.new`; never an RPC's, `byCaller`),
an `only when:` test that doesn't hold (`whenFails`: `Workflow.when`, each a Case branch on `eventVars`, through `held`, so a
`matches` stops at 200 ms; a repo's file's as it is at each event), and a live (or queued) run of it whose `evWs` (`Start.evWs`:
the event's workspace; a worktree run's `ws` is its own) is the event's. Its
payload: `event`, `at`, `ws` (`wsInfo`'s id, name, project, branch, pr), `tab` (id, name, agent) and the fields, past
`EVENT_MAX` (64 KB, the fields alone, so `widgetEmit`'s data as `{ data }` up to it arrives whole) the fields dropped (`cut`). Each extension that's on and has it in `on` (`m.on`; a scoped one only
its workspace's, live) gets a `Job` in `queues` (`QUEUE_MAX` 20, the oldest dropped and logged), `drain` runs one at a
time: `handle` writes `LAKI_EVENT_FILE` (tmpdir, 0600, removed after) and runs `widgetRun` (refresh) or `widgetAction`
with `Ev` (`LAKI_EVENT`, the file, the JSON on stdin: `exec`'s `stdin`, ended at once otherwise) and reason
`event:<name>`; an action's toast or modal is broadcast as `widget-say` (`widget`, `ws`; App's `widgetSay` ref). An
action's JSON with `data` (`merge`: shallow over an object) is kept through `keep`, no fetch after. Streams (`streaming`:
`stream: true`, not scoped, with a fetch): `streamSync` (each `widgetTick`, `widgetSet`, `scanWidgets` (which stops one whose
folder, fetch, script, stream or scope changed, or that went: `runOf`)) starts each that's on, not mocked, not `stopped`, while a window was shown within `STREAM_IDLE` (10 min,
`shownAt`) and in `widgetHours`; `startStream` spawns it (`own`, stop key `stream:<id>`: `resourceStop` →
`widgetStreamStop`, `stopped` until Run now, a switch or a reload), each stdout line that parses is `data` (`streamView`:
the view within 250 ms, the store every 5 s and as it ends; `dataOf` reads the in-memory line), others the log; an exit is
a run (reason stream) and `wait` 1, 2, 4… 60 s (1 again after a minute up). `RUN_JS` streams an async generator's yields
as lines. `widgetRun` on a stream starts it again; `due` skips them; `checkOne` doesn't run them; `manifestCheck` checks
`on`'s events (`near`) and handlers (an action or refresh with a fetch) and `stream` (global, with a fetch, `every`
ignored). `widgetPush` (`laki widget push <id> [json|-] [--ws] [--merge]`): `keep`, a `push` run, refused when off. The
`stream` starter. The inspector's Runs shows `WidgetRuns.stream` (`WidgetStream`).

Fixes (`test/widget-fixes.test.ts`): `widgetRun` refuses an `ai` source for any reason but `manual` within
`everyOf` of its last run (a new AI `source` from `widgetSet` is `manual`); `widgetEvent` sends `workspace.archived`
and `workspace.removed` to a scoped one while the workspace is still in `state` (`going`: a `Job`'s `gone`, its `wsInfo`
then; `handle` passes it as `Ev.gone`, `widgetAction` runs on `wsEnv(w, undefined, gone)`, no `LAKI_WIDGET_FILE`, keeps
nothing; a refresh for one is logged, not run) and queues no `refresh` while one for that extension and workspace waits;
`due` backs off `every × 2^min(fails, 3)` (`fails` in the store or instance, cleared by a good fetch);
P2 (`test/widget-when.test.ts`): widget.json's `when` (`types.ts` `WidgetWhen`, `WHEN_AGENT`; `widgetSchema.ts` `whenOf` reads it leniently, `manifestCheck` says what's wrong) and the store's (`widgetSet` `when`: `{}` always (kept as null), null widget.json's again) give the view's `when`; App's `ownWidgets` keeps one only while `whenOk` holds for the selected workspace (`whenHere`: its project's name, its agent tabs' statuses; none selected: hidden). Settings' card: `ShowWhen` (project, branch glob, PR, agent; `WidgetsApi.projects`). ponytail: a hidden one still fetches on its schedule.
R2 (`test/widget-needs.test.ts`): widget.json's `needs` (`widgetSchema.ts` `needsOf`: `bins` by `NEED_BIN`, `laki` by `NEED_LAKI`; `manifestCheck` checks both; a one-file's `<laki.needs>jq gh laki 0.54</laki.needs>` or its JSON): `needsRead` at each scan and as `widgetSet` turns one on (`bins` cleared first) sets the entry's `missingBins` (`binOn`: each folder of `plainEnv().PATH`, executable, cached per scan; ponytail: no shell functions) and `tooNew` (`newer(needs.laki, VERSION)`), the view's `needs`, `missingBins`, `tooNew`. `onOf` is false while `tooNew` (nothing runs: fetches, actions, events, gates, tools, streams), `widgetSet` `on` refuses it; Settings' `failing`/`failWhy` say it. Widgets.tsx' `Cell`: *Needs jq* / *Needs a newer Laki* (its page). Extension.tsx' `Needs` in `TrySheet`, App's `repoSheet` *It needs: ✓ jq, ✗ gh*. `checkOne`: `binsIn` (each `|`, `&&`, `||`, `;`, line, `$(` and backtick segment's first word past `VAR=x`, sudo, exec…; not `BUILTIN`, `BASE` or a path) of its fetch and actions' commands, a warn for each not in `bins`, one for each of `bins` not on this Mac, ok when both hold.
F125 (`test/widget-needs.test.ts`): with `hideSecrets` on, `envOf` starts from widgetEnv.ts' `widgetEnv` (`envSplit(plainEnv(), needs.env)`), off from `plainEnv()`; the names are in `widgetWhat`'s text, the view's `needsEnv` and the files' hash; a failed run that names a held one (its command, script or stderr: `heldNamed`) has `Failed.held`: `failOf`'s auth hint, a last line of its stderr; `checkOne` warns; a value let through is masked as its secrets are (`letThrough`).
R1 (`test/widget-fail.test.ts`): `failOf` names a failure's `kind` (`types.ts` `FAIL_KINDS`: missing-bin by exit 127 or *command not found*, `BIN` its name; rate-limit, offline (`OFFLINE`: ENOTFOUND, EAI_AGAIN, *Could not resolve host*, no route, gh's *error connecting*; node's fetch's `cause.code` added to the message), auth (`AUTH`: gh/glab *auth login*, HTTP 401/403), timeout (`Failed.timedOut`: exec's kill, a fetch's `TimeoutError`), bad-json (`Failed.json`: the first 200 characters, V8's position), exit), a `hint` and, for missing-bin and auth, a `cmd` (`brew install <bin>`, `gh auth login`); `WidgetFail` on the `Run` (`kind`, `hint`), the store's or instance's `fail` (cleared by a good fetch: `keep`), the view's `fail` (with `error`; `inst[ws].fail`), an action's result (`fail`, the toast's words). Offline: `fails` not bumped (no backoff), `fail.since` the data's age (the last good `at`), its log lines `warn` (no `errAt`); Settings' `failing` skips it; Widgets.tsx `failed`/`offline`: no red dot, a `widget-mock` chip *offline · N min old*, `status`. `uiHtml` `fail` (`widgetRender`: `fixLabel`) puts the hint in the error block, the raw error its `title`, and `data-laki` `refresh` (`RETRY_KINDS`) or `fix` (`act` → `WidgetApi.fix`: App's `termType` with `cmd`, else the inspector's Data tab); `FixButton` in the full view's head and a panel. `keep` sets
`told` only while it's on and a client is connected; `uiCheck`/`checkOne` warn at `RESERVED` top-level data names
(`reservedIn`, with or without a `ui`); a config `Spec`'s `required` (`optionsOf`, the view's `missing`: App's `set`
opens the page at that field, `ExtensionPage` `edit`, the field's `data-key`; `Cell` says *Set <label>*); MCP's
`extNames` (a name the same as another's, or cut at 64, gets `_<6 hex>`; list and call build the same map). The
renderer: tool asks wait in a `Line` (text.ts; `toolShow`, a notification's click is `front`), Remix is always there
(`laki widget remix`), `AiPage` `chat` (the Extension page's `widget:<id>`), the Desk shows the selected workspace's
instances (`covered` leaves it out; `DeskPage` `wsName`).

Where you work (Part C; `test/widget-places.test.ts`): `WIDGET_PLACES` adds `panel` (SidePanel's `ext` tabs, `PanelTab`
`ext:<id>`, Widgets.tsx' `WidgetPanel`) and `row` (`RowMarks` on Sidebar.tsx' `wsRow` and `peekCard`, `rowMarks`' filter, an instance's `badge` else `label`, its data's `tone` (`faceOf`: a kit `TONES` word, the face's `tone`) as `t-<tone>`; a click: `click`, else `WidgetApi.full(id, ws)`, the workspace selected and its full view; scope
workspace only: `manifestCheck` and `widgetSet` refuse a global one; `shownIn` fetches every `instOk` workspace's while
a window is shown, `AT_ONCE` at a time). An object action's `MENU` fields (widgetSchema.ts: `ACTION_SHOWS` palette,
workspace, tab, file, prompt; `match` globs, `globMatch`; `key`, `normKey`/`pressOf`, Alt or Ctrl in it, a plain ⌘ one
warned and never taken, a ⌃ one without Alt or ⌘ warned (a terminal's); `menuCheck`) become the view's `menus` (`actionMenu`, `WidgetMenu`). `widgetAction` `ctx`
(`WidgetCtx`, `ctxOf`: a live `instOk` workspace, a scoped one's own; a tab of it; a file `inside` it, or with `storage` inside its storage folder: App's `artMenu`'s `extItems`) adds `$LAKI_CTX`,
`$LAKI_FILE`, `$LAKI_TAB`, the workspace's env for a global one (`infoEnv`, no `LAKI_WIDGET_FILE`) and an AI action's
`{{file.path}}`/`{{tab.name}}`; none from an agent or an event. `insert` (the JSON's, else all of stdout with `insert:
true`, `INSERT_MAX`) comes back for the prompt; `open` (shared/widget.ts `openOk`, a button's rule) and `files` (#26:
`filesOut`, `FILES_OUT` 10, each `within` the workspace, its storage or `pathOf(w)` by realpath, relative from its folder;
an image through `imageSave`; `ActionFile`) with it, neither for an event; what's refused goes to its log. The renderer: App's `extMenus`/`extItems`/`extRun` (confirm (`ask`),
ask (ui.tsx `askText`, AskHost's `field`), `widgetAction`, then insert: the box's `into` (PromptInput `inserts`,
`Inserts`: App's `extInserts(ctx, project)` over Widgets.tsx' `insertMenus` (on, a per-workspace one's with a workspace,
a repo's for its project) for the new-workspace page (the project picked: NewWorkspace's `inserts(project)`), Laki AI's
page and floating chat (`hereCtx`), Send later's box (`SendLaterDialog` `inserts(tab)`: the agent picked, its workspace
and tab; Laki AI: `hereCtx`; the app's one box that sends to an agent: the old send bar went in 60ad53a); NewWindow.tsx'
`windowInserts` for the new-workspace and AI windows (no workspace: global ones and the picked project's, its own
confirm, ask and `widgetAction`); PromptInput's `Inserted`, files as its images and chips (a box without `saveFile`,
Laki AI's: their paths typed), an image's thumbnail by `aiImage`; right after a word, a space first), else
`intoAgent` (files as paths, `withPaths`; the Preview's `toPrompt` too), else the clipboard; `open`: `widgetApi.open`
after it, a widget button's too; `view`: its full view, a file's as a preview tab, `Opened.ext`, `fileKey`'s `ext:<id>:`), in
the palette, `wsMenu`, `tabMenu`, `fileMenu`, `artMenu` and the capture keys (before `act`, Alt or Ctrl only).

Sources (`test/widget-source.test.ts`): `types.ts` `WIDGET_SOURCES`, `WidgetSource`; widget.json's `source` the
default, the store's (`widgetSet` `source`, `sourceOk`: a static text 64 KB, a path, an http(s) URL; `fetch` only with
`ownFetch`) wins, `sourceOf`. `fetches` is a fetch of its own or any other source; `due` skips static; `streaming` only
its own fetch. `widgetRun` reads a source through `sourceText` (static: its text; file: `fill`ed over `{ config,
workspace }`, `~` home, relative to its folder, `MAX_OUT`; URL: `SOURCE_WAIT` 30 s, its status said without
the query; by its host as written (netAddr.ts `localUrl`, the URL's parsed hostname: a userinfo's `localhost@` is no host): `localhost`, `127.0.0.1` or `[::1]` (the user's own service) by `fetch` with
`redirect: 'error'`, anything else https only through netAddr.ts `getFollow`: `getPublic` at the address `publicAddr`
checked, each redirect, at most 5, https and checked again, so a public host can't send it to this Mac, the LAN or
169.254.169.254 (and one to another origin drops `Authorization`, `Cookie` and `Proxy-Authorization`, should one be sent); widgetWhat says a local one (`localUrl` too) is "a service on this Mac"; a refused answer is closed at once; `test/widget-source.test.ts`, `net-addr`) and `parsed` (JSON when it starts with `{` or `[`, else `{ text }`; a static text that doesn't parse is an
error). A static pick is kept at once (`keep`), on or off. `needsSample` (widgetSchema.ts: a fetch, a script, a file
or a URL) is `manifestCheck`'s and `widgetWrite`'s rule. `SourceField`, the page's Data tab: a segment
per kind (its fetch only with `ownFetch`), the text, path or URL saved on blur.
An AI source (`ai`: `prompt` 16 KB, `tools` claude's names, never one starting with `-`, `profile`): `sourceText` fills
the prompt like a path, `agentOf` (its `profile`, refused when gone; else `settings.widgetAgent`, Settings › Extensions'
*Agent profile*, `extAgent`; else the first claude preset; else plain claude), then `ai.ts` `aiOnce` `preset`: that
preset's model, effort, env and account with the user's own config (claude `-p --output-format json --allowedTools
<tools>` (and the store's `allow`: `allowedOf`), no `--tools ''`, and `--mcp-config` with `laki_ask` beside the user's
servers (`mcpWith`: `laki mcp` with `LAKI_PERM_EXT`, which lists only `laki_permission`) as `--permission-prompt-tool`:
`aiPermission` with `ext` is `widgetPermission`, a `toolAsk` with `perm` (App's dialog and notification: Allow once,
*Always for <name>*, Deny; `answered`, `LAKI_TOOL_WAIT`; #6: refused with no `agents` run of it going, no ask), Always
into the store's `allow` with `allowFor` (`aiKey`: the AI source's and AI actions' prompts and tools; `allowOf` drops
`allow` once it differs: a `source` set, a scan of an edited widget.json) (the view's `allowed`,
`WidgetCard`'s *Its agent may use*, Revoke: `widgetSet` `allow`, never an agent's); no window, no answer or a deny: it
goes on without it; codex `exec` without `--ignore-user-config`, read-only), 10 minutes, its own `own` row, a line
in `ai-calls.jsonl` (`extension <id>: …`); `aiSystem` tells it to change nothing and answer in `sample`'s shape; the last
```json block is the data (none: `{ text }`). `everyOf`: `AI_SOURCE_EVERY` (60) unless set, 15 at least; `widgetCheck`
doesn't run one. Its page's Try/Turn on sheet shows its prompt and tools instead of the fetch. Its runs and an AI
action's go through `agentRun` (`agents`: an `AbortController` per run by extension, `aiOnce`'s `signal`, `execFile`'s, and
`stop` `agent:<id>`, its Resources row's Stop: main.ts `resourceStop` → `stopAgents`, which also drops its `again`); the
view's `agent` (the inspector's *Stop*, `WidgetsApi.stop`); `widgetSet` `on: false` and a new `source` stop them,
`widgetRm` stops them and waits (5 s) before its files go, `scanWidgets` when it went, `widgetsStop` at shutdown. A
stopped fetch fails as `claude: stopped`, its last data kept.
The user's switches (`WidgetHide`, the store's `hide`, `widgetSet` merges each; Settings' *Show a refresh button* and *Show when it was
fetched*): `widgetRender` gives `uiHtml` `hide` (`refresh`: no `refresh: true` button; `at`: `at` out of the scope and
`namesAt`, a plain top-scope element whose words name it, dropped; Retry stays) and a template its ctx without `at`; the
renderer's `status` says no *fetched … ago* (`all`: the extension's page still does), the full view no Fetch now. A JS
page draws its own (ponytail). An AI action (`widgetSchema.ts` `aiActOf`: `{ ai, tools, profile }`, no `run`): `widgetAction`'s `aiAnswer` fills the
prompt over `{ arg, config, data, …data, workspace }`, `aiOnce` as a source's, `lastJson` for its JSON (`toast`, `modal`,
`data` as a command's), else its words as a `modal`; no `soon` after it; never an event's handler (`ev`: refused, and
`manifestCheck` says so: each run costs). `TOOLS_BAD`: claude's tools go as one argument, refused only when it starts with
`-` (an option of claude's). `notify` (widget.json): `keep` renders it
(`faceOf`'s `one`) over the data it keeps with a new `at`, not a mock (nor one let go of: Live); a text not `told` before (the store's or instance's) is
broadcast as `widget-say` `notify` (App: a notification, its click the full view or the page, and a toast), `told` kept
(empty clears it). Tested in `test/widget-source.test.ts`.
Settings › Extensions: the UI kit first (`.kit-hero`), New ▾ *With Laki AI…* or *From a starter…* (UiKit.tsx'
`StarterPicker`: each starter's `files` drawn by `KitBody` on its sample, a button (rail, foot, or no look of its own) as one, one file's head, a JS
page's note). Desk's resize (`resize`): the size from the pointer over the tile now (`dx`, `dy`: where on its corner),
the grid's `minHeight` held meanwhile (a shrinking bottom tile would scroll the page up under the pointer), its scroller's
`scroll` counted, its edges scroll it (`edge`, rAF). The Picker: `data-widget`/`data-view`/`data-sample` on an
extension's body, frame and buttons (Widgets.tsx), a shadow root's own `elementsFromPoint`, `extOf` (its id, view, the
kit's element by its root's class, `kitOf` from `UI_SAMPLES`, places, size, source, folder) in the dialog and
`pickedText`.

Laki commands (`widgetUi.ts` `DO`, a button's `do`, `doOf`: `data-do`, its JSON filled; `uiBehave` sends `{ laki:
'do', cmd, label }`, a JS page's `laki.do`): Widgets.tsx' `act` hands it to `WidgetApi.do`, App's `widgetDo`: `browse`
(`quickNew('browsers', url)`, no question), `terminal` (`ask` danger, `quickNew` shells, then `send` to `<ws>/1` 1.5 s
later), `ai` (`aiAsk`, the AI page or the floating chat), `send` (`send` `agent` `whenIdle` to `w.here` or the selected
workspace), `new` (`wsNew` in `project` by id or name, else the workspace's project; `preset: agent`; `model`, `effort`, `perm`
(`DO_PERMS`), `fast`, named in its ask (#30); refused when `neverAsks` by its `perm` or its profile's; a `git: false`
one's `another`), each but browse after `ask` with the words in quotes. `uiCheck` (`NEEDS`) warns at one without its
field, errors at an unknown `do` and at a `do: new` whose `perm` `neverAsks` (its `agent`, else claude).

Colors and charts: `colorCss` (a tone's var, the palette's `var(--tc-<name>, <fallback>)` (`TC`), a hex), `hue` over
a template, `at`'s `color` (a style `color`); Widgets.tsx' `VARS` pass `--tc-*` to a JS page. `chart`: `CHARTS`, pie and
donut as `pathLength` circles, hbars as HTML rows (`data-rows`, *+N more*), stacked, scatter as HTML dots, `PALETTE`,
`legendOf`. The other new elements: header, footer, toolbar (`button` `bare`), spacer, callout (`CALLOUT` icons),
icon (`SIZE`), gauge, heatmap (`level`), status (`STATE` words), checklist, avatars, card; then quote, diff (each line's
kind: file, hunk, added, removed; the counts), countdown (`howLong`, warn within `soon` hours; its words as of the
render), steps (`STEP` words to done, now, fail, skip, todo; vertical in a narrow cell), meter (parts of `max` or their
sum, `legendOf`), board (columns by `column`, `columns` first even empty; `cap` per column), tree (`nested`, `open`
levels, a node's own fields only), log (the newest `cap` lines, `levelTone` by its word or the line's, `clock`), json
(`jsonHtml`: folding, 3000 nodes, one line in a bar) and toggle (`role="switch"`, `data-run` with `data-arg` on/off;
`uiCheck` checks its run). Then kbd (`keysOf`: by spaces, else `+`), secret (dots in a `<details>`, a long one's last 4,
copied whole), rating (stars as `--f` fills), calendar (a month, Monday first, `dayOf` in this Mac's zone; a preview the
weeks that fit from today's; a bar's line the next one; `list` in full), people (`face`: a login's picture, else
`initialsOf`; `PRESENCE` dots), inbox (`unread`), chat (the newest last, `mine` on the right), prs (`PR_STATE`, `CHECKS`,
a review's tag), commits (the hash's `data-copy`), segmented (each option `data-run` with its value, the picked one none)
and stepper (− and + `data-run` with the new number, `round6`, past `min`/`max` disabled); `rowsOf` is their rows' cap,
+N more and empty. Then accordion (`<details>` sharing a `name` per tree: one open at a time, none with `multiple`; a panel's `children`
over its row, uiCheck's walk too), breadcrumbs, gallery (scroll-snap, `imageOk` pictures) and loading (`k-spin`,
`k-blink`, `k-slide`; slower under reduced motion); a table cell's `subtitle`, `image`/`avatar`/`icon`, `progress`
(`pctOf`, `minibar`, a list accessory's too), `badge`, `spark`, `copy` and `actions` (`.k-tc`; none: the words alone). `UI_EXAMPLES`: the UI kit
page's Examples (`UiKit.tsx` `KitCard`), the guide's examples (`widgetGuide.ts` `examples`); `UI_SAMPLES` stays one
per element. After DaisyUI's: hero (`--hero`, a glow), mockup (browser, window, terminal (dark in any theme), phone;
`$ ` lines as commands), filter (`data-filt`, chips `data-chip`: `uiBehave`'s `sift` over its `[data-rows]`, the rows
drawn only), rotate (`k-rot`: `steps()` over the words, no slide), compare (DaisyUI's diff: a CSS `resize` grip scaled
up and see-through over the divider, no script; `.k-cmp` a container), skeleton (`k-shim`), radial, indicator, avatar
(shapes by `border-radius` or `clip-path`, a ring as its padding), range and select (`data-change`: `uiBehave`'s `change`
runs them, never a click, disabled while it runs, back to the data's value when declined or failed: App's `action` gives
false; a range's `[data-rv]` follows it), input (`data-inbox`, its button's `data-input`: the
typed words as the arg, Enter clicks it, cleared once it ran unless `data-keep`; a JS page's busy cleared by `done`
too), swap, pagination (`pn`, not `num`: `WIDGET_CSS`'s), menu (`menuRow`, shared with dropdown; its headings `data-sect`,
which `sift` hides with no row under them shown) and dropdown (a `<details>`; `uiBehave` closes one at a click outside
it or in its menu, or as the focus leaves it (`focusout`: the rest of the app too), scrolls a full view's menu into sight; a
preview's covers the cell, a bar's opens the full view). After shadcn/ui's and developers' tools: popover (the native
Popover API, `popovertarget`, anchored by CSS anchor positioning: the top layer, so no cell or full view clips it; `hover`:
`uiBehave`'s `hover` shows it on `mouseover` and hides it 250 ms after `mouseout` (`kHide`: the pointer crosses the gap
to it), `data-hov` until a click on its button pins it; Esc in `uiBehave`'s `key` closes an open popover or dropdown and
takes the key, so a full view's `Modal` (`escapes`) and a JS page's close stay), command (a palette: a
`data-filter` box over `menuRow`s, `data-none` shown when `sift` leaves no row, a row's `keys` as `kbd` (`said` skips
them); `uiBehave`'s `key`: ↑ ↓ between box and rows, Enter in the box clicks the first shown), combobox (an input's
`<datalist>`; a path's options are the data's words, never templates), datepicker (`dateIn`: the value in its input's
shape; `data-change`), split (`button` and a dropdown of its `items`), radio (cards, `data-run` with each value but the
picked one's), textarea (`data-inbox`; ⌘/Ctrl Enter clicks its button; a `do` (new, send, ai) takes the typed words as
`cmd.prompt`: `uiBehave`'s `do` branch with `data-input`, emptied once App's `widgetDo` returns true), snippet (tabs as
radios, no script), env (`SECRETS` names behind a `k-sc`), uptime, deploys (`DEPLOY`), issues (`ISSUE`, `ISSUE_ICON`,
`priorityIcon`), endpoints (`METHOD`), changelog (`changeOf`: conventional commits), clock (`zoned`; `uiBehave`'s `tick`
every 15 s with `CLOCK`'s options, its interval cleared by the cleanup), funnel, swatches (`colorCss` only), matrix
(`STEP`'s words, `MX`), marquee (two copies, the second `inert`; paused on hover and under reduced motion) and bento.
`menuRow` gives each row `data-label` (its words for a confirm and `run`'s label). The app's CSP takes no `https:` pictures but GitHub's avatars (L7): the kit's images in the window go through
the daemon's `GET /img?k=<imgKey>&u=<https URL>` (main.ts `imgPage`: the view's `imgKey`, `urlKey('img')`; `IMG` types only,
10 MB, 15 s, redirects one at a time, each `webOk`: https, no localhost, LAN or IP-literal host, then netAddr.ts' `getPublic`: the name looked up, refused (400) when any of its addresses is this Mac's, a private network's, link-local, CGNAT, unique local or unspecified (`addrPrivate`, IPv4 in IPv6 too), and connected to the address checked, the name kept for TLS and Host, so a second lookup can't differ (DNS rebinding); the rig's `LAKI_TEST_DNS` (`{ name: address }`, `inRig` only) stands in for DNS; its own sandbox CSP), Widgets.tsx `clean` rewriting each https `src` by App's `imagesVia` (none set: dropped;
`srcset` dropped; a web address stays only on an `a` or `area`); Markdown's pictures are links. The guide tool's `max`: 60,000. Starters `note` (a static source) and `launcher` (`do` buttons).

Tools for agents (widgetTools.ts; `widgetSchema.ts` `toolOf`, `toolSchema`, `toolArgs`, `actionCmd`): an
action may be `{ run, tool: { description, input, required, ask } }` (`TOOL_TYPES`, `TOOL_ASKS`; `ask` unset: first).
`widgetTools` lists the ones that are on (`tool` `<id>.<action>`, the input as a JSON Schema, `agents`: its folder's
`AGENTS.md`, 4 KB). `widgetToolCall` (`id`, `action`, `input`, `from` `{ ws, tab, agent }`): `toolArgs` checks the input
first, a scope workspace one takes the caller's; `first` without a grant (`state.widgetGrants[ws]`, `<id>.<action>`; '':
no workspace) or `always` broadcasts `toolAsk` (`req`, the command, input, ws, tab, agent; no client: F72, the phone alone when `phoneToolCan`, else refused) and
waits `LAKI_TOOL_WAIT` (2 min) for `widgetToolAnswer` (`once`, `always`, `deny`; the first counts), then `toolDone`;
`always` keeps the grant (`grantKey`: `<id>.<action>#<hash>`, sha256 of its command and `filesHash`, so an edit, one made while
Laki was closed too, asks again; the view's from a size-and-time cache, a call's read fresh; grants without `#` dropped at `load`).
Logs (widgetLogs.ts, `test/widget-logs.test.ts`): `logOn` (`settings.widgetLogs`, the store's `log` through
`widgetSet` (refused from an agent), or `dev`); `xlog` (`WidgetLogLine`: `n`, `at`, `level` (`LOG_LEVELS`; an info line
of a run's own text takes its `debug:`… prefix: `leveled`), `src`, `text` (2 KB, `masker`: secrets' and `SECRET`-named
settings' values of 4 characters or more as ••••), `ws`) into `pending`, `flushLogs` every 500 ms and at
`widgetsStop`: `<data>/widget-data/<id>.log`, 0600, past `LOG_MAX` (1 MB; `LAKI_WIDGET_LOG_MAX`: tests') renamed to
`.log.1`. Written: `wLog` (Laki's, `src: laki`; a function only when logged), `ran`'s line (with `gh N×`: `exec`'s
`ghShim`, `<data>/gh-shim/gh` first on the run's PATH, a byte per call into its own `$LAKI_GH_COUNT` file, then
`$LAKI_GH`, the gh that PATH has; none without one; `WidgetRun.gh`, the inspector's Runs, `laki widget dev`), a
warning after a run that hit GitHub's rate limit with core's `ghSaid` (Laki's own gh calls this hour, by kind), and the
run's stderr (`LOG_RUN`, 64 KB, its end), a stream's other stdout lines and stderr as they come, `aiLog` (`aiOnce`'s `onCall`:
seconds, cost, the answer's size), `widgetLog` (`laki widget log`, `cli`; a JS page's `laki.log`, `page`; `LOG_RATE`
50 a second; off: `{ kept: false }`). `widgetLogs` (`since`: the cursor, `n`; `level` at least, `src`, `ws`, `limit`;
`next`) for Extension.tsx' `Logs` tab (every 2 s, the filters its own, `cfg.log`), `laki widget logs [-n] [-f]`, MCP's
`laki_extension_logs`, `aboutWidget`'s last 30 warnings. `widgetLogClear`; `widgetLogFile` for `openIn` `log`. `keptOf`
takes both files to the trash. `errAt` is the view's `logErr` (Settings' red `log` tag).
`filesHash` (widgetTrust.ts): the extension's own files (`dirHash`: a repo's `repoFiles`, else `filesUnder`, every file under
its folder, subfolders too, a folder linked inside it walked, none hidden, no node_modules, its `state` globs left out
but widget.json and its script) and what it runs from outside them (the store's
source, its whole manifest as read, `net`): a Yes holds only for it. `widgetWhat` gives it (`laki widget what`), after
reading widget.json again (one the scan hasn't read yet: `scanWidgets` first, so its text is what the hash covers),
`widgetFiles` too (read first, so a change while they're read can't match), `widgetSet` `on` with `seen` refuses another
(its page's TrySheet, `laki widget on --seen`), `toolAsk` carries it and `approve` compares it after the answer (*its
files changed while you were asked*: not run, no Always).
`approve` (the ask) is shared with `widgetAction`'s `from`: core's `agentCaller` (`from.tab` an agent tab, or a shell tab in
`shellAgents`; `laki new`'s `byCaller` too) makes a tool's action a `widgetToolCall` (its arg as JSON input) and any other
ask each time (`ask: 'always'`: no Always); `widgetSet` `on: true` from one is refused, `widgetDev` from one links but leaves
them off (and guarded: `agentDev`), `widgetNew` and `widgetRestore` from one make them off, `widgetCheck` from one runs no off one. ponytail: the same user can read daemon.json's token. It runs as `widgetAction` would (`$WIDGET_INPUT_<NAME>`, the input as JSON on stdin, a run
`tool:<action>` with who and how), its stdout back (toolOut.ts `TOOL_OUT`, 16 KB; F128: a longer one whole and masked in the caller's `scratch/tool-out`, the last line says where, 20 an extension). Grants go with the extension off, its commands
changed (`cmdsOf` at scan) or a workspace gone; `widgetGrantRm` is Settings' Revoke. App's `toolAsk`: `choose` (Allow
once, *Always in <ws>* for first, Deny; Esc, outside or its time running out: deny; a newer ask covers it and it comes back, a page or dialog opened over it (`AWAY`, App's effect on `dialog`) puts it back in line until that closes) and a notification with the same actions
(main's `tool` action calls `widgetToolAnswer`); `toolDone` closes the dialog (`unchoose`). The CLI's `laki widget
tools|tool`; MCP's `laki_extension_tools`, `laki_extension_call` and an `ext_<id>_<action>` tool per one (listed only
with a daemon up: `alive`); Laki AI has them as MCP's; `LAKI_NOTE` names them while one is on (`TOOLS_NOTE`).
`manifestCheck` checks each tool and warns at `never` with an outward command; `checkOne` at a missing or long
`AGENTS.md`. The `tool` starter. Tested in `test/widget-tools.test.ts`.

Gates (widgetEvents.ts' gates section, `test/widget-gates.test.ts`): an object action's `gate` (`GATES`: ship, merge,
archive; `widgetSchema.ts` `gateOf`, a command action's only: `manifestCheck` refuses it on an AI action or an unknown
step). Core's `gated(step, ws, GateOpts)`, before `ship` (async now: main.ts, workflow.ts, the CLI, App), `prAct`'s
merge, `autoPR`'s Merge when green and `wsArchive` (after `ifClean`'s dirty check; `archiveMerged`'s and a workflow's
too; not `wsRm`, not `archivedTidy`): `force` skips them, refused from `agentCaller` (the CLI's `--force` in an agent's
tab too); `by` you, agent (`agentCaller`), auto, workflow. `widgetGates`: every on extension's gates for the step (a
scoped one where `instOk`), `GATE_MAX` 8 together, `gateWait` 30 s (`LAKI_GATE_MS`: tests'), `exec` with stdin and
`LAKI_EVENT_FILE` `{ gate, ws: wsInfo, pr, stat, by }`, `LAKI_GATE`, `wsEnv`; a run `gate:<step>` in its Runs and log.
`{"ok": false, "why", "fix"}` is a `GateHeld` whatever its exit code (`said`, for both a run that ended well and one that
failed: a no that exits 1 is a no); an error, a timeout or no `ok` holds it, `its gate failed: <problem>`, unless `by`
is you: then it goes ahead (`wLog` error, a `widget-say` toast). A guarded one whose files changed fails so too: in its
run (`trusted` throws, `Failed.changed`), or off already by the watcher's `untrust` (the store's `changed`: `moved`,
its gates still count; yours: *changed* in the toast). The CLI's `laki ship` and `laki archive` (`caller()`, `--force`) print the
reasons and exit 1 (cli `held`). Each hold `gate.held`. Held: `{ held }` back (App's `gated`: *Checking…* on the
button while `gatesOn` (`checking`: Ship's `Prompt` `busy`, Merge's `WsInfo.checking`; an archive's row, `busyWith`), then
`choose` *Not shipped*… (each hold a `Fact` with its icon) with *Do it anyway* (`ask`, then `force`) and *Ask the agent to
fix it* (the fixes in `askText` `multi`, a text box, to change first; ⌘⏎ sends; `send` `whenIdle`) when one has a `fix`
and the workspace a live agent tab); `autoPR`: `overToYou` once, `f.land`
the head and `f.held` its gates' `gatesKey` (on, `filesHash`), tried again when that changes; `archiveMerged`: logged,
`autoArchived` kept; a workflow's block: its error way, `steps.<id>.output` the reasons. The view's `gates` (Settings'
*Can hold*), `widgetWhat`'s text.

Repo extensions (`test/widget-repo.test.ts`): `repoRoots` (each project not `kind` nor `host`: `<path>/.laki/extensions`,
its own folder, not a worktree's: ponytail) after yours in `scanWidgets` (a dev or `widgetDirs` root
under one, `repoOf`, by path or realpath, is that project's too; `widgetDev` leaves them off), each an `Entry` with `project`
and the id `<project>.<id>`; `watchRepos` (`fs.watch` of the project's `.laki`, recursive, a change under `extensions/`; while `.laki` is missing, the project's folder, flat: a branch without it and back reads them again (macOS says nothing to a watch of `.laki/extensions` itself as git removes it); watched again when the folder at that path is another one (its inode and birth time: Linux's inotify stays on a deleted one); 1 s, then `scanWidgets`; closed by `widgetsStop`), and
core's `projectPush`/`projectRm` scan again (a removed one's go, their stores stay). Trust: `widgetSet` `on` needs `seen`
(`widgetWhat`'s hash; for a repo's it adds `repoShown`: its actions' commands and its files' text, 12k), the store's
`trusted` is `dirHash` and `files` each file's (`eachHash`) over `repoFiles` (#4; S8: `dirHash` reads again only when
a file's name, mtime, size, ctime or inode changed, and widgets.ts' `trusted`, the check before every `exec`, always
reads them whole: a same-size edit with its mtime put back is caught there): every file under the folder (`git
ls-files --stage` and `--others --directory`, ignored ones too; a gitlink (160000), an untracked folder and a nested
repo walked, `.git` left out) but its state: widget.json's `state` (`stateOf`, `stateHas`: a glob without a / by name,
with one by path, a trailing / a folder; `manifestCheck` checks it) and `STATE` (`.DS_Store`, `__pycache__/`, `*.pyc`;
`node_modules/` too, not for an agent's folder), unless it runs it (widget.json, its `script`, a `SCRIPT` or executable
its commands name, an executable: a data file a command cats isn't); git failing (not a repo): the same walk, hidden ones
left out, a link to a folder followed (and listed, as git does) while its realpath stays inside (a loop back to a folder
it's in skipped); `repoBad`: a file or link out of it (realpath)
or past `REPO_MAX` 2000 files is never trusted (`widgetSet` `on` refuses, a scan or `trusted` turns it off); `repoShown`
lists every file and the text of the ones it runs: named in a command, executable, or `SCRIPT` outside node_modules
(S10: a file cut at 3,000 characters, or past 12,000 in all, says *CUT, showing n of m characters*; `widgetWhat`'s
`cut` names them and `widgetSet` `on` refuses until each was opened whole, `widgetFull`, for the files as they are;
the ones it hashes but doesn't show are named under *Not shown here*);
the ones git ignores, `ignoredOf`, and its state),
and a scan that finds an on one with another hash calls `untrust` (off, `changed`, `stopStream`, `stopAgents`,
`ungrant`, a warn line and a `widget-say` `notify` naming the files whose `eachHash` differs, five at most). `inProj` keeps it to its project: `wsOf` (refused elsewhere), `ctxOf`, `instView`, `shownIn`, `widgetEvent`
(no workspace: `app.open` and `custom.*` only), `widgetGates`, `widgetTools` (`ws`: MCP's `ext_*` by
`$LAKI_WORKSPACE`; none: no repo's) and `widgetToolCall`. `repoSays` refuses `widgetRm`, `widgetWrite`,
`widgetFileSave` and a rename; Remix's id drops the project. `widgetNew` in a repo's folder writes no store (off) and
returns its `<project>.<id>`. The renderer: App's `ownWidgets` (every place but the Desk, whose `deskWidgets` name it
`· <project>`), `extOn` and RowMarks by the workspace's project, ⌘K's *Extension:* items; `repoSheet` in
`WidgetsApi.set` (on without `seen`: `widgetWhat`, its needed and secret settings, *Turn on in <project>*); Settings'
*From <project>* groups and a *changed* tag; the page's *From <project>'s .laki/extensions* tag, the changed banner
(*Look…*), Files read-only with Remix.
