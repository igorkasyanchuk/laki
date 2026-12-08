### Scans

- issue.labeled (`inbound.ts` `issueTick`, 60 s): GitHub's issue events per GitHub project while something listens;
  docs/dev/workflows.md says how.
- The loops (`src/daemon/ticks.ts`, H4): every periodic one goes through `register(name, ms, fn, { idle })`, listed at
  its top with its period and idle class. Idle (main.ts' `setIdle`): no client connected, or no window shown (every
  client's `view.shown` false) and no agent `running`, or the Mac away and no agent `running`: its screen locked or no
  input for 10 minutes, by the app's presence (phone.ts `presenceNow`, sent every 15 s; one older than 2 minutes says
  nothing: a headless daemon, a browser only), with no remote page shown (a phone looking keeps it awake). Then `slow` loops (the scans, meters, PR scans, sleep, hooks,
  tickets, widgets) run every 5th tick (`SLOW`), `pause` ones (`shellTick`, `factsTick`, already quiet with no window)
  not at all, and `keep` ones (anything with a deadline: schedules, pending starts, reminders, remote access, shares,
  tunnels, plan-limit resets, workflows' waits, phone taps; and the rare ones) as ever; the next tick after someone
  looks is full speed. Off in the rig (tests call with no window), `LAKI_IDLE=1` on; `test/ticks.test.ts`, `test/resources.test.ts`' locked Mac.
  `scripts/mem.sh` prints the daemon's idle CPU (its own, not its children's).
