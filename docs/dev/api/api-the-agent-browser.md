- the agent browser: `browse` (`ws`, `op`: core's `BROWSE_OPS`: open, screenshot, click, fill, text, hover, press,
  scroll, select, check, drag, back, forward, reload, tabs; `url` (a path: the workspace's `$PORT`; localhost only),
  `selector`, `text` (fill's, select's option), `to` (drag's target), `key` (press's: `keyEvent` checks it first),
  `px`/`edge` (scroll's), `off` (check's), `act`/`n` (tabs': list, new, select, close), `expect`; A6: `snapshot`, and
  `ref`, a snapshot's e13 instead of `selector` (an e13 given as the selector is one too; `to` may be one), checked
  here: a ref or a selector, not both, and for the element ops, scroll and screenshot only) goes to the newest client whose `view` says `browse` as a `browse`
  event (`req`: its id; an `id` would make it a reply), and waits up to 30 s for its `browseDone` (`id`, `ok`, `result` or `error`); a screenshot's PNG is saved
  (`imageSave`) and its path returned. The CLI's `laki browser`, MCP's `laki_browser`. `laki browser batch` (steps from
  stdin, a line each as after `laki browser`) and `laki_browser`'s `op: 'batch'` (`steps`, a list of its own inputs) run
  them in order through `browse` (shared/tools.ts `browseSteps`, `STEPS_MAX` 50): the first that fails stops them, its
  number, op and error said (`stepsSay`; the CLI exits 1, MCP's result is an error).
- the canvas (#8, canvas.ts; FROM, AGENT_OWN through main.ts' `OWN_READS`: an agent's own workspace's or a worker's).
  F48: a frame's `path` instead of `html` (a route from `/`: no scheme, host, `//`, backslash or space; no page written,
  an old one removed; Keep refuses it, `canvasShot` opens `http://localhost:$PORT<path>`); `canvasPut`'s
  `edges` (`{ from, to, label? }`, 200 at most, both frames there, the list replaced; edges alone are a put too) and
  `canvasRead`'s; `canvasPins` (the window's, AGENT_NO: the panel's pins, 50 at most, numbered) and `canvasComments`
  (OWN_READS: `laki_canvas comments`, `laki canvas comments`); a frame removed takes its edges and pins (`save`). The
  view's count is canvas.json's frames (artifacts.ts). The Canvas tab (cap `canvas.live`): `LiveFrame`, a `<webview>`
  in `persist:preview` as the Preview's (main's `will-attach-webview`: localhost only), mouse only while live; edges
  as SVG lines with an arrow marker; Comment mode (C, the bar's button) drops a pin in the frame's own pixels;
  *Send to agent* and *Pick this* go by `send` (whenIdle, steer). A frame's right click: canvasMenu.ts `frameActs`
  (F68); *Open in Preview* is SidePanel's `route`, the Preview's first address till you leave it.
  `canvasRead` (`ws`, `name?`: `{ frames }`, and that frame's `html`), `canvasPut` (`ws`, `frames`: `{ name, html, size?,
  title?, x?, y? }`, 60 at most, 2 MB of HTML each; size: `viewportOf`'s, a phone's by default; a name again keeps its
  place, size and title; a new one goes after the rightmost), `canvasRm` (`names`), `canvasMove` (`name`, `x`, `y`, `size?`: the
  panel's drag, and its *Size*), `canvasKeep` (`name`: copied to `<name>.html` among the Artifacts, `-2`… when taken), `canvasExport`
  (one page, `canvas.html` among the Artifacts, each frame an `iframe sandbox srcdoc` at its place; F53: the arrows as SVG (shared/canvasEdge.ts `edgeLine`, the panel's too), the pins as numbered notes, a route's `canvasShot` as a `data:` picture, or *Live* and its path when no window or dev server answers; 20 MB of pictures at most), `canvasShot` (`name`:
  `browse`'s viewport at its size, open its artifact URL, screenshot, then `scroll` for `overflow`: how far its page
  goes past the frame's bottom). Frames are `<storage>/.canvas/<name>.html` with `canvas.json` (`{ frames: [{ name,
  title?, w, h, x, y, at }] }`), written one call at a time per workspace; hidden, so not counted among the Artifacts;
  the view's `canvas` counts them (artifacts.ts `canvases`, the scan's). Served by `GET /artifact/<artKey>/<ws>/.canvas/…`
  like any artifact (the sandbox CSP). `laki canvas`, MCP's `laki_canvas` (the browser group).
  S70: the storage folder is its agent's to write, so `.canvas` must resolve inside it (storageIO.ts `inRoot`, before
  each call), pages and `canvas.html` go through `writeNoFollow` (a link: refused), and Keep makes its copy with `wx`
  (a name taken, a link to nothing too: the next `-2`, `-3`). S71: `canvas.json` and every page are read with `readIn` (O_NOFOLLOW,
  O_NONBLOCK, a plain file with one name, a size cap): a page refused is an error naming its frame, and its place in
  `canvas.html` says so.
- the Issue tab (#1, pr.ts; FROM, AGENT_NO): `issueView` (`ws`: its `issue` or the PR it was started from, `prUrl` when
  not `prSaid`, through one GraphQL `issueOrPullRequest`: title, state, labels, body and its pictures from GitHub's own
  hosts only (`picsOf`), the newest 50 comments, `more`) and `issueComment` (`ws`, `body`: `addComment` on its node, as
  you). The renderer offers the tab only with the `issue.view` cap.
- `baseSync` (#5, baseSync.ts; FROM, AGENT_NO): `{ project, branch }` moves the local base's commits that origin's
  hasn't (`branches`' `stray`: `{ branch, n, at }`) to `<branch>-backup` and resets the base to origin's (`reset --keep`
  when it's checked out in the project's own clean folder; refused in another worktree or when dirty); `undo` (its
  result back) puts it as it was.
- `load` (OPEN, an agent's too): the Mac's memory pressure and load now (resources.ts `loadNow`: `loadTick` first), `{
  level, mem, perCore, cores }` and while a level holds `why`, `since`, `heavy`; `laki load`. The view's `load` while it
  holds (docs/dev/scans.md).
- `machineFree` (OPEN): free memory and disk now (resources.ts), `{ mem, memTotal, disk?, diskTotal? }` in bytes: memory
  as Activity Monitor has it, Physical Memory less Memory Used (`vm_stat`'s App Memory, Wired and Compressed:
  `vmUsed`), else node's `freemem`; the disk of the data folder's volume (`disk: false`: memory only). While a
  Terminals workspace is open the status bar asks for memory every 5 s and the disk every 5 min, none while the window
  is hidden (StatusBar.tsx `FreeNow`); an older daemon's refusal shows nothing.
- `branchCard` (`ws`, `act`: keep or back; the user's: AGENT_NO): the Branch changed card (pr.ts): keep sets `turnBranch`
  to the branch now, back runs `git checkout <turnBranch>` (git's refusal said) and follows it at once.

WebSocket events:
- `state`: the whole view, debounced 30 ms; whole only for your window (a local connection of no tab: `own`), else
  `types.ts` `masked` (no `remote.link`, the PIN, `settings.webhook.url` past its origin, `replyTopic`, env values of
  settings, presets and projects as `MASK`, which `projectSet` keeps as they are); none is sent before the caller is known
  (500 ms at most: a masked one then, the whole one after). The `state` method always masked; `stateOwn`: whole, refused to agents and the remote page (`laki remote`'s link). A bot's `state` call: without Recording mode's private ones, and for a bot kept to its projects only theirs with `scoped: true` (A75, bots.ts `botReads`).
  `settingsSet` puts a `MASK` back as the value it hides (`unmasked`), so a masked page's save changes nothing;
  what `settingsSet` and `presetSave` answer with is masked too unless the caller is you (`call()`'s end);
  E6 measured it (2026-11, 60 workspaces, 140 tabs, 5 agents' hooks every 2 s): 40 KB an event, about one a second
  (the 30 ms debounce and `sent` fold the hooks), ~42 KB/s; JSON.stringify 0.12 ms, JSON.parse 0.3 ms.
  P2 (API 221): a socket that asks (`/ws?…&patch=1`: the renderer's, api.ts `wsURL`) gets the whole view first (on
  connect and after `hello`), then patches: `{ ev: 'state', patch, gone?, items? }`, only the top-level keys whose JSON
  changed (`gone`: the ones that left), and for `workspaces` and `tabs` only the items that changed, by id
  (`items.tabs.set`), with `order` (the ids) when it changed; nothing at all when this client's view is the same
  (`shared/viewPatch.ts` `viewDiff`, against `Conn.sent`, what it got last). The diff is per client, after its own
  masking, Recording mode and remote level, so a phone's patches are of its masked view. A tab's status: that tab
  alone, under 1 KB (`test/upgrade.test.ts`); R140 (API 412): `bots` by item too, for a socket that names its lists
  (`&items=workspaces,tabs,bots`, `itemsKnown`), whole for one that doesn't, a key gone or come as bots are turned off or on; a socket without `patch=1` (an older app, the CLI) gets whole views as before;
- `data` and `responder`: per tab;
- `turn`: waiting, done or limit, for notifications;
- `browse`: an agent browser op, for the app (above);
- `timer`: Laki AI's `laki_timer` (`core.ts` `timer`: checked there, `req` and `which`, not `id`), for the app's window, whose
  timers and stopwatches live in its localStorage (App's `timerAct`); answered with `browseDone`, like `browse`;
- `ai`: Laki AI's conversation and `busy`, as each message comes;
- `tunnel`: a quick tunnel cloudflared started again, at its new `url` (`was`: the old one), for App's toast;
- `open` / `close`: the connection's own status.

`view` carries `tab` (the pane with the keyboard), `tabs` (every pane on screen), `focused` and `browse` (the app's
window: it can run the agent browser). Tabs on screen in a focused window get no ● (`viewed`/`setView` in `core.ts`); under a page (AppParts.tsx `overTabs`) or a phone's drawer none is (U139: places.ts
  `inSight`: `tabs: []`, its `ws` as before; under a page `tab` too, the one selected: `viewWs`, voice's words and `splitNew` read its workspace by it), so a turn that ends there is unseen till the page goes.

- `limits` (`{ agent?, from? }`, `laki limits`, MCP's `laki_limits`): `usage`'s own cache and back-off for each account, only the agents the managed policy allows; no `name` or `account` in Recording mode unless the caller's workspace isn't private.
- `events` (`{ after?, ws?, type?, wait? }`, `laki events`): Laki's events as extensions get them (`widgetEvent`'s
  `{ event, at, ws, tab, …fields }`, `tool.call` aside), long-polled: widgetEvents.ts `eventsWait` keeps the newest 500,
  numbered, only while something called in the last minute; a call waits up to `wait` seconds (25 at most) for one past
  `after` (none: from now) that matches `ws` (refs) and `type` (names, a list or a,b), and answers `{ next, events }`.
  An agent's tab (`from`) gets its own workspace's only; Recording mode leaves private workspaces' out; remote access
  can't (REMOTE_NO). The CLI loops on it (`--once`, `--timeout`: exit 3), never starting a daemon. Not the WebSocket:
  that one carries the whole view, and the CLI has no client for it.
- `viewTick` (`{ after?, wait?, on? }`; A5: `on: 'tools'`, a number that moves only as the extensions' tools do, widgetTools.ts `toolsKey`: laki mcp's tools/list_changed): `{ seq }`, a number core.ts `changed()` moves each time the view may have (every
  call of it, before its 30 ms debounce sends anything), long-polled (`viewWait`: `wait` seconds, 25 at most, while
  `seq` is still `after`; an `after` that isn't now's, or none, answers at once). `laki mcp`'s subscribed resources wait
  on it, then read `state` as they may; never a WebSocket client (one counts in `clients`: asks, sleep and Done decide
  by them). A number only: open to agents, a trusted client and remote access (its reads).
- `chatSearch` (`{ q, limit?, tools?, ms? }`, meters.ts; API 181, `chat.search`; `ms` and the result's `late`, cut by time: API 266): Search chats. F116: pi's session files too; gemini, grok, opencode and cursor by `lastKept` (`only: 'last'`, in the files' order by when it was kept, so a bigger `limit` goes on where a smaller one ended); `skipped` (hosts' workspaces, agents past their last answer; none of Recording mode's hidden). Every claude and codex
  transcript Laki knows (each workspace's agent tabs, an archived one's too, and `closed`'s with a `resumeId`; a host's
  left out), newest file first, read through `readline` a line at a time; a line without q's longest plain word isn't
  parsed. A line's messages are `chatOf`'s (`saidIn`): what you and the agent said, the tools' calls and output
  (claude's `tool_result`, codex's `*_output`) only with `tools`. Matched case-insensitively, whitespace as one space;
  `{ hits: ChatHit[], more? }`: newest first, `limit` (50, at most 200), each with its workspace, tab (none: a closed
  tab's), name, agent, time, who, 160 characters around the words and the line's id (claude's `uuid`, else `L<n>`);
  `more` past the limit or `SEARCH_MS` (3 s). The user's only (AGENT_NO); Recording mode leaves private workspaces'
  out; remote access reads it (ANSWER). The window's dialog is ChatSearch.tsx, Reader.tsx `readerJump` and text.ts
  `saidAt` its scroll to the message.
- `omniSearch` (`{ q, kinds?, wait? }`, omni.ts; API 266 its `wait`, `late` and `diffs`): Search everywhere (⌥⌘F). The
  chats (`chatSearch` with `ms`: what it read by then), Notes, Specs & Brainstorms and each of the 12 newest live
  worktrees' diff against its base, 20 of each, within 200 ms or `wait` (up to 3000). `{ hits, more?, late?, diffs? }`:
  `more` the kinds with more hits than sent, `late` the kinds cut by time (they keep what they had: each worktree is
  raced alone), `diffs { searched, of }` when a worktree's diff wasn't back. The window shows the first answer, asks the
  late kinds once more with `wait: 3000` and says *Still searching…* meanwhile. A worktree's diff text is kept 15 s. The
  user's alone; Recording mode leaves Private ones out
- `draftList` (`{ ws? }`), `draftSend` / `draftRm` (`{ tabs }`): every unsent draft (`drafts.ts`: live workspaces' tabs with
  a `draft`, or one workspace's: tab, name, ws, wsName, status, text); sent as a message with `whenIdle` (queued behind a
  running turn) and emptied, or emptied, each tab's result said (`error` on one that failed, its draft kept); ⌘K's
  *Drafts* (`DraftsSheet.tsx`, the window's copy dropped by `dropDraft`), `laki drafts`; agents refused.
- `tabDraft` (`{ tab, text? }`): a Reader box's unsent text, read or kept; on the tab (`draft`, never in the view: `drafted`; `tabSet` and `tabReopen` answer without it), moved to `closed` by `closeTab` and back by `tabReopen`; agents refused (`agentNo`, by the peer: `FROM`).
- `reviewMark { ws }` (R11, turns.ts): Since I reviewed's mark, the worktree's tree now (`treeOf`) pinned as a commit under `refs/laki/reviewed/<ws>` (gc keeps it; `reviewDrop` deletes it with the workspace), on the workspace as `reviewed { at, tree, turn? }` (saved: a restart keeps it). FullReview calls it after comments go to an agent, after a posted review, and as the last unviewed file is ticked. `diff { ws, since: true }` (`reviewDiff`): from that tree to now, as `turnDiff` diffs two trees (`filesOf`, `git diff`); no mark: refused. Changes' scope `since` (Diff.tsx `ScopeSeg`'s *Since I reviewed · n files*, only with a mark and something changed: SidePanel asks for the count as the mark or `stat` moves). `AGENT_NO` (in `FROM`), `ANSWER`.
- `reviewNotesGet { ws }`, `reviewNotesSet { ws, notes }` (R10): the Review tab's unsent comments, `<data>/review-notes/<ws>.json` (0600, `writeAtomic`); `{ notes, at? }` (no `at`: never set, FullReview's own copy moves in once); 200 comments at most, each 4 KB as JSON, only its fields kept (`id`, `path`, `line`, `startLine?`, `side` LEFT or RIGHT, `body`, `quote`; sent to an agent: `sentAt`, `tab`, `state` sent, changed or unchanged, `turn`, `hunk` [first, last], `done`: `shared/reviewNotes.ts`). As a tab's turn ends (turns.ts `turnEnded`, a git agent's with turnChanges), its comments sent before that turn started (`state: 'sent'`, `sentAt` ≤ its start; codex has none: its next end) get `changed` or `unchanged` by `noteStates` against the turn's `-U0` diff of their files (a hunk meeting their lines ±3, a LEFT one any hunk of its file, a deleted file all), `turn` the kept turn's n and `hunk` its new lines (core.ts `reviewNotesTurn`); the workspace's `notesAt` then tells an open Review tab to read them again, and a window's copy from before (still `sent`, same `sentAt`) doesn't undo it. Kept through an archive, deleted with the workspace (`dropWs`). `AGENT_NO` (in `FROM`), and `ANSWER` (a phone at Answer only reads and sets them). FullReview draws its `laki.reviewNotes` cache at once, then the daemon's; each change goes there 400 ms after the last, and as the tab closes.
- `tabMode` (`{ tab, mode }`): a running claude's mode by its own ⇧⇥, read back from its footer after each press (`claudeMode`); one at a time per tab; agents refused, and so is their `input` or `send` of that key (`shiftTabNo`). The view's `mode` (kept by `sweepRunning`) and `bypassNo` (why not Bypass: the policy, its sandbox, how it started).
- `laterAdd { tab | target, text, at | when, ms? }`, `laterSet { id, tab?, text?, at?, when?, ms? }`, `laterRm { id }` (later.ts; API 270;
  `when`, F106: checks, merged, review or ws:<ids> by `wakeOn.ts`' own rules (`waitOf`, `came`): `at` is then a day on, a `bad` answer
  (checks failed, a PR closed) keeps it with why, nothing in a day: `over`, it asks):
  Send later's messages for agent tabs, `state.laters` (`{ id, tab, ws, text, at, ms?, failed? }`, the view's `laters`).
  `laterTick` (30 s; `LAKI_LATER_MS`) sends each one due as `send` (`whenIdle`, `steer`, `stamp`'s dates as of then),
  then the `later` event (`{ tab, text, queued? }`, or `failed`); its tab gone or not running: kept with `failed` (why)
  until `laterSet` (any change tries again; at now or before: at once) or `laterRm`. The user's (`AGENT_NO`); a phone's
  at the answer level as a send's (main.ts `ANSWER_SAYS`: `sendOk` of its tab and text). Laki AI's stay in the window.
- `failDismiss` (`{ tab }`): clears a tab's `failed`, and its `loop` (Needs you's *Let it work*: `loopLet`, none again this turn; not from an agent: `agentTab`).
- `archiveIdleTick`, `longTurnTick` (`{ now }`: tests', `archiveIdleTick`'s only under the rig's `LAKI_TEST_PARENT`): the loops below.
- `longStop` (`{ tab }`, agents refused): a long turn's notification's Stop, `{ stopped }`: its Esc while the turn it told of runs.

R160: an export's shots of live routes are taken in a tab of their own (`canvas.ts` `aside`, the agent browser's `tabs`, whose
answer says the viewport too), then the workspace's agent browser gets back its tab, page and size; each picture's file goes once read.
