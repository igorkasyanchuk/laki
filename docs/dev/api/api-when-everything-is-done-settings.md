- when everything is done (`settings.whenDone`: sleep, lock, shutdown; unset or off: nothing; Settings › Git &
  worktrees' *When everything is done*): core.ts `whenDone` at each view, beside `keepAwake`: armed by something going
  (an agent running or waiting, a live workflow run, a scheduled task or a workspace's late start due within the hour),
  then, once none is, the view's `whenDone` (`{ act, at }`: App's bar with Cancel, `settingsSet` `whenDone: 'off'`) for
  `WHEN_DONE_WAIT` (`LAKI_WHEN_DONE_MS`: tests'), anything going again cancels it; then `pmset sleepnow`,
  `pmset displaysleepnow` (the lock) or loginwindow's shut down, and the setting goes back to off. `settingsSet` refuses
  a value but those (one already saved is off); an agent can't change it (gates.ts' `AGENT_SETTINGS_NO`, with `doneCheck`,
  `recording`, `nextPrompt`, `keepAwake`, the tidies' `storageDays`, `archivedDays`, `imageDays`, `memoryCompact`,
  `updateCheck`, `updateDelay`, and the global ones of what `projectSet`'s `config` holds: `actions`, `templates`,
  `prPrompts`, `prBots`, `copyIgnored`, `copyUntracked`, `cloneDeps`, `spareWorktree`, `tmExclude`, `spotlightExclude`; nor a workspace's or project's `private`, `bgSet`, `sideNew`,
  `uiReset`, nor `wsSet`'s `important`, nor `updateIdle` while `updateCheck` is off or `updateDelay` set; remote access can: Cancel). Tested with a `pmset`
  in the rig's `$HOME/bin` (`test/resources.test.ts`);
- keep awake (`settings.keepAwake`, off unless true; Settings › Git & worktrees' *In the background*): core.ts
  `keepAwake` at each view (`changed()`): while a tab of an agent (`tracked`, or a shell's `runs`) is running or waiting,
  one `caffeinate -i -w <daemon pid>` (the screen may sleep; it ends with the daemon, a crash too); none found (not a
  Mac): said once. Tested with `test/fakes/caffeinate` in `test/resources.test.ts`;
- state: `ping`, `state`, `hook`, `watchLimits`, `shutdown` (`keep: true`: the pty host's terminals go on, R6), `settingsSet` (merged into `state.settings`), `termShells` (`check`?: Settings › Terminal › Shell's list, or one path checked), `apps` (installed apps a folder can open in, `APPS`, and browsers, `BROWSERS`, flagged `browser`: only for a file), `openIn` (an app id, `editor`: the one in Settings, or `default`: macOS's for the file, but one that would run, `LAUNCH` or executable, is revealed (L11); with a `file`, Finder reveals it and a terminal opens its folder);
- `worktreeList` (`project`: `git worktree list --porcelain`, each on a branch, its folder there, not the project's own
  nor any Laki workspace's, archived too, by realpath; this Mac's git projects) and `worktreeImport` (`project`, `paths`:
  each one listed as a workspace as it is, its folder's name its id, the project's `main` its base; no setup, nothing
  copied; `imported`: archive and delete leave its folder to `git worktree remove`, never `rmSync` (a forged
  `.git/worktrees/<x>/gitdir` may name any folder); refused from an agent, `AGENT_NO`): a project's ⋯ › *Import
  worktrees…* (panels.tsx `ImportWorktrees`);
- `projectClone { url, into? }` (U7): its progress to the windows as `cloneProgress { line }` (git's own last line, four a second at most), `git clone` of an `https://`, `ssh://` or `git@host:path` URL, `owner/repo` (GitHub's: `gh repo clone`, else https) or a repo's folder here, into `<into>/<name>` (unset: `~/code` when it's there, else beside the last project, else home), then `projectAdd`. Argv only, `--` before the URL, `protocol.ext.allow=never`; anything else (`ext::`, `file://`, `http://`, a leading `-`) is refused. A failed clone leaves no folder. Yours only (`FROM`, `AGENT_NO`).
- `projectNew { name, into? }` (#10): a folder under into (as projectClone's), `git init -b main`, a README and a first
  commit (the user's git identity, else Laki's), added; an empty folder already there is taken, one with files refused;
  yours only (FROM, `AGENT_NO`, `REMOTE_NO`). `files`' `ignored` (what git ignores too: `ls-files --others --ignored
  --directory`, a wholly ignored folder one entry ending in /) and `under` (such a folder's entries, one level: Files'
  Show ignored files). `secretAsk`'s `fields` (#7: 2 to 8, `name[:plain]`, one card, `{ paths }`; `secretGive`'s
  `values`). `presence { idle, locked }` (#1: the app's powerMonitor every 15 s; phone.ts `atMac` holds pushes).
- `uiDo` (Q13, Laki AI's `laki_ui`; OPEN, as `tabFocus`): `do` show (`tab`, or `ws`: its agent tab, else its first;
  archived refused), link (a `laki://` link, 500 characters at most: links.ts `parseLink` routes it, select and fill in
  only), full_screen (`on`, unless false), panel (`UI_PANELS`, `none` shuts it), close; broadcast as `ui`, App's
  `uiRef` does it (`selectTab`, `setLink`, `toggleFull`, `showPanel`, `setDialog(null)`).
- `stopAll` (U8; `tab`: that one only, Laki AI's `laki_stop`, Q12): every agent tab whose turn is under way gets Esc (its own interrupt, as `longStop`); nothing is killed; a tab with a queue gets `queueHeld`, and `deliver` skips it until `queueResume { tab }` (the queue strip's *Resume queue*) or the queue is cleared. `dndSet { minutes | until | on | off }` (no length: `settings.quietMinutes`, else 60; `on`: until `off`, a week at most, `open` in the view: `laki quiet on`, macOS Focus's Shortcuts automation): Quiet (was Do not disturb; the menu bar's menu, ⌘K, `laki quiet`, Settings › Notifications), `state.dnd` (`since`, `until`, the PRs as it began, a log of turns that ended and asks, a tab's last of each); the view's `dnd: { until }` has the window's `notify` (api.ts `setQuiet`) send nothing but an ask's or an alert's card, and `phone()` push only an important workspace's ask. `dndTick` (20 s) or `off` ends it: `dndDigest`'s lines (what waits still, what finished with its first line, the PRs whose state or checks moved) are kept as `state.digest` (`{ since, until, rows: { kind: 'wait' | 'done' | 'pr', ws, tab?, name, text }[] }`, the view's `digest`; Recording mode drops a private workspace's rows): Shown.tsx' `DigestCard` in the window's corner, grouped, a row opening its tab, until `dndSet { seen }` closes it; no rows, no digest (no card, no notification). App notifies once as it ends (tray.ts `quietSummary`'s counts, a click opening Needs you: `NEEDS` as the tab). While on, the badge sends `quiet` (the until) to main: tray.ts `trayBitmap(state, { quiet })` slashes the mark, `trayTip` says until when, the menu's *Quiet* submenu (`quietChoices`, ⌘K's too) turns into *End Quiet*; api.ts `notify` lets only `quietLets` cards through. `stopAll` and `dndSet` are yours only (`FROM`, `AGENT_NO`).
- `splitPlan { ws }` (X9, `laki split <ws> --dry`; files.ts, `shared/split.ts`): a plan to split a workspace's diff into a
  stack of small ones, read only. files.ts lists what changed against the base (`git diff --numstat --no-renames`, new
  files too) and reads each code file (1 MB, 2,000 files at most; a link out of the worktree and a host's files: not
  read) for the changed files it imports (`importsIn`, `importPath`: JS/TS relative imports); `splitPlan` (pure) puts
  docs and config first, tests last, code by how deep its imports of other changed files go (a circle of imports stays
  together: Tarjan), then merges neighbours until none is under `SPLIT_MIN` (40) changed lines and there are `SPLIT_MAX`
  (5) at most; each layer says which earlier ones it builds on (`needs`). An agent: its own workspace's only
  (`OWN_READS`); never a trusted client's or Telegram's. `test/split.test.ts`.
- `wsSplitApply { ws, layers? }` (X9b, `laki split <ws> --apply`, Ship's *Split into stack…*; stack.ts): the plan made, a
  committed local worktree only. Its commits first, in a scratch index (`GIT_INDEX_FILE`: read-tree of the layer before,
  `update-index --index-info` from `ls-tree HEAD`, write-tree, commit-tree): the source's worktree, index and branch stay as
  they are; the last one's tree checked equal to HEAD's before anything is made. Then `wsNew` stacked on the one below each
  (`preset: 'none'`, `noSetup`), its branch reset to its commit; a failure removes the ones made and their branches.
  `layers`: the caller's grouping, each changed path once. The user's only.
- `wsUpdate { ws, how?: 'rebase' | 'resolve' | 'continue' | 'abort' }` (F8): resolve, continue and abort act on a paused rebase, merge, cherry-pick or revert (the view's `gitOp`, pr.ts `gitOps`/`opOf`; none: refused): resolve tells its agent the conflicted files (fenced as data, `{ told }`), continue and abort run `git -c core.hooksPath=/dev/null <kind> --continue|--abort` with `GIT_EDITOR=true` (an editor in Laki's environment would wait; 2 min at most) (`{ continued }`, `{ aborted }`) after `gitGuard` and not under another agent's turn. Otherwise refused while another agent's turn is under way in it (git would move HEAD and files under it); a worktree's base merged into its branch when `git merge-tree --write-tree` says that's clean, or has no answer (an old git: a merge that then conflicts is aborted) (`{ merged }`), else its agent is told to merge it in and resolve the conflicts (`{ told }`, queued while it works); `rebase`: `git rebase <base>`, aborted and put back when it stops. No fetch, no push. `Stat` (the view's `stat`, `wsStat`) has `behind`, `ahead` and `clean` while the base (as this clone has it) is ahead: `rev-list --left-right --count base...HEAD`; not clean, `conflicts` too (#C1, files.ts `mergeCheck`: `merge-tree --write-tree -z --name-only` and its messages, NUL separated; each `{ path, places, kind }`, places the conflict markers in the tree it wrote (`cat-file -p <tree>:<path>`, one at least), kind by its CONFLICT message: rename, delete/modify, else content; 50 at most, `conflictsMore` past them; kept while HEAD and the base stay, no new timer). `prFix`'s conflict message and `wsUpdate`'s tell name them (pr.ts `conflictLines`, fenced as data, a control character shown as `\xNN`). An agent: its own workspace's only.
- projects and workspaces: `projectAdd`/`projectRm`, `projectSet` (name, config, `color` (`TAB_COLORS`, shared/types.ts)
  and `icon` (an `ICONS` name or icons.ts `emojiOf`'s emoji): '' (a color's `none` too) clears one, anything else is
  refused before any change; the project's ⋯ › *Color* and *Icon…*, Settings' `ProjectSection`; F14's `allow`: its
  auto-answer rules, the whole list, each through shared/ask.ts `rulePattern` (else refused whole), refused to agents
  (`agentNo`) and remote access (`remoteNo`) and under a managed policy's `allowRules: false` (policy.ts; the view's
  `managed.allowRules`); F15's `alwaysAsk`: path globs (50 at most), the whole list, refused to agents and remote access
  (shared/ask.ts `alwaysAskOf`: a matching ask's runtime `held`, the view's `tab.held`, never `autoAllow`'s; `always.ask`
  cap); `answer` (the user's: main.ts) counts toward askStreak.ts' suggestion, `turnUndo`, `turnRewind`, `hunkUndo`,
  `fileUndo` and a failed Done check (verify.ts) call core's `streakReset`; `notes`: the user's Markdown, the
  project's ⋯ › Notes (`ProjectNotes`, panels.tsx), its page and Settings, left out of MCP's and `ls --json`'s state; `memory`:
  the project page's Memory, the whole list (the user's `MEMORY_MAX`, refused past it unless it had more; agents'
  `auto` ones, the newest `MEMORY_MAX`), likewise left out of MCP's state (MCP's `laki_memory` reads it); `seps`: the sidebar's groups (the app's word: a
  named head over the workspaces up to the next one, its count beside it; a workspace dropped on it goes first in it (its top
  third: before it), `RowDrop` `into`, from `data-head`; a workspace's menu › *Move to group* (App's `groupItems`):
  first in one, or *Out of its group* (before the first), a submenu; groups are made only from the project's ⋯, at the top), each with a `color` of `TAB_COLORS` or none and a `template` (a prompt template's name: the new-workspace page opened from the group starts with it; none set: with no template, never the last one used) and a `sort` (`WS_SORTS`; unset: the project's), and the project's own `sort` (unset: manual; App's `sortedRows`: each group's workspaces in its sort, rows unchanged; last active: `laki.active`), and `rows`: their ids and its workspaces' in order; no seps, no rows), `reorder` (projects or workspaces by id; with a sep's id, its project's `rows` too), `wsSet` (color, `muted`, `important`: its agents' asks and finishes as cards on screen, `pinned`: the sidebar's Pinned, above the projects; `railPin`: the rail's quick access, the time
pinned (their order), refused past `RAIL_PINS`, 5), `projectFile` (the repo's `.laki.json`), `branches` (`main`: origin's
HEAD, else main or master: the new-workspace page's base unless picked), `wsNew`/`wsRm` (`dropArtifacts`: its storage
deleted, not kept)/`wsArchive`/`wsRestore`/`wsFork` (one git worktree change at a time per repo: core's `worktreeDo` queues each
add, remove, move, prune and repair, gitTidy's prune too; only the git call, never a teardown or setup around it); `keptList` (C5: deleted workspaces' kept artifacts, `KeptArts`,
newest first), `keptOpen` (`dir`, `file?`, `finder?`), `keptRm` (`dir` or `all`); `signIn` (A2, C6: a signed-out tab's band: `act` open, its login in a script tab; send, restart and send its message; dismiss; the user's only; the view's `tab.signedOut`; the `turn` event's kind `signedout`);
- `wsNew` in a folder (or `local`) whose own workspace is there: an agent other than none, or a prompt, makes `another`
  beside it (named by the prompt's first words); none gives it back as it is (scheduled tasks' `local`). In development
  mode each step goes to `devLog('new', …)` (Settings › General › *Creation log*) and, once it has an id, the
  workspace's own log; `spawnTab` logs each tab's command line there;
- project memory: `memoryAdd` (`project`, `text`, `auto`: unset an agent's, `MEMORY_AUTO_LEN`; `tab`: `by`, the agent and
  its workspace; the same text again dated anew; the oldest learned one past `MEMORY_MAX` goes; the user's, `auto`
  false, refused past it and from an agent's tab: main.ts' `agentNo`), `memoryRm` (a learned one only); the CLI's `laki memory`, MCP's `laki_memory` and
  `laki_remember` (not Laki AI's: its `laki_memory_write` keeps the user's). `memoryNote` gives both lists to claude and
  codex at every start with Laki's note (the preset's `laki`), each item cut at 2,000 characters, the newest within
  40,000, and how to add to it (claude's settings allow `laki memory add .` and `rm .`); before them *Global memory*
  (`settings.memory`, Settings › Global memory: the user's own items only, the newest within `MEMORY_GLOBAL`, 20,000);
- `quickNew` (`kind` shells or browsers, a browser's `url`; the sidebar's + › Terminal and Browser): the `Terminals` (`load` renames a `Shells` from 0.7) or
  `Browsers` project (`kind`, your home folder, `git: false`; made by the first one; never the home folder's own
  project: `projectAdd` and `findProject`'s path match skip it), then `wsNew` `local` `another` named `terminal <n>` (a
  shell tab; with `project`, a project's or group's + › Terminal: in that project's own folder, `place` as `wsNew`'s) or `browser <n>` (no tabs, the workspace's `browser`: the page, `URL_OK`, http(s) or about:blank; `wsSet`
  `browser` and `name` follow the page and its title); one at a time (`quick`: two clicks would pick the same id);
- an action's `slug` (`RunAction`, `shared/types.ts` `actionSlug`): `slugActions` keeps every one unique across
  `settings.actions` and each project's `config.actions` (at `load`, for older ones; in `settingsSet` and `projectSet`, the
  list just saved yielding to the others: one without gets its name's, a taken one `-2`); Settings' `ActionsField` shows
  it, a new card's following its name until typed (`fresh`), and flags one another list has (`taken`);
- `wsNew`/`wsFan` `place` (`placeWs`, as a drag would: `top`, first in the project, or a sep's id, first under it; a
  race in its order; none: last, as the CLI's and scheduled runs are);
- the board's to-dos (`state.todos`, `view.todos`; a project's go with it): `todoAdd` (`project`, `text`, `images`:
  `imageSave`'s and `fileSave`'s paths only, 10 at most, after the text in the prompt as it starts; the board's `Thumbs`,
  a file's `FileChip`), `todoRm`;
- `noticeShow` (as `alertShow`, and `to`: a tab, `@name` or `<workspace>[/<tab>]`, a workspace without an agent the
  workspace; not refused with no app connected): `laki notice`'s card in the app's windows (the `notice` event, with
  `to: { ws, tab?, name }`), kept until answered or closed and sent to each window as it connects; `alertAnswer` answers
  or closes it (`{ ok }`, `alertDone` to every window).
- `alertShow` (`text`, `title`, `choices` up to 6; `from` the caller's tab; refused with no app connected): `laki alert`'s
  card on screen (the `alert` event; App's card, a browser's dialog); with choices it resolves as `alertAnswer` (`id`,
  a `choice` of its own, or none: closed; refused from an agent) comes, else `timedOut` after `ALERT_WAIT`, then the
  `alertDone` event (daemon/alerts.ts). One without choices from a tab (`tells`) goes (`alertDone`) once a focused
  window's `view` shows that tab (`alertsSeen`, main.ts' `view`). Laki AI's (`aiRpc` adds `by: 'ai'` and its `chat`):
  refused unless ai.ts `aiMayAlert` (its chat's last message or *Your instructions* say alert, or `settings.ai.alerts`).
  An alert card's text is Markdown (ask.ts: `lineBreaks`, `markdownHtml`, `imgsAsLinks`; its links through main's
  window-open handler to the browser); any other card's (an ask's command beside its Allow) stays as written. `timer`'s `important` (Laki AI's `laki_timer`): a timer that ends as a card.
- the calendar's reminders (`settings.calendar`, on unless false; off: refused, none in the view; done ones in it for 92 days, `REMINDERS_DONE`): `reminderAdd` (`at`: ms or
  `when.ts` `parseAt`'s words, or words that repeat (`whenOf`: its next time and `every`), `every`, `text`, `ws`, `project`, `by`; `REMINDERS_MAX`), `reminderSet` (`text`, `at`: moved later, it
  rings again; `done`; `ws`; `important`, on add too: it rings as a card on screen, on its `reminder` event), `reminderRm`, `reminderTick` (every 30 s and as the first client connects; with no client
  it waits): each due one not `fired` or `done` broadcast once as a `reminder` event (`reminder`: its id, never `id`),
  App's notification and toast; the CLI's `laki remind <when> <text> [--ws]` and `laki reminders [rm|done <id>]`, MCP's
  `laki_reminder` (agents' and Laki AI's: add, list, done, rm);
- the laki command for any shell (`daemon/cliLauncher.ts`; Settings › General › Developer, `CliField`, with the CLI reference and agent skill links): `cliState` (`path`: Laki's launcher,
  `CLI_MARK` in it; `current`: its paths this install's; `onPath`; `other`: another laki first on PATH; `to`: where an
  install goes), `cliInstall` (the launcher, `LAKI_CLI`, in the first writable of `cliSpots` with no other `laki` there, a link too (never
  written through): `/opt/homebrew/bin`, `/usr/local/bin`, else `~/.local/bin`, made; none: refused; `LAKI_CLI_DIRS`: tests' own), `cliRemove` (only one with `CLI_MARK`);
- Uninstall Laki (B3, uninstall.ts; Settings' `UninstallField`, `laki uninstall`): `uninstall` (`data`, `worktrees` (Laki's own, never an imported one): their
  rows picked; `run`: removed; `stop`: the daemon too, now, after its answer: an `uninstalled` event (`cask`) first, which
  the app's window hands to main: no daemon again, a dialog, the app to the Trash or brew's command copied, quit).
  `{ rows: UninstallRow[] }`, in order cli, skills, daemon, worktrees, data, next; a launcher or skill is this Laki's
  when it names `LAKI_HOME=<this data folder>` (else kept: another build's). The worktrees (each worktree workspace's
  folder, then `git worktree prune` in its repo) and the data folder (but its `worktrees/` unless picked; Laki AI's
  Keychain items) go in main.ts' `shutdown` (`wipe`), after the sessions end (each killed terminal's exit, the pty host's
  frames written out and the last log lines: `stopGrace`, 1.5 s at most while terminals or agents end (agy prints its
  resume id as it goes; `LAKI_SHUTDOWN_MS`, the rig's 300), else 300 ms). The user's only, never remote;
  `test/uninstall.test.ts`;
- W10, a workflow shared as a clean file (shared/workflow.ts `flowPortable`, `portableInputs`, `portableFill`, `flowSummary`): `flowExport` (a workflow's ref: `{ name, id, text, changes, inputs }`: a header comment with the Laki, `PORTABLE_V` and the inputs; secrets by shared/secrets.ts' shapes (and any URL token) as `{{secret_n}}`, paths under the project's folder or home `{{root}}`-relative (no project's: the home folder's, `{{home}}`), a project's id or name `{{project}}`, a profile of Settings' in an `agent:` line `{{profile}}` with its agent kind; no name the file uses already), `flowImport` (`text`: its `name`, `inputs`, `summary`, `problems`; a parse problem throws `not a workflow Laki reads: …`; nothing saved or run), `flowImportSave` (`text`, `inputs`: each filled (a project's id: its name; a profile of that agent; a root and home a full path; one line each), parsed, saved as yours by its name's slug, then `flowPause` off: `imported: …`). The user's (AGENT_NO); a phone may export and read, not save (REMOTE_NO); the page's ⋯ › *Share…* and New › *Import…*, `laki flow export|import`;
- `flowWaitEnd` (`id`, `act`: `continue` or `cancel`): a workflow run waiting for a time (W9, a wait block's `timer`) goes on now by pass, or stops; the user's and a phone's, never an agent's (AGENT_NO) nor an answer-level page's;
- Artifacts' network (S18, shared/artHosts.ts; main.ts `artifactPage`'s CSP): `artifactHosts { ws, path, wt? }` (an HTML
  page's https hosts its CSP blocks, `{ blocked: { host, loads: { script?, style?, font?, image?, media? } }[], allowed }`,
  read from the file as it would be served) and `artifactAllow { ws, path, wt?, hosts }` (*Allow for this report*: names
  on the internet only, `artHostOk`, 50 at most; kept in memory by page, 500 pages, until the daemon restarts); both in
  FROM, `AGENT_NO` (an agent's page can't widen its own CSP), `REMOTE_OK` and answer level (the phone's viewer). Always:
  `settingsSet { artifactHosts }` (names only, lowercased, once, 200; `AGENT_SETTINGS_NO`).
- Backup and restore (dataBackup.ts; Settings › General › Backup's `BackupField`, `laki backup`, `laki restore <file.tgz>`):
  `dataBackup` (`file`, a full path, never one already there): the system's `tar -czf`, the archive 0600: `manifest.json`
  first (`laki`, `stateV`: core.ts' `STATE_V`, `made`, `counts`), then `state.json` (the state in memory, without
  `remote`, `remoteDevices`, `tunnels`: this Mac's), and dir.ts' `BACKUP_KEEP` (notes, To-dos, plans, workflows,
  widgets, Laki AI's chats, prompts.json, review-notes: the Review tab's unsent comments, `counts.reviewComments`),
  `*.tmp`, `*.broken-*` and `._*` left out; an allowlist, so nothing of `DATA_SECRETS` but state.json, notes, prompts,
  the AI chats and review-notes goes in (DATA_SECRETS is what an agent's Read never reads, not what a backup leaves out).
  Not `turns`: their refs (`refs/laki/turns/*`) live in each repo, so an index copied without them would offer rewinds
  that fail; the help, Settings and the restore sheet say they stay on this Mac. `dataRestore` (`file`, `dryRun`, `force`):
  its names listed first (only the manifest and `BACKUP_KEEP`'s, none absolute or with `..`), then its entries' types
  (`tar -tvzf`'s first letter: plain files and folders only, a link, a hard link, a FIFO or a device refused before any
  extract; `drop` after it stays), extracted into
  `<data>/.restore-…`, links and other non-files dropped (`dropped`), a manifest with a higher `stateV` refused, refused
  while `agentsBusy` unless `force`; `{ dryRun?, manifest, rows: { what, now, backup }[], dropped, aside }`. Not a dry
  run: the daemon stops 200 ms after its answer and `shutdown` calls `apply` last (the daemon.lock kept till then): each
  `BACKUP_KEEP` name moved into `aside` (`<data>/backup-before-restore-<time>`), the backup's moved in, this Mac's
  remote access and tunnels written back into its state.json (`moveIn`); a step that fails puts back each one moved,
  last first (`{ name, hadOld, hadNew }`: the backup's to the stage, what was here from aside), logged, so the data is
  as it was (`test/backup-auto.test.ts`). The user's only (AGENT_NO, REMOTE_NO, ANSWER_NO;
  `backup` cap); `test/cli-more.test.ts`; `usage-days.json` (the Usage page's days) in `BACKUP_KEEP` too.
  **Weekly** (#B2): `settings.backupEvery` (`weekly`; unset or `off`: none) and `backupDir` (~ is home), the user's alone
  (AGENT_SETTINGS_NO, REMOTE_KEYS' `backup.*`; a client has no settingsSet). `backupTick` (main.ts' ticks, hourly;
  `LAKI_BACKUP_MS` is both the tick and the week, tests'): once the newest `.tgz` in the folder is that old,
  `dataBackup` into `laki-weekly-<YYYY-MM-DD-HHMMSS>.tgz`, `state.backupLast { at, file, bytes }` (this Mac's: MACHINE,
  out of archives; the view's `backupLast`), then all but the newest 4 matching `WEEKLY` removed, nothing else. A
  failure: a daemon.log line and a notice, a day apart at most. `dataBackup`'s RPC then `weeklyOffer`: once
  (`backupOffered`), when `backupEvery` was never set, a notice with Every week (the Mac's) or No; Every week sets it
  on, into that backup's folder. `test/backup-auto.test.ts`.
- memory's compaction (`daemon/memory.ts`): `memoryCompact` (`project`: its learned memories, never the user's, to Laki
  AI's model through `ai.ts` `aiOnce` (OpenRouter's `aiComplete`, or `claude -p`/`codex exec` with no tools), back as
  `{memories: [{text, from}]}`; an answer that isn't one, empty or longer changes nothing; what changed meanwhile
  stays (learned since, pinned as yours, edited: only the ones still as given are replaced); the project's `compacted`, a line in `<data>/memory-compact.jsonl` with the texts before and after),
  `memoryCompactLog`, `memoryTick` (every 30 minutes, unless `settings.memoryCompact.on` is false (Settings › Global memory's *On its own*, on by default: it sends them to Laki AI's model; `load` makes a choice saved before 0.29, 0.24's `off` or an object without `on`, off; Settings always saves `on`) and Laki AI on and able to answer (OpenRouter: a key): every
  `memoryCompact.days` (`COMPACT_DAYS`, 7; 0: only when full) since the last, or the oldest learned one, and as the learned
  ones reach `MEMORY_MAX`, unless the last run left them full: then by days); Project.tsx' Memory tab: *Compact now*, the last run, Log;
- `wsPeek` (a worktree's `dirty`: `git status` lines, `ahead`: commits not in its base, `unpushed`: of those on no remote;
  a git that fails, a local, archived or gone one: none of it; `subs`, `ignored`: `unsaved`'s, below, only when there are
  some): what App's `rmFacts` puts in the delete question (ui.tsx `ask` `facts`, `.ask-facts`; each line's `tone` and
  `chip`, and text.ts `rmVerdict` over them; `peekFacts`: the *Submodules* and *Ignored files* lines), waited for 1.5 s at most;
- `wsArchive` keeps a local worktree's uncommitted work first (files.ts `archiveKeep`: its tree as a commit at
  `refs/laki/archived/<ws>`, none when it equals HEAD's, an older one dropped then; `wsRestore`'s `archiveBack` restores it
  into the new worktree (the branch moved meanwhile: `cherry-pick -n`, its changes on top of the newer commits, a
  conflict's markers left and the ref kept) and drops the ref, `dropWs`' `archiveDrop` drops it with an archived one). `ifClean` is forced for an agent's call
  (main.ts), the CLI's without `--force` and a workflow's Archive (which fails the block). The CLI's `rm` without
  `--force` asks `wsPeek` first, from a Laki tab too, and stops on uncommitted paths or commits on no remote.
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
  `{ dirty }`, the count of all it'd lose, with `subs` and `ignored` when there are some. core.ts `unsaved`: status'
  lines (`--untracked-files=normal`, whatever your config says), and what `noNested`'s status doesn't count:
  - `subs`: the submodules (the worktree's index's gitlinks, checked out) with uncommitted work. `SUB_STATUS` asks
    without the submodule's own config or hooks, which an agent can write: git under a temp git dir of Laki's (only a
    `HEAD`, the recorded commit), with `GIT_WORK_TREE` the submodule, `GIT_OBJECT_DIRECTORY` its objects and a copy of
    its index (one git can't read: `read-tree HEAD`); `-c` flags over its config would leave its `filter.*.clean`.
    One that fails counts. Through `exec`: on a host too;
  - `ignored`: `status --ignored=matching`'s files and folders, but those under a `REBUILT` name at any depth
    (node_modules, dist, build, .next, target, .venv, coverage, `__pycache__`, .cache, tmp, log, .DS_Store) and those
    your checkout has the same (`same`: a folder all through; a file by size and time, else its bytes up to 16 MB), as
    `copyIncludes`' copies are. On a host every one counts (nothing is copied there), and none inside a submodule does.
  `unsavedWhy` puts it in words for a log (Archive on merge's, when idle's, a workflow's `stays`);
  `doctor` (the first-run screen's: git, `gh auth status`, `cloudflared` (optional; Welcome's ? says what for), which agents are on PATH, and each found one's `signedIn` (U4: its sign-in's file or Keychain item there, never read; an API key in the env; grok and opencode: unset));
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
  `answer` (`tab`, `n` or `pick` first/last: a waiting agent's menu, below; `label`: refused unless choice `n` still says that; `say`: *No, and say why*, with a no only (`shared/ask.ts` `sayable`): the tell-why choice (`TELL_WHY`) gets the words typed into the agent's box once its menu is gone (3 s; still up: never typed, the workspace's log says why), a plain no sends them with `send`'s `whenIdle` (the queue: after it took the no), core's `sayAfter`; refused at remote access's answer level (main.ts `ANSWER`); the renderer's `useSayWhy` (Diff.tsx: ⌥-click, a long press, N) in Needs you, the Reader and the ask bar), `unread` (its ● again: `done`, until a look clears it);
- a race (`wsFan`: the `NewWs` fields and 2–6 `presets`, agents only, worktrees only): `wsNew` per preset, one after
  another, named `<name>-<preset>`, sharing a random `race` id (the sidebar's flag; the renderer's `Compare.tsx`);
- an issue (`wsNew`/`wsFan` `issue`: a URL or number): `fromIssue` runs `gh issue view <ref> --json number,title,body,url`
  in the project; the prompt is "Work on GitHub issue #n: title", the URL, the body (8,000 characters at most) and the
  prompt given, the name `issue-<n>-<slug>`; the workspace keeps `issue`;
- a PR (`wsNew` `pr`: a URL or number; not local, not a race): `prHead` (`gh pr view <ref> --json …`; `ghSays` turns gh's
  failures into a line: not installed, signed out, not found), then `worktree add --detach` and `gh pr checkout <url>
  --branch <b>` in it (`b`: the head branch, a fork's `<owner>/<branch>`, likewise a PR of another remote's repo on its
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
  folder or a link leads out. The spare (`settings.spareWorktree`, `spareMake`/`spareTake`/`spareDrop`, `spareTick` every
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
  skipped; failures go to `daemon.log`, never fail the workspace;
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
