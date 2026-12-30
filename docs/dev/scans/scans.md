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
  counted, nor Laki's own or `scratch/` (F14: shared/storage.ts `counted`, from `kindOf`: `KINDS` by folder, else extension;
  `artifactList` gives each file's kind, laki_artifacts filters by it; `artifactPick` and storage.ts `storageFull` count the
  same; `storageTidy` never ages `LAKI_OWN`, `.canvas/` or the links, and clears `scratch/` after `SCRATCH_DAYS` whatever
  `storageDays`; `rmStorage` drops `scratch/` as it drops `chats/`; `storageNote` is STORAGE_NOTE). S72: Laki's own
  files there (the links file, `canvas.json`, `.laki-copied.json`, `.laki-opinion.json`, a spec's `brief.json` and
  `README.md`, `proof/`, a live page's `index.html`) go through `writeAtomic(…, { noFollow: <root> })`: no realpath, the
  temp file renamed beside the path, so a link its agent put there is replaced, never written through. R89: they're read
  with storageIO.ts `readStorage` (E20: every such read and write goes through storageIO.ts; test/docs.test.ts counts raw
  fs calls on storage paths elsewhere against `test/storage-fs-baseline.txt`; O_NOFOLLOW, O_NONBLOCK, a plain file with
  one name, a cap): a FIFO or device in their
  place never holds the daemon, it's said once in the log and taken as none; one scan at a time, as `WorkspaceView.artifacts`: the status bar's *Artifacts: n* (a menu: Finder, or *Show here*: panels.tsx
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
  (`procs`: each port's pid and command (Linux: node 24's own name for itself, `MainThread`, is its program's: peer.ts `progName`), `WorkspaceView.procs`; `.laki.json` `ports`, strings only, as `portNames`).
  An agent tab's own processes (its pid and what it runs with no shell between: `ps`'s `comm`, `SHELLS`; its browser
  bridge, an MCP server, the browser that drives) and any of `THEIRS` (a browser, an Android emulator's qemu-system and netsimd) listen for the agent: `own` in `procs` (sleep still
  sees them), left out of `ports`; what its shell tool starts (a dev server) is the workspace's.
- Workspace addresses (F5, `daemon/wsProxy.ts`): a server on 127.0.0.1 (`PREFERRED` 5254, else any port; core.ts `load`
  starts it, unref'd) maps a request's Host `<label(ws.id)>.<label(project name)>.localhost` (a project whose label
  another's has: `-<its id>`) to that live, local workspace's `$PORT` (never an SSH host's or a codespace's, nor one of
  `ownPorts()`), on 127.0.0.1 or ::1 (R21, `dial`: the one that answered last, else the other): HTTP (its own Host kept, `X-Forwarded-*` Laki's
  alone, the answer's raw headers back; a browser gone ends the request at the server) and upgrades (its
  request line and headers written to a socket, then piped both ways); any other Host a 404, a port with nothing on it a
  502 that says so. `WorkspaceView.url` and the tabs' `$LAKI_URL` are `http://<host>:<port>` once it listens;
  `settings.wsUrls` false closes it (`wsProxyOn`, on every view). main's `local` (guards.ts: the Preview's first page,
  the agent browser) and the CSP's `frame-src` take `*.localhost` (`test/ws-proxy.test.ts`).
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
- F87, `portBusy.ts`: `run` looks at `$PORT` first (`lsof`, 3 s; a failed look starts as ever; a host's, a script's and the workspace's own dev
  tab's, or a program's outside Laki while that tab runs (Docker's): no question; a workspace Recording mode hides isn't named) and answers `{ busy }`, starting nothing, unless `anyway`. `runPort` (the user's) moves the workspace to the next free
  port or stops what holds it in another Laki tab (`portKill`), then runs. The window's question: `portNotice.ts`, loaded only then.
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
  run block would (`$SHELL -lc`, the workspace's env, `CI=1`, its group, the project's `check.minutes`, else 10), in line with the
  other workspaces' (R304: `checkLine.ts`, `settings.checksAtOnce` at a time, `CheckRun.line`; the worktree read again as its turn
  comes; `checkAgain({ now })` goes in at once; stopped in line: `unchecked`, no try spent, its agent told nothing; one out of time beside others runs once more alone; a host's isn't in it), then `aiOnce` with
  that agent's first preset over `diff` in parts (R301: `shared/reviewParts.ts`, 60,000 characters a call, 4 calls at most, code first; what's left is on `review.read`, a long file with how far it was read, and said in the strip, the proof and to the bot; `checkAgain({ rest })` goes on from there, turns that end meanwhile wait as beside a check; LGTM or notes). A failure `send`s the agent its output (`fence`d,
  untrusted) `whenIdle`, `CHECK_TRIES` in a row, then `over` (a phone push). A failing step's output read by
  shared/testFails.ts (patterns only: node:test's TAP and spec, jest, vitest, pytest, rspec, go test; 20 at most) is its
  step's `fails` (paths inside the worktree made relative: `failsIn`), and the output sent starts with `failsLine`
  (inside the fence: test names are the output's words); `CheckStrip` lists them, a click opens one at its line
  (`panelApi.preview`). No API bump: an older app shows the output only. `turn`'s broadcast says `checking` when
  `will`, so App waits for the `check` event to notify (passed, over, skipped; failed: none). `CheckRun` in the view as
  a workspace's `check`; panels.tsx `CheckStrip` at the pane's foot; App's `offerCheck` (once per project,
  `laki.checkOffered`); SettingsProject.tsx' *Done check* group. `checkTidy`: hourly, gone workspaces' last trees and
  `<data>/check` (each check's own index before 0.42).
  Off in Settings (`doneCheck: false`), a project's own card says so, its switches greyed and kept (text.ts `checkState`, U118).
  R168: `check` takes the workspace (`running`, 'start') before its first await and gives it back in one finally: a Stop
  meanwhile runs no script. R151: a turn that ends while the workspace's check runs is kept by its tab (`again`) and checked after, each tab's by
  itself: the same tree is *skipped*, so every tab's end is told once (`checkEnds`).
  R182: a check that didn't run is never told as a pass. `checkEnds` say how it ended (checkTurn.ts `CheckEnd`): `skipped`: nothing to
  check; `unchecked`: it couldn't run (its reviewer failed twice, `check` threw), `CheckRun.why`, no try spent, Check again; `red`: the tree is
  as another tab's failed check left it: told so, sent nothing, no try. A turn that ends during the setup script waits for it (`setupWait`);
  one with more in its queue is checked after the last (`checkHooks.later`). A batch's step: `unchecked` holds the batch with why, `red` waits
  for that check's next end (botBatch.ts `reds`), or runs its own once nobody works on it.
- Flaky tests (F29, `daemon/flaky.ts`; `check.retryFlaky`): a failed `test` step whose output `testFails` read (not one past its
  time, nor stopped) runs once more when `treeOf` is the check's own tree, before and after: passing, the step passes with
  `flaky` (the names), the first run is in the proof with `flaky` (no failure: `failedNeed`, proofMd), no try is spent and
  nothing is sent; failing, the second run's output goes back as one try. `Project.flakes` counts each name for
  `FLAKE_DAYS`; the `FLAKE_ASK`'th time `suggest()` puts a card on that workspace, once while it lasts (`asked`).
  F33: Settings › Project › Done check lists them (SettingsProject.tsx `FlakyTests`: the last 14 days' times, the last
  seen): *Fix task* (`flakyFix`, `flakeSuggestNow`: the card now, on the project's newest workspace; an open one for that
  title is the same card, `again`) and *Clear* / *Clear all* (`flakyClear`, `flakeClear`: by name and file, or all), so
  a test fixed and seen flaky again counts from one. Both the user's alone (gates.ts).
- Failures the base has (F172, `daemon/baseRun.ts`; `check.baseFails`): a failed `test` step whose tests are all named (10 at most; no test file that didn't run, `unnamed`; no Python venv with the project in it as `editable`: it runs the checkout's code) has each run alone (`testCmd`) in a detached worktree
  of the merge base, `<data>/base/<project>` (prove.ts `makeOld`; one a project, kept an hour, `baseTidy`), with a port block of its own; the same test failing there
  is known (`CheckStep.known`), kept in memory by commit and test. All known: `unchecked` with `why` (`redBefore`), no try, nothing sent, the next steps still run; some: the new
  ones alone go back, without the raw output. A turn that changes nothing after it isn't checked again.
- `laki check <ws>` (F91, `src/cli/check.ts`): `checkAgain { quiet: true }`: the same steps and strip, `CheckRun.quiet`; a failure isn't sent to
  the agent, no try is counted, `checkEnds` aren't told of it, and the first turn that ended meanwhile is checked itself then (`redo`; a second on, so `--wait` sees its own run's end first), the
  rest as R151's. A pass while the tab's agent works or asks tells no turn's end. `--tell`: Check again's.
- What was asked (A55, verify.ts `askedCheck`): with the Done check's review on, the scripts passed, beside the review
  (`Promise.all`), one more read-only `askReviewer` call (aiOnce: no tools, no session, never the builder's chat) with
  `ASKED_SYSTEM` and `askedBefore`: the turn's first prompt (core's `firstAsk`, set as a prompt starts a turn; `asked` is
  the last; a retry's turn began with Laki's words, so `firstAsks` keeps its first try's) fenced as data, then the diff.
  `askedItems` reads its done / not done lines into `CheckRun.asked` (else its words, `note`); the Done strip
  (panels.tsx `CheckStrip`) lists them, shows itself on a pass when one is not done, and nothing waits on it.
- Council (A56, verify.ts `council`, RPC `council`, the user's alone): New workspace's people button (panels.tsx
  `askCouncil`) sends the task's words and the profile it starts; the first two other profiles that are on and claude's
  or codex's each get one `aiOnce` (no `read`, `perm` or tools: claude's `--tools ''`, codex's read-only sandbox) with
  `COUNCIL_SYSTEM`, the plan fenced; `councilJoin` takes each reply's agree / disagree / change line into three lines
  (`(name)` after each). The card shows above Start while the task's words are the same; nothing waits on it.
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
  pane's `Term` (still attached; its `active` off meanwhile), `readable` (claude, codex), read again as the daemon's `chat` event says it grew (A5: meters.ts `chatTold`, its transcript watched once read, 250 ms apart at most; the window's focus and the tab's status too; every 1.5 s while chatRead says its file isn't watched, `live` false: a /clear's chat not written yet, an older daemon);
  App's `readMode` (`laki.reader`: `reader` or `term` per tab, unset: `narrow`'s Reader), `.reader-switch`, the tab
  menu's item; its box is `send` `whenIdle`, its ask `answer` (U175: over the box, `.rd-ask`, half the pane at most; the box stays, with its focus, and queues), with Diff.tsx' `AskDiff` over its buttons for an ask's
  `diff` (App's ask bar: `AskWrap`'s chip; Needs.tsx' card; floater.ts' `diffEl` on the notch's); `@`, `#` and `/` in its box: PromptInput's `useComplete` with
  the api's `complete` (U173: `completeOf` for its workspace and agent: files first, six at most, then `mentions`: text.ts `mentionsOf`, App's `readerApi`), a line each at send (`withMentions`); your long messages
  fold under `.rd-fold` when they overflow its 10 lines (`You`: measured in a layout effect, scrollHeight past clientHeight, again when the pane's width changes: fabOver's ResizeObserver, `paneW`; under 200 characters and 10 lines never measured), the fade only then (`data-over`). Tested in `test/reader.test.ts`.
  - What it shows (a turn starts at `startsTurn`: your line but one typed into a running turn, `mid`) (`settings.readerTools`: text.ts `readerShown`; unset: `fold`, V90: a finished turn's hidden run is a
    `.rd-work` capsule (readerTurns.ts `workOf`, `workWords`), its lines in ui.tsx' `Fold` by a click, or as they were when
    the turn ended with you scrolled up, for a jump, a failed step or ⌘F; the others' runs as *n steps hidden · Show*; `opened` by
    their lines' places in the whole chat): a run's `fail` counts its calls whose `tool_result` has `is_error` (`chatOf`'s `ids`, claude's);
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
    over 2000 characters or HIDDEN refused), http(s) links (S30, uiBlock.ts `openUrlCheck`: at once only where the block's
    visible words name the link's whole host or it's the repo's GitHub, never a punycode one; else `ask` with the URL; a
    sign-in in it or HIDDEN refused; each link's title says where it goes); the laki skill's *Show it as UI in your answer*.
- One next step (`settings.nextStep`, on unless false; shared/nextStep.ts `nextStep`: a workspace's tabs, `check` and PR
  to one `Step`, `busy` while an agent or CI works; overlaps aren't one: Check overlaps, the row's ⇄): App's
  `stepOf`/`doStep`, `stepItem` (with `STEP_ICON`) first in `wsMore` (the toolbar's ⋯) and `wsMenu` (a row's ⋯ and right
  click), ⌘G (`KEYS`' `step`: `doStep`), a row's `.ws-step` chip only with `rowMarks.step` (`STEP_CHIP`'s words; not
  busy, nor `conflict`, `ci`: its ⚠ and red mark say those; not Terminals' or Browsers'). Tested in
  `test/next-step.test.ts`.
  A merged or closed PR with uncommitted files (`stat.dirty`): *n files left* (`look`: Changes) before Archive (U122).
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
  live worktree on this Mac (no host or codespace) as `git diff -U0` against `diffBase` (the merge base with `baseRef`: U363, `test/diff-base.test.ts`) plus its untracked files, by the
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
  count as `stat` (`WorkspaceView.stat`: add, del, files, dirty); one scan at a time (R139: a tick while one runs is dropped, a call that names a workspace, or `''`, gets one more pass with that one first; a new file's lines are kept by its size and time, `newLines`).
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
- PRs: their scans, the PR switches and the merge queue: [prs.md](prs.md).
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

One failed test (F122): `failsIn` gives each `FailedTest` its `cmd` (`shared/testOne.ts` `testCmd`: the runner's, or the project's `testOne`, quoted);
`checkOne` runs those of the last check by name, through `step` (5 minutes, one workspace one at a time, not while the check runs), and keeps
`now` on the row until the worktree's tree changes (`oneWatch`).

New tests on the old code (F112, `prove.ts` `testProve`): the branch's added and changed test paths off `treeOf`'s tree over a detached worktree of
the merge base in `<data>/prove/<ws>`, the workspace's `CLONE_DIRS` then `copyIncludes` in it (`copiedKeep` keeps no record of it), `filesCmd` run there, then in the workspace;
a missing module's words (`MISSING`): `unsure`. `drop` in a `finally`, `proveTidy` hourly for a dead daemon's.

Migrations (F121, `shared/migrations.ts`): `collisionsOf` (overlap.ts) adds a `Collision` with `migration` for two new files with one number in
one folder (`same`), or a new one that sorts before what the base gained (`late`); a schema dump both change goes with it. Ship's sheet asks
`overlapCheck` once as it opens.

**Archive when idle** (`pr.ts` `archiveIdleTick`, 30 min, `settings.archiveIdle` days, `archiveIdleKeepPR`): a worktree on this Mac whose last touch (`usedAt`, a client attached or `lookedAt`, `touchedAt`, `created`) and HEAD's commit are that old, kept for a pin, *Important*, a later start, an open PR, a queue, an agent at work (a terminal's too), a program running in a shell tab (`busyShells`), a dev server, script or port, a live workflow run, unpushed commits (`--not --remotes <base>`) or uncommitted ones; each reason logged once (`idleKept`). F65: one that is unfinished work (unpushed or uncommitted, a queue) is the workspace view's `left` (`idleLeft`: `why`, `days`), till it's touched again or a tick finds it shipped: Needs you's folded *Left unshipped* (Needs.tsx `LeftRow`: Open, Ship, Delete…), counted nowhere and never pushed. `wsArchive` with `by: 'auto'`, so gates hold it; the `archived` event's `idle` is the toast's. `wsRestore` sets `touchedAt`: an Undo counts a full period from there. With `archiveIdle` off it only watches (F86): once an hour, 7 days, `unpushed commits` alone, pinned and important ones too; never `wsArchive`.

#3 PR events (`inbound.ts`): `issueTick`'s issue events feed also gives `pr.labeled`, `pr.unlabeled` and
`pr.review_requested` (`me`: the reviewer is `gh api user`'s login, `pr.ts` `ghLogin`); `pr.new_commits` comes from the
open PRs' heads (`gh api -i repos/…/pulls`, with its ETag: `p.prHeads`), a changed head held in `quiet` until it stayed
put `PR_QUIET` (5 minutes). A PR with a workspace here (`prs`' number) sends its event as that workspace's. A workflow's
`except:` (lower-case logins) refuses an event whose `by` is one (`workflow.ts` `whenFails`).
W2 `base.failed` / `base.fixed` (`inbound.ts` `baseOf`, in `issueTick`, only for a project one listens in: `listened(e,
project)`): `gh run list --branch <main>` (core `branches`' main); the newest commit with an ended run (a fork's
`pull_request` one left out), fail when its latest run of a workflow failed. `baseSeen` (memory) notes the first read
since start; pass to fail sends `base.failed` with `gh run view --log-failed`'s tail (`LOG_TAIL`, `redact`ed) and the PR
its title's `(#n)` names, fail to pass `base.fixed`; from `{ agent: 'github' }`, and in `GH_EVENTS`, so its fields are
fenced in a prompt. `test/workflow.test.ts` (W2).

PR checks counted: `PR.list`'s states (`types.ts tallyOf`) are the words in the app, not the one-word `checks`:
text.ts `ciShort` (*1 failing · 5 running*: Info.tsx `ciText`, Merge's why) and `ciBreak` (*3 passed · 1 failed ·
5 running · 2 skipped*: `CiMark`'s and the status bar PR item's tip, the sidebar's CI mark). A link card (`ghCard`)
carries `counts`, its own tally, for LinkPeek.

R91: the artifacts scan reads a storage folder's links file (`.laki-links.json`), its `.url` files and `.canvas/canvas.json` as Laki's own (storageIO.ts `readStorage`): a plain file only, never through a link, a FIFO or a device, 1 MB at most for JSON and 8 KB for a `.url`; one refused is skipped, said once in daemon.log (a `.url` stays a file). The canvas count's fallback lists `.canvas` only when it's a real folder.

E21: each name in the data folder is classified in dir.ts: DATA_SECRETS (a sandboxed agent's Read is denied it, there yet or not), BACKUP_KEEP (`laki backup` carries it), BACKUP_PART (by rules of its own: No project's files) or DATA_PLAIN (neither: temp and trash folders, caches, flags, agents' config folders, and what agents may read: images, files, storage, worktrees). test/docs.test.ts fails on a `join(dir, '<name>')` in src/daemon that's in none of them.

Artifacts' count (R195): `scanFiles` walks each live workspace's storage folder with the port scan, never into `scratch/` or Laki's own folders
(`kindOf`), reads a folder again only once its mtime moved (one that couldn't be read: the next scan), everything every 5 minutes, and stops at 20,000 names. The gallery, the pick and
`showWhat.ts` still list with `walkFiles`.