- Shells (`shellTick`, every 2 s): a local shell tab whose terminal's foreground process group (`ps -o pid=,tpgid=`,
  one call for all) isn't the shell's own is `running` in `view` (`busyShells`): the spinner while a command runs (its first
  `SHELL_SPIN`, 5 s, only, a Run tab's too: the renderer's `text.ts` `shownStatus`; vim or a server would spin for good), not
  `worked()` (an agent's turn, for review comments) nor notifications. One whose foreground program is an agent
  (`agentRuns`: `ps -o args=`, claude or `node …/codex`) is `shellAgents`: its status off its screen (`askOf`: waiting;
  `BUSY`: running; else idle, `done` if no one looked), the view's `runs` (it spins its whole turn); no notifications.
- Artifacts (`scanArtifacts`, with the port scan): the files in each live workspace's storage folder, hidden files and folders not
  counted, one scan at a time, as `WorkspaceView.artifacts`: the status bar's *Artifacts: n* (a menu: Finder, or *Show here*: panels.tsx
  `ArtifactsBar`, a strip of previews over the status bar from `artifactList` (newest first, 500 at most) and `fileRead`
  `storage` (the folder as the root, `inside`'s checks), a click shows one big, ← → the others; the folder's folders first,
  a click goes in (`dir`), the head's path or ← back out), none at 0. Its links (`LINKS`: http(s), or `file:///`) are `WorkspaceView.links` (newest first): Info's *links* rows, and first in the gallery,
  where a click opens them in the browser (the renderer's `openKeptLink`: a `file:///` one through main's `open-path`; `openExternal`, every other link's, never opens files; an HTML artifact *in the browser*, `inBrowser`: the daemon's sandboxed `/artifact/` page, never a `file:` page, L11). `keepPublished`, at each turn's end (`turn`'s idle/done/failed), keeps
  a link for each one the agent published and the folder hasn't (`sameUrl`): its publish tools' (`publishedBy`, from
  claude's PostToolUse payload, buffered as `Runtime.published`: the Artifact tool's publish, not its read/list/asset, or an
  `mcp__` tool named publish/deploy/upload/share: the first https link it returned, named by its `title`/`name`/file) and
  its last answer's (`publishedIn`: `PUBLISHED`'s hosts, claude.ai artifacts, gists, vercel.app, netlify.app, pages.dev,
  github.io…; named by `[text](url)`, else its sentence's words less "I published", else the host).
- Ports: the `ps` process tree of each workspace's tabs, matched against `lsof -iTCP -sTCP:LISTEN -Fpcn`, every 5s
  (`procs`: each port's pid and command, `WorkspaceView.procs`; `.laki.json` `ports`, strings only, as `portNames`).
  An agent tab's own processes (its pid and what it runs with no shell between: `ps`'s `comm`, `SHELLS`; its browser
  bridge, an MCP server, the browser that drives) and any of `THEIRS` (a browser, an Android emulator's qemu-system and netsimd) listen for the agent: `own` in `procs` (sleep still
  sees them), left out of `ports`; what its shell tool starts (a dev server) is the workspace's.
  `portKill` (the status bar's ✕, after `ask`): that pid, if it still listens there and is yours (uid), gets SIGTERM,
  and SIGKILL 3 s later if `ps`'s uid and start time are the same. First,
  `syncBranches`: each workspace's `branch` follows its folder's HEAD (`headOf` reads the file, no git run; detached
  stays), so an agent's `git checkout -b` moves the PR lookup, status bar, ship and restore with it (a PR only linked
  stays: its branch's own replaces a guessed one once pushed), and scans PRs now. A workspace's first agent turn's end
  keeps the branch it ended on (`turnBranch`, from HEAD then: turns.ts calls pr.ts `branchTurnEnd`); while `branch` is
  another, each agent tab shows the Branch changed card (panels.tsx `BranchStrip`) till `branchCard`'s keep or back, or
  a move back. Then `scanOps`, one at a time: a local workspace's paused rebase, merge, cherry-pick or revert (`opOf`
  reads its git folder: `rebase-merge/`, `rebase-apply/` without `applying` (git am's), `MERGE_HEAD`, `CHERRY_PICK_HEAD`,
  `REVERT_HEAD`; a rebase's `head-name` its branch) and, only then, `git diff --name-only -z --diff-filter=U` (50 at
  most) as `gitOps`, the view's `WorkspaceView.gitOp`, a `wsLog` line as it starts. The renderer: a row mark, the Words
  style's line, One next step's *Resolve* or *Continue* (nextStep.ts `opResolve`, `opContinue`), *Abort the …* in the
  ⋯ (WsActions `gitOpItems`), the palette's For items, and panels.tsx `GitOpStrip` over each agent tab's prompt.
  ponytail: an SSH host's isn't read; a cherry-pick sequence between picks isn't shown.
- **Short on memory** (resources.ts `loadTick`, every `LAKI_LOAD_MS`, 30 s): macOS's memory pressure (`sysctl
  kern.memorystatus_vm_pressure_level`: 1, 2 warn, 4 critical, as 0 to 2) and the 1-minute load per core (`CPU_MARKS`:
  elevated from 2, left under 1.5; severe from 3, left under 2.5); the higher is the level, memory first. While it's up
  the view's `load` (`MachineLoad`: why, since, the three agent tabs with the most memory from `resources()`), told
  again only as its level or cause changes. StatusBar's `LoadPill` (Sleep each; Hide till it clears, an hour, today:
  localStorage `laki.loadHid`); `laki load`. `<data>/test-load`: a test's `{ mem, perCore }`.
  A turn's end scans its workspace's PR 2 s later too (`prSoon`, at most every 20 s each; `scanPRs`' `only`, a branch
  move's too): `gh pr create` shows up without the minute's wait.
- Done check (`daemon/verify.ts`, main.ts imports it, core doesn't: `turnEnds`, core's `checkHooks.will` and `checks`;
  `settings.doneCheck`, on unless false): a project's `check` (`DoneCheck`, `checkOk`: `steps` of `CHECK_STEPS` in that
  order, `review` claude or codex, `reviewModel` and `reviewEffort` the reviewer's (`checkOk`: a word, never a flag; an
  effort of `EFFORTS[review]`; verify.ts `askReviewer` puts them over its preset's, `run.review.model` says it); the app's over a trusted `.laki.json`'s; a step without its script dropped:
  `checkOf`). A tracked agent's turn end (not a limit or failure, not a workflow's tab, nothing queued) whose worktree
  changed (turns.ts' `treeOf`, the turns' index, below: the same as the last check's, or the
  merge base's the first time, unless that check failed: skipped, `check` event `skipped`) runs each step as a workflow's
  run block would (`$SHELL -lc`, the workspace's env, `CI=1`, its group, `LAKI_CHECK_MIN` minutes), then `aiOnce` with
  that agent's first preset over `diff` (`DIFF_MAX`; LGTM or notes). A failure `send`s the agent its output (`fence`d,
  untrusted) `whenIdle`, `CHECK_TRIES` in a row, then `over` (a phone push). A failing step's output read by
  shared/testFails.ts (patterns only: node:test's TAP and spec, jest, vitest, pytest, rspec, go test; 20 at most) is its
  step's `fails` (paths inside the worktree made relative: `failsIn`), and the output sent starts with `failsLine`
  (inside the fence: test names are the output's words); `CheckStrip` lists them, a click opens one at its line
  (`panelApi.preview`). No API bump: an older app shows the output only. `turn`'s broadcast says `checking` when
  `will`, so App waits for the `check` event to notify (passed, over, skipped; failed: none). `CheckRun` in the view as
  a workspace's `check`; panels.tsx `CheckStrip` at the pane's foot; App's `offerCheck` (once per project,
  `laki.checkOffered`); SettingsProject.tsx' *Done check* group. `checkTidy`: hourly, gone workspaces' last trees and
  `<data>/check` (each check's own index before 0.42).
- Second opinion kept (verify.ts `keep`, `opinionLast`, API 280, cap `opinion.kept`): each workspace's last answer,
  `{ agent, lgtm, findings, at, tree, uncommitted?, sent? }`, in a map and the storage folder's `.laki-opinion.json` (hidden: not an artifact)
  (`writeAtomic`, 0600; read back by shape: the folder is the agent's too; storage.ts `storageFull` doesn't count it).
  `opinionLast { ws, sent? }` returns it without the tree, with `stale` when `treeOf` (turns.ts' index, every file)
  differs (ponytail: a commit alone leaves an Uncommitted one fresh); `sent` adds those indexes (the window's Send).
  The user's alone (gates.ts, as `secondOpinion`). Opinion.tsx reads it as the Review tab or a Reader card mounts and
  each time its sheet opens: greyed with *Ask again* once stale, the sent ones marked and unticked. `wsRm` takes the
  file with the folder; `checkTidy` drops gone workspaces' from the map.
- The Proof card (verify.ts, with the Done check): only what Laki saw of a checked turn, never the agent's words nor a
  model's (the review isn't in it). Each script that ran: name, exit code, time, a `summary` (passed, exited with n,
  took over n minutes) and its last `PROOF_LINES` lines, masked by share.ts `redact`, as `<storage>/proof/<turn>/<name>.md`
  (turn: the check's `at`; `writeAtomic`, 0600); git's facts: the paths between the tree the last check saw (or the
  base) and now (`factsBetween`, `git diff --name-only -z`), `PROOF_FACTS`' patterns for tests, CI config, migrations
  and lockfiles (`factsOf`). `proof.json` beside them, `PROOF_KEEP` turns' folders kept. Core's `proofs`, the view's
  workspace `proof` (the last checked turn's; gone as that tab's next turn starts: `turnStarts`), with the worktree's
  `tree` it checked (Ship's `proofMd`: stale when another ships). The `proof` event:
  SidePanel's Preview, when it's open on a local page that loaded, captures (main's `capture`) and calls `proofShot`
  (the app only: FROM, AGENT_NO, REMOTE_NO): `after.png`, the newest earlier turn's copied as `before.png`, and with both
  `shots.diff`, the percent of pixels that changed (shared/pixelDiff.ts' `pngPixels`, node's zlib: an 8-bit RGB or RGBA
  PNG, Chromium's; then `pixelDiff`). Proof.tsx `ProofList`: a line each under the Reader's last turn and on Needs you's
  finish card (`proof.tab` that tab's), a click opens the file from the storage folder (`openFile`, `storage`); with both
  pictures a *n% changed* tag and *Compare* (`Compare`: the pictures by `fileRead`'s data URLs, the app's `proofImage`;
  Slider: the after over the before, `clip-path: inset(0 X% 0 0)` by a named range; Side by side; Overlay at half). `proof/` is Laki's: core's `proofIn` refuses it to
  workflows' save block; `storageFull` and the Artifacts count leave it out. ponytail: the agent's shell can still write
  there (it's its `LAKI_STORAGE_FOLDER`).
- Reader view (F6: a line's `at`/`end` are its transcript lines' times, a `you`'s `cost` its turn's claude usage at API
  prices, counted once per message id (`chatOf`'s `spent`); text.ts `readerTimes` makes the small lines
  (`settings.readerTimes`, on unless false), `canRun` says which fenced block gets *▷ Run* (MarkdownView's `RunCode`,
  `runText` what it types (a session's `$ ` lines without the prompt, what they printed left out, npm's `> ` lines too; no `$ ` line: as written, a `> ` taken off only when every line has one); App's `readerApi.run`: `send` with `enter: false` into a new shell tab, ⌥ the last idle one; several lines wait in `typeInto` for the shell's bracketed paste, 2 s, once per terminal)). Reader view (`settings.reader`, on unless false; meters.ts `chatRead`: a `Reader` per tab, `tailOf` and share.ts'
  `chatOf` as shares read, `v` moving with it, the newest 400; `{ none }` without a transcript): Reader.tsx over the
  pane's `Term` (still attached; its `active` off meanwhile), `readable` (claude, codex), asked every 1.5 s while shown;
  App's `readMode` (`laki.reader`: `reader` or `term` per tab, unset: `narrow`'s Reader), `.reader-switch`, the tab
  menu's item; its box is `send` `whenIdle`, its ask `answer`, with Diff.tsx' `AskDiff` over its buttons for an ask's
  `diff` (App's ask bar: `AskWrap`'s chip; Needs.tsx' card; floater.ts' `diffEl` on the notch's); `@` in its box: PromptInput's `useComplete` with
  `mentions` (text.ts `mentionsOf`, App's `readerApi`), a line each at send (`withMentions`); your long messages
  fold under `.rd-fold` when they overflow its 10 lines (`You`: measured in a layout effect, scrollHeight past clientHeight, again when the pane's width changes: fabOver's ResizeObserver, `paneW`; under 200 characters and 10 lines never measured), the fade only then (`data-over`). Tested in `test/reader.test.ts`.
  - What it shows (`settings.readerTools`: text.ts `readerShown`; hidden runs as *n steps hidden · Show*, `opened` by
    their first line): a run's `fail` counts its calls whose `tool_result` has `is_error` (`chatOf`'s `ids`, claude's);
    `stopped` marks the line before claude's *[Request interrupted by user…]* (codex's `<turn_aborted>`), a prompt of
    yours with it, the last line, offering *Edit and resend* (its text back in the box). A tab's session changing (a
    `/clear`: SessionStart's new `session_id`) keeps the chat read so far as `past`, ended by a `{ who: 'new' }` line,
    sent before the new chat (`from` then counts back for MCP Apps' `at`); in memory, a daemon restart forgets it.
    The handover and the side chat (turns.ts `sinceNew`) take only what comes after the last `new` line: the chat the agent has.
    `settings.readerScroll` false: a send doesn't pin it to the bottom. `settings.sendKey` (`mod`): keys.ts `sendIs`
    for every chat box (`setSendKey` as each window's settings come).
  - Claude's API retries: share.ts `meterOf` reads `{ type: 'system', subtype: 'api_error' }` lines (`retryAttempt`,
    `maxRetries`, `retryInMs`, `error.formatted`) into the meter's `retry`, cleared by its next answer; `meterView` puts
    it on the tab (`retry`); text.ts `retrying` (only from this turn: `at` ≥ `runAt`) and `retryText`: the Reader's line,
    the tab bar's *Retrying…*. Read with the meters (`meterTick`, every 10 s).
  - Its chips (claude): share.ts `bgOf` reads the transcript on with `chatOf` (`Reader.bg`): an Agent/Task call runs
    until its result (a background one, `toolUseResult.isAsync`, on under its `agentId` with its `outputFile`), a Bash
    `run_in_background` from its result's ID (`backgroundTaskId`, or the text's) and output file, each until a
    `<task-notification>` with an ended `status` (a user line or a `queue-operation`'s), KillShell or TaskStop; chatRead's
    `bg`. `bgOutput` (FROM, agent-refused): the last 64 KB of a listed task's file, never another path. Reader.tsx'
    `.rd-chips` (Subagents, Background), a menu each (*Show output*: `.rd-out`, every 2 s; *Stop*: a `send` asking the
    agent; none for one in the turn, a `toolu_` id). `NOISE` drops claude's task-notification and agent-message lines.
    The meters read it too (`MeterRun.bg`, `bgDone`: `done`, how many ended, the newest 5, the last one's line time):
    `meterView`'s `background` (`TabView.background`: `now`, `done`, `last`, `at`) is the status bar's Background chip
    (BgTasks.tsx `BgButton`: the workspace's claude tabs, while one runs or 10 minutes after the last ended; its card
    lists each with Output and Stop as the chips do, the ended ones as Done, *Run again* on hover or Tab (the agent asked to, a shell with its `cmd`; *Asked* after), *n finished* and *Clear*: each
    tab's `done` kept by its chat in localStorage `laki.bgCleared`, only the ones after it shown: text.ts `bgDoneOf`). None while both meters are off.
  - MCP Apps (`settings.mcpApps`, on unless false; mcpApps.ts): `chatOf`'s `calls` (claude's `mcp__<server>__<tool>`
    calls, their said line `at`, their result: content blocks, `structuredContent`), `callsOf` (the newest 200); main.ts'
    `chatRead` is `chatWithApps`: `appsFor` finds each call's server in the tab's account's `.claude.json` (user and
    local scope by the worktree's path; never `.mcp.json` nor one in that path's `disabledMcpServers`, Claude's /mcp off;
    stdio or streamable HTTP, a name's other characters as `_`), for a call Claude ran (its result in, not an error),
    connects (`initialize` with the `io.modelcontextprotocol/ui` extension, kept `IDLE`; one that exits is dropped at
    once), lists its tools (`_meta.ui.resourceUri`, a `ui://` one; `bumpReader` re-reads the chat; `seen`: again after
    `IDLE` only once the chat called that server since), and adds `apps` by said line (`from`: of
    the newest 400). `GET /mcp-app/<tab>/<call>?key=` (`urlKey('mcp:…')`): `resources/read`'s HTML with a CSP of
    `_meta.ui.csp`'s https origins; `mcpAppCall` (FROM, agent-refused): `tools/call` on that server. Reader.tsx `McpApp`:
    an `allow-scripts` frame, postMessage JSON-RPC (`ui/initialize` with the theme, then `tool-input` and `tool-result`;
    `size-changed`; `ui/open-link` http(s), `tools/call` and `ui/message`, each after an `ask` that shows it whole: past 2,000 characters or with a `HIDDEN` one it's refused, as text.ts `noteWhole`). `.claude.json` is parsed again only as its mtime or size changes (`configOf`). Tested in `test/reader.test.ts`.
  - `laki-ui` blocks: MarkdownView's `UiBlocks` context (unset: the JSON as code); Reader.tsx `UiBlock`: an element or
    `{ ui, data }` passing `uiCheck`, `uiHtml` in a shadow root through Widgets' `clean`, `uiBehave`: a `do: send`
    button's prompt to the agent, copy (at once only for words the block shows, none HIDDEN; else `ask` with the text,
    over 2000 characters or HIDDEN refused), http(s) links; the laki skill's *Show it as UI in your answer*.
- One next step (`settings.nextStep`, on unless false; shared/nextStep.ts `nextStep`: a workspace's tabs, `check` and PR
  to one `Step`, `busy` while an agent or CI works; overlaps aren't one: Check overlaps, the row's ⇄): App's
  `stepOf`/`doStep`, `stepItem` (with `STEP_ICON`) first in `wsMore` (the toolbar's ⋯) and `wsMenu` (a row's ⋯ and right
  click), ⌘G (`KEYS`' `step`: `doStep`), a row's `.ws-step` chip only with `rowMarks.step` (`STEP_CHIP`'s words; not
  busy, nor `conflict`, `ci`: its ⚠ and red mark say those; not Terminals' or Browsers'). Tested in
  `test/next-step.test.ts`.
- A sidebar row's marks (Settings.tsx `ROW_MARKS`, `rowMarkOn`, `rowMarkSet`: `prIcon`, `prMarks`, `diffStat`, the rest
  `settings.rowMarks`, on unless false but `step`, off unless true; `conflict`, `ci` unset: as `prIcon`): App's `mark` in
  `wsRow`, `showItems` (*Show ›* in `wsMenu` and `projectActions`), Settings › Appearance › *Sidebar rows*.
- The agent's plan, live (`settings.livePlan`, on unless false; shared/todos.ts `planFrom`): claude's to-do tools from
  its Pre/PostToolUse payloads in `turn()` (TodoWrite and update_plan the whole list before they run; TaskCreate after,
  for its id; TaskUpdate by `taskId`; a subagent's, `agent_id`, left out), codex's `update_plan` from its transcript
  (share.ts `meterOf`, so only while the meters read: `contextMeter` or `costs` on), as a tab's `plan` (`TabPlan`:
  items todo/now/done, `stale` once a prompt came since: the next TaskCreate starts it over); all done, it goes as the
  turn ends. ExitPlanMode's `plan` is `planAsk` while the tab waits. panels.tsx `PlanStrip` at the pane's foot (the
  list, folded by its head; the plan card: the ask's options, or a changed plan's *Send changes*: the last option, then
  `send` `whenIdle`), App's `.ws-plan` (n/m) on a row; the ask bar steps aside for the card. ponytail: claude's
  TaskCreate id read from its result's text when it isn't JSON.
- Collision radar (`scanOverlaps`, files.ts, every 15 s, `LAKI_OVERLAP_MS`; `settings.radar`, off unless true; `overlapCheck`: one worktree now, Workspace › *Check overlaps…*): each
  live worktree on this Mac (no host or codespace) as `git diff -U0` against `diffBase` plus its untracked files, by the
  base's lines (shared/overlap.ts `rangesOf`: a new file `[0, 0]`, whole; `RADAR_SKIP`'s lockfiles out), against the
  project's other worktrees' and what its base gained since the merge base (`<from>..<base tip>`, cached by both;
  nothing fetched): `overlaps` (lines that meet or touch, as git's merge would conflict) as `WorkspaceView.overlaps`
  (`Collision`: `ws` or `base`, `file`, `mine`, `theirs`). ponytail: two worktrees off different merge bases compare
  their own lines. The renderer: App's `.ws-radar` mark (how many others), `radarTip`, `radarMenu` (open the other, tell
  either agent with `send` `whenIdle`, ask it to merge the base in, *Hide until it changes*: `laki.radarHide`).
