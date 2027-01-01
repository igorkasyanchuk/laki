- Backup and restore (dataBackup.ts; Settings › General › Backup's `BackupField`, `laki backup`, `laki restore <file.tgz>`):
  `dataBackup` (`file`, a full path, never one already there): the system's `tar -czf`, the archive 0600 (R119: GNU tar's exit 1 is taken when `LC_ALL=C` words say only that files changed or went as they were
  read, `changedOnly`, and `tar -t` then reads it to its end with manifest.json and state.json in it; how many is logged; any
  other word or code: refused, the part file gone. A restore takes no code but 0): `manifest.json`
  first (`laki`, `stateV`: core.ts' `STATE_V`, `made`, `counts`), then `state.json` (the state in memory, without
  `remote`, `remoteDevices`, `tunnels`: this Mac's), and dir.ts' `BACKUP_KEEP` (notes, To-dos, plans, workflows,
  widgets, Laki AI's chats, prompts.json, review-notes: the Review tab's unsent comments, `counts.reviewComments`; bots:
  each one's chat.json, acts.jsonl and artifacts, `counts.bots`), `*.tmp`, `*.broken-*`, `._*` and any `.vault` (a bot's
  secrets' files: `bots/*/.vault`, `*/.vault`) and a bot's work folder (`bots/*/work`: what its tools made; this Mac's kept for
  the same bot restored, as its vault) left out, the vault's names in `manifest.secrets.names` (`bot:<id>:<NAME>`);
  R44: `widget-data` (extensions' data and chats; not `*.log`, `*.history` nor the `laki` launcher; `widget-secrets.json` is
  no name of KEEP's) and `workflow-history`, and from each workspace's storage folder, as `storage/<its folder's name>/…`
  (`tar -T`, through links in the stage), its browser recordings (`flows/*.json`, `counts.recordings`), or with `artifacts`
  every plain file (`artifactsOf`: not `scratch`, `.laki-secrets`, links; `counts.artifacts`); `dryRun` gives only what those
  would add (`{ artifacts: { files, bytes } }`); an allowlist, so nothing of `DATA_SECRETS` but state.json, notes, prompts,
  the AI chats and review-notes goes in (DATA_SECRETS is what an agent's Read never reads, not what a backup leaves out).
  Not `turns`: their refs (`refs/laki/turns/*`) live in each repo, so an index copied without them would offer rewinds
  that fail; the help, Settings and the restore sheet say they stay on this Mac. `dataRestore` (`file`, `dryRun`, `force`):
  its names listed first (only the manifest and `BACKUP_KEEP`'s, none absolute or with `..`, none in a `.vault`), then its entries' types
  (`tar -tvzf`'s first letter: plain files and folders only, a link, a hard link, a FIFO or a device refused before any
  extract; `drop` after it stays), extracted into
  `<data>/.restore-…`, links and other non-files dropped (`dropped`), a manifest with a higher `stateV` refused, refused
  while `agentsBusy` unless `force`; `{ dryRun?, manifest, rows: { what, now, backup }[], dropped, aside }`. Not a dry
  run: the daemon stops 200 ms after its answer and `shutdown` calls `apply` last (the daemon.lock kept till then): each
  `BACKUP_KEEP` name moved into `aside` (`<data>/backup-before-restore-<time>`), the backup's moved in, this Mac's
  remote access and tunnels written back into its state.json (`moveIn`); a step that fails puts back each one moved,
  last first (`{ name, hadOld, hadNew }`: the backup's to the stage, what was here from aside), logged, so the data is
  as it was (`test/backup-auto.test.ts`). `THEIRS` (bots, widget-data, workflow-history) not in the archive: this Mac's
  stay. `storageIn`: each workspace's file put beside what's there (the same name's goes aside), in the folder this Mac has
  for it. The user's only (AGENT_NO, REMOTE_NO, ANSWER_NO;
  `backup` cap); `test/cli-more.test.ts`; `usage-days.json` (the Usage page's days) in `BACKUP_KEEP` too.
  **Weekly** (#B2): `settings.backupEvery` (`weekly`; unset or `off`: none) and `backupDir` (~ is home), the user's alone
  (AGENT_SETTINGS_NO, REMOTE_KEYS' `backup.*`; a client has no settingsSet). `backupTick` (main.ts' ticks, hourly;
  `LAKI_BACKUP_MS` is both the tick and the week, tests'): once the newest of Laki's own there (R146: `OWN`: weekly and Back up…'s names, and `backupLast.file`; never another `.tgz`; a skip is logged once a day) is that old,
  `dataBackup` into `laki-weekly-<YYYY-MM-DD-HHMMSS>.tgz`, `state.backupLast { at, file, bytes }` (this Mac's: MACHINE,
  out of archives; the view's `backupLast`), then all but the newest 4 matching `WEEKLY` removed, nothing else (`weeklyOver`). R258: one that left
  something out (`missing`, the manifest's too: a project git failed on, files it can't read) is renamed `…-partial.tgz`, tried again a day later
  (a seventh of the tick's week), told once for the same names (`backupLast.missing`, Needs attention's row too), and the newest whole one stays
  till a newer one. A
  failure: a daemon.log line and a notice, a day apart at most. `dataBackup`'s RPC then `weeklyOffer`: once
  (`backupOffered`), when `backupEvery` was never set, a notice with Every week (the Mac's) or No; Every week sets it
  on, into that backup's folder. A backup of yours is `backupLast` too. `backupMissing`: health.ts' row (none in two weeks of a Laki with
  workspaces or bots; a weekly one two weeks late). `test/backup-auto.test.ts`.
- memory's compaction (`daemon/memory.ts`): `memoryCompact` (`project`: its learned memories, never the user's, to Laki
  AI's model through `ai.ts` `aiOnce` (OpenRouter's `aiComplete`, or `claude -p`/`codex exec` with no tools), back as
  `{memories: [{text, from}]}`; an answer that isn't one, empty or longer changes nothing; what changed meanwhile
  stays (learned since, pinned as yours, edited: only the ones still as given are replaced); the project's `compacted`, a line in `<data>/memory-compact.jsonl` with the texts before and after),
  `memoryCompactLog`, `memoryTick` (every 30 minutes, unless `settings.memoryCompact.on` is false (Settings › Global memory's *On its own*, on by default: it sends them to Laki AI's model; `load` makes a choice saved before 0.29, 0.24's `off` or an object without `on`, off; Settings always saves `on`) and Laki AI on and able to answer (OpenRouter: a key): every
  `memoryCompact.days` (`COMPACT_DAYS`, 7; 0: only when full) since the last, or the oldest learned one, and as the learned
  ones reach `MEMORY_MAX`, unless the last run left them full: then by days); Project.tsx' Memory tab: *Compact now*, the last run, Log;
- `wsPeek` (a worktree's `dirty`: `git status` lines, `ahead`: commits not in its base, `unpushed`: of those on no remote;
  a git that fails, a local, archived or gone one: none of it; `subs`, `ignored`: `unsaved`'s, below, only when there are
  some; R145: `unseen`, a worktree it couldn't look in or count (its folder gone, its base branch gone, a codespace asleep), `kept`, an
  archived one with files Archive kept, `noTrash`, why the trash would keep nothing: `host`, `codespace`, `off`, `gone` its folder): what App's `rmFacts` puts in the delete question (ui.tsx `ask` `facts`, `.ask-facts`; each line's `tone` and
  `chip`, and text.ts `rmVerdict` over them; `peekFacts`: the *Submodules* and *Ignored files* lines), waited for 1.5 s at most;
- `wsArchive` keeps a local worktree's uncommitted work first (files.ts `archiveKeep`: its tree as a commit at
  `refs/laki/archived/<ws>`, none when it equals HEAD's, an older one dropped then; `wsRestore`'s `archiveBack` restores it
  into the new worktree (the branch moved meanwhile: `cherry-pick -n`, its changes on top of the newer commits, a
  conflict's markers left and the ref kept) and drops the ref, `dropWs`' `archiveDrop` drops it with an archived one). `ifClean` is forced for an agent's call
  (main.ts), the CLI's without `--force` and a workflow's Archive (which fails the block). The CLI's `rm` without
  `--force` asks `wsPeek` first, from a Laki tab too, and stops on anything `loseWords` names (`docs/dev/agents/asks.md`).
- `wsRm`'s trash (wsTrash.ts, before its teardown: main.ts' handler): a local worktree with uncommitted files or commits
  on no remote (`wsPeek`; a count git couldn't make: kept anyway) keeps them with `archiveKeep(ws, refs/laki/trash/<id>,
  always)` (its parent HEAD holds the commits), an archived one's `refs/laki/archived/<id>` copied there; a record in
  `state.wsTrash` (id, name, project, branch, base, path, `deletedAt`, the counts, `tabs`: each agent tab's kind, name,
  preset, profile, account, chat id and `usedAt`, `TrashedTab`); `{ trashed }` back for the toast's
  Undo. `wsTrashList`, `wsTrashRestore { id }` (its branch made again at `<ref>^` if gone; `git worktree add` at its old
  path, refused when a folder is there; `copyIncludes`, `archiveBack(ws, ref)`; a new id if its own was taken; its agent
  tabs made again asleep, as `restoreAll` leaves an unused one: `queued`, `asleep` and `dormant`, so `restoreNow` starts
  each, resumed, on a look, a key or a message; a claude or codex chat whose transcript is gone (looked for in its account's folder, as `tabReopen` does) gets none, and the
  workspace's log says so; its own `usedAt`, so an old one stays asleep through a restart too), `wsTrashRm
  { id } | { all }` (record and ref), `wsTrashTidy` (hourly and at start: past `settings.wsTrashDays`, `WS_TRASH_DAYS` 30;
  0: none kept, none tidied). All `AGENT_NO`; `wsTrashRm` `REMOTE_NO`. SSH hosts and codespaces aren't kept.
- `wsArchive` `ifClean`: archives only with nothing uncommitted (the worktree goes, and that with it), else returns
  `{ dirty }`, the count of all it'd lose, with `subs` and `ignored` when there are some. worktreeOps.ts `unsaved`: status'
  lines (`--untracked-files=normal`, whatever your config says), and what `noNested`'s status doesn't count:
  - `subs`: the submodules (the worktree's index's gitlinks, checked out, those inside one too) with uncommitted work, or commits
    on no remote of theirs (R145). `SUB_STATUS` asks
    without the submodule's own config or hooks, which an agent can write: git under a temp git dir of Laki's (only a
    `HEAD`, the recorded commit), with `GIT_WORK_TREE` the submodule, `GIT_OBJECT_DIRECTORY` its objects and a copy of
    its index (one git can't read: `read-tree HEAD`); `-c` flags over its config would leave its `filter.*.clean`.
    The commits: `rev-list` of its HEAD, branches and stash over a copy of its refs there (files or reftable), `--not
    --remotes` nor the commit the base records (at the merge base; for one inside, what that commit records), so a pin on
    a tag alone isn't the workspace's; nor what its last fetch brought (`FETCH_HEAD`, `shallow`: their shas only), so a branch
    that moves the pin to a commit on no branch there, as a shallow submodule's is, isn't either. HEAD counts only when its log (`logs/HEAD`) has a commit made there, or there is no log: a release's tag on no branch,
    checked out from what the clone brought, isn't work. No submodule: no git run
    for it. A link in a submodule's place, or above it, isn't gone into (git status names it; one to its own parent has no end). One that fails counts. Through `exec`: on a host too;
  - `ignored`: `status --ignored=matching`'s files and folders, but those under a `REBUILT` name at any depth
    (node_modules, dist, build, .next, target, .venv, coverage, `__pycache__`, .cache, tmp, log, .DS_Store) and those
    your checkout has the same (`same`: a folder all through; a file by size and time, else its bytes up to 16 MB), as
    `copyIncludes`' copies are. On a host every one counts (nothing is copied there), and none inside a submodule does.
  `unsavedWhy` puts it in words for a log (Archive on merge's, when idle's, a workflow's `stays`);
  `doctor` (the first-run screen's: git, `gh auth status`, `cloudflared` (optional; Welcome's ? says what for), which agents are on PATH, and each found one's `signedIn` (U4: its sign-in's file or Keychain item there, never read; an API key in the env; grok and opencode: unset));
  `health` (F63, daemon/health.ts; the user's, on this Mac): what needs attention, atop Settings: the doctor's quick checks
  (`agentsFound`, `hooksRun`, `hookFilesOk`, `keysLeft`; no git, no disk) and Telegram's and Slack's `notice`, each a line
  with the section and card that put it right, and what `readJson` or `writeAtomic` set aside in the last 30 days (R170, setAside.ts: names only,
  by kind; `path`: Show in Finder in place of Fix); kept 10 s, checked a minute after the daemon starts, daily, and as Settings opens;
  renderer SettingsHealth.tsx (`laki.healthOff`: what you dismissed, by `id`, which names the trouble),
  `doctorFix` (`laki doctor --fix`, the user's only: `refreshSkills` and `cliRefresh` as at a start, each saying what it
  wrote, then folderMove's `repairWorktrees`: `git worktree repair` for a worktree there that `brokenOf` calls moved or
  unlinked, a line each);
- A18, reuse or reap: an agent tab an agent opens in its own workspace is its helper (`parentTab`, addTab). `tabNew`'s
  `reuse` (`laki tab --reuse`, laki_new_tab's): resources.ts `helperFit` (an idle or asleep agent tab of that preset, its
  name or one starting with it, its model, mode (S84: `modeNow`, asleep `modeStart`) and sandbox when given; an agent's: one of its own helpers you never touched) gets the
  prompt (`send`, which wakes it), `{ ...tab, reused: true }`; none: a new tab. After a new helper, `helperTidy`: past
  `HELPERS` (3) idle ones of that parent, the oldest unused sleeps (none `userTouched`: core's `touched` marks a helper
  you typed in, messaged or answered; none that can't resume). `tabSleep` (`laki sleep`) from an agent: only a helper it
  opened that you never touched (rpcGates). Info's *Agents & helpers*: each agent with its helpers, Sleep idle helpers,
  Close finished helpers.
- U20, helper tabs: main.ts `tabNew` stamps `helper: true` (addTab) on an agent tab an agent opens in its own workspace
  (`parentTab`) or a bot opens (`byBot`, set by the dispatcher from the bot's call: anyone else's dropped). resources.ts
  `sleepy`: a helper you never touched sleeps after `settings.helperSleepAfter` (unset `HELPER_SLEEP_AFTER`, 5 minutes;
  never past `sleepAfter`, never with it off; 0: as the others; Settings › Resources › Idle agents' *Helpers after*),
  the others after `sleepAfter`; its chat kept, a look or a message wakes it. `tabSet { helper: false }` promotes one
  (its `parentTab` kept). The tab bar (TabBar.tsx, toolbar.ts `foldHelpers`, pure) folds a parent's idle, asleep or ended
  single-pane helpers behind a `.tab-helpers` chip (+N, their rollup) beside its tab: never the selected one, one waiting
  or at work, a promoted one, one in a split, or one whose parent is gone or folded; its menu: each helper's Open (wakes
  it), Promote to a tab of its own, Sleep now, and Close all finished (none you typed in). `fitTabs` counts the chip's 44px
  with its parent. Tested in `test/daemon.test.ts` (U20) and `test/units-more.test.ts` (`foldHelpers`).
- A17, laki consult: `tabConsult` (`laki consult`, laki_consult; consult.ts) runs aiOnce on that agent's profile (claude,
  codex, grok, agy, opencode; its model and effort when given, the model through core's `modelCheck`) with `cwd` the workspace's folder and `read` (claude's
  `--tools Read,Grep,Glob`; codex with no shell; an ACP agent with no MCP server and its asks refused; agy's own tools run as its settings allow, ponytail), S27: in the wrapper sandbox (wrapBox.ts `consultBox`: the workspace and its repo's git read, no other workspace's or project's files, nothing of the data folder but the call's own, no SECRET_HOME; no sandbox on this computer: a sandboxed caller's refused in rpcGates' `boxNo`), one prompt, one
  answer, its process group gone as it ends or as its caller goes (`gone`). Another workspace's: `crossAsk` first; an
  archived or SSH one refused. R60: on a Mac the sandbox hides the Keychain, so claude signs in as a sandboxed bot does (`claudeSignIn.ts` `boxSignIn`: a key of the env's, else
  the account's setup-token by a sentinel through `claudeProxy.ts`; `accountToken { account, token }`, the user's alone, Settings › Agents & profiles; `AccountView.boxToken`: one is kept); neither:
  `CONSULT_SIGN_IN`, before anything starts. Each kept (`ConsultRecord`: who asked, agent, model, prompt, answer, ms, cost, ok or why) in
  `<data>/consults/<ws>.json` (0600, the newest 50; the answer through share.ts `redact`; with a schema `schema: { tries, failed }`, counts alone: over 0 failed, Info's *schema failed*), a `consult` event; `consultList` reads them, newest first (Info's
  *Consultations*, the `consults` cap; an agent its own workspace's only: `OWN_READS`).
  `schema` (`--schema f.json`, the file read by the CLI; API 365): `shared/jsonSchema.ts` `askJson` asks for JSON only, checks
  it (`schemaErrors`: type, properties, required, additionalProperties, items, enum, const, bounds, anyOf, oneOf, pattern (node's vm, 100 ms), format's date-time, uri and email; `jsonIn` takes the
  whole answer, a json fence, or the braces), and asks once more with what was wrong, the question again (a one-off has
  no chat); the result adds `json`, `errors` ([]: it matched), `tries`, `first`. `laki ask --schema` runs the same
  through `askAgent`, its follow-up naming only what was wrong (the agent's chat goes on); exit 1 when it still fails.
- tabs and agents: `tabNew`/`tabClose` (a terminal's workspace, `term` or a Terminals one, goes with its last tab, closed or exited: core.ts `termGone`; a tab's name: `addTab`, `freeName` numbers it; an agent tab after the
  workspace's first, with a prompt, is `<agent>: <taskTitle(prompt)>` (`shared/types.ts`: its first words, no URLs, paths,
  flags or please), `titled`; one without takes its first prompt's words, `titleFrom`: claude's UserPromptSubmit `prompt`,
  codex's first notify `input-messages`, never a bare /command; in an untitled workspace
  (a workspace's `untitled`: made with no name or prompt, a Local one or a worktree's `ws-<tail>`; or a folder's own from
  before, its project's id; `wsSet` `name` sets it false; a workspace's `named`: you named it, `wsSet` `name` not from an
  agent (`wsSet` in `FROM`) or `wsNew` `named` with no `from` (the page's typed name, the CLI's `--name`): an agent's
  rename refused unless `asked` (`laki rename --asked`), `wsSet` `auto` (a Browsers page's title) passes it by), that prompt names the workspace instead and the tab keeps its
  agent's name; a new Local one is named the name given, else `taskTitle` of its prompt (the renderer's `nameOf` too); MCP's `laki_new_tab` takes a `name`), `tabSet` (name, color, `muted`; a name sets `titled`; `clip`: OSC 52, your answer for a shell tab, never an agent's), `send` (`mode`: `queue`, `steer` or `interrupt`, #4: core's `sendMode`, the CLI's and MCP's default `queue`; its result's `sent`, `steered`, `interrupted` or `queued` (how many), `tools.ts` `sentLine` in words; `enter: false`: into the prompt, no Enter, escapes dropped; refused while the agent asks something; an agent's
  (main.ts `agentSend`): to an agent's tab (`agent: true`), or a terminal of its own workspace, which is then the agent's
  (`agentCaller`, core's `agentTyped`; its keys through `input` too) until you send or type there (`youTyped`: keys with
  no escape), another workspace's terminal refused before any ask), `queueClear`, `queueSet` (the whole list: an edit, a
  reorder, a removal; `was` refuses one made over a delivery), `queueNow` (Esc into a running turn, 5 s for it to stop, then `deliver`; an asleep one, a restart's too, woken
  instead, its first one going as it settles; an ended one refused, as is a delivery that couldn't type);
  `answer` (`tab`, `n` or `pick` first/last: a waiting agent's menu, below; `label`: refused unless choice `n` still says that; `say`: *No, and say why*, with a no only (`shared/ask.ts` `sayable`): the tell-why choice (`TELL_WHY`) gets the words typed into the agent's box once its menu is gone (3 s; still up: never typed, the workspace's log says why), a plain no sends them with `send`'s `whenIdle` (the queue: after it took the no), core's `sayAfter`; at remote access's answer level 500 characters, with the no its menu shows only (rpcGates.ts `saysNo`, M14); the renderer's `useSayWhy` (Diff.tsx: the note button beside the no, ⌥-click, a long press, N; `bare`: a card of only *Allow* and *Deny* has it too) in Needs you, the Reader and the ask bar), `unread` (its ● again: `done`, until a look clears it);
- a race (`wsFan`: the `NewWs` fields and 2–6 `presets`, agents only, worktrees only): `wsNew` per preset, one after
  another, named `<name>-<preset>`, sharing a random `race` id (the sidebar's flag; the renderer's `Compare.tsx`);
- an issue (`wsNew`/`wsFan` `issue`: a URL or number): `fromIssue` (issueStart.ts) runs `gh issue view <ref> --json number,title,body,url`
  in the project; the prompt is the one given, then "Work on GitHub issue #n: title URL", then, fenced as outside text (F105), the body
  (8,000 characters at most) and its comments (pr.ts `issueRead`, the Issue tab's query; a GitLab's `glab issue view --comments`): no
  bot's nor hidden one's, the oldest 3 and the newest up to 12,000 characters, the rest counted; up to 5 pictures (GitHub's hosts, 5 MB
  each) in `images/`, their paths after it; `issueParts: { comments: false, pictures: false }` (`--no-comments`) leaves one out. The name `issue-<n>-<slug>`; the workspace keeps `issue`;
- a PR (`wsNew` `pr`: a URL or number; not local, not a race): `prHead` (`gh pr view <ref> --json …`; `ghSays` turns gh's
  failures into a line: not installed, signed out, not found), then `worktree add --detach` and `gh pr checkout <url>
  --branch <b>` in it, its git fenced as `SAFE_GIT` is (`gitFence.ts` `safeGitEnv`: `GIT_CONFIG_COUNT`, through `env` on an
  SSH host: no repo hook nor fsmonitor runs, a fork's PR's; so the spare worktree's checkout, move, switch and remove) (`b`: the head branch, a fork's `<owner>/<branch>`, likewise a PR of another remote's repo on its
  own branch: upstream's `feature` is `acme/feature` beside origin's; refused when a workspace or the repo has it
  checked out: "already checked out in workspace <id>", which the app offers to open). A prompt that names a PR
  (`prIn`, no `pr`: `fromPRLink`) only links it: the workspace keeps `linked` as `prUrl` and `prLinked` (`autoPR` skips it, the app shows no
  switches: its branch isn't the PR's; a local one too: `scanPRs` takes any workspace with a `prUrl`; a branch move keeps
  it, `moveBranch`: a review's `gh pr checkout`; any `prUrl` scans as the workspace is made). Not with `from` (a session
  another workspace's agent started: `laki new` in an agent's tab or one a shell tab runs (`$LAKI_TAB`'s kind or `runs`; yours
  in a shell isn't), an agent's `laki mcp`, by `$LAKI_WORKSPACE`; Laki AI's has none; `agentNoCmd` refuses its `cmd`
  and a command preset, as `tabNew` does for an `agentCaller` or MCP's `from`): its prompt's PRs are what it came from, only `related`, unless `link` (`laki new --link`, MCP's `link`; gh
  failing: refused) names the one it's about (`guessed` false: kept). Every other GitHub PR and issue the prompt names (`refsIn`; not an issue
  workspace's: the issue's text names any) goes to `related` (`relate`: once, any case, the newest last, 20 at most) and, unnamed, is `pr-<n>-<slug>` (gh failing: `pr-<n>`); the renderer sends no
  template name for one. The base is the PR's, the name
  `pr-<n>-<slug>`; the workspace keeps `prUrl`, which `scanPR` asks for until `syncBranches` sees another branch, and a
  fork's `fork` (kept by `wsFork`);
  a base with no local branch is `origin/<base>`;
- `settings.syncBase` (Settings › Git & worktrees; unset or '': off): `synced` before `worktree add` (not a PR's):
  `origin`, `git fetch origin <base>`, then the worktree off `origin/<base>` (`--no-track`: a push never goes to the
  base) and that as its `base`; `ff`, `git fetch origin <base>:<base>` first (git refuses one checked out or not a
  fast-forward: then as `origin`). A fetch has a minute; one that fails leaves the base as it was;
- a `wsNew` `base` (the page's, `laki new --base`, a scheduled task's; not a PR's) that isn't a commit here (`hasRef`,
  after `synced`): `origin/<b>` (`--no-track`) when origin has it, else refused, `base <b> not found in <project>`;
- `worktreeAdd` (`wsNew`'s and `wsRestore`'s `git worktree add`): `-c checkout.workers=0` (a worker per core) unless the
  project's `git config --get checkout.workers` says something (`ownWorkers`: read once per repo per daemon, by host and path, a host's
  there); one at a time per repo (`adding`: two at once race in git, one reading the other's half-written
  `.git/worktrees/<id>/commondir`); tested with a logging `git` in the rig's `$HOME/bin` (`test/worktrees.test.ts`);
- whole folders first (F7, `cloneDirs`, called by `copyIncludes`): `.laki.json`'s `clone` and, with `settings.cloneDeps`,
  `CLONE_DIRS` at the repo's root, each one `cp -cR` (Linux `--reflink=auto -R`), skipped when the worktree has the
  folder or a link leads out; one whose cp fails is removed again and the workspace's log says to install it (R134). The spare (`settings.spareWorktree`, `spareMake`/`spareTake`/`spareDrop`, `spareTick` every
  10 minutes): `<worktrees>/<project>/.spare`, detached at the checkout's HEAD with those files in; `wsNew` takes it with
  `git worktree move` and `git switch -c <branch> <base>` (not for a PR, a host, a repo with `.gitmodules`), then makes
  the next; any failure falls back to `worktree add`.
- out of Time Machine and Spotlight (`backup.ts`, macOS; `settings.tmExclude`, `spotlightExclude`, on for a new Mac
  install, off for one from before; an agent can't set them: `AGENT_SETTINGS_NO`): core's `excludeWs` after `wsNew` and
  `wsRestore` runs `tmutil addexclusion <worktree>` (the sticky per-item form: never `-p`), and `spotlightSet` writes
  `.metadata_never_index` in `worktreesOf(proj)` only when everything in it is Laki's worktrees or `.spare` and it neither
  is nor holds the project's folder (else `spotWhy`, in `laki doctor`). Turning one on or off (`settingsSet`'s
  `excludeAll`) applies it to every live local worktree (`removeexclusion`, the marker removed). Never the main checkout, a
  host's or a codespace's; a failure is logged, never thrown. Settings › Resources › Disk says how much is kept out (or, off,
  what worktrees take). Tested with a recording `tmutil` in the rig's `$HOME/bin` (`test/worktrees.test.ts`).
- files git ignores (`copyIncludes`, after `worktree add` in `wsNew` and `wsRestore`): `.worktreeinclude` (the repo's
  root) and `.laki.json` `copy` as gitignore patterns to `git ls-files -z --others --ignored`, copied from the repo with
  their mode; one already there stays, a source outside the repo (a link) or a destination outside the worktree is
  skipped; failures go to `daemon.log`, never fail the workspace; followed after (`copied.ts`: scans/disk.md);
- submodules (`subsInit`, in `wsNew` after the workspace is listed, before setup and its agent; a worktree on this Mac
  whose checkout has a `.gitmodules`, unless `config.submodules` is false: Project settings › Worktrees' *Check out
  submodules in new worktrees*, shown for the project view's `hasSubmodules`): worktrees don't share the checkout's
  `modules/` (each clones into `.git/worktrees/<id>/modules/`, seen on git 2.47), so each submodule is `git submodule
  update --init` with `--reference <common dir>/modules/<name> --dissociate` where the checkout has it (its objects
  copied, no alternates left; git still asks its URL what's new), then `--recursive` for theirs; `SAFE_GIT` (no hooks,
  no fsmonitor: `-c` reaches the submodules' own git); `LAKI_SUBS_MS` (10 min) for all of it. The time it took in the
  workspace's log; a failure there, in development mode's script logs (as setup) and a notice on the workspace, and its
  agent starts anyway. An SSH host's or a codespace's: not (their setup can);
- `wsNew` `noSetup` (a worktree; the new-workspace page's where menu › *New worktree, no setup*, shown for the project view's
  `hasSetup`: `projectConfig`'s setup; off each time, never in `LastNew` or a draft; `laki new --no-setup`, MCP's
  `no_setup`; a race's and a PR's too): no `runSetup`, so no marker (`settingUp` false: agents start at once),
  `copyIncludes` still, the creation log's `setup: skipped`; untrusted, `setupWait` as before (`projectTrust` copies
  only); the workspace's `noSetup` until `run` `script: 'setup'` (worktrees only, trusted only: Run ▾'s *Run the setup
  script*, `laki run <ws> setup`) runs it and clears it;
- Settings sync (settingsSync.ts; Settings › General › Sync's `SyncField`, `laki sync`): a clone in `<data>/sync` (not
  in a backup: `BACKUP_KEEP` is an allowlist; `state.sync`, the repo, branch, last sync and a conflict's mode, is this
  Mac's: dataBackup's `MACHINE`). `writeOut` puts `settings.json` (the settings without `LOCAL`/`LOCAL_KEYS`: paths,
  keys and env, accounts, remote access, tunnels, the outbound proxy, dev mode's folders, the webhook and Settings › Webhooks' hooks, With Laki closed's names, where windows sit, what was asked; sorted, 2-space, so two
  Macs' changes to different settings merge line by line), `workflows/` and `widgets/` (no `node_modules`, `.git`)
  there (S33: no link nor secret's file, `SECRET_FILE`: `.env*`, `*.pem`, `*.key`, either way, and `prune` leaves this Mac's, in an extension removed there too; every git there with `GIT`: no hook,
  fsmonitor nor symlink; `repo` refused with a leading `-` or a control character); `readIn` takes them back (`settingsSet` with a synced key the repo lacks as undefined, the folders replaced:
  `prune` removes what the clone lacks inside them too, as cpSync only adds; `scanWidgets`). R147: before Use the repository's, and before a pull that
  `removes` something here, `aside` copies the synced settings and folders into `<data>/sync-before-<time>` (0700, by `copy`, the newest 5; it fails:
  nothing is read in), answered as `aside`; R167: a folder here with a secret's file or a link in it where the repo has a file (`onlyHere`): refused before either, naming it; the first connect's `ask` has `lacks`: this Mac's workflows and extensions the repo hasn't. `syncSetup` (`repo`: owner/name or a git URL; `create`: `gh repo create --private`; GitHub's visibility
  through `gh repo view`, PUBLIC refused; off GitHub a URL is taken as yours) clones it (`gh repo clone`, the user's
  protocol); an empty repo gets this Mac's (`syncRun` push); one with `settings.json` and no `first` answers `ask`
  (Merge both or Use the repository's) and leaves nothing behind; `theirs` reads it in; `merge` commits this Mac's on an
  orphan branch (`laki-here`, through the secret check: a hit stops and throws unless `send`) and merges it with
  `--allow-unrelated-histories`, as a sync's merge. `syncRun` (`mode`:
  both, pull, push; `send`): `commit` (writeOut, `add -A`, then the staged diff's added lines through `secretsIn` and a
  secret-named JSON field's value (`SECRET_ENV`): any, without `send`: unstaged, `secrets: [{file, kind}]`, nothing
  committed or sent), then unless push `fetch` and `merge origin/<branch>`: a conflict sets `state.sync.mode` and
  answers `conflicts` (the files), left in the clone; else `readIn` and, unless pull, `push` (a rejected one: *Sync now
  or Only bring in first*). `syncResolve` (`undo`: `merge --abort`; the first connect's merge undone stops syncing: no common base, so a Sync
  now would put this Mac's over the repo's own; else no `<<<<<<<`/`>>>>>>>` left, settings.json
  parses, commit, readIn, push unless the mode was pull). R112: `state.sync.mine` is the commit made from this Mac's data;
  right before any `readIn`, `finish` writes this Mac's data out again on a branch from it (`laki-since`): what changed
  since goes through the secret check, is committed there and merged in (a conflict waits again, nothing here touched), and
  `hereKey` is the same as at that look, with no await before `readIn`. A merge not read in yet (a secret, a crash) is
  finished by the next `syncRun`; once read in, `mine` and `was` go before the push, so after a refused push the next sync fetches; `undo` goes back to `state.sync.was`, before the pull. `syncStatus` (`fetch`) says `theirs` (origin ahead) and `mine`
  (uncommitted or ahead). The five run one at a time (`one`: a status's writeOut mid-way through a sync's commit would
  send its folders half copied); `readIn` leaves a managed policy's settings out (`policySettings` refuses them). Git runs with `GIT_TERMINAL_PROMPT=0` (ssh as the user set it up), 2 minutes at most; a Mac with no
  git identity commits as Laki. The user's alone (gates.ts, agent no, remote no). `test/settings-sync.test.ts`.

F88: `state.claudeTokenAt` (claudeSignIn.ts `claudeToken`) has when each account's setup-token was saved, never the token; `tokenEnds`
is a year on. `tokensEnding`: health.ts' row from 30 days before (its id has the week), main.ts `clientExpiring`'s daily line from
7. Saved before 0.112: no date, so no warning, and Settings says *saved earlier*.
- No project's files (R190): each `scratch` workspace's plain files as `scratch/<id>/…` (dir.ts' `BACKUP_PART`), archived ones' too, the newest
  first, 200 MB in all unless `artifacts`, none it can't read (`left`: how many and how much stayed out; one that goes while tar reads fails nothing: `changedOnly`; the manifest's `counts.scratch`), without links,
  node_modules and .git (without its objects it's no repo). A restore puts each beside what's there: the same date is left, an older one
  goes aside, a newer one stays (said after the restart); the project's and workspaces' paths become this data folder's. Uninstall has a
  row of its own (`scratch`, deleted workspaces' folders too): kept unless picked, with `data` too.
- **Work no remote has** (R189, `daemon/workBackup.ts`; `dataBackup { work: true }`, `laki backup --work`, `settings.backupWork` for the
  weekly one, offered once): per project on this Mac `work/<n>.bundle`, `git bundle create … --not --remotes` of the refs with a
  commit of their own: `refs/laki/work/<ws>` (made for it by `archiveKeep`, dropped after, an earlier run's too), the workspaces'
  branches, `refs/laki/archived`, `refs/laki/trash`, and (R259) `refs/laki/unrestored`, `refs/laki/archived-head` and a live folder's detached commit
  no branch has (kind `head`: neither twice, nor once a branch or the archived files have it; an older Laki says no kind for the two); `work/manifest.json` has whose each is, the origin (no credentials), the root commits.
  A dry run: bytes by `rev-list --disk-usage`, and the uncommitted files `secretsIn` finds something in. A restore puts the folder in
  `<data>/restored-work`; `workRestore` verifies each bundle and fetches it to `refs/laki/restored/<set>/*` of the project with the same root
  commit (R260: several have it: `ask`, nothing of that set fetched until `to: { <set>: <id, path or name> }`; kept in `restored-work/chosen.json`; the manifest's `path` only orders them, and `workStart` wants the entry's `sha`), `workStart { id }` makes a workspace of an entry (`snap`: its files uncommitted again). A project that fails is named. R258: one backup or count at a time per
  repository (`inRepo`, by its common git dir), as each clears `refs/laki/work` first and last.
