### Resume

Settings › Terminal › *Shell* (`settings.termShell`, core.ts `termShell`, `termShellOk`): a local shell tab starts that
shell with `-l` and `$SHELL` set to it; every other tab (agents, setup, dev, script, ship), the editor command, Done
check's and workflows' commands and teardown stay on the login shell (`shell`). Only shells whose quoting Laki knows
(`shared/shells.ts` `SHELL_KINDS`: the POSIX family, fish, nu), an absolute path that is an executable file; checked in
`settingsSet` only as it changes (Settings sends every setting back, one gone since too). Gone at a tab's start: the login
shell, daemon.log's line and once a run a notice. `termShells`: `/etc/shells` and `SHELL_DIRS`' shells that run, the
login one, or `check` one path (Settings' picker checks before it sets, so a bad one never holds back the rest). The
user's alone: AGENT_SETTINGS_NO, REMOTE_KEYS.

`state.json` keeps projects, workspaces, tabs and resume ids (stateSave.ts. `save` marks it changed and writes once `SAVE_MS`, 80 ms, later (one unref'd timer: a burst of hooks or a scan is one write); E81: that write is made on the thread (compact: `envJson` without indents; the same text as the last: none) and opened, written and synced off it (`writeLater`), one at a time and one more waiting (`queue`), renamed on the thread only while it's the newest (`gen`); `laki doctor` says its size and times (`saveSaid`). `saveNow` is all on the thread, at once. main.ts' `call()` waits for `saveFlush` after every RPC but `SAVE_LATER`'s busy ones (hook, input, resize, seen…), so an answer means it's on disk; `saveStop` at shutdown, before a restore's state.json moves in, and a crash's flush; a write over 20 ms counted, logged once a minute with the worst; `saveBurst` is a test's (inRig). `saveNow`: `v` stamped (`STATE_V`), fsync, rename, the folder
fsynced; `load` copies one that reads as today's `state.json.bak-YYYY-MM-DD` when that isn't there yet (R7: one a day,
the 7 newest kept; R117: `backupToday`, stateSave.ts, hourly too with the tidy, the file as it's on disk, not while a save
fails), and moves one that doesn't to `state.json.broken-<ms>`, then loads the newest backup that reads (`newestCopy`, then
0.47's `.bak`): never empty over it. One that's gone while a copy is there loads it the same way (R117), saved at once, with
a notice of the copy's date; no file and no copy: a first start). One with a higher `v` than this build's (a newer Laki's) is copied to `state.json.v<N>` before the first
save, and the view's `newerData` puts a bar over the main area. The other stores (R7, conn.ts): `writeAtomic` writes a
temp file of its own (pid and random), fsyncs it, renames it over (a link followed; 0600 unless a mode is given, `SHARED`: the mode there kept, a new one 0644, for the
user's own files: specs and brainstorms, a storage folder's canvas and links, workflow and extension files, the editor's
saves; main.ts narrows Laki's own files an older daemon left 0644, once at start) and fsyncs the folder: AI chats, prompt history, workflow files, extension files and the editor's saves go through it. `readJson` sets
aside one of Laki's own stores that won't parse (`OWN`: the data folder's JSON files, `notes/`, `ai-chats/`,
`widget-data/`, `turns/`, `review-notes/`, `consults/`, a bot's own JSON files) as `<name>.broken-<ms>`, logged once; R148: one there that can't be read now (no permission, too many open
files) is none for that read, and the next `writeAtomic` keeps it as `<name>.unread-<ms>` first; a shared board (mailbox.ts) refuses instead; any other file (an account's `.claude.json`, a repo's
`.laki.json`) is only read. `ai-calls.jsonl` and `memory-compact.jsonl` rotate as `daemon.log` does (`rotateLog`). `daemon.log` goes to `daemon.log.1` past 10 MB when a daemon starts and every 30 minutes while it runs (conn.ts `rotateLog`, main.ts' `logTick`: copied and cut there, since the daemon's stdout holds it open). A full disk (R4): core.ts `save` catches `ENOSPC`/`EDQUOT`, keeps the state in memory, sets the view's `diskFull` (`{ free }`: App's bar over the main area, to Settings › Resources) and tries again at each save and every 30 s (`diskTick`). Any other failed write (a read-only folder, `EACCES`, `EIO`) the same, as the view's `saveErr` (`{ code, message }`: a bar with *Retry save*, `saveRetry`); `saveNow` says `true` or `false` and never throws. A last write that fails as the daemon stops (`saveStop`) is said on stderr and in the log, and the state dumped as `state.json.unsaved-<ms>.json` beside it, else in the temp folder; `worktreeAdd` refuses under 500 MB free (`roomFor`, `statfs`). The app's main process has its own `app.log` beside it (`logLine`: uncaught errors, a renderer or helper process gone, a window that stopped responding; after 10 s of that a dialog offers Wait or Reload). Starting the daemon brings every tab back:
`claude --resume <id>`, `codex resume <id>`, a few at a time (`restoreAll`: each in `queued`, as `asleep` meanwhile, the
oldest first; a tracked agent whose `usedAt` (a tab's: made, or `turn()`'s every state but start and a wake, through `used`: on disk at most
`USED_SAVE` (a minute) behind, so a crash or a dead battery finds the agents used lately; `keepShells` saves it at shutdown) is older than `sleepAfter` is `dormant`: queued, never started by `nextRestore`, only by `restoreNow`, its view
`asleep` without `queued`; `RESTORE_GAP` 2.5 s apart, a shell's a tenth; the view's `queued`, the tab's tooltip; `restoreNow` for one a look, a key or a message wakes,
and every one of a workspace a window shows, `setView` (a workspace restored from the trash, wsTrash.ts, gets its agent
tabs back the same way, dormant); `LAKI_RESTORE_GAP` 0: all at once, tests'; shutdown clears it). Shells come back with what ran in them (`shells.ts`): `keepShells`, in `main.ts`'s
`shutdown` before the sessions are killed, gives each local shell tab `again` (state.json): its front program's
folder (`lsof -d cwd`; Linux `/proc`) and `rerun`'s command. For a crash or a power cut (the daemon and the pty host
gone), `shellCwds` (a tick, every minute, `LAKI_SHELL_CWDS_MS`) keeps the same through the same code (`frontsOf`: one
`ps` for the terminals' foreground groups, one for their args, one `lsof`), a live Run tab's `{ run: true }` too: a
program gone since (back at the prompt) drops `cmd` and `run`, the folder stays; a Run tab that ended drops it; saved
only when one changed. A terminal the pty host kept (`adoptPty`) clears its `again`, so it never starts twice. An agent resumes and runs: claude by `~/.claude/sessions/<pid>.json`'s
`sessionId` (read only), else `--continue`; codex `resume --last` (its newest chat in that folder). Anything else is
typed, no Enter; a node shim's line is its name again (`node /…/bin/npm run dev` is `npm run dev`). A live Run tab
gets `again` `{ run: true }`, and `restoreAll` keeps it. `restoreAll` starts the shell in that folder, then `bringBack`
types it once the prompt is up (it printed, then 500 ms quiet; 10 s at most) under a dim note. A crash keeps what the
last minute's pass saw; a host keeps nothing. A shell tab's screen (#S1, `screens.ts`): `screensSave` every `LAKI_SCREEN_SAVE_MS` (5 min) for a
shell whose `lastOutput` moved since its last save, and with `all` in `shutdown`, writes `Session.saved()` (the serialize
addon's text, colors and scrollback, no modes; none while the alternate screen is up) to `<data>/screens/<tab>.txt`,
0600 (the folder 0700, in `DATA_SECRETS`), its last `SCREEN_MAX` (200 KB) bytes, from the first line after the cut
(`screenTail`; no line break: its first whole character, past a cut escape sequence), its replay starting with a reset (`\x1b[0m`); a Private workspace's or project's
isn't written (one made Private since: removed), `closeTab` removes a tab's (`screenForget`), and each save prunes the
files of tabs gone. `restoreNow` of a shell with no terminal behind it (not ptyAdopt's) writes `screenBack` into its
mirror first (`Session.prelude`, muted: its old queries unanswered): the text dimmed (each SGR followed by `\x1b[2m`),
then `──── before the restart, <time> ────`, then the new shell's output.

**A shell's folder** (R161): `tab.again.cwd` is the shell's own folder, a command brought back its own (`claude --continue` takes its
folder's last chat). lsof failing at a stop leaves the folder the minute's scan kept (shells.ts `keptOf`); its `\xd1\x82` (no UTF-8
locale: the app opened from the Dock) are read as letters (`lsofName`). `restoreNow` drops `again` only once the tab has started. A
folder that went: the workspace's folder and a dim line that names it. *Restart tab* on a shell keeps its folder.

A claude chat whose background commands (Bash `run_in_background`: a dev server, a watcher) or background subagents
were running as Laki ended its process (a restart: an update, Update when idle, a crash; or sleep) is told so once
it's back: `bgTell`, from `restoreNow` and resources.ts `wake`, reads its transcript as it resumes (meters.ts `bgLeft`:
share.ts `bgOf` over the last 8 MB, `BG_READ`; what's still open there was killed, nothing saved at shutdown, so a
crash too; a read that fails says nothing and never stops the resume), then `whenPrompt` → `bgGone`: one `send` (when
idle) naming each command (`BgTask.cmd`) and each background subagent (not one in the turn, a `toolu_` id: the turn
ended with it), `bgGoneText` (a restart's words or sleep's). `tab.bgTold` keeps the ids named (their ends never come):
never twice; the view leaves it out. A dormant tab gets it as it wakes (restoreNow then). ponytail: claude only; Update when idle doesn't wait for them (a dev
server never ends).

A resume of a chat claude or codex don't have (`CHAT_GONE`, shared/screens.ts: their words on the screen as it exits) drops the tab's
`resumeId` (Enter starts a new chat) only when it exits within `RESUME_FAIL` (30 s) of starting: later, a chat's own
words ("session not found") don't. In development mode `spawnTab`'s exit logs each agent's end to its workspace's log:
the code, the seconds it ran, its last lines.

Didn't resume (core.ts `unresumed`): from `restoreAll` until `RESUME_WATCH` (60 s; `LAKI_RESUME_WATCH`) after the queue
empties, a tab whose restore threw, or that ended non-zero within `RESUME_WATCH` of its restore, is kept with why (its
view's `failed`: "Didn't resume after the restart: …", the Needs you card; `failDismiss` and a new spawn clear it).
`unresumedTell` then shows one notice (alerts.ts `alertShow`, `notify: true`: an OS notification when the window isn't
focused, useDaemon.ts) with *Retry* (each one not live started again) and *Details* (a modal popup, Laki's own: no
rate limit). Tested in `test/restart.test.ts` (*didn't resume*).

What else can't be written (R192, `unsavedFiles.ts`): a Laki AI or bot chat, a bot's events and asks, `prompts.json` go through `keepFile`: a write that
fails keeps what to write (read anew at each try), says it once in the log and as the view's `unsavedFiles` (names and codes only: the bar
over the tabs, its *Retry* is `saveRetry`), is tried again by `diskTick` (its folder away too; one deleted on purpose: `fileGone`), and as the daemon stops goes to `<data>/unsaved-…` or the
temp folder, 0600. `prompts.json` never has a secret's value (S90: `maskPrompt`, an older one's once as it's read).

R303: a turn whose terminal went with the last daemon (`turns/inflight.json` has its start, `turnsAdopt` finds no session; the pty
host's end: `ptyDied.ts`) leaves `Tab.cutOff` (`cutOff.ts`), 7 days at most and not for a scheduled run, a workflow, a batch or a turn you stopped (Esc: `followStopped` lets its start go):
its changes card and Undo turn as for a finished one, Needs you's `CutOffCard` and the Reader's strip offer Continue
(`cutOffGo`: one message, once it can take it). `nextRestore` brings those tabs and the ones with a queue back first.

R254: a restore cut off (`restoreResume.ts`): `apply` writes `<data>/restore.json` (the stage, aside, the names, its phase) before the first rename.
The next start, under the lock and before `beforeUpdate` and `load`: phase `moving` goes back, told from what is on disk; `storage` (all names in, the workspaces' files
under way) runs `restIn` again to its end; `done` is tidied. What it can't tell apart stays as it is, both folders in the log and one notice; a take-back
that failed isn't tried again (the mark goes): a later start would take what you did since with the backup's. A bot's vault or work that
`moveIn`'s own way back left in the stage goes to its place first; workspaces' files still in aside stay there, said. The dated
copies of `state.json` go aside too: `load` makes today's from the restored one.