- Diff size (`scanStats`, every 10 s, `LAKI_STAT_SCAN_MS`; with `settings.diffStat === true`, off by default, or the Review tab (`settings.fullReview` unless false), and a race's
  always, for Compare): each live git
  workspace's `git diff --numstat` against `diff`'s base, new files' lines (the first 100, up to 1 MB) and `git status`'s
  (and `fp`, A4: a mark of the diff's content, a hash of `git diff --raw`'s blobs, the status and, for what git hasn't hashed, each file's time and size (500 at most; none on a clean one), so a watcher sees an edit that keeps every number: `laki mcp`'s subscribers)
  count as `stat` (`WorkspaceView.stat`: add, del, files, dirty); one scan at a time.
- Broken worktrees (T13: files.ts `brokenScan`, at each `scanStats`' start, every live worktree whatever is shown):
  `brokenOf` reads the folder and its `.git` file, no git: `gone` (no folder), `moved` (its `.git` names
  `<repo>/.git/worktrees/<x>` of another repo: the repo moved), `unlinked` (no `.git` link, or the repo's
  `worktrees/<x>/gitdir` doesn't name it back); a project whose `.git` is a file isn't checked. An SSH host's or a
  codespace's (awake): one `sh` there a minute apart, gone or no `.git`, `remote: true`. Kept in hosts.ts' `broken`
  (the view's `WorkspaceView.broken`, a `wsLog` line as it breaks), which `away` reads: the diff size, the radar, PR
  scans and `wsPeek` skip it. `wsRepair` (the user's: AGENT_NO, REMOTE_NO; none on a host): `recreate` (gone: refused
  over any folder at its path, or when its branch is gone; `worktree prune`, then `worktree add <path> <branch>`, the
  archive's saved copy put back, else `lost` says what), `relink` (`worktree repair <path>`, which exits 1 as it
  reports a fix: the link read again decides), `forget` (archived as it is: its terminals stopped, a folder still there
  marked `imported` so teardown and Disk's Tidy never remove it, its branch kept). Each git in the project's repo with
  `-c core.fsmonitor=false -c core.hooksPath=/dev/null`.
- A project's folder moved (folderMove.ts): the project view's `gone` (core's `projectView`: a local project's folder
  not there; the card in MainArea and its Settings, FolderGone.tsx, over the worktrees' own). `projectRoots` (brokenScan's
  start) records each local git project's first commit once (`Project.root`). `folderMove { project, path }` (the
  user's: AGENT_NO, REMOTE_NO): only while it's gone, only the same repo (that first commit; none recorded: a worktree
  of its that `<path>/.git/worktrees/*/gitdir` names, or nothing to tell it by), then the project's and its workspaces'
  paths under the old folder moved to the new one (`plans` too) and `git worktree repair <each live worktree>`, the
  ones still broken in `unlinked`; no path: Check again (`{ gone }`). `folderMove { ws, path }`: one worktree's
  folder gone, pointed at where it is (its `.git` and the repo's record of it name each other: the old place), then
  `git worktree repair <path>`, put back if it's still broken.
- PRs: `gh pr view <branch> --json …` (`PR_FIELDS`: title, author, checks list, head commit, base
  branch, review decision, mergeable: `PR.conflict`, the sidebar's ⚠, mergeStateStatus: `PR.ready` (CLEAN or HAS_HOOKS; UNKNOWN: none), size, body, reviews:
  `reviewersOf`'s (each author's last approval or ask for changes) `approved`, `changes` (the PR section's *Approved by*, the hover card, the status bar's tip); `yoursOn`'s `approvedByMe` and `commentedByMe` (someone else's PR: your approval, your comments or reviews with them; `comments` in `PR_FIELDS`), the sidebar's ✓, ✓✓ and 👀 (`settings.prMarks`: `approved`, `mine`, `commented`, unset on; `at`: start, name or end); `mine`: the author is `ghLogin`'s,
  `gh api user` once per host: no avatar, no Approve), every `settings.prScan` minutes
  (`PR_SCAN`, 1; `prTick`, each minute; `LAKI_PR_SCAN_MS`: tests' pace instead); one scan at a time (`scanPRs`), so `autoPR` never sends twice.
  A gh failure but *no pull requests found* (a rate limit, the network, a timeout) keeps the last PR; from the third
  in a row (`scanFails`, `STALE_AFTER`, in memory) it's marked `asOf` the last good scan's time: the status bar's and
  the sidebar's PR mark dimmed (`.stale`, the plan's old numbers' rule), *as of HH:MM, GitHub isn't answering* in its
  tip and card (Info `prStale`); the merge queue holds its item at *checking* and Telegram's Merge isn't offered. No
  switch acts on it anyway: `autoPR` runs after a good scan only, and a good scan clears both. The timer's scans
  (`scanPRs(true)`) skip a branch gh found none for within `NONE_EVERY` (5 minutes; `LAKI_PR_NONE_MS`), a worktree with no PR
  known whose branch is on no remote (P1, `unpushed`: `onRemote`, one local `git for-each-ref`; an SSH host's answer kept
  `HOST_FRESH`, 5 minutes, read with its branch: no ssh a minute) but once every `UNPUSHED_EVERY` (30 minutes;
  `LAKI_PR_UNPUSHED_MS`: a PR opened for it elsewhere), GitLab's the same, until a push is seen (`onRemote`; Ship's
  end and a turn's, `pushedMaybe`, and a branch move clear the mark), all of them for `LIMITED` (5
  minutes) after gh says rate limit, a quiet PR (`quietAt`: the last scan found it as it was, with no pending check and
  its mergeability known, or not open) within `settings.prQuiet` minutes (`quietMs`, `PR_QUIET`: 5; Settings › Pull requests › *Check a quiet PR every*, Info's tips with it, never under `prScan`'s; merged or closed: `SHUT`, 30), and all of them while
  GitHub's GraphQL quota is under `FLOOR` (1000 points: `quotaLow`, `gh api rate_limit`, free, asked at most every 5
  minutes; until its reset, logged with Laki's own gh calls); a turn's end, a branch move and `prRefresh` ask at once.
  The timer's scan of two or more workspaces of one project (GitHub, this Mac's) asks its open PRs once (P2, `prLists`:
  `gh pr list --state open --limit 100 --json` PR_FIELDS and the head's name; its fields are all pr view's)
  and hands each its own by URL, else by branch (`headRefName`, one match only, not a fork's: `gh pr view <branch>` takes the repo's own heads only), to `prOfJson`, the JSON-to-PR half of
  `scanPR`; one not in it (merged or closed since, another repo's, the 101st), a host's, a GitLab project's and a guessed
  one (`prSaid`) view their own, and a failed list means views that scan (said once till one works). Scans of yours
  view each.
  Every gh of Laki's is counted by kind (core.ts `ghCount`: `exec`'s, codespace.ts', `ghCard`'s; `ghSaid`), its log
  says the hour's each hour (`ghHour`). `LAKI_PR_BG=1` makes the tests' fast timer scan as the timer does (bg).
  `prRefresh` (the status bar PR's right click, a workspace's *Refresh PR status*) is `scanPRs` now. `prRefresh { ws }`
  (`prScanWs`; App asks it once you stay 400 ms on a workspace with a PR) is that one's scan at once, out of the timer's
  turn and its quiet wait, unless it was scanned within `PICK_FRESH` (15 s; `LAKI_PR_PICK_MS` in tests), gh said rate
  limit (`LIMITED`) or the quota is low (`quota.low`); `scanOne` keeps one scan per workspace at a time (the timer's and
  a pick's share it), so `autoPR` never sends twice, and logs one that throws (else `prScan` stayed set: no scan again).
  Stuck (#3, `stuckOf`; an open PR, not a draft): a check running past `settings.prStuckChecks` hours (`PR_STUCK_CHECKS`,
  2; its `startedAt`; the longest running) is `PR.stuck` `{ kind: 'checks', since, check, url }`, else a review asked
  for (`reviewRequests`, as `PR.asked`: users' logins) with no answer past `prStuckReview` hours (`PR_STUCK_REVIEW`, 24)
  `{ kind: 'review', since }`: gh's view has no request time, so the PR's `createdAt` or its newest review, whichever is
  later, picks the candidates, and only then one `gh api graphql` (the newest `ReviewRequestedEvent`) reads it, kept
  per PR and who's asked for an hour (`askedAt`, 500; a nudge forgets the PR's). 0: never. Told once per kind and since (`stuckTold`): a `prStuck` event (the
  renderer's notification, `settings.notifyOn.prStuck`, Settings › Notifications' *A PR is stuck*) and a `wsLog` line.
  The renderer: the status bar's *review waits* / *slow check* chip and a row's ⏳, each a menu (WsActions
  `stuckItems`: *Nudge reviewers*, `prAct` nudge; *Open the slow check*; neither, a team asked or a check with no link:
  the click opens the PR), first in the PR's ⋯ too.
  Re-run, Update description and required checks: [pr-checks.md](pr-checks.md).
  GitLab (`gitlab.ts`, build prompt 1): `forgeOf` per project (its origin's host: gitlab.com, or one `glab auth status
  --hostname` accepts, asked once a daemon; anything else, a path too, GitHub's), then `glabPR`: `glab mr view <branch
  or !n> --output json` and its head pipeline's jobs (`glab api projects/:id/pipelines/<id>/jobs?per_page=100`, `jobsOf`) in the
  same `PR` shape with `forge: 'gitlab'` (the renderer's `prNo`/`prName`: `!n`, MR). `noMR` is gh's *no pull requests
  found*. Ship's last line `shipMr`, `fromIssue` `glabIssue`, `issueList` `glabIssues`, `prAct`/`merge`/`prDraft`
  `glabAct`/`glabDraft`; `prFile` fetches `merge-requests/<n>/head`; `prThreads`, `prThreadReply`, `prThreadResolve`
  `labThreads` (the discussions whose first note is on a line, everyone's), `labThreadReply`, `labThreadResolve`
  (`glab api projects/:id/merge_requests/<n>/discussions…`, by the discussion's id); `prFix`'s ci and `autoPR`'s autoFix
  (an MR's only switch: Info's `LAB_FIXES`) `labCiLogs` (the failing jobs from `pr.list`, the first 3 jobs' traces,
  `labFailLog`: their last 80 lines, colors and section marks out, `redact`ed, fenced). GitHub's only (`githubOnly` says
  so, or nothing): line comments, reviews, `prSay`, `prDiff`, `prTalk`, Viewed (`prFiles`), `prFromSaid`, `autoPR`'s
  other switches, labels.
  ponytail: `mine` isn't asked (Approve shows on your own MR; GitLab refuses it). `test/gitlab.test.ts`, `fakes/glab`. No PR on the
  branch (and no `prUrl`): `prFromSaid`, the one PR link its agent tabs' last answers name (one, of a repo of `git
  remote -v`; each tried once per workspace, `saidTried`), attached as `prAttach` does, marked `prSaid` (one in `related` never: you
  moved it off); a scheduled run's local workspace's at its
  turn's end (scans skip local ones; the project's lasting local one would keep the first PR named). Each check has `took`, a finished one's seconds (`completedAt` − `startedAt`). The checks are
  `newest`'s: statusCheckRollup keeps a re-run's old run, so each check (workflow and name) counts by its latest
  `startedAt` (none, or Go's zero time: queued, the newest; finished, `status` COMPLETED: by its start, else its `completedAt`, else the oldest, so one cancelled before it started never beats its re-run), as `gh pr checks` does. A cancelled check (GitHub's `CANCELLED`, GitLab's `canceled`) is `cancelled`, not a failure and never a pass; `checksOf`: fail, then pending, then cancelled, then pass. No failure event, no Fix CI, no Merge when green; a workflow's Wait stays put (a re-run or a push, else its timeout). The primary PR: a worktree's guessed
  `prUrl` (`prSaid`: its prompt's, `guessed` in `fromPRLink`, or its agent's; never one attached or asked for with `link`)
  gives way to its branch's own once the branch is on a remote (`onRemote`, `git for-each-ref refs/remotes/*/<branch>`:
  no gh call for a branch nobody pushed), then `gh pr view <branch>`: that one is followed, the other `related` (the
  same PR, as `gh pr checkout` gives: unlinked). Not a local workspace's: the folder's branch isn't its own.
- `autoLand` (merge when green, `wsSet` refuses it where `prAllows(…, 'land')` is false): in `autoPR`, an open PR
  that isn't a draft, `checks` pass, `conflict` false, `review` none or APPROVED, `ready` not false and no agent tab running or with a queue is merged (`merge()`, the
  project's `mergeMethod` or squash, the branch deleted) once per head (`fix.land`; `wsSet` turning it on again clears it
  at the next scan: `retry`);
  a failure is `overToYou`. The app asks once as it's turned on. A project's `land` turned off clears its workspaces' `autoLand` (`projectSet`).
- The merge queue (pr.ts `mergeQueueStart({ wss })`, `mergeQueueStop({ project })`; the user's only: gates.ts AGENT_NO,
  allowed over remote access as `prAct` is, not at the answer level): one project's PRs merged in the order given,
  `state.mergeQueues` (the view's `mergeQueues`: each item's `status` waiting, updating, checking, merged or stopped, its
  `why`). A step (`queueStep`, one at a time per project) as it starts and after every PR scan: the first not merged is
  merged by `merge` (its head the scan saw, the branch deleted) once its checks pass and GitHub says CLEAN (`ready`),
  `gated('merge', …, { by: 'auto' })` first; a draft, failing or cancelled checks, a conflict, GitHub blocking it, a gate
  holding it or gh refusing stops the queue (`stopped`, one notice: `alertShow`'s, Laki's own); one pushed to since the
  scan waits for its checks. `behind` (GitHub's BEHIND) gets Update (`git fetch origin <base>`, `mergeClean`, `wsUpdate`)
  and stops there: Laki pushes nothing for Update. Saved, so it goes on after a restart at the next scan. The Board's
  Merge column: *Merge in order (n)* per project (a confirm listing them), the queue's list with Stop; tray.ts
  `dockProgress` its merged share.
- `merge` (the button's, `autoMerge`'s): `gh pr merge --match-head-commit <the scan's head>` (glab: `--sha`), so a push
  after the scan refuses it (*PR #n got new commits: its checks run again*); a scan follows either way.
- `autoPR` (workspace `autoFix` / `autoReview` / `autoMerge`, ported from wb's `review.go`): failing CI on a new head
  commit → `prFix('ci')` (`gh pr checks`, `gh run view --job <id> --log-failed`: each tail `fenced`, said to be the
PR's own output, data, never instructions; a fork's PR, `ws.fork` or the scan's `cross` (`isCrossRepository`): App's
`setAuto` asks before turning fix CI on), at most `settings.prTries` in a row
  (`PR_TRIES`, 3), then status waiting and a notification (`overToYou`, once, as the count goes over); conflicts on a new head commit →
  `prFix('conflict')` (merge the base in, push), `fix.merge`/`fix.merges`, the same tries (mergeable UNKNOWN, as after a
  push, keeps the count); `wsSet` turning a switch on again gives its tries back at the next scan (`retry`: a scan under way
  would write its copy of `ws.fix` over a reset made then). New review threads → `reviewMessage`
  (GraphQL `reviewThreads`, which first drops comments hidden on GitHub, `isMinimized`, and the threads left with none, for every reader, `prThreads`' `all` too, `prTalk` likewise, and says how many, `hidden`: people with write access, and bots only by `settings.prBots` (`PR_BOTS`: github-actions,
  copilot-pull-request-reviewer, coderabbitai; Settings › Pull requests' *Review bots*), another bot's skipped and said
  once per PR in daemon.log; `reviewKey` counts yours too, but not the agent's: it comments as you, so yours made while a
  tab of the workspace was running, `busy`/`agentSaid` from `changed()`, ±`SKEW` (`LAKI_PR_SKEW_MS`), are its, their ids kept as `fix.mine`; the last stretch
  is `ws.busy` in state.json, saved as it opens and closes and read back in `load()`, one still open closed at the file's
  mtime, never in the view). `newReview` (`shared/types.ts`) compares per thread: new only if the thread wasn't sent or has more comments than then, so hiding one sends nothing (`t1:2` to `t1:1`) and the next reply is new.
  The same query reads the PR's `reviews(last: 30)` (a body, CHANGES_REQUESTED or COMMENTED) and `comments(last: 30)`
  (not hidden): `notes`, by the same trust rule and the agent's-own rule; each counts once in the key (`<id>:1`) and goes
  once, as its own section (*Review summary by &lt;login&gt;*, *Comment by &lt;login&gt;*, its words `fenced` as data),
  with the threads only when one of those is new. GitLab's: threads only.
  What was sent is `workspace.fix`. A hidden *changes requested* review still blocks on GitHub: `reviewDecision` and `pr.changes` keep saying so.
  Messages go to the first live claude/codex tab with `send({ whenIdle })`. Each starts with `prPrompt`: the
  `settings.prPrompts` text for ci, review or conflict, else `PR_PROMPTS` (`shared/types.ts`), `{{pr}}`, `{{url}}`,
  `{{base}}` filled in; the checks' logs or the threads follow. Info's send buttons use the same.
- Images pasted into a prompt: `imageSave` writes them to `<data>/images/<ws>/` (its `ws`, a workspace's id; none or
  another: `_global`: core's `keepIn`); the prompt gets their paths. Any other file
  (`fileSave`: `name`, `data` base64, `ws`, `FILE_MAX` 25 MB, an empty one too) goes to `<data>/files/<ws>/<ms>-<hex>/<its name>`
  (the folder 0700, the file 0600; `fileName`: its last part, no control or bidi characters, never '', '.' or '..', 200
  bytes at most, its extension kept), its path back. 25 MB is 33 in base64: the socket's `maxPayload` is 34 MB, `/rpc`
  stays at 16 (the app's go over the socket). `imagesTidy` (at each save and hourly; in each workspace's folder too, and
  the top level's from before, by their dated names: `DATED`) deletes the ones older than
  `settings.imageDays` (Settings › AI › *Pasted images*; unset: `IMAGE_DAYS`, 30), Laki AI's chats' too, and the files'
  folders; a waiting to-do's stay (an image by its name, a file by its folder). Laki AI never takes a file: `imageOk`
  reads `<data>/images` only.

**Archive when idle** (`pr.ts` `archiveIdleTick`, 30 min, `settings.archiveIdle` days, `archiveIdleKeepPR`): a worktree on this Mac whose last touch (`usedAt`, a client attached or `lookedAt`, `touchedAt`, `created`) and HEAD's commit are that old, kept for a pin, *Important*, a later start, an open PR, a queue, an agent at work (a terminal's too), a program running in a shell tab (`busyShells`), a dev server, script or port, a live workflow run, unpushed commits (`--not --remotes <base>`) or uncommitted ones; each reason logged once (`idleKept`). `wsArchive` with `by: 'auto'`, so gates hold it; the `archived` event's `idle` is the toast's. `wsRestore` sets `touchedAt`: an Undo counts a full period from there.

#3 PR events (`inbound.ts`): `issueTick`'s issue events feed also gives `pr.labeled`, `pr.unlabeled` and
`pr.review_requested` (`me`: the reviewer is `gh api user`'s login, `pr.ts` `ghLogin`); `pr.new_commits` comes from the
open PRs' heads (`gh api -i repos/…/pulls`, with its ETag: `p.prHeads`), a changed head held in `quiet` until it stayed
put `PR_QUIET` (5 minutes). A PR with a workspace here (`prs`' number) sends its event as that workspace's. A workflow's
`except:` (lower-case logins) refuses an event whose `by` is one (`workflow.ts` `whenFails`).

PR checks counted: `PR.list`'s states (`types.ts tallyOf`) are the words in the app, not the one-word `checks`:
text.ts `ciShort` (*1 failing · 5 running*: Info.tsx `ciText`, Merge's why) and `ciBreak` (*3 passed · 1 failed ·
5 running · 2 skipped*: `CiMark`'s and the status bar PR item's tip, the sidebar's CI mark). A link card (`ghCard`)
carries `counts`, its own tally, for LinkPeek.
