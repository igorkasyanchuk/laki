# The API and MCP: how they work

### API

`src/daemon/main.ts` `api`: the same methods over HTTP and WebSocket. `API` (`src/shared/types.ts`) is in
every view as `api`; a running daemon below the renderer's (it outlives app updates), or from an older build (the view's `built`:
electron.vite.config.ts' `__BUILT__`, the build's time, in the daemon and the renderer alike; none from source), gets a yellow bar at the
top of the main area, *Restart Laki's daemon* (`StaleDaemon` in `ui.tsx`, `.stale-bar`; two clicks: `shutdown`, then main starts the new one; a daemon another Laki started refuses this app's `shutdown` (core's `WHO`), so main's `daemon-restart` IPC sends daemon.json's pid a SIGTERM, only when `ps` shows it's Laki's `out/main/daemon.js`, and starts one from this bundle; a failure is said on the bar). One that won't take this window at all (another Laki's: its pairing refused, conn.ts `pairRefused`, "only Laki's app gets its token") never gives it a view, so main's `conn` says `refused` and the window opens no socket: the splash shows the same bar, its why that refusal, and asks again every 3 s.

Namespaces and caps (`src/shared/caps.ts`, the plan: `docs/rpc-namespaces.md`): `RPC_NAMES` maps a namespaced name to
the flat one the `api` table keeps (`note.list` → `noteList`; Notes only so far). `call()` resolves it first
(`oldName`), before `whoCalls`, `agentNo`, `remoteNo` and `hookWho`, so an alias passes every check its old name does.
`CAPS` (in every view as `caps`, and from `ping { caps: true }`: `{ pong, api, caps }`; a plain `ping` stays `'pong'`)
names the behaviors the renderer gates on and an `ns:<namespace>` per namespace; `hasCap(view, cap)` reads them, and for
a daemon without caps (before 150) the API number `CAP_SINCE` gives. The renderer's `api.call` sends a namespaced name
only when the last view's caps list its namespace, else the old one; the CLI's `rpc` (conn.ts) sends it, and on
`unknown method <it>` once more by the old name, by that one from then on. Achievements match by the old name.

Touch ID (`shared/confirm.ts`, `settings.touchId`, Settings › General, a Mac with Touch ID and the `touch.id` cap):
`CONFIRM` names the actions (remote access started, a device paired, a Telegram chat paired (`telegramPair`), Telegram's
level raised to control (`telegramControl`: `telegramSet`'s `level: 'control'` while `cur.telegram`, its level now, isn't), Bypass permissions on a running tab, `tabMode`, or
a profile that didn't have it, `presetSave` or Settings' whole list, `bypassNew`: a workspace, tab, race or scheduled task that starts
with an agent that never asks, `wsNew`, `tabNew` and `wsFan` by the call's `perm` or its profile's (`tabNew`'s `kind:
'agent'`: its preset the agent, no profile), `scheduleSet` by its profile, the default agent when it names none (`cur.agent`), a webhook's secret shown, `uiReset`, the setting
turned off; `touchIdOn` asks as it goes on, with nothing for the daemon to hold), `confirmOf(method, params, cur)` which
one a call is. The renderer never decides: `api.ts`' `call` asks main (`confirm` IPC, guards.ts `confirmAsk`: the app
window's own page, a known action), main prompts with that action's words (`systemPreferences.promptTouchID`) and calls
`ticketMint` itself (`what`; the app's token from main's own process, `appPeer`, macOS; a test's daemon: the rig's;
AGENT_NO, REMOTE_NO, ANSWER_NO), and the call carries the ticket as `touchTicket`. main.ts `ticketNo`, in `call()` after
`agentNo`: with the setting on, a `CONFIRM` call without a live ticket for that action (30 s, used once, gone once tried)
is refused, by whoever (the CLI, a phone, an agent, the app's token): *to … , Laki asks for Touch ID first*;
`touchTicket` is taken off every call's params. `touchId` is in `AGENT_SETTINGS_NO` and `REMOTE_KEYS`.

What its agents did (`agentLog.ts`): `call()` (and `asAgent`, Laki AI asked by an agent) records an agent's tab's call
(its `from`, else its `caller`: whoCalls' own) once it went through, unless it is one of `READS` or `AGENT_QUIET`
(`hook`, `events`, `attach`; `input` once a minute per tab), and every one refused (`agentNo`'s, the handler's error):
`{ at, tab, ws, method, what, refused }`, `what` from `agentWhat` (the values of `AGENT_WHAT`'s keys that are a short
plain string or a number: ids, names, a path, a mode; never a prompt, a message, a file's text or env). Per workspace:
the newest 500 in memory and in `<data>/agent-log/<ws>.jsonl` (0600; rewritten to them once it holds 100 more),
removed with the workspace (`dropWs`). `agentLog` (`ws`: newest first; AGENT_NO, a phone's too: REMOTE_OK and ANSWER)
reads it: the Info tab's *What its agents did*, `laki agent log`.

What agents call (`toolDays.ts`): `call()`'s `toolTally`, for a caller classed as an agent only (its tab's token, S12's
`known`, else the `from` or `caller` whoCalls found: `agentTab`; `hook` aside), counts `{ calls, refused, errors }` per
method and day: refused when the call threw before its method ran (`ran`: agentNo's, ticketNo's, hookWho's), an error
when its method threw; the method's last error, its first line through `redact`, 120 characters (never the params).
Sync, in memory, in a try (no await on the call's path; it never fails a call); `<data>/tool-days.json` (`TOOL_KEEP` 30
days) written at most once a minute (`LAKI_TOOL_SAVE_MS`: tests') and at `shutdown` (`toolDaysSave`); in backups
(`BACKUP_KEEP`). `agentCalls` (AGENT_NO; REMOTE_OK and ANSWER, as `agentLog`): the last 7 days summed per method, the
most failing share ((refused + errors) / calls) first, then the most called, each with its `last` error; `unused`: the
tools of `shared/tools.ts` none of whose methods were called (`toolMethods`: each tool's run handed an rpc that notes
the names and never answers; ponytail: what it calls before its first await). Settings › Agents & profiles › *What
agents call* (SettingsAgents.tsx `AgentCalls`). Tested in `test/tool-days.test.ts`.

- safe mode (`safe.ts`): `<data>/starts.json` (writeAtomic) keeps the last 5 starts, each `{ at, alive?, clean?,
  suspects? }`: `safeStart` (right after the lock) adds this one, `alive` after a minute (`LAKI_SAFE_ALIVE_MS`: tests'),
  `clean` at `shutdown` (`safeStop`: a quit, Settings' restart, an update's, a restore's; the hung bar's SIGKILL is a
  death), `suspects` at an uncaught error (`safeCrash`: what `safeSeen` saw in the 10 s before: an extension's fetch
  (widgetRun) or handler (widgetEvents' handle), a running workflow run (flowTick), a task's run (runSchedule)). The
  last 3 all neither alive nor clean: `safe { since, suspects }`, kept in the file until the user leaves it (a restart
  doesn't end it), in the view as `safe`. A daemon that lives on: the `CRASH_N`th (3) uncaught error with a suspect
  within 5 minutes turns it on then (`safeCrash` true: main.ts logs it and sends the view); leaving starts the count over.
  An uncaught error no longer saves the state at once (it may be half changed): its next save writes it. While safe, these return at once: `widgetRun`, `widgetTick`, `factsTick`,
  `widgetEvent`'s handlers and workflow starts (the event is still logged), `scheduleTick`, `eventTick`, `pendingTick`,
  `scheduleHook` (a webhook's tasks), `afterEnded` (a task after another's run),
  `flowTick` and `flowResume` (`resumeLater`: flowTick resumes once it's off), `scanPorts` (after `syncBranches` and
  the artifacts), `prTick`, `scanPRs`, `gitTidyTick`. Extensions' gates still run (they hold Ship and Merge). A test's
  daemon (`inRig`) is exempt unless `LAKI_SAFE_TEST=1`. `safeOff { without?, now? }` (AGENT_NO, REMOTE_NO, ANSWER_NO):
  `without` turned off first (`widgetSet` on false, `scheduleSet` on false, or `flowPause`), then safe cleared and
  `scheduleTick`, `pendingTick`, `widgetTick` run now. MainArea.tsx's banner: *Turn on without* and the name, per
  suspect, *Turn everything on* (Laki's window only: over remote access it says to turn it on from the Mac). Tested in
  `test/safe.test.ts`.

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
- expose to the world: `cloudflared` (its version, none when missing; the default emails; with `ws`, its project's
  `expose`: what the popup starts from; `named`: settings.tunnel's, when set), `tunnelStart`
  (`ws`, `port` (never the daemon's own), `mails`, `hours`: resolves with the URL; `host`: a permanent one, refused from an agent), `tunnelStop`,
  `tunnelCheck` (Settings › Tunnels: cloudflared, `cert.pem`, the named tunnel in `tunnel list`, its credentials file
  beside the certificate or in `~/.cloudflared`; `name`, `domain`: the form's as typed, Settings saving 300 ms later);
- worktree actions: `diff` (git's text but its last newline: a hunk to revert must match; `since` a sha: from that commit of the branch instead, Changes' Since; `from`: the merge base, or
  `HEAD` when it has none with its base: deleted), `baseBranches` and `wsBase` (Changes' base: a worktree's local and
  origin's branches, `gone`; a new `Workspace.base`, local else `origin/<b>`, its own branch refused, agent-refused),
  `run`, `ship` (U5, the Ship sheet's, all optional: `files`, the paths to commit, each `inside` and one of
  `treeOf`'s changes against HEAD (no renames), the commit's tree HEAD's with only those taken from it, the rest left
  uncommitted; `title`/`body` gh's `--title`/`--body` (glab's `--description`) instead of `--fill`; `draft`; `base`,
  the PR's (said: always passed); `reviewers`, logins or org/team, `--reviewer`; `mode` `commit` or `push` stops the
  script there; `allowSecrets`: below), `shipDraft` (the sheet's start: `treeOf`'s files with +/−, `ahead` of the base, `secrets`: the secret check's finds over every uncommitted file, a `title` from the
  name, else the first prompt's words, a `body` from the first prompt and the agent's last answer, no model asked;
  agent-refused: it quotes the chat; `owners`: ship.ts `ownersFor`, the CODEOWNERS owners of the PR's paths, its commits
  on the base and what it would commit, by the first of `CODEOWNERS_AT` at HEAD (shared/codeowners.ts, `test/codeowners.test.ts`),
  without gh's login (`ghLogin`); GitLab's none: its file has sections and groups glab's `--reviewer` doesn't take; the
  sheet's Reviewers start with them, chips to take out). An agent's `pr` ship (`agentCaller`) asks them all when it names
  no `reviewers`, and is refused one outside them (`test/ship-owners.test.ts`). The secret check (ship.ts `shipSecrets`, share.ts `findSecrets`: the masking's
  `SECRETS`, each with its kind) runs on the lines the commit adds, HEAD to the tree it commits (`diff-tree -p -U0`): a
  deleted file, a lockfile, a binary one or one over 1 MB skipped. Thousands of paths never make one argument list past
  the OS's limit (E2BIG): `ls-tree` and `diff-tree` take them in parts (`chunked`: 500 paths or 100 KB), `treePick`'s
  `update-index` reads them on its stdin (`-z --index-info`; a host's in parts of argv). A find stops `ship` before the commit with
  `{ secrets: [{ file, line, kind, masked, hash }] }` (masked: `sk_l••••`, never the match; hash: sha-256 of the
  workspace's id and the match); `allowSecrets` passes it: `true` (`laki ship --allow-secrets`) once, or the hashes the
  sheet's *Not a secret* named, kept in `Workspace.secretOk` (200 at most; `wsOut` leaves them out of the view).
  `agentNo` refuses `allowSecrets` from an agent, as `ship` does itself; a workflow's Ship block fails with the list
  as its output. A PR's body ends with the last Done check's section (shared/proof.ts `proofMd`: `## Checked by Laki`,
  a line per script with pass or fail and its time, the second opinion's verdict, `touches:` for what the turn touched;
  no output, paths or words; masked by share.ts `redact`; core.ts `proofOf`), after the body given or the template's
  (none and no template: shipWords' body, the sheet's, so not `--fill`), when the proof's `tree` is the one shipped;
  `proof: true` (`laki ship --proof`) adds it also when stale, as *Checked before the latest changes*; `proof: false`
  (`--no-proof`) never; a body with the heading already gets none. `shipDraft` gives `proof` (`yes` or `stale`) and
  `checked`, the section, which the sheet puts at the body's end to edit (*Add what Laki checked*, on when `yes`) and
  ships with `proof: false`. `walk: true` (`laki ship --walk`, the sheet's *Add reading order*, off unless ticked, kept
  per project in `laki.shipWalk`) adds the Review tab's kept Walk through (ai.ts `reviewSteps` `kept`: no model call)
  as shared/walk.ts `walkMd`'s *How to read this*, masked by `redact`, after the proof; only one of this diff that
  `walkFresh` calls current (no more than a quarter of its hunks in Everything else); `shipDraft` gives it as `walk`
  (none: no box). The daemon writes it: the call carries a flag, never the text. A repo with a PR template (core.ts `prTemplate`: the first of shared/prTemplate.ts'
  `PR_TEMPLATES`, GitLab's `MR_TEMPLATES`, a regular file inside the worktree through `inside`, its first 20 KB; on a
  host one that isn't a link) gets `fillTemplate`'s body: its HTML comments gone, the answer and the task under its first
  heading like a description (What, Summary, Description, Changes), else before its first heading, its checklists as
  they are; `ship` with no `body` in `pr` mode (`laki ship` without `--body`) uses it too, a `body` given wins; Changes'
  Revert (not a `git: false` project): `hunkUndo` (`path`, `hunk`: the @@ line and its body as `diff` gave it, refused
  as "changed since you looked" when the diff read again hasn't it, or the file runs into the 4 MB cut; `lines`:
  indexes into its body; a forward patch from the worktree to the base, `git apply --check` then `git apply`: a temp
  file here, stdin over `sshIn` on a host; a new file taken whole goes, a deleted one comes back whole only),
  `fileUndo` (`path`: its status from `--name-status -M`, untracked as A; its content first kept by `hash-object -w`;
  `git restore --source=<base> --worktree`, an A removed, an R's old path restored and the new removed), `hunkRedo`
  (`id`: `git apply -R`, or the blobs written back; `undos`, the last 20 per workspace, kept in `<data>/undos/<ws>.json` too, 0700/0600, read on first use, rewritten on a
  push or a use, gone with the workspace (`dropWs`' `undoDrop`), a patch over 2 MB in memory only; not in the backup); nothing staged;
  the side panel's: `files` (also a prompt box's @; T17: an agent lists its own workspace's only, never a project's; S16 below), `fileNew`, `imageRead` (a picture anywhere on this Mac by its full path, for a terminal link's hover card: an image's extension and bytes, 10 MB; not over remote access), `tabPath { tab, path }` (files.ts: a relative path ⌘-clicked in a terminal, from the shell's folder now (lsof) up, then the workspace's: `{ path }`, none when it's nowhere or on a host; an agent's never, AGENT_NO), `fileSearch { ws, q, case?, word?, regex? }` (the finder's Text: `git grep -n -I --untracked`, what git ignores out; `fileSearchAll` (`project`, the same options: each of its workspaces that isn't archived through `fileSearch`, `SEARCH_ALL` 2,000 matches in all; `{ groups: [{ ws, name, files: [{ path, hits, changed? }], total, cut }], skipped: [{ name, why }], cut }`, `changed`: the file differs from that workspace's base, `git diff --name-only <base>` and its untracked ones; an SSH host's workspace, or one that failed, in `skipped`; a bad regex is the error; AGENT_NO and FROM: an agent searches its own); a plain folder's `grep -rnI` without SKIP_DIRS (never git there: noNested); `-F` unless regex (`-E`), `-i` unless case, `-w`; the first 500 matches `{ files: { path, hits: { line, text } }[], total, cut }`, a line cut at 300; 15 s), `fileRead` (text up to 512 KB, an image as a data URL, or binary: size only; `lossy`: not UTF-8; `base`: an image as `git show <diffBase>:<path>`, for Changes' before), `fileWrite` (`text`, `was`: the text the edit started from, refused as "changed since you opened it" when the file isn't that any more, unless `force`; only a whole UTF-8 text file; written in place, its mode kept; on a host, `cat >` over `sshIn`), `prThreadReply { ws, thread, body }` and `prThreadResolve { ws, thread, resolved?, body? }` (#1: gh's GraphQL `addPullRequestReviewThreadReply`, `resolveReviewThread` / `unresolveReviewThread` by the thread's node id; a body first as a reply; GitHub's only; the user's: AGENT_NO), `prThreads` (each thread's `id`, `startLine`, `side`: LEFT when a range starts on the old file's, `hunk`: its first
  comment's `diffHunk`; comments hidden on GitHub left out, `prTalk`'s too), `prComment` (`path`,
  `line`, `side` LEFT/RIGHT, `body`: `gh api …/pulls/<n>/comments` at the PR's head commit; a 422 is "not in the
  PR's diff"), `prAct` (`act` nudge (#3): the review asked again of the PR's `asked` (`gh pr edit --remove-reviewer`, then `--add-reviewer`: GitHub asks no one already asked again; the add tried twice; `{ asked }`; none: refused; never an agent's); approve, close, merge or revert, each only where the project's `prAllows` says (`config.pr`:
  approve, close, merge, revert on unless false, `land` off unless true; the daemon refuses, the app hides); merge: `method`
  squash/merge/rebase, saved as the project's `mergeMethod`, revert: a MERGED one only, `prRevert`: GitHub's `revertPullRequest` through `gh api graphql` (the PR's id by `gh pr view --json id`), GitLab's `glabRevert` (a `revert-<sha>` branch, `commits/<sha>/revert`, `glab mr create`), `{ pr: { number, url, title } }` back; `deleteBranch`: `merge()`, `gh pr merge --<method>
  [--delete-branch] -R <host/owner/repo> -- <url>`: `-R` keeps gh off the worktree's git (no checkout, no local branch
  deleted), then a scan a second later), `prLog` (`ws`, `job`: a GitHub Actions job id, `shared/types.ts` `jobOf` from a
  check's link; refused without a PR): `failedLog`, `gh run view --job <id> --log-failed`'s last 80 lines, colors and
  gh's job, step and time out, a `▸ <step>` line where each step starts (`steps`; prFix's own has none), gh's failure
  as `gh couldn't read the log: <its first line>`; Info's and Review's *Log* on a failing check with a job (`Checks`
  `onLog`, App's `ciLog` dialog: panels.tsx `CiLog`, read again each time it opens; *Send to the agent* is `prFix`
  `job`: that check's section only, `that check isn't failing … now` once it isn't), `prAttach` (`ws`, `pr`: a URL or number; the app's *Attach a PR…*, the status bar's *+ PR*, the right
  panel's Info: a git workspace on a branch, no PR found, and related's *Make it this workspace's PR*): `prHead`, then `prUrl`,
  and `prLinked` when its head isn't the workspace's branch, the one before (`prUrl`, else the branch's) to `related`; a scan follows), `prDetach`
  (`ws`: a linked `prUrl` to `related`, the PR ⋯'s *Not this workspace's PR*, the workspace menu's *PR #n ›* (App's `prSub`: `prMenu`, the status bar PR's right click) › *Detach PR*, `laki pr .
  --detach`; its branch's own too, kept off as `prOff`: the scan leaves it out until `prAttach`), `prDiff` (`gh pr diff` by the PR's URL, in `diff`'s shape: `diffFiles` reads each file's status and
  lines; Changes' *PR #n*), `prFiles` (GraphQL: the PR's node id and each file's `viewerViewedState`, VIEWED, UNVIEWED,
  DISMISSED; owner and repo from the PR's URL) and `prViewed` (`path`, `viewed`, `id`: `markFileAsViewed` /
  `unmarkFileAsViewed`; Changes' Viewed boxes, in both views, a ticked file folded and dimmed, *n/m viewed*), `prLabels` (the PR's repo's, `gh label list -R`, kept a minute per repo; a color only as GitHub's 6 hex digits: `labelOf`) and `prLabel` (`label`, `on`: `gh pr edit --add-label=` / `--remove-label=` `-R` by the PR's URL, shown at once, then a scan; a name with a comma refused: gh splits there): `PRSection`'s tag button (`LabelApi`), a PR's `labels` from the scan (`PR_FIELDS`), `prAct` (`act` approve or close: `gh pr review --approve` / `gh pr close` by the PR's URL, after the
  app's confirm; an open PR only), `imageSave` (the preview's screenshots too), `fileSave` (below), `openIn` with a `file` (paths must stay inside the
  workspace: `inside`, links followed, by `realpath`);
- widgets (below): `widgetRender` (`id`, `full`: the filled HTML, a JS widget's as a whole page; null: no such
  view; `sample`: filled with widget.json's `sample` and `sampleConfig` over its settings, `at` two minutes ago,
  `sample: true`), `widgetSet` (`on`, `size`, `every`, `view`, `config`: each setting as text, made what its kind takes;
  `name`: written in widget.json (`rename`: 60 characters, empty drops it; not a repo's nor one file's; the history's
  `snapshot` first, then `scanWidgets`, nothing fetched), `WidgetCard`'s name field;
  `ai`: the Extension page's chat sets it before each ask, one of the user's in `widgetHome()` (else refused) gets the
  store's `aiMay` (an hour), which lets `widgetWrite` rewrite it; `agent`, or `from` an agent's tab: MCP's and Laki AI's
  `laki_extension_set`, `laki widget set` (`place`, `size`, `every`, `view`, `hide`, plain settings as `key=value`):
  never `on: true`, `net: true`, `source`, `ai`, a secret setting or one a source or an AI action's prompt reads (`steering`: its `{{config.x}}`); a place it doesn't know is refused), `widgetRun` (fetch now; it and `widgetAction` refuse an off one: one Laki AI wrote runs nothing, a preview's clicks and scripts neither, until it's turned on; Widgets.tsx' `act` likewise
refuses an off one's `open`, `copy` and `say` with a toast), `widgetRm` (Settings' trash can, no `ask`: App's toast with Undo, `widgetRestore`; the folder (a link: only it, `readlinkSync` kept), its
  store, instances, history, chat and secrets moved to `<data>/widget-trash/<id>-<ms>/` (`move`: rename, `cpSync` on EXDEV; `trash.json`: id, name, from, link, file, at), its grants gone; never a repo's (`repoSays`) nor your home, the data dir or `widgetHome()` itself; not MCP's nor Laki AI's), `widgetRestore` (`trash`: back where it was, a link made again, on or off as it was, `from` an agent off, its grants dropped and a `note`; refused when its id or its path is taken), `widgetTrash` (newest first; `widgetTrashTidy` at start and hourly: past `TRASH_DAYS` 30 or `TRASH_MAX` 20; the CLI's `laki widget trash|restore`), `widgetAction` (`action`, `arg`), `widgetReload`, `widgetFiles` (a widget's own files as text, 20 at most) and `widgetWrite` (`id`, `files`: Laki AI's and MCP's `laki_extension_write`; only `<data>/widgets/<id>`, never another root's id, the user's own there (no `by: 'ai'` nor `aiMay`) nor through a link, files left out kept; a new one saved off, one that was on stays on (Laki AI from its own page's chat, `page`: `aiRpc`'s `by: 'ai'` and `chat` `widget:<id>`, whatever changed; any other writer, `agent` (an agent's tab, gates.ts' `FROM`, or an MCP client outside Laki) or Laki AI in another chat, only while `widgetTrust.ts` `runsOf` is the same, else off and its `net` dropped: its manifest's commands, prompts, handlers and settings, every file but widget.html without a script, fixtures and Markdown; `widgetUndo` likewise) with the store's `by: 'ai'` (a user's own keeps `aiMay` for its hour), the view's `byAi`: its fetch is a model's shell command, so the user turns it on), `widgetTick` (`now`: tests move the
  clock; one asked for while it fetches runs once more after: `again`); `widgetNew` (`kind`, `name`, `dir`: a starter, on; `from` an agent: off, nothing run, a `note`),
  `widgetCheck` (`id` or `dir`, `run`: its fetch once; below); `openIn` `widget` (its folder); `GET /widget/<id>?key=…`: a JS widget's page;
- the agent skill (Settings): `skills` (each with `skill`, laki, laki-widget, laki-specs (`specsSkill`: `laki plan`, shared/plans.ts' `BRAINSTORM_METHOD`) or laki-orchestrate (the coordinator's protocol over `laki new`, `screen`, `send`: skill.ts
  `orchestrateGuide`, also claude's `/laki:orchestrate`, only you start it, `ORCH_CMDS` unasked, and opencode's `/laki-orchestrate`: `<data>/opencode/command/`, its `OPENCODE_CONFIG_DIR`), and `mcp`: the agent's `mcp add` command, shown, never run; for
  opencode, whose `mcp add` only asks questions, the JSON for `mcpIn`, its config file), `skillSet` with an `agent`
  (claude, codex, gemini, grok, opencode: `skill.ts` `AGENTS`, each one's home and `mcp add`), `on` and `skill`
  (`SKILLS`: laki, the default, or laki-widget: the widget creator's guide, its own folder and launcher, no MCP; it says
  extension and widget are one thing); `refreshSkills` at the daemon's start writes an installed skill that's out of date again (only one whose launcher has this data dir's `LAKI_HOME`); an outdated one whose launcher has another's is `foreign`; App's `oldSkills` (the others outdated, `skills` as it connects and on the window's focus, a minute apart; Settings' rows too) is a bar under the tab bar (`.stale-bar.soft`: *Update*, `skillSet` each; *Not now*: until the app starts again), Settings' *Update all*, a foreign row's *Use this one*;
- scheduled tasks: `scheduleSet` (makes one, or changes one by `id`: name, project, preset, ws, prompt, when, on;
  `archived`: true archives it (`archived` its time, no `next`, never due), false restores it (its `next` again if on),
  no checks, as off and a group;
  a new one without ws or preset gets `new`, or `local` without git, and the default agent), `scheduleRm`,
  `scheduleRun` (now), `scheduleCopy` (`id`: its settings, `SCHEDULE_IN`, under a new id, named *… (copy)*, off, no
  runs; an agent's refused), `scheduleTick` (`now`: tests move the clock), `eventTick` (T4, `now`), `scheduleRelease` (`run`:
  a held one, yours only); the CLI's `laki schedule`; T9: `scheduleSet`'s `after` (`{ task, when: 'done' | 'any',
  perDay? }`, or `when: "after <name>"`; not with `trigger` or times; `null` clears it) and `ws: 'parent'`; `scheduleRm`'s
  and archive's `dependents: 'off'` (the tasks after it turned off; without it a task others run after is refused);
- goals (A1b, verify.ts): `goalSet` (`tab`, an agent with no /goal of its own; `text`, `check`: format, lint or test,
  a script the project has; `maxTurns` 1 to 100, unset 12; `maxUsd`; `resume: true` sends a stopped one again, its
  turns kept), `goalClear` (`tab`); both the user's (AGENT_NO), remote access may clear, not set. The view's `tab.goal`
  with `own`, `check`, `turns`, `maxTurns`, `spent`, `maxUsd`, `why`; its ends are `check` events (passed, over; a
  failure sent back: failed, never notified);
- git tidy (B8, gitTidy.ts): `gitTidy` (`project`: *Tidy now*; the user's only, never remote; skipped with why, or
  throws what failed), `gitTidyTick` (`now`: tests'); `settings.gitTidy` (unset: on; not an agent's); the Disk page's
  `projects[].git` (`bytes`, `loose`, `packs`, `tidied`); the doctor's `loose`;
- resources and sleep (Settings › Resources): `resources` (one `ps -axo pid,ppid,rss,%cpu,command`: `app`, the app
  bundle's processes by `--type`, none on plain node, which the renderer names by main's `procs` IPC (each pid's
  holder: the window, a JS widget's or the video's frame (`framesInSubtree`: JS widgets share one process, one site),
  the preview's webview, a Browsers page (`Browser: <host>`, stop `browsers`: App unloads the pages not selected,
  `browsed`) or its sign-in window, an agent browser, the bubbles, the editor; the total splits out shell tabs and
  browsers) with a Stop each: main's `proc-stop` (the
  bubbles' windows destroyed until `floats` changes state, `parked`; an agent browser closed) or the page's own
  `laki-stop` event (the video closed, a widget unloaded until a click, the preview unloaded until
  *Load it again*); `daemon` with its heap; `tabs`, each live session's process
  tree, the program first; RSS in KB; `others`: what else the daemon runs, each child with what's under it, named by `own`
  (Laki AI's agent, a tunnel, remote access, an SSH host's master, a widget's fetch, an extension's agent; the rest, short git/gh/lsof, in `app` by name), `resourceStop`
  (main.ts: `ai`, `remote`, `share`, `tunnel:<ws>:<port>`, `tunnel:named`, `stream:<id>`, `agent:<id>`) for a row's Stop); `tabSleep` (now: `cantSleep`'s rules: claude or codex with a `resumeId`, idle, no queue or limit, not on a host),
  `tabWake`, `sleepTick` (`now`: tests move the clock; every 60 s);
- development mode (`settings.devMode`): `logs` (`key`: `ws:<id>` or `widget:<id>`): `core.ts` `devLog`'s lines, the
  last 500 per key in memory, a line among the last 6 again counted (`n`) and moved to the end, all let go when dev mode
  goes off; a line may be a function, called only in dev mode; PR scans, the PR switches' choices and why
  not (`autoPR`, `prFix`, `tellAgent`), queue deliveries, tabs' status changes (`turn`), widgets' fetches and actions;
- an agent's estimate: `progress` (`tab`, `pct` 0-100, `note`; `laki progress`, MCP's `laki_progress`): it returns what
  it stored (clamped, rounded), and the tab's view has it until the turn ends (`view` drops it on idle or exit, however
  the turn ended); `settings.progress` puts `LAKI_PROGRESS=1` in agents' env (`lakiEnv`) and
  claude and codex on this Mac are told at every start (`agentCmd`'s `PROGRESS_NOTE`: `--append-system-prompt`, `-c
  developer_instructions`), and claude's settings allow its `progress` command; A2: their skill's description no longer
  names `$LAKI_PROGRESS` (skill.ts `START_TOLD`: it would load the whole skill into every session), agy's, grok's and
  opencode's still does (nothing tells them at their start), and the skill's own section stays for any that loads it;
- Laki AI (below): `aiAsk` (from an agent: main.ts `byAgent` marks the text as the agent's and takes it out of the queue, `asAgent` runs each tool call through `agentNo` with the agent's `from`, in a chat of that tab's own (ai.ts `agentChat`, `ai-agent-<tab>.json`: never your chat's history; `aiState`, `aiNew`, `aiStop` from an agent are that chat's; your chats' `aiChats`, `aiOpen`, `aiChatRm`, `aiUnqueue`, `aiContinue`, `studioChatRm` and `voiceText` refused); claude -p's and codex exec's `laki mcp` gets that tab's `LAKI_TAB_TOKEN` (`asTab`), so its calls are the agent's too; `text`, `images`: paths `imageSave` gave; resolves with the answer), `aiState` (the
  conversation, `busy`, `ended`, `key`: one is saved, the last 100 calls,
  `totals`), `aiNew`, `aiStop` (none: any chat's ask), `aiKey` (`key`; empty removes it); each takes `chat` (a spec's or
  brainstorm's, `planChat`; none: the AI page's), and `aiContinue` (an ended chat taken up again), `aiTick` (`now`: tests
  move the clock; every 10 minutes); the AI page's earlier chats: `aiChats`, `aiOpen` (`id`), `aiChatRm` (`id`); `aiImage`
  (`path`: a message's pasted image, `imageOk`'s only, as a data URL);
- Laki AI's skill: `prList` (`project`, `who` mine/others/all: `gh pr list --state open` in the project, `ghLogin`
  for mine, each with the workspace that has it by `prUrl` or branch; several GitHub remotes (pr.ts `ghRepos`: `git
  remote -v`, a repo once whatever its URL or case, origin's first): `--repo` each (`eachRepo`: one gh can't read left
  out unless all are), each PR with its `repo`, by branch only when its head is origin's; `issueList` the same, its
  GraphQL's `-f owner= -f name=` per repo), `aiQuestion` (`text`, `options` 2-6 with `looks` (each a UI kit `ui` over its `data`, `size`: Ai.tsx draws the option so, Widgets.tsx' `KitBody`; ai.ts `lookOf`, 16 KB), or `act`:
  `AI_ACTS` memory/schedule/tab/todo, a removal, run (`text`: a command for a shell tab, `runIn`'s words, Yes runs it), or widget, turning an extension on (`laki_extension_on`; its words say
  what it runs, `widgetTrust.ts` `widgetWhat`: its command or prompt as a code block, the events that run its actions; a
  Yes only while it still says the same and its `filesHash` is the act's `hash`, else the question again as it reads
  now; one that's on is refused), with `id`, `project`, `label`: Yes / No; only while
  `busy`; a chat message with `ask`), `aiShot` (`of`: an app's name, `simulator` or `screen`), `aiOpenApp` (`app`, `url`) and `aiHelp` (`question`) are the skill's `laki_screenshot`, `laki_open_app` and `laki_help` (the first two only while Laki AI works on an ask), `aiAnswer` (`id`, `n`, `only`: the ticked ids of an `act` with `items`; the AI page's buttons; a pick is the next `aiAsk`, an
  `act`'s Yes is `remove` here, `runAct`, or `widgetSet` `on` with `seen` (the user's, no `agent`), never the AI's own);
- specs and brainstorms (`settings.specs`, `specsOn`; below): `planList` (`project`?), `planNew` (`project`, `kind` spec
  or brainstorm, `title`, `text`), `planGet`, `planSave` (`title`, `blocks`, `markdown`), `planFile` (`path`: text, or an
  image as a data URL), `planUpload` (`name`, `data` base64: `files/…`), `planWrite` (`path`, `text`: MCP's and Laki AI's,
  never README.md or spec.json), `planEdit` (`edits` `[{ find, replace }]` each there once, or `text`, `title`: README.md itself,
  what it was kept as `.undo.json`), `planUndo`, `planFileRm` (`path`; an agent's asks you), `planRm` (the app's, after `ask`); `planSave`'s `seen` (README.md's `readmeAt` as the editor had it: a newer one refuses the save) and `keepUndo`; each takes `project`, `kind`, `slug`; off, each says so;
- voice (`voiceOn`: `settings.voice.on` unless false; off: the mic is macOS dictation, no hold Fn, and `voiceText`
  refuses; Settings › Voice, always there: picking an Engine clears an old `on: false`): `voiceText` (`audio`: WAV in base64, 24 MB of it at most; the AI's key,
  `<data>/ai-key`): OpenRouter's `POST /audio/transcriptions` with `voice.model` (unset: `VOICE_MODEL`,
  microsoft/mai-transcribe-2), returns `{ text }` after `voice.fixes` (Word fixes: types.ts `voiceFix`, `heard → meant`
  lines, `VOICE_FIXES` at most, whole words in any case, the longest first; `fixed`: what changed, for the bar); a 429 or 5xx is tried again after `VOICE_AGAIN` (1 s, 2.5 s;
  `LAKI_VOICE_AGAIN`: tests' shorter waits), then refused with OpenRouter's message and the provider's `raw`; nothing kept. `LAKI_AI_API` is tests' fake, as for Laki AI.
  **Project words** (#V1, `voice.vocab` unless false; shared/vocab.ts): ai.ts `voiceVocab` builds at most 100 terms
  from the app window's focused workspace first (its name, branch, tabs, and the base names of `git diff --name-only -z
  <base>`), then the other live workspaces, the projects and the profiles; none Recording mode hides (phone.ts
  `hidden`, a private project's). Sent as the request's top-level `prompt` (OpenRouter's STT docs list one, context
  such as vocabulary that a provider may ignore; a newer page lists only `language`, so a 400 that names the prompt is
  tried once without it), then `vocabFix` after the Word fixes: a term with a hyphen, underscore, dot or camelCase has
  a spoken form (`spokenOf`), and that exact run of whole words becomes the term; `swaps { term, heard }[]` for the
  voice bar (voice.ts: underlined, a click puts `heard` back as a typed edit in the field it went into; not a terminal's).
  `voiceModels` (Q11, OPEN, no params): OpenRouter's public `GET /models?output_modalities=transcription` (no key sent),
  each `{ id, name, price }` (types.ts `voicePrice`: per second said an hour's, MAI's per hour as given, by the token
  $/M in / out; no price or an odd id: left out), kept an hour (`STT_KEEP`); Settings › Voice's Model shows them, its
  own list's prices as of `PRICED` until they come (or when OpenRouter can't be reached). The
  renderer's `voice.ts`: engine `device` (unset) is macOS dictation as before; `cloud` records (`getUserMedia`,
  `MediaRecorder`, decoded to 16 kHz mono, `text.ts` `wavOf`) from the prompt's mic or while Fn is held (its capture
  listeners from the module's load, before App's keys, `stopImmediatePropagation`; the mic opens after `HOLD_MS`, so a tap
  or Fn + a key never opens it; another key while held or Esc drops it, Esc while it's written down too; under
  `SHORT_MS`: *Too short*; on macOS Chromium drops Fn's own key events, a flagsChanged of keyCode 63, so main's `fnWatch`
  runs osascript's JXA with an NSEvent global monitor of flagsChanged in NSApp's run loop (no poll: idle, no CPU; no
  Accessibility or Input Monitoring, which only keys need), saying each change of Fn (1) and Right Option alone (2, Q15's
  Push to talk: `floats.hold`, `holdFlag`; the masks and every decision of a hold are `shared/hold.ts`' `flagsOf` and
  `holdStep`, pure: `test/hold.test.ts`), while Laki is the front app (`front`, or `fnFocus`: a page that asked has the
  focus, the AI or new-workspace window over another app) and a page asked (`fn-watch`), or all the time while Push to
  talk is on (killed as Laki quits), and sends the focused one `fn` down or up: voice.ts' `fnDown`, never with another key held (`down`);
  Q6: Fn's rules are `talk.ts` `fnStep`, pure (`test/talk.test.ts`): hold, a double tap's lock (`TAP2_MS`, each press
  under `HOLD_MS`; `settings.voice.lock`), the next press's stop, a key, a blur, a recording ended elsewhere (`end`), and `other`: a recording
  the mic button or a screenshot started (`voiceStart` `'free'`; the bar: *Fn or the mic*) stops at a press, as a locked one;
  ⌥Fn (`alt`) opens the history),
  then types the text where the focus was (`execCommand('insertText')`: a field, a
  contenteditable, xterm's textarea; a terminal or an input gets one line, no control characters), else copies it, as
  it does for a terminal whose agent shows a menu (`ask`: its keys would pick an option); `VoiceBar` (PromptInput.tsx)
  says what it's doing in the app and the new-workspace and AI windows (`html.away` doesn't pause it); Q6: its level
  (`meter`: an AnalyserNode, `levelOf`, every 80 ms; under `FLAT` for `QUIET_MS`: `quietSay` with the track's label;
  the talk pill's the same), `locked`, `ends` (`WARN_MS` before the cap: a countdown), `undo` after a field's insert
  (`execCommand('undo')`), and the history (`hist`: 10 transcripts in the window's memory, `settings.voice.history`,
  emptied by Recording mode; `VoiceHistory`: Insert, Copy, Send to… an agent's tab). Settings › Voice's
  Hold Fn group shows on a Mac only. `voice.silence` (*Stop after silence*, seconds: talk.ts `SILENCES`, `silenceEnd` in
  `meter`: the recording stopped as the cap does, typed and never sent, or dropped when nothing was heard). Settings'
  *Test the microphone* (`MicTest`): voice.ts `micTest` (up to `TEST_MS`, the same meter), an `<audio>` of the blob,
  `heardText` (`voiceText`) for the cloud. ⏎ ends a `free` or locked recording in the field it listens for (`now.enter`: not a
  terminal; `'send'` for a `data-voice-send` box: `voiceStop`'s `force` sends it there whatever `voice.send` says, and
  PromptInput draws *Stop and send* in place of its Send, `voiceIn`); `insert` falls back to `fieldNow` (the focused field,
  no terminal, else a prompt box on screen; typed, never sent) when its target is gone. `voice.send` (*Send as you stop talking*, cloud, off unless true: `voiceSends`):
  `insert` sends it too: an idle `agent` tab's terminal through `send` `agent: true` (refused, it began asking meanwhile: copied, never typed there), a box
  with `data-voice-send` (PromptInput with `onSubmit`, Send later's) a synthetic ⌘⏎ keydown 50 ms after the
  `insertText` (its React state has the text by then); never a shell, another field, under `SHORT_MS`, or a stop of the `MAX_MS` cap's or the window's blur (`voiceStop`'s `only`: typed, not sent);
- the project's scripts besides run (`RUN_SCRIPTS`: test, lint, format, deploy; `ProjectConfig`, `.laki.json`,
  Settings' `ScriptsField`): `run` `script` (`runDev`: `replaceTab` kind `script`, named as it; it stays when it ends,
  a tab's `script` says which (`replaceTab` replaces that one, renamed or not); Enter runs it again, like a dev tab, but a deploy only through Run ▾'s `ask`; `running` while it's alive; not kept over a restart), the view's `scripts` (the ones set: Run ▾'s, ⌘K's;
  App's `runScript`, Deploy after `ask`);
- `sim` (`daemon/device.ts`, `SIM_OPS`; the side panel's Simulator, SidePanel.tsx `DeviceTab`: two frames on their way;
  an Android frame `screencap -j`, a JPEG sized by `jpegSize`, `-p` from then on for a device without it, `noJpeg`; an AVD started
  `-no-window` unless `settings.emuWindow`; a device floated, main's `sim-floating`, leaves the tab, `away`: *Show it*,
  *Bring it back*): `list` (booted iOS
  Simulators by `simctl`, on a Mac, and `adb devices -l`'s ready ones (an emulator named by its AVD, `emu avd name`: the name then OK, within 5 s, else its model), `ios:<udid>` / `android:<serial>`; `why`: what
  keeps a kind out), `frame` (simctl's JPEG or adb's `screencap -p`, through `sips` to a JPEG at most `FRAME_MAX` tall on
  a Mac; the panel asks for the next as one comes, `SIM_GAP` apart, none while hidden: `visibilitychange` starts them again), `shot` (`imageSave`'s path, for
  the prompt), `tap`/`swipe` (`x`, `y`, `x2`, `y2`: fractions of the picture; iOS points by `simPoints` (simctl's `getenv` `SIMULATOR_MAINSCREEN_*`: pixels over scale; idb's `describe-all` names no app on iOS 27's home screen),
  `iosPts`, Android pixels by the last frame's PNG header, `droidPx`), `type` (adb's `input text` single-quoted for the
  device's sh, spaces `%s`; a literal `%s` cut into calls of their own, the `%` ending one and the `s` starting the next:
  shared/types.ts `droidTexts`), `key` (`IOS_KEYS`, `DROID_KEYS`: back and apps Android's, the arrows HID codes or DPAD); an iOS `shot` in points, as laki screen's;
  `devices` (Settings › Simulators' `SimDevices`: `simDevices`, every `SimDev`: simctl's available devices of iOS
  runtimes and each AVD (`avdsOf`, `avd:<name>`, `on` when an `emulator-*`'s `emu avd name` is it), running first, then
  the newest iOS), `start`/`stop` (`power`: `simctl boot`/`shutdown` (an already-so error is none); an AVD's `emulator
  -avd` spawned detached, `adb emu kill`; the page asks `devices` again 2 s after each answer until it says so,
  `GOING_MAX`);
  `check` (Settings › Simulators, `SimSection`: `SimCheck`s, each `ok`, `says`, a `fix` command (a `›` menu path: no
  Copy) and `warn` (works without it, or none running): iOS `xcode` (`xcode-select -p` an app's, not the Command Line
  Tools), `simctl` (`list runtimes`: the license), `runtime`, `booted`, `idb` (and `idb_companion`); Android `adb`,
  `emulator` (`-list-avds`), `device` (`droidDevices`, shared with `list`)). adb and the emulator are `sdkTool`'s: PATH,
  else `$ANDROID_HOME`, `$ANDROID_SDK_ROOT`, Android Studio's folder. The tab shows with `settings.simulator` (off
  unless true; SidePanel's `sim`), a project's `config.simulator` over it (the app's only, kept by `projectSet`; ProjectSection's
  *Simulator* select, `global.simulator` for its words), its empty state's *Start a device…* and the tablet button are
  `PanelApi.setup`. `DeviceTab`: `list` again 5 s after the last; the device picked per workspace (`laki.sims`; none:
  `laki.sim`, the last anywhere); the screen (`tabIndex` 0) takes keys while focused (`onKey`: `SIM_KEYS`, a
  character typed, a paste; ⌘ and ⌃ the app's, Esc blurs; `queue`/`drain` one call at a time, letters meanwhile as one,
  a held key's repeats dropped while one's on its way); `PanelApi.float` (preload's `floatSim`, main's `sim-float`:
  `simWins`, one `panelWin` per device, `?window=sim&device=&ws=`, NewWindow.tsx `SimWindow`: `DeviceTab` `only`, its
  camera `send` `enter: false` to the workspace's live agent). ponytail: frames polled, a drag one swipe;
  a stream (serve-sim, idb/axe video-stream, scrcpy) next;
  Sleep (#6, `simSweep`, a 60 s tick, `LAKI_SIM_SWEEP_MS`): a device Laki drove or woke (`used`: any device op, `touch`)
  and nobody watched for `settings.simSleep` minutes (15; 5 under warn, 1 under critical memory pressure) is shut down
  and marked `asleep` (the list keeps it, `SimDev.asleep`); any op on it wakes it (`wake`: boot, then wait) and says
  *Asleep · waking it up…*. A `start` of yours keeps the running ones within `settings.simBudget` percent of the Mac's
  memory (`room`: 2.2 GB an iOS device, 4 GB an emulator; the idlest put to sleep first, else refused naming the ones
  running; with none, it starts alone over the budget). A device booted outside Laki (`namedBy`: ps) is never put to sleep.
- `device` (`daemon/device.ts`; the CLI's `laki screen <op>`, MCP's `laki_device`; `DEVICE_OPS`): shot (the booted
  simulator, `xcrun simctl io <udid> screenshot`, or `app`'s frontmost window: CoreGraphics' window list through JXA
  (`osascript -l JavaScript`), `screencapture -x -o -l <id>`), scaled by `sips` to its size in points (an app window's
  bounds; the simulator's from `simPoints`, else at most `SHOT_MAX` across), saved by `imageSave`, its path
  back; windows; tap, swipe, type, describe through `idb ui … --udid <booted> --` (on PATH: the user's install, as
  cloudflared; Settings › Agent skill says, `doctor`'s `idb`). FROM, AGENT_OWN: an agent's windows or app shot is asked
  in the app first (main.ts `windowAsk`, `cross: 'window'`: once, Always for that app from that workspace until a restart,
  Deny; Always only for a word that is the app's name, a title's match asks every time); the shot then takes the window
  asked about by its id (`windowFor(app, win)`: `win` set by main.ts after the ask, never the caller's; closed: an error), refused in Recording mode and from a sandboxed agent (`boxNo`); with something private in Recording mode Laki's
  own windows lose their title and give no shot to anyone (`hiding`, `veiled`). `sim`: FROM, AGENT_OWN, an agent's never
  a phone on USB (`android:` not `emulator-<n>`: agentNo);
- clean-up: `archivedTidy` (hourly and at start: archived workspaces past `settings.archivedDays` dropped as `wsRm`
  would, their branch kept; `archivedAt` set by `wsArchive`, one archived before it counts from the first look). R8:
  a day before it's due, `ws.soon { at, what }` and the view's `archivedSoon [{ id, name, what }]`, with a notice in the
  window (main.ts `soonSay`: Keep / OK, origin *message from Laki*; Keep calls `archivedKeep { ws }`, archivedDays again
  from now, the user's only: `AGENT_NO`, `ANSWER_NO`). An archived cloud workspace's codespace a week before GitHub deletes
  it: `csSoon`, Needs you's row, `csKeep { ws }` (start and stop: its retention over again; docs/dev/remote.md). `hasSaved(ws)`: its kept uncommitted files (files.ts
  `archiveHas`, `refs/laki/archived/<ws>`) and a storage folder with files in it; one with either goes a day after its
  notice at the earliest, those to the trash first (`trashSaved`: `<name>-<ms>/changes.patch`, `git diff --binary`
  against the commit it was archived on, `git apply` takes it, and the storage folder moved in by conn.ts `move`; macOS
  `~/.Trash`, Linux `<data>/trash`, swept after 30 days); a trash that fails keeps the workspace);
  `settings.bgRefresh === false`: no `prTick`, `prSoon` or branch-move scans (only `prRefresh`); `settings.copyIgnored` /
  `copyUntracked`: `copyIncludes` takes every ignored (`--exclude-standard`) / untracked file too, copied awaited (a
  relative link into the repo made again as a link: node_modules/.bin's, pnpm's);
- the agents' CLIs (A9, agentCli.ts): `agentVersions` (`fresh`: npm's newest now; each one's `AgentCli`), `agentUpdate`
  (`agent`: its update in a `script` tab of `update agents`; the user's only, not remote);
- plan limits: `usage`; `aiCredits` (Laki AI's OpenRouter: `AiCredits`, its `/key` and `/credits` each on its own,
  kept 5 minutes (a failure 1, a new key: asked again), `low` under $1 or 10% left; null without a key; an agent's
  refused); remote access: `remoteStart` (`hours`, `mail`, `pin`, `open`, `via`, `funnel`, `host`: My domain;
  resolves once there's a link), `remoteStop`, `remoteTick` (`now`: tests move the clock), `remoteCheck` (D8: the self-check now, its `RemoteCheck`), `screenLock` (D9: `locked`, main's powerMonitor; the app's only), `remoteLog` (D9: the activity log, `n` newest first; the app's only), `remotePair` (Add a device: a
  new link for 10 minutes), `remoteDeviceRm` (`id`, or `all`: Revoke, Forget devices; the app's only, never remote's), `remoteDeviceSet`
  (`id`, `level`: `answer` or `full`, D7's Answer only; the app's only);
- terminals: `screen` (`all`: the whole terminal, the scrollback too, each wrapped line joined, `Session.allText`: a
  tab's *Copy contents*, App's `copyTab`), `input`, `resize`, `view`, `detach`;
- the agent browser: `browse` (`ws`, `op`: core's `BROWSE_OPS`: open, screenshot, click, fill, text, hover, press,
  scroll, select, check, drag, back, forward, reload, tabs; `url` (a path: the workspace's `$PORT`; localhost only),
  `selector`, `text` (fill's, select's option), `to` (drag's target), `key` (press's: `keyEvent` checks it first),
  `px`/`edge` (scroll's), `off` (check's), `act`/`n` (tabs': list, new, select, close), `expect`) goes to the newest client whose `view` says `browse` as a `browse`
  event (`req`: its id; an `id` would make it a reply), and waits up to 30 s for its `browseDone` (`id`, `ok`, `result` or `error`); a screenshot's PNG is saved
  (`imageSave`) and its path returned. The CLI's `laki browser`, MCP's `laki_browser`. `laki browser batch` (steps from
  stdin, a line each as after `laki browser`) and `laki_browser`'s `op: 'batch'` (`steps`, a list of its own inputs) run
  them in order through `browse` (shared/tools.ts `browseSteps`, `STEPS_MAX` 50): the first that fails stops them, its
  number, op and error said (`stepsSay`; the CLI exits 1, MCP's result is an error).
- the canvas (#8, canvas.ts; FROM, AGENT_OWN through main.ts' `OWN_READS`: an agent's own workspace's or a worker's):
  `canvasRead` (`ws`, `name?`: `{ frames }`, and that frame's `html`), `canvasPut` (`ws`, `frames`: `{ name, html, size?,
  title?, x?, y? }`, 60 at most, 2 MB of HTML each; size: `viewportOf`'s, a phone's by default; a name again keeps its
  place, size and title; a new one goes after the rightmost), `canvasRm` (`names`), `canvasMove` (`name`, `x`, `y`: the
  panel's drag), `canvasKeep` (`name`: copied to `<name>.html` among the Artifacts, `-2`… when taken), `canvasExport`
  (one page, `canvas.html` among the Artifacts, each frame an `iframe sandbox srcdoc` at its place), `canvasShot` (`name`:
  `browse`'s viewport at its size, open its artifact URL, screenshot, then `scroll` for `overflow`: how far its page
  goes past the frame's bottom). Frames are `<storage>/.canvas/<name>.html` with `canvas.json` (`{ frames: [{ name,
  title?, w, h, x, y, at }] }`), written one call at a time per workspace; hidden, so not counted among the Artifacts;
  the view's `canvas` counts them (artifacts.ts `canvases`, the scan's). Served by `GET /artifact/<artKey>/<ws>/.canvas/…`
  like any artifact (the sandbox CSP). `laki canvas`, MCP's `laki_canvas` (the browser group).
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
- `branchCard` (`ws`, `act`: keep or back; the user's: AGENT_NO): the Branch changed card (pr.ts): keep sets `turnBranch`
  to the branch now, back runs `git checkout <turnBranch>` (git's refusal said) and follows it at once.

WebSocket events:
- `state`: the whole view, debounced 30 ms; whole only for your window (a local connection of no tab: `own`), else
  `types.ts` `masked` (no `remote.link`, the PIN, `settings.webhook.url` past its origin, `replyTopic`, env values of
  settings, presets and projects as `MASK`, which `projectSet` keeps as they are); none is sent before the caller is known
  (500 ms at most: a masked one then, the whole one after). The `state` method always masked; `stateOwn`: whole, refused to agents and the remote page (`laki remote`'s link).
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
  alone, under 1 KB (`test/upgrade.test.ts`); a socket without `patch=1` (an older app, the CLI) gets whole views as before;
- `data` and `responder`: per tab;
- `turn`: waiting, done or limit, for notifications;
- `browse`: an agent browser op, for the app (above);
- `timer`: Laki AI's `laki_timer` (`core.ts` `timer`: checked there, `req` and `which`, not `id`), for the app's window, whose
  timers and stopwatches live in its localStorage (App's `timerAct`); answered with `browseDone`, like `browse`;
- `ai`: Laki AI's conversation and `busy`, as each message comes;
- `tunnel`: a quick tunnel cloudflared started again, at its new `url` (`was`: the old one), for App's toast;
- `open` / `close`: the connection's own status.

`view` carries `tab` (the pane with the keyboard), `tabs` (every pane on screen), `focused` and `browse` (the app's
window: it can run the agent browser). Tabs on screen in a focused window get no ● (`viewed`/`setView` in `core.ts`).

- `limits` (`{ agent?, from? }`, `laki limits`, MCP's `laki_limits`): `usage`'s own cache and back-off for each account, only the agents the managed policy allows; no `name` or `account` in Recording mode unless the caller's workspace isn't private.
- `events` (`{ after?, ws?, type?, wait? }`, `laki events`): Laki's events as extensions get them (`widgetEvent`'s
  `{ event, at, ws, tab, …fields }`, `tool.call` aside), long-polled: widgetEvents.ts `eventsWait` keeps the newest 500,
  numbered, only while something called in the last minute; a call waits up to `wait` seconds (25 at most) for one past
  `after` (none: from now) that matches `ws` (refs) and `type` (names, a list or a,b), and answers `{ next, events }`.
  An agent's tab (`from`) gets its own workspace's only; Recording mode leaves private workspaces' out; remote access
  can't (REMOTE_NO). The CLI loops on it (`--once`, `--timeout`: exit 3), never starting a daemon. Not the WebSocket:
  that one carries the whole view, and the CLI has no client for it.
- `viewTick` (`{ after?, wait? }`): `{ seq }`, a number core.ts `changed()` moves each time the view may have (every
  call of it, before its 30 ms debounce sends anything), long-polled (`viewWait`: `wait` seconds, 25 at most, while
  `seq` is still `after`; an `after` that isn't now's, or none, answers at once). `laki mcp`'s subscribed resources wait
  on it, then read `state` as they may; never a WebSocket client (one counts in `clients`: asks, sleep and Done decide
  by them). A number only: open to agents, a trusted client and remote access (its reads).
- `chatSearch` (`{ q, limit?, tools?, ms? }`, meters.ts; API 181, `chat.search`; `ms` and the result's `late`, cut by time: API 266): Search chats. Every claude and codex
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
- `tabDraft` (`{ tab, text? }`): a Reader box's unsent text, read or kept; on the tab (`draft`, never in the view: `drafted`; `tabSet` and `tabReopen` answer without it), moved to `closed` by `closeTab` and back by `tabReopen`; agents refused (`agentNo`, by the peer: `FROM`).
- `reviewMark { ws }` (R11, turns.ts): Since I reviewed's mark, the worktree's tree now (`treeOf`) pinned as a commit under `refs/laki/reviewed/<ws>` (gc keeps it; `reviewDrop` deletes it with the workspace), on the workspace as `reviewed { at, tree, turn? }` (saved: a restart keeps it). FullReview calls it after comments go to an agent, after a posted review, and as the last unviewed file is ticked. `diff { ws, since: true }` (`reviewDiff`): from that tree to now, as `turnDiff` diffs two trees (`filesOf`, `git diff`); no mark: refused. Changes' scope `since` (Diff.tsx `ScopeSeg`'s *Since I reviewed · n files*, only with a mark and something changed: SidePanel asks for the count as the mark or `stat` moves). `AGENT_NO` (in `FROM`), `ANSWER`.
- `reviewNotesGet { ws }`, `reviewNotesSet { ws, notes }` (R10): the Review tab's unsent comments, `<data>/review-notes/<ws>.json` (0600, `writeAtomic`); `{ notes, at? }` (no `at`: never set, FullReview's own copy moves in once); 200 comments at most, each 4 KB as JSON, only its fields kept (`id`, `path`, `line`, `startLine?`, `side` LEFT or RIGHT, `body`, `quote`; sent to an agent: `sentAt`, `tab`, `state` sent, changed or unchanged, `turn`, `hunk` [first, last], `done`: `shared/reviewNotes.ts`). As a tab's turn ends (turns.ts `turnEnded`, a git agent's with turnChanges), its comments sent before that turn started (`state: 'sent'`, `sentAt` ≤ its start; codex has none: its next end) get `changed` or `unchanged` by `noteStates` against the turn's `-U0` diff of their files (a hunk meeting their lines ±3, a LEFT one any hunk of its file, a deleted file all), `turn` the kept turn's n and `hunk` its new lines (core.ts `reviewNotesTurn`); the workspace's `notesAt` then tells an open Review tab to read them again, and a window's copy from before (still `sent`, same `sentAt`) doesn't undo it. Kept through an archive, deleted with the workspace (`dropWs`). `AGENT_NO` (in `FROM`), and `ANSWER` (a phone at Answer only reads and sets them). FullReview draws its `laki.reviewNotes` cache at once, then the daemon's; each change goes there 400 ms after the last, and as the tab closes.
- `tabMode` (`{ tab, mode }`): a running claude's mode by its own ⇧⇥, read back from its footer after each press (`claudeMode`); one at a time per tab; agents refused, and so is their `input` or `send` of that key (`shiftTabNo`). The view's `mode` (kept by `sweepRunning`) and `bypassNo` (why not Bypass: the policy, its sandbox, how it started).
- `laterAdd { tab, text, at, ms? }`, `laterSet { id, tab?, text?, at?, ms? }`, `laterRm { id }` (later.ts; API 270):
  Send later's messages for agent tabs, `state.laters` (`{ id, tab, ws, text, at, ms?, failed? }`, the view's `laters`).
  `laterTick` (30 s; `LAKI_LATER_MS`) sends each one due as `send` (`whenIdle`, `steer`, `stamp`'s dates as of then),
  then the `later` event (`{ tab, text, queued? }`, or `failed`); its tab gone or not running: kept with `failed` (why)
  until `laterSet` (any change tries again; at now or before: at once) or `laterRm`. The user's (`AGENT_NO`); a phone's
  at the answer level as a send's (main.ts `ANSWER_SAYS`: `sendOk` of its tab and text). Laki AI's stay in the window.
- `failDismiss` (`{ tab }`): clears a tab's `failed`, and its `loop` (Needs you's *Let it work*: `loopLet`, none again this turn; not from an agent: `agentTab`).
- `archiveIdleTick`, `longTurnTick` (`{ now }`: tests', `archiveIdleTick`'s only under the rig's `LAKI_TEST_PARENT`): the loops below.
- `longStop` (`{ tab }`, agents refused): a long turn's notification's Stop, `{ stopped }`: its Esc while the turn it told of runs.

### main.ts' guards, asks and search, in modules of their own

- `wsGuard.ts`: the sockets' and sealed calls' guards; main.ts' upgrade and `/rpc` still make the checks. A sealed call's
  salt once (`saltOf` reserves it while its body streams, `saltKeep` keeps it in `<data>/e2e-salts.json` before the call
  runs: a line appended a call, compacted at the start, every 10 minutes and each 1,000 lines; a failed write refuses the
  call, 503, never runs it unguarded: `docs/dev/remote.md`), an address's failed ones (`sealedFailed`, `FAILS_MAX` a
  minute), a refused WebSocket logged once per address and Origin (`refusedWs`, L15), paired devices' sockets (`devSocks`,
  closed as one is revoked), a passkey device's lock (D6: `lock`, `unlocked`, `idleLock`, `lockOk`), remote access's
  sockets (`farSocks`, closed as it stops).
- `agentAsks.ts`: an agent's asks of the user before its call runs: a profile changed (`presetAsk`), something removed or
  exposed (`rmAsk`, `exposeAsk`, `wsRmAsk`), a workspace you named renamed (`renameAsk`), another app's window looked at
  (`windowAsk`), a command in a new terminal tab (`cmdAsk`: no hidden characters, short enough to show whole). Each is a
  card in Laki's window (widgets.ts `answered`); no window, no answer or a no: refused. A call with no agent caller (yours)
  never asks.
- `omni.ts`: `omniSearch` (⌥⌘F's All): the chats (meters.ts `chatSearch`), Notes, Specs & Brainstorms (their README.md)
  and each live worktree's diff against its base (a path, or a line it adds or takes out; `diffHits`), `OMNI_EACH` (20) of
  each at most (`more`: a kind with more), the whole within `OMNI_MS` (200 ms) or the `wait` asked for, up to `OMNI_WAIT`
  (3 s): a kind cut by time comes back `late`, with what it had by then (the window asks those once more, longer). Recording mode:
  nothing of a Private project or workspace. The user's alone (gates.ts). A worktree's new (untracked) files go in as
  added ones (`newAsDiff`: the first 100, each up to 1 MB, a binary's path only; files.ts `newText`, as the sidebar's
  +/- reads them), kept with its diff (`diffKept`).

### MCP

`src/cli/mcp.ts`, `laki mcp`: JSON-RPC 2.0 over stdio, a message per line (`initialize` echoes the client's
protocol version; `tools/list`, `tools/call`, `ping`, `resources/list`, `resources/templates/list`, `resources/read`,
`prompts/list`, `prompts/get`; notifications get no answer, other methods -32601; `notifications/cancelled` aborts
that request's daemon calls, through conn.ts `rpc`'s signal (a laki_alert's card goes with its socket), and sends it no
answer). Each listed tool carries a `title` and MCP's
annotations (`readOnlyHint`, `destructiveHint`, `openWorldHint`, all said: shared/tools.ts `mcpHints` of a `Tool`'s required
`title`, `does` and `world`); an extension's tool is never read only, destructive by MCP's default, open world. A tool
marked `does: 'read'` calls only gates.ts `READ_METHODS` (test/read-tools.test.ts reads each one's `run`: a write there fails it).
Elicitation (`elicit`): a client whose `initialize` declares `capabilities.elicitation`, outside a Laki tab (no
`LAKI_TAB`; not Laki AI's or an extension's permission server), gets an `elicitation/create` (one sentence naming the
object: `elicitWhat`; a schema of one boolean, `allow`) before a `does: 'delete'` tool runs (its `asks` narrows it:
laki_reminder's rm, laki_notes_write's replace, laki_memory_write's change); the daemon is called only on accept;
decline, cancel or no answer in `LAKI_ELICIT_MS` (120 s; then `notifications/cancelled` for it) is an error result,
nothing done. A client's answer is a message with that id and no method. A convenience, not a gate: the daemon's own
gates and asks are the same after a yes (test/mcp-elicit.test.ts). Resources: `laki://ws/<id>/diff` (the
`laki_diff` tool's `diff`, cut at 200 KB with a note), `laki://ws/<id>/plan` (its tabs' plans from `state` as a Markdown
checklist, `planMd`), `laki://project/<id>/memory` (the `laki_memory` tool's): listed for `$LAKI_WORKSPACE`'s own in a tab,
every live one otherwise (a trusted client's `state` keeps to its projects); read through those same calls, so their gates
hold (Recording mode's `hiddenNo`: `diff` is in `RECORDED` with `turnList` and `turnDiff`). Prompts: `templatesFor`
(Settings' and the caller's project's), `promptArgs` (prompt, then each `{{name}}` that isn't a date), `prompts/get` fills
with `templated` as the new-workspace page does, one user message; read-only (`test/cli-more.test.ts`). Live (`watch`,
`test/mcp.test.ts`): `capabilities.resources.subscribe`; `resources/subscribe` and `unsubscribe` take a workspace's diff
or plan (memory refused); while one is subscribed, `follow` long-polls `viewTick` (never starts a daemon) and, as its
`seq` moves, `look` reads the view (250 ms at least between looks; a daemon without `viewTick`: a look every
`LAKI_MCP_WATCH_MS`, 5 s, as before) and sends `notifications/resources/updated` when one's mark changed (the plan's `planMd`, the diff's `stat` but conflicts, with its `fp`: a mark of the diff's content, so an edit
that keeps its numbers is told too) and, a look every `LAKI_MCP_WATCH_MS`, `notifications/tools/list_changed` when `extNames(extTools())` did (since
the client's last `tools/list`); `listChanged` advertised for every client but a trusted one (no extension tools). Each tool is
one or two `rpc` calls (`shared/tools.ts` `tools(rpc)`: Laki AI passes the daemon's own); none deletes, archives or ships.
`laki_wait` (A5) is `laki wait`'s `waitTabs` (`state` every 3 s until no named agent tab runs or has a queue), capped at
4.5 minutes a call, under a client's MCP_TOOL_TIMEOUT (5): `timedOut` and *still running* past it. The CLI's own (A4):
usage.ts `FLAGS`, each command's options read off its USAGE lines (`EXTRA` in main.ts for a few it doesn't list), and
`TEXT_AFTER`, where a free-text command's words start; `laki version` (A9: shared/version.ts' `VERSION`, the build's
`__VERSION__` or package.json beside the source; `ping { caps: true }`'s `version` for the daemon's) and `laki doctor`
(`doctor`'s fields as ✓ ● ✗ lines with a fix each: `types.ts` `doctorRows`, `doctorText`). R6: `laki doctor --bundle [--out f]`
(`diagnostics`, core.ts; FROM, refused for an agent's caller (`notAgent`), REMOTE_NO and ANSWER_NO): the version, build,
API, OS, node and Electron, `doctorText`, each agent's `--version`, counts, the Labs on, `tailOf` daemon.log and app.log's
last 200 lines, all through `diagRedact` (shared/secrets.ts, `laki logs`' too: the home folder as ~, `SECRETS`' shapes, 48+ hex characters, `NAME=value`,
what's before a URL's @, JSON's prompt/text/message…, `--prompt`, an alert's words). Help's head, About and ⌘K's *Copy
diagnostics* (panels.tsx `CopyDiagnostics`) copy it. The daemon's uncaughtException and unhandledRejection (main.ts)
count in `troubled`: the view's `trouble { n, last, at }`, the app's bar (Copy diagnostics, Restart the daemon: `shutdown
{ keep: true }`, ×: until the next one). A hung daemon: its event loop watched by a 100 ms ticker of its own (main.ts, every 2 s; not `monitorEventLoopDelay`, whose `reset()` lost a block it hadn't ticked for yet:
a tick more than 2 s late is one log line with how long and the API methods running or begun meanwhile, `running` and
`begun` around `call()`, at most once a minute; `LAKI_TEST_BUSY=<method>` makes that method spin 3 s, restart.test.ts);
the app's main pings it every 5 s while a window is open (2 s to answer, any answer counts), conn.ts' `pingStep`: 3 misses
in a row send the window `daemon-hung` (each miss after; the next answer clears it), its bar *The daemon isn't
answering* with Restart the daemon (main's `daemon-restart` with `hung`: SIGTERM, then SIGKILL after 5 s; *your
terminals stay* only with the pty host on and running) and Wait (hidden until it answers and stops again). No restart of
its own, nothing in headless mode. Its `state` (also `laki ls --json`, which the skill has agents
run) leaves out settings, projects' config, queued prompts and remote access's link: an agent's transcript keeps them. stdout is the protocol's, so the daemon starts at the first
tool call (`ensureDaemon`), never before. The caller (M5): main.ts' `whoCalls`, for every local client, its Origin or not (`/rpc`'s
`req.socket`, a WebSocket's `local`; not remote access's page, whose Origin takes only its own token: `tokenOk`) and the
`FROM` or `CALLER` methods, asks `core.tabOfPeer` (the socket's other end by `lsof -iTCP@127.0.0.1:<port>`, its parents by
`ps`; on Linux `peer.ts`' `procPeer` and `procParent` over /proc; to a live session's PTY, else (#14: a double fork) the tab whose PTY is its terminal, `ps -o tty=`, one call; then a shell tab's `treeAgent`: every process under it by one `ps -Ao`, an agent among them makes it an agent's, with no window too; once per connection, `peerOf`, as
a method first needs it, a WebSocket's as it opens; `/usr/sbin/lsof` and `/bin/ps` by path: a daemon with no PATH; the
app's window comes with the app's token and isn't looked up (S1, below); the daemon's own process, `laki serve`'s, and
its children are yours) and puts that tab in `from`
or `caller` over what the env said (`wsNew` and `wsFan`, both `CALLER`: `byCaller`'s `from` is the found agent's workspace,
else a non-blank one the RPC says (`saidFrom`, `tabNew`'s too), else none; N14: `from: ''` skipped `agentNoCmd`, `cloudCheck`
and the agent's mark; `wsFan` checks each preset's `agentNoCmd` before any worktree); a process in no tab with a terminal
of its own: the env's (yours); one in no tab with no terminal (S1), none at all, or the client gone
before the answer: refused, `core.WHO` (fails closed; daemon.log says which). `scheduleSet` from an agent saves it off,
`scheduleRun` and `flowAnswer` refuse one (`notAgent`), `agentNo` refuses `AGENT_NO`'s (`widgetToolAnswer`, `aiAnswer`,
`answer`, `widgetFileSave`, `remoteStart`, `memoryCompact`, `prReview`, `prComment`: gh posts them as you; `prAct` approve, close and merge too (S3: a merge puts code in the base unread; `wsSet`'s `autoFix`, `autoReview`, `autoMerge`, `autoLand` are the user's as well); `shutdown`, `laki stop`; `checkAgain`, `checkStop`; each one in `FROM` or `CALLER`, checked as the daemon loads, and `notAgent` reads `from` or `caller`: a `from` the RPC says alone was an agent's to leave out), `projectTrust` with a `hash`, `projectSet` with `config` or
`memory` and `memoryAdd` `auto: false` (`--mine`) (N15: what runs in every new workspace, and the list every agent starts
with; an agent adds learned ones, `by` its found tab), `settingsSet` changing a `REMOTE_KEYS` setting and `input` into a tab that
asks something (`core.asking`); a sandboxed agent's (`boxNo`, `core.boxedCaller`: its tab's `sandboxed`) `tabNew`, `wsNew`
and `wsFan` start sandboxed (`sandbox: true`; `false` refused, an agent with none refused by `modelCheck`), and a shell tab
or workspace, `run`, a `send` or `input` into anything but an agent's tab, and a `!` line (claude's and codex's command
mode) are refused; and `send`/`screen`, `input` (as a send), `tabNew` with a `prompt` (as a send, `target` *a new agent tab*) and a WebSocket's `attach` (as a screen) into
another workspace's tab ask, and `widgetEmit` with another workspace's `ws` (`emit`: its `target` the event, `text`
its data) (`crossAsk`: widgetTools.ts' `answered`, a `toolAsk` with `cross`, `from`, `to`, `target`, `text`;
App's dialog and notification; `always`: `crossOk`, in memory; a send or screen of a workspace whose `from` is the
caller's (a worker it started: laki-orchestrate's) doesn't ask: it wrote that prompt anyway). `state` gives each project's `groups` (its seps' names) and `groupTemplates`
(a group's prompt template by the group's name), and each workspace's
`group` (the sep above it, `rowsOf`); `laki_new_workspace` `group` (a name, any case, or an id: `groupOf`, refused
when there's none of it) is `wsNew` `place`, its template the one used when none is given (one still in `kit`'s
templates), and Laki AI's `SYSTEM` has it pick the group that fits (`shared/tools.ts` `groupRule`: by what the names
mean, a general one last, none when none plainly fits; the laki skill's `laki new --group` too). Each workspace's
`related` and `from` too; `laki_new_workspace` `link` is `wsNew`'s, and `tools(rpc, from)`'s `from` (the CLI's
`$LAKI_WORKSPACE`; the daemon drops its own at start, so Laki AI's have none) its `from`. Tested in `test/cli.test.ts`.

More of `agentNo` (teardown S1–S11, `test/agent-gates.test.ts`): `input`'s `data` and `send`'s `text` must be strings for
every caller (`text()`: the gates read `String(x)`, node-pty writes an array as bytes); `wsRm`, `projectRm` and
`scheduleRm` from an agent ask in the app (`rmAsk`: a `toolAsk` with `cross: 'remove'`, once only; a worker the agent
started itself is its own to delete; no window: refused); `fileWrite`, `fileNew`, `fileUndo`, `hunkUndo`, `hunkRedo`
(`FILE_EDITS`) only in the agent's own workspace and never under `.git`; `tabClose` only its own workspace's tabs;
`tabSet` only its own tab; `shareStart` never; `openIn` with a `file` in its default app or a browser (`BROWSERS`,
`fileApp`; S7) never (a page it wrote would run outside Laki); `tunnelStart` asks in the app (`exposeAsk`: a `toolAsk`
with `cross: 'expose'`, who and how long shown, once only) unless the project has an `expose`, which remote.ts'
`exposeRule` holds every caller to. A sandboxed agent (`boxNo`) is refused the file edits and the removes outright. An agent's
`settingsSet` is an allow-list (`agentSettingsNo`): it may change only gates.ts' `AGENT_SETTINGS_OK`, how Laki looks and
is laid out (theme, fonts, accent, corners, density, glass, icons, the sidebar's and the rail's rows and buttons, where
the tabs are, the status bar, saved layouts, the Reader's switch); any other key that differs from the saved one is
refused through `notAgent` (so it's in the workspace's agent log), one sent back unchanged goes through, and a key
nobody listed is refused too. `AGENT_SETTINGS_NO` names the rest of the Settings type, each the user's on purpose (Global
memory, `flowVars`, `storageDir`, `worktrees`, notifications, `voice`, `ai`, `readerTools`, `keys`, `cmdKeys`, the global
answer keys: `allowOn`, `allowKey`, `denyOn`, `denyKey`, `talkOn`, `talkKey`, in `REMOTE_KEYS` too; scheduled runs'
limits, `labs`, `workflows`, `turnsKept`…); `test/settings-gates.test.ts` (no daemon) fails on a Settings key in
neither, and `test/docs.test.ts` holds SECURITY.md's paragraph to them. The call's own keys (`from`, `caller`,
`byClient`, `now`, `touchTicket`, `cid`: `CALL_KEYS`) are no setting. Recording mode (S7): `state` from an agent,
Laki AI's (`aiRpc`) and the state a WebSocket of an agent's process or remote access's page gets go through types.ts'
`recorded` (no private workspace, its tabs, nor a private project), the other events such a socket would get go
through `isHiddenEvent` (one naming a private workspace by its `ws`, `tab`, `project` or a notice's `to`: not sent;
main.ts `opened()`'s `send`), and `turnList` and `turnDiff` refuse an agent a
private workspace that isn't its own (`turnsSeen`); `whoCalls` looks the caller of those three (`RECORDED`) up only
while that mode hides something.

### Per-tab tokens (S12)

`whoCalls` names a caller by its socket's process (`peerOf`); a process that leaves its tab's tree (setsid, launchctl,
tmux) used to count as you. A token per tab makes an agent's caller a fact the daemon holds.

- **The token.** `spawnTab` makes 32 random bytes per start (`LAKI_TAB_TOKEN` in the tab's environment, beside
  `LAKI_HOOK`), kept on its `Session` (`tabToken`) in memory only: never in state.json, the view or a log. A restart of
  the tab makes a new one; `core.tabOfToken` finds none once the start ended (exited, restarted, closed, a new daemon).
- **Who sends it.** `src/shared/conn.ts` `rpc` (the CLI, `laki mcp`, `laki hook`) sends `Authorization: Bearer
  <LAKI_TAB_TOKEN>` when the variable is set. A 401 with it (a start that ended, another Laki's tab) is sent again with
  daemon.json's token: as before, by its process.
- **What the daemon does.** `/rpc` takes the main token or a live tab token (never from remote access's page; the
  WebSocket takes the main one only). With an **agent** tab's token the caller is that tab for every `FROM` and `CALLER`
  method and for `hook` when its process is in no tab or can't be found (`callerOf`); a process found in another tab is
  that tab's, so a token read out of another tab's environment gains nothing. The daemon and the app delete an
  inherited `LAKI_TAB_TOKEN` as they start. A **shell** tab's token only lets the call in:
  who typed there is still looked up (`peerOf`, `treeAgent`), since an agent's `ps` can read a shell's environment. The
  main token from a process found in a tab stays an agent's, so reading daemon.json gains nothing while it's in the tree.
- **The sandbox.** A sandboxed claude's generated settings deny reads of the data folder (S6, `docs/dev/agents.md`):
  its Bash commands (`sandbox.filesystem.denyRead`, `allowRead` for what it needs) and its Read tool (`Read(//…)` deny rules). Its `laki` calls run outside the sandbox
  with the tab's token. ponytail: codex's sandbox reads everything, and an agent with no sandbox can still read the
  file, drop its environment and leave its tree: then it's you, as before.
- **SSH hosts** have no token (no CLI there reaches the daemon). **Remote access** keeps its own token and origin.
- **Tests.** `test/caller.test.ts` (S12): a process in no tab with the tab's token is that agent; with daemon.json's
  it's you; a wrong token and an ended start's are 401; the CLI with a stale one still works; the sandbox settings.
- **Not built.** The hook's key folded into the token; `from` filled on methods outside `FROM`/`CALLER`; tokens kept
  across a daemon restart (R6's pty host would need them in state.json).

### The app's token (S1)

daemon.json's token says nothing of who calls: an agent that `setsid`s and double-forks out of its tab used to count as
you (`if (!tab) return p`). Now only two kinds of caller in no tab are you.

- **The app.** main.ts' `appToken`: 32 random bytes per daemon start, never on disk. The starter that asks for it
  (`ensureDaemon(env, true)`: the app's main, `scripts/demo.ts`; the test rig) spawns the daemon with a pipe on fd 3 and
  `LAKI_APP_PIPE=3`, and the daemon writes it there once daemon.json is written. An app that finds a daemon running (the
  CLI's, or one an earlier app left) sends `appPair` with daemon.json's token: `core.appPeer` gives it only to a GUI app
  on the daemon's own binary that LaunchServices knows finished launching (`lsappinfo info -long`'s
  `LSApplicationHasSignalledItIsReady`, read by helper.ts' `lsAppExe`; macOS 27's `-only` prints no keys: Electron as node, `open --env ELECTRON_RUN_AS_NODE=1` too, never says so), in no
  tab; Linux: `/proc/<pid>/exe` and no `ELECTRON_RUN_AS_NODE` in its first environment. A daemon on plain node (no
  `process.versions.electron`: from source, the test rig) gives it to none: no app runs on its binary, any node script does. conn.ts keeps it in memory
  (`appToken()`, paired again when the daemon's pid changes) and main's `conn` IPC gives it to the app's pages, whose
  WebSocket sends it. A call or socket with it is yours with no lookup (`whoCalls`' `app`, `apps`); a `from` it says
  still makes it stricter. `LAKI_APP_TOKEN` in the environment is read once and deleted (a test's CLI, the UI smoke's
  app); the daemon deletes it from its own. main quits when started with Chromium's `--remote-debugging-*` switches.
- **A terminal of yours.** With daemon.json's token, `core.tabOfPeer` (`peerInfo`) returns no tab for a process whose
  controlling terminal (`ps -o tty=`; Linux: `/proc/<pid>/stat`'s `tty_nr`, `peer.ts` `procTty`) is none of Laki's
  ptys, or one under the daemon's own process (Laki AI's `laki mcp`, an extension's script); anything else in no tab
  throws `core.WHO`, and `FROM` and `CALLER` methods (and a hook without its key) are refused. A WebSocket of such a
  process gets the masked view. Methods outside `FROM`/`CALLER` (`ping`, `state`) still answer.
- **What stops working.** `laki` from a launchd or cron job, an app's MCP server (`laki mcp` in another app) or
  `ssh -T`: refused what asks who. A process with a terminal of its own that isn't a tab's (`script`, `expect`, a tmux
  server it starts, but your Terminal's too) is asked about once: core.ts `Term` (its tty and its session's leader: pid
  and start time; macOS: the `s` row of `ps -t`, Linux: `/proc/<pid>/stat`, peer.ts `procSession`), `termOk`/`termAllow`
  (in memory: each entry's leader, tty, cmd, chain, `at`, `lastAt`, set by `termSeen` as `termAsk` passes it; gone with
  its leader or after `TERM_IDLE`, 12 hours, with no call), `termStart` (the daemon's own terminal and `LAKI_START_PID`'s,
  which conn.ts sets as it spawns one: allowed from the start, `start: true`, never timed out). `termList` (the entries,
  last call first) and `termRevoke { key }` (not a `start` one: *started Laki stays*) are the app's window's alone, as
  `termAnswer` (`AGENT_NO`, `REMOTE_NO`, `ANSWER_NO`, no client scope): Settings › Security › *Terminals*. main.ts `termAsk` (from `callerOf`, so only `FROM`/`CALLER`
  methods and a keyless hook): no app window, refused at once; else the event `termAsk { req, tty, cmd, chain }` to the
  app's windows only, the call held up to 60 s (`LAKI_TERM_WAIT`), calls from the same terminal sharing the one ask;
  `termAnswer { req, allow }` is the app's token's alone (checked in `call` before anyone is looked up; `AGENT_NO`,
  `REMOTE_NO`, `ANSWER_NO`), then `termDone { req }`. The window's card is the tool ask's (`toolLine`: *Allow this
  terminal* / *Deny*). The CLI (conn.ts `post`, a tty outside a tab) asks `termHeld` over `/rpc` a second in and prints
  *Approve this terminal in Laki's window…*, waiting 70 s then. A WebSocket from a terminal not allowed yet gets nothing
  (no view, no event, its messages held) while `termAsk` waits: Deny or no window closes it 4403. Allowed, then past
  `TERM_IDLE`: the masked view, and in Recording mode an agent's filter (`recorded`, `isHiddenEvent`); `termRevoke`
  closes its sockets at once (`termSocks`). ponytail: you can allow the wrong terminal; a native addon in Electron run as node could pass `appPeer`.
- **Tests.** `test/agent-gates.test.ts` (S1): a detached child with daemon.json's token is refused `tabNew` with `cmd`,
  `settingsSet`, `answer`, `prAct` merge, `wsSet` and `appPair`; the CLI under `script` (a terminal) and the app's
  WebSocket aren't. The rig's `rpc` and `connect` use the app's token, `rig.cli` passes it as `LAKI_APP_TOKEN`.

### Trusted clients (T1)

S1 refuses a caller in no tab with no terminal (`core.WHO`): an app's MCP server, a launchd job. A trusted client is
such an app with a capability of its own: a token that names it and says what it may do, where the peer check can't.

- **The store.** `src/daemon/clients.ts` (no core import): `clients.json` (0600) holds each client's `id`, `label`,
  `scopes` and the SHA-256 of its token; the token (`lakic_` and 32 random bytes in hex) is written once to
  `clients/<id>.token` (0600, the folder 0700). `clientOf` hashes the bearer and compares in constant time
  (`timingSafeEqual`); `clientMint` makes or rotates (same id, the old hash replaced), `clientRm` revokes (entry and
  file gone). Every call reads the list in memory: a revoke holds at once.
- **Bound** (T13). `clientAdd`'s `bind` (or `clientAnswer`'s, the card's *Allow, bound to its program*) mints it with
  `bind: true`; main.ts' `clientBound`, first in `clientCalls`, finds the caller's pid (`core.peerPid`, once per
  connection) and `progOf` it (lsof's first `txt`, `/proc/<pid>/exe` on Linux; `codesign -dv`'s TeamIdentifier, cached
  by path and mtime). `bindCheck`: the first program binds it (`bound { path, team?, name }`), then path and team must
  match, else refused (`clientLine`: one line in its log) and one notice per program (`alertShow` with Revoke and Allow
  this program, the Mac's choices: `remoteNo` refuses them over remote access). No program found: refused. A rotate keeps
  its program; `--bind` binds it anew. A shared interpreter (`SHARED`: node, python…, bun, deno, ruby, sh, bash, zsh)
  gets `script` too (`scriptFrom`: its first argument that isn't a flag, from `/proc/<pid>/cmdline` or `ps -o args=`;
  inline code none), shown only, never compared: on the notice (with a warning that Allow binds the interpreter), the
  rotate card and Settings (`bound.script`, `lastScript`: `clientSaw`, each bound call's; `sharedInterpreter` in the
  list).
- **Who mints.** `clientAdd` and `clientRotate` (`FROM`, `AGENT_NO`, `REMOTE_NO`, `ANSWER_NO`) refuse a `from` with a
  tab (whoCalls': any tab, a shell's too: an agent may type there), then `clientAsk`: the event `clientAsk { req, what,
  label, scopes, file }` to the app's windows only (as `termAsk`), held `TERM_WAIT`; `clientAnswer` (the app's token only,
  checked in `call` before anyone is looked up, as `termAnswer`) answers it, then `clientDone`. No window: refused at once.
  A client's own token can't call them (no scope has them), nor a tab's token (whoCalls finds the tab), nor remote
  access. App.tsx shows it on the tool ask's card (no Allow on the notification). `clientRm` asks nothing (it only takes
  away); `clientList` is yours (`AGENT_NO`). A rotate whose client was revoked while it waited is refused at Allow;
  `clientFind` refuses a name that is one client's id and another's name. Settings › Security › Trusted clients (SettingsClients.tsx) lists them, with Rotate, Revoke and its log.
- **Its log (T12).** `clientLog.ts`: every call of a client's, from `clientLine` (main.ts): when, the method, the target
  its method names (`CLIENT_WS`' parameter: a workspace, `ws/tab` or a project id), ok or the refusal's first line;
  never a message's text, a prompt or a screen. A read (`CLIENT_READ`) folds into one line per method and target per 5
  minutes, with `n`. The newest 2,000 per client in `<data>/client-log/<id>.jsonl` (0600; appended, rewritten whole
  when cut back or after a fold, at most every 5 s); gone with `clientRm`. A `lakic_` token nobody has: `unknownToken`
  (today's count, the last time, its caller once `peerWho` says), never the token. `clientLog { id?, refused? }`
  (`FROM`, `AGENT_NO`, `REMOTE_NO`, `ANSWER_NO`, no client's: the user's) gives `lines` (newest first) and `unknown`;
  `clientList` adds `today` (calls today). `laki client log <name> [--refused]`. Settings › Security's *Show its
  workspaces* is the sidebar's filter `Find.client` (its unarchived workspaces picked: the picked rows' bar archives them).
- **Recipes.** `src/shared/clientRecipes.ts` (pure): `RECIPES` by id (`mcp`, `raycast`, `launchd`, `shortcuts`, `script`),
  each a title, its `scopes` (create and send at most; `script` none) and `make({ tokenFile, lakiBin, name, home? })` →
  `{ files?, snippet, steps }`, paths shell-quoted (`shq`) or XML-escaped, the token's file only. The CLI's `--for` (an
  unknown id: `recipeOf` names them) sends the recipe's scopes to `clientAdd` when `--scopes` isn't given, then prints
  `recipeText` with `laki` as found on PATH; `laki client show <name> --for <id>` reads `clientList`'s `file`; `--write
  <dir>` saves the files there (nothing else is written). Settings › Security's *Copy config for…* builds the same with
  `cliState`'s launcher (`test/clients.test.ts`).
- **Expiry, use, limits (T9, T11).** A token lasts `EXPIRE_DAYS` (90) from its making or rotate (`clientAdd`/`clientRotate`'s
  `expires`: `30d`, a number of days, or `never`, which the card then offers as *Allow, never expires*: only that pick
  makes it so; `clientAnswer`'s `never`). One past its `expires` (a record from before: `at` + 90 days) is refused in
  `clientCalls` before anything else, naming `laki client rotate`. Each call sets `lastAt` and `calls` (`clientUsed`:
  in memory, clients.json written once a minute at most). `limits` (`Limits`: `wsPerHour` 10, `agentsAtOnce` 3,
  `sendsPerMinute` 50; `--limits ws=…,agents=…,send=…` at add or rotate, a rotate keeping its own unless named; the
  card says them) are `clientLimit`'s, after the scopes in `clientNo`: `wsNew`, `wsFan` (each fanned agent) and an
  agent's `tabNew` against a sliding hour and against its agents running or waiting in its own unarchived workspaces
  (`ws.client`, read from the state each time, so a restart keeps it), `send` against a sliding minute
  (`LAKI_CLIENT_SEND_MS` in a test's daemon); counted as a call is let through. A refusal names the limit and when it
  frees; daemon.log once a minute per client, and `clientQuiet` (a toast in the window) the first time in an hour. Reads
  aren't limited. `clientList` adds `daysLeft`, `expiresAt`, `unused` (no call in 30 days), `limits` and `use`; a token
  ending within 7 days is a `clientQuiet` line once a day as a window connects.
- **The CLI.** `src/shared/conn.ts` reads `LAKI_CLIENT_TOKEN_FILE` (wins) or `LAKI_CLIENT_TOKEN` once and deletes both
  from its env (and the daemon and the app's main from theirs), so nothing Laki starts inherits them. `asClient()`: none
  with `LAKI_TAB_TOKEN` (the tab wins; a note on stderr once) or in the app's main (`appMode`). A 401 with it throws the
  daemon's `CLIENT_GONE`, never retried with daemon.json's token; `alive()` takes `CLIENT_GONE` as running, so
  `ensureDaemon` starts no second daemon for a revoked client; an unreadable file throws before any call.
- **The daemon.** `/rpc` only (never the WebSocket, never remote access's Origin): `clientOf(bearer)`; a `lakic_` token
  it doesn't know is a 401 with `CLIENT_GONE`. `call(…, client)` drops any `byClient` an RPC says, then
  `clientCalls`: for `FROM`/`CALLER` methods `core.peerTab` (peerInfo's tab; throws only when the process can't be
  found: `WHO`); a process in a tab is that tab's call (`whoCalls` as any other: S12's rule, a token read out of a file
  names its reader); else the client: `from` and `caller` dropped, `byClient` its id, and `clientNo`.
- **Scopes, on the agents' rules** (`clientNo`). A client's call is held by what an agent's already is, a scope lifting
  one named refusal, so a rule is written once and a method safe for agents is safe for clients. First the method:
  gates.ts' `clientMethod(method, scopes)` (pure; `test/client-gates.test.ts` runs it over every method in `test:fast`):
  the reads (`CLIENT_READ`: `ping`, `state`, `clientWho`, `screen`, `diff`, `wsStat`, `wsPeek`), else its scopes'
  (`CLIENT_SCOPE`: `create` `wsNew` `wsFan` `tabNew`, `send` `send`, `cmd` `run`, `remove` `wsArchive` `wsRm`, `ship`
  `ship` `prAct`; never an `AGENT_NO` method, `shipDraft` included), else no. Then what the call says:
  - without `cmd`: a command of its own (`core.ownCmd`: `--cmd`, `custom`, a command profile; a shell tab is fine, it
    can't be typed into), a terminal's screen or send, keys without Enter, and `bangNo` (boxNo's own: editing keys and
    other controls, C1's too, which `noKeys` strips before typing, then a `!` line);
  - without `yolo`: an agent that never asks (`core.startsAskless`: its pick, else its profile's mode or flags; per
    preset for `wsFan`), `sandbox: false`, a send into a tab whose agent never asks (`core.tabNeverAsks`: its start's
    mode or a switch to Bypass since);
  - never: `force` or `allowSecrets` on any method (by the parameter, as `core.gated`'s "never overrides a gate"),
    `codespace` (billed), `forkOf` or `resume` (a chat by its id, claude's `--resume`: any project's, a hidden one's too;
    no tab says whose).
  - An ask is never a client's to answer: `agentSend` sets `agent` on a client's send to an agent tab, so `core.send`
    refuses one that asks (unless `whenIdle`) as it types; into a terminal (`cmd`) not while its agent asks
    (`core.asking`). A client's `steer` and `vars` are dropped. A refusal names the scope it takes.
- **What a call names.** gates.ts' `CLIENT_WS`: per client method, the parameter its handler reads for its workspace
  (`id` for `wsPeek`, `wsArchive`, `wsRm`; `ws` for the rest; a send's or screen's `target`; `wsNew`'s and `wsFan`'s
  `project`), so `--projects` and Recording mode check the workspace acted on (a `ws` beside an `id` is no decoy);
  `clientNamed` resolves only that one. main.ts throws as it loads when a client method isn't in it.
- **Projects.** `--projects` (`clientAsk`'s `projects`: ids, names or paths through `findProject`; `all` clears; a
  rotate keeps them unless said) keeps a client to those: `clientProject` refuses a call whose project (a new
  workspace's, the named workspace's or target tab's) isn't one, and `state` goes through types.ts' `onlyProjects`
  (`viewWithout`, recorded()'s, plus scheduled tasks, runs and archived projects). Listed on the Allow card.
- **Recording mode.** `state` is `recorded()` for a client (`byClient`); `clientHidden` runs `hiddenNo` (turnsSeen's
  rule, with no workspace of its own) on the workspace a call names (a send's or screen's target, its `ws` or `id`) and
  refuses a private project for a new workspace, in a missing one's words.
- **Identity.** `wsNew` keeps `ws.client` (its label then): Created by in the tab bar and Info, `laki ls`; its prompt
  and its sends aren't your prompt history (`yours`, `agentSend`). `clientLine`: daemon.log gets `client <label>:
  <method> (<agentWhat>)` for each call that changed something or was refused (reads aren't logged, as agentLog).
- **laki mcp.** For a client (`asClient`), `tools/list` and `tools/call` keep to `CLIENT_TOOLS` (`laki_state`,
  `laki_screen`, `laki_wait`, `laki_diff`; `laki_new_workspace`, `laki_new_tab` with create; `laki_send`,
  `laki_ask_agent` with send), its scopes asked once (`clientWho`), no `laki_more`, no extension tools.
- **Tests.** `test/clients.test.ts`: the store (hash only, modes, rotate and revoke); a detached process (setsid, no
  tab env) refused with no token, then `laki new` with a group, template and preset, Created by, the log line,
  refusals by scope, laki mcp's list and calls, a token in an agent's tab and the CLI in a shell tab (the tab wins),
  rotate, revoke (no second daemon), an unreadable file, no window; a table per scope (allowed with it, refused without
  it), `--projects`, an ask never answered (an agent tab's, and with `cmd` a terminal's whose agent asks: a stand-in
  claude with its cursor hidden, as the real one's menu), control keys, `force`, Recording mode by id (every method that
  names a workspace or a tab, a private project), a revoked rotate.
  `test/client-gates.test.ts` (no daemon): `clientMethod` over every method.
- **Not built.** A Settings page; a per-client rate limit; a client's own asks (a client is you within its scopes,
  so an agent's cross-workspace asks don't apply to it).

### Every method is classified (S5)

**A new method must be classified**, in one place: `src/daemon/gates.ts` `GATES` (data only), a row per method of `api`:

| field | values | the gate |
|---|---|---|
| `who` (S5, M5) | `from`, `caller`, `open` | whose call: the daemon fills in `from` (the caller's tab: `agentNo` and the asks read it) or `caller` by the caller's process (`whoCalls`); `open`: anyone's, as it is (reads of the view and a workspace's facts, a connection's own `view`, `resize` and `detach`, `hook`, which `hookWho` checks) |
| `agent` (M5, S5) | `ok`, `own`, `{ no: why }` | an agent's call: as it is (a handler's own checks still hold), decided by a branch of `agentNo`'s or `boxNo`'s (`input`, `tabSet`, `tabClose`, `openIn`, `wsUpdate`, the file edits…), or the user's alone, with why (`notAgent` reads `from`) |
| `remote` (M4, D7) | `answer`, `full`, `no` | remote access: at the answer level too (main.ts' `ANSWER_SAYS` checks what `send`, `answer`, `wsNew`, `tabNew`, `wsSet`, `alertAnswer`, `unanswered` say), at Full only (`remoteNo` still refuses some by what they say), never |
| `read` (D9) | `true` | changes nothing: left out of remote access's activity log and an agent's; answer level only |
| `telegram` (P3) | `answer`, `control` | what the paired chat may do, at that level (main.ts' `TG_SAYS` checks some); none: refused |
| `client` (T1) | `{ scope, ws }` | a trusted client's: `scope` `read` (always) or one of `CLIENT_SCOPES`; `ws` the parameter its handler reads for its workspace (`null`: none); none: never a client's |

The ticks and tidies (`TICKS`: a far-off `now` ran them all) are one row each, made from `TICKS`. The sets each gate reads
are made from it, by the names they had: `FROM`, `CALLER`, `OPEN`, `AGENT_OK`, `AGENT_OWN`, `AGENT_NO`, `REMOTE_OK`,
`REMOTE_NO`, `ANSWER_OK` (main.ts' `ANSWER` with its checks), `ANSWER_NO`, `READS`, `TELEGRAM_OK`, `CLIENT_READ`,
`CLIENT_SCOPE`, `CLIENT_WS`; `FROM` also holds `attach`, a WebSocket's message (no method of `api`). A value outside its
field's lands in none of its gate's sets, and main.ts throws as the daemon loads when a key of `api` is in none of
`FROM`/`CALLER`/`OPEN`, of the agent classes (`classed`), of the remote ones or of `ANSWER`/`ANSWER_NO`; when a listed
name isn't a method; when an `AGENT_NO` or `AGENT_OWN` method isn't `FROM` or `CALLER` (an agent that left its `from`
out would pass as you); when a `READS` one isn't `ANSWER`'s, or an `ANSWER_SAYS` one isn't. So a method is never open by
default. `test/gates-snapshot.test.ts` holds every set, sorted, to `test/fixtures/gates-snapshot.json` (`UPDATE_SNAPSHOT=1`
writes it again on purpose); `test/agent-gates.test.ts`, `test/api-remote.test.ts` and `test/client-gates.test.ts` read
them against `api`'s names. `READ_METHODS` (what an MCP tool marked read may call) stays a list of its own. Placed
when the agent gate came: the ticks and tidies, `accountAdd`, `accountSet`, `accountLogin`, `skillSet`, `tabSleep`,
`prViewed`, `sideState`, `studioChats`, `aiImage` and the passkey calls are `AGENT_NO` (moved from `OPEN` to `FROM`). `pushSub` (M4) too, and only from a paired device's own unlocked socket. `wsRestore` moved too (FROM, AGENT_OWN): a sandboxed agent's refused (boxNo), another's asked as a removal is (`restoreAsk`: its tabs start again, terminals too) unless it's a worker it started, Recording mode's hidden one none.

S16: what an agent reads of a workspace through the daemon is its own, or a worker's it started (`ws.from`: crossAsk's
rule, so an orchestrator's `laki diff <worker>` still works): `files` (never a project's root), `fileSearch`,
`fileRead` and `dbRead` (its storage folder's too), `artifactList`, `diff`, `commits`, `commitDiff`, `blame`, `turnList`, `turnDiff` (its
`tab` checked as well as its `ws`), `prFile`, `prDiff`, `prFiles` (main.ts' `OWN_READS`, one branch of `agentNo`:
`readsOwn`; Recording mode's hidden workspace is "no workspace" first). Development mode's logs too: `logs` with a
`ws:<id>` key (its own branch of `agentNo`, `ownWs`: an unknown id is findWs' "no workspace", a hidden one's the same
words; `widget:` and other keys as before). `scriptLogs` (every workspace's setup and teardown runs) is the user's
(`AGENT_NO`). The reads that were `OPEN` are `OWN_READS` too: `sourceGuess`, `wsPeek` (its `id`), `wsStat`, `splitPlan`,
`overlapCheck` (an agent's: Recording mode's hidden workspaces left out of what it meets), `prLog` and `fileWeb`; an
agent's `laki rm` of another workspace goes on past the refused `wsPeek` (`wsRmAsk` names what goes in its question).
`test/docs.test.ts` holds it: an `OPEN` handler naming `p.ws`, `p.tab`, or `p.id` with a `findWs` or `core.ws…` call is
moved to `FROM` or named in its `OPEN_NAMES` with why (`unread`, `seen`, `showDone`, `baseBranches`, `prLabels`,
`tabWake`, `resize`, `detach`, `widgetTools`, `wsRestore`). A sandboxed agent's sandbox denies the data
folder where worktrees live; these went round it. They moved from `OPEN` to `FROM` (`AGENT_OK` to `AGENT_OWN`), so the
caller is its process's (`whoCalls`), never a `from` it typed; the app's own token is still never looked up, and a
terminal Laki hasn't seen is asked about once (*Allow this terminal*) as for any other `FROM` call. As the daemon loads,
every `AGENT_OWN` method must be in `FROM` or `CALLER` (else it throws: a read with no `from` would pass as yours).
Recording mode: a private workspace is "no workspace <ref>" to another workspace's agent for all of these, and for
`screen` and `send` too (crossAsk's `hiddenNo`, before any question names it); a trusted client can call none of the
file reads (`CLIENT_READ`), and `clientHidden` covers its `screen` and `diff`. Tested in `test/agent-read.test.ts`
(an agent's token with no `from`) and `test/recording.test.ts`.

S5 classified what had been missed: `aiKey`, `cliInstall`, `cliRemove`, `remoteStop`, `webhookTest`, `resourceStop`,
`flowTest`, and the notes and To-dos (`noteList`, `noteGet`, `noteFile`, `noteNew`, `noteSave`, `noteUpload`,
`todoListGet`, `todoListSave`) are `AGENT_NO`; `prAttach`, `prDetach`, `prLabel` and `portKill` only in the agent's own
workspace; `quickNew`'s Terminals workspace is a terminal for `boxNo`; `planRm`, `noteRm` and `widgetRm` from an agent
ask in the app (`rmAsk`), as `wsRm` does (`aiChatRm` stays `AGENT_NO`); `aiState` already gave an agent its own chat.
`webhookTest` also refuses an https address on your network (`PRIVATE_HOST`, as `/img`'s `webOk`), not this Mac's own
relay (`webhookUrl`'s http exception).

What any agent could stop or change for any workspace (all `OPEN` until then, so no `from` reached `agentNo`), each
handler read first: none checked the caller. Now in `FROM`: `shareStop` (its `tab`), `tunnelStop` and `widgetGrantRm`
(their `ws`) only for the agent's own workspace or a worker it started (`ownWs`: `hiddenNo` first, so a Recording mode
workspace is "no workspace"; `AGENT_OK` to `AGENT_OWN`); `flowStop` and `flowForget` pass for its own workspace's run
(`ws`, else the picked one) and ask in the app for any other, a queued one with none yet too (`runAsk`, `rmAsk`'s
card; a hidden workspace's run is "no workflow run"); `widgetLogClear` (no workspace: an extension's) and `planSave`
(the spec editor's save, which drops `planEdit`'s undo; an agent writes with `planWrite`, `planEdit`) always ask
(`rmAsk`). The window, the CLI and remote access as before. Tested in `test/agent-gates.test.ts`.

### No daemon started from a tab (S4)

A sandboxed claude runs `laki *` outside its sandbox (core.ts' `excludedCommands`), and the CLI honours `LAKI_HOME`: an
agent could write a state.json in a folder of its own and have the CLI start a second daemon there, unsandboxed. With
`LAKI_TAB` or `LAKI_TAB_TOKEN` in the environment at all (an empty one too: `LAKI_TAB= laki …`), conn.ts' `inTab`:
`ensureDaemon` only finds a running daemon (`NO_START` otherwise), and `laki daemon` and `laki serve` are refused. The
launcher on PATH (`cliText`) pins `LAKI_HOME` to its daemon's anyway; one set by hand is still read, and with no daemon
there the call fails. The rig sets `LAKI_HOME` without `LAKI_TAB`, so its own CLI calls start one as before. Tested in
`test/cli-agents.test.ts` (S4).

## MCP tool groups

`shared/tools.ts` `GROUPS`: every tool's group (`toolGroup`; cli-more's test fails on one without): core (what the laki
skill tells agents to use first: state, new workspace, send, screen, wait, diff, ask, alert, progress, secret, limits),
sessions, prs, schedule, widgets, specs, flows, memory, browser, settings. `laki mcp` (`cli/mcp.ts`) lists the core
group and `laki_more({ group })`, whose description has a line per group; a call opens that group for the connection
(answered at once, no daemon: open before the next line is read) and sends `notifications/tools/list_changed`
(`capabilities.tools.listChanged`). `tools/call` takes every tool, listed or not, for a client that never lists again.
`laki mcp --all`, `LAKI_MCP_ALL=1`, Laki AI's own backends (`LAKI_AI=1`: claude -p, codex exec) and an extension's
permission server list everything, as before. `ext_*` tools (the user's extensions') stay listed.


## #5: shared MCP servers (`POST /mcp/<id>/<tab>`)

`daemon/mcpShare.ts`: an MCP server marked `shared` (a command's) runs once; each agent's config names
`http://127.0.0.1:<port>/mcp/<id>/<tab>` instead of its command (`sharedFor` in agentCmd), with `Authorization: Bearer
<key>` (claude's 0600 file's headers, codex's `bearer_token_env_var` from its environment, OpenCode's inline config's
headers: never argv): `id` the server's command, args and env hashed, `key` an HMAC of the tab's id
(`<data>/mcp-share.key`, 0600). Its process gets an agent's environment (Hide secrets' filter when on). Before the GET pages and the
Origin check: any Origin is refused (403), a key that isn't the tab's or a server this tab isn't given is 404, GET is
405, DELETE 200. A POST's JSON-RPC message or batch: `initialize` answered from the daemon's own initialize of the
server (once per process), `ping` here, `notifications/initialized` dropped, any other request passed on with an id of
the daemon's and answered `application/json` (`mcp-session-id: laki-<tab>`), an agent's notification dropped (202: a cancel names the agent's own ids). A
`tools/call` alone with `_meta.progressToken`, from an agent that accepts `text/event-stream`: answered as an SSE stream
(`event: message`, one JSON-RPC message per `data:`), the server's `notifications/progress` for it (sent on with a token of
the daemon's, `laki-<n>`, the agent's put back) and its `notifications/message` while it runs (only while it's the one such call running: a log line names
no call, and could be another agent's), then the answer, and the stream ends (`test/mcp-share.test.ts`). The
server's own requests are refused (-32601), its other notifications dropped (`tools/list_changed` logged). `sandbox` (a shared one's, macOS): its process
under `sandbox-exec` with shared/wrap.ts' `mcpProfile` (no read of `SECRET_HOME`, other agents' settings or a file in
the data folder, no unix socket there), so a wrapped agent can't reach those through it; the profile, its paths
written in, goes in `<data>/run/mcp-<hex>.sb` (0600) and `sandbox-exec -f` reads it, never `-p`/`-D` in argv (which
`ps` shows every process); removed as the process ends, and by `restoreAll`'s sweep of `run/` at the start; switched, the process starts
again at the same URL; off a Mac, or sandbox-exec gone, it doesn't start (502). Diagnostics' *Shared MCP servers* line
says each running one and whether it's sandboxed. Its stderr: the last 200 lines per server (by `id`), masked as the
diagnostics are (share.ts `redact`) and its own env's values too, kept past its end; a call waiting as it ends gets the
last 5 in its error; `mcpShareLogs { name, project? }` (the user's: AGENT_NO, REMOTE_NO) gives them and whether it runs,
for Settings' *Logs* on a shared row.

### One daemon per data folder

main.ts `takeLock` (top level, before anything else): `<data>/daemon.lock` hard-linked from a file already holding the
pid, so no one reads it empty. A lock whose pid isn't a live daemon (`isDaemon`: `ps`) is stale, unless daemon.json's
port still answers `/rpc`'s ping with its token (`answering`: a live daemon whatever the pid says), which refuses the
start. Replacing a stale lock is one starter at a time: `mkdir <data>/daemon.lock.d` (atomic; removed in a `finally`,
and one older than `LOCK_DIR_STALE`, 10 s, from a starter that died there, is taken), the lock judged again under it,
renamed aside, and put back if it isn't the one judged. Tested in `test/api.test.ts` (four at once over a stale lock; a
dead pid with daemon.json answering; an old mutex folder).
