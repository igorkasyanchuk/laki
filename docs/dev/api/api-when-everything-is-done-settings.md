- when everything is done (`settings.whenDone`: sleep, lock, shutdown; unset or off: nothing; Settings › General ›
  *When everything is done*): core.ts `whenDone` at each view, beside `keepAwake`: armed by something going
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
- keep awake (`settings.keepAwake`, off unless true; Settings › General › *Power*): core.ts
  `keepAwake` at each view (`changed()`): while Laki's own work runs (R368, `atWork.ts` `lakiBusy`: a chat's turn, a bot's
  background command, a workflow run that computes: not one waiting for a time, a day's cap or your answer) or while a tab of an agent (`tracked`, or a shell's `runs`) is running or waiting,
  one `caffeinate -i -w <daemon pid>` (the screen may sleep; it ends with the daemon, a crash too); with
  `settings.keepScreenOn` (its *Keep the screen on*, drawn while `keepAwake` is on) `-di`: the display too, for the agents'
  reason only, never remote access's; none found (not a Mac): said once. Tested with `test/fakes/caffeinate` in `test/resources.test.ts`;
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
- `conflictRead { ws, path }`, `conflictApply { ws, path, was, text | side }`, `conflictReopen { ws, path }` (R52: a resolved one conflicted again, refused once it changed since; GitOp.resolved lists them), `conflictAsk { ws, path, line }` (F17, the window's
  alone; conflicts.ts): one conflicted file of the paused `gitOp` (shared/conflict.ts `ConflictFile`: its text with the
  markers, or `whole`: why only a whole side can be picked; the sides' branches; `was`, its sha1), that file written
  with its places picked or one whole side taken (2 and 3 of git's index, a rebase's swapped) and `git add`ed, after
  `gitGuard`, not under an agent's turn, refused when its sha1 isn't `was` any more; one place to the agent. `wsUpdate`'s continue then.
- `wsOverview { project?, ws?, only?: 'behind' | 'conflict' | 'dirty' }` (F279, branchRows.ts): `{ rows, others? }`, a row a live git
  workspace: its base fetched first (one `git fetch` a repository; a failure in `says`), behind, ahead, dirty, `clean` and
  `conflicts` (mergeCheck), PR, tabs, artifacts. A host's or a codespace's isn't read (`far`). An agent's: its own and its workers'; a
  bot kept to its projects: theirs (botReads). An update of many is a `wsUpdate { ws, bulk: true }` each (shared/branches.ts
  `bulkUpdate`, by the window, the CLI and MCP alike), so every gate of a single one holds; `bulk` refuses one at work or not committed.
- `gitLock { ws, said }`, `gitUnlock { ws, said }` (F280, gitLock.ts; the user's, a phone's at Full): a git error's lock file:
  left over (a minute old, no live git in that repository: ps excluding zombies, and each one's folder) or whose; removed after a second look. The
  window's `call` asks on any method that failed on one (GitLock.tsx), then tries it again. When a local merge says only “Unable to write index.”, Update checks for the worktree’s own index.lock and names it if present.
- `wsUpdate { ws, how?: 'rebase' | 'resolve' | 'continue' | 'abort' }` (F8): resolve, continue and abort act on a paused rebase, merge, cherry-pick or revert (the view's `gitOp`, pr.ts `gitOps`/`opOf`; none: refused): resolve tells its agent the conflicted files (fenced as data, `{ told }`), continue and abort run `git -c core.hooksPath=/dev/null <kind> --continue|--abort` with `GIT_EDITOR=true` (an editor in Laki's environment would wait; 2 min at most) (`{ continued }`, `{ aborted }`) after `gitGuard` and not under another agent's turn. Otherwise refused while another agent's turn is under way in it (git would move HEAD and files under it); a worktree's base merged into its branch when `git merge-tree --write-tree` says that's clean, or has no answer (an old git: a merge that then conflicts is aborted) (`{ merged }`), else its agent is told to merge it in and resolve the conflicts (`{ told }`, queued while it works); `rebase`: `git rebase <base>`, aborted and put back when it stops. No fetch, no push. `Stat` (the view's `stat`, `wsStat`) has `behind`, `ahead` and `clean` while the base (as this clone has it) is ahead: `rev-list --left-right --count base...HEAD`; not clean, `conflicts` too (#C1, files.ts `mergeCheck`: `merge-tree --write-tree -z --name-only` and its messages, NUL separated; each `{ path, places, kind }`, places the conflict markers in the tree it wrote (`cat-file -p <tree>:<path>`, one at least), kind by its CONFLICT message: rename, delete/modify, else content; 50 at most, `conflictsMore` past them; kept while HEAD and the base stay, no new timer). `prFix`'s conflict message and `wsUpdate`'s tell name them (pr.ts `conflictLines`, fenced as data, a control character shown as `\xNN`). An agent: its own workspace's only.
- Brief (Labs, API 294; `docs/dev/ai-and-notes/brief.md`): `briefList { ws }`, `briefRead { ws, id }`, `briefSave { ws, id?, title, blocks, markdown }`,
  `briefSent { ws, id, tab }`, `briefUpload`, `briefFile`, `briefRm { ws, id }`, the user's alone
- Desktops (Labs, API 293; `docs/dev/renderer/desktops.md`): `desktopAdd { name }`, `desktopSet { id, name }`, `desktopRm { id, to? }`,
  `projectDesktop { id, desktop }`, the user's alone; `projectAdd`, `projectNew`, `projectClone` take `desktop`
- projects and workspaces: `projectAdd`/`projectRm`, `projectSet` (name, config, `color` (`TAB_COLORS`, shared/types.ts)
  and `icon` (an `ICONS` name or icons.ts `emojiOf`'s emoji): '' (a color's `none` too) clears one, anything else is
  refused before any change; the project's ⋯ › *Color* and *Icon…*, Settings' `ProjectSection`; F14's `allow`: its
  auto-answer rules, the whole list, each through shared/ask.ts `rulePattern` (else refused whole), refused to agents
  (`agentNo`) and remote access (`remoteNo`) and under a managed policy's `allowRules: false` (policy.ts; the view's
  `managed.allowRules`); F15's `alwaysAsk`: path globs (50 at most), the whole list, refused to agents and remote access
  (shared/ask.ts `alwaysAskOf`: a matching ask's runtime `held`, the view's `tab.held`, never `autoAllow`'s; `always.ask`
  cap); F6's `paths`: a monorepo's folders that are this project (50 at most), the whole list, each a real folder of a git project on this Mac
  (sparse.ts `pathsCheck`), refused to agents; `[]`: the whole repo; `project.paths` cap; `answer` (the user's: main.ts) counts toward askStreak.ts' suggestion, `turnUndo`, `turnRewind`, `hunkUndo`,
  `fileUndo` and a failed Done check (verify.ts) call core's `streakReset`; `notes`: the user's Markdown, the
  project's ⋯ › Notes (`ProjectNotes`, panels.tsx), its page and Settings, left out of MCP's and `ls --json`'s state; `memory`:
  the project page's Memory, the whole list (the user's `MEMORY_MAX`, refused past it unless it had more; agents'
  `auto` ones, the newest `MEMORY_MAX`), likewise left out of MCP's state (MCP's `laki_memory` reads it); `seps`: the sidebar's groups (the app's word: a
  named head over the workspaces up to the next one, its count beside it; a workspace dropped on it goes first in it (its top
  third: before it), `RowDrop` `into`, from `data-head`; a workspace's menu › *Move to group* (App's `groupItems`):
  first in one, or *Out of its group* (before the first), a submenu; groups are made only from the project's ⋯, at the top), each with a `color` of `TAB_COLORS` or none and a `template` (a prompt template's name: the new-workspace page opened from the group starts with it; none set: with no template, never the last one used) and a `sort` (`WS_SORTS`; unset: the project's), and the project's own `sort` (unset: manual; App's `sortedRows`: each group's workspaces in its sort, rows unchanged; last active: `laki.active`), and `rows`: their ids and its workspaces' in order; no seps, no rows), `reorder` (projects or workspaces by id; with a sep's id, its project's `rows` too), `wsSet` (color, `muted`, `important`: its agents' asks and finishes as cards on screen, `pinned`: the sidebar's Pinned, above the projects; `railPin`: the rail's quick access, the time
pinned (their order), refused past `RAIL_PINS`, 5), `projectFile` (the repo's `.laki.json`), `branches` (`main`: origin's
HEAD, else main or master: the new-workspace page's base unless picked), `wsNew`/`wsRm` (`dropArtifacts`: its storage
deleted, not kept)/`wsArchive`/`wsRestore`/`wsFork` (`files: 'commit'`: its last commit only; else (R232) its uncommitted files come too, uncommitted: `treeCommit` of the source, on no branch, is `wsNew`'s `snap`, the new worktree made on it and reset to the commit below before setup and the agent; `turnFork` the same way) (one git worktree change at a time per repo: core's `worktreeDo` queues each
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
  40,000 bytes (24,000 yours, 16,000 learned: `shared/memoryFit.ts`; its lists show the older ones left out, muted, and
  how many, C28), and how to add to it (claude's settings allow `laki memory add .` and `rm .`); before them *Global
  memory* (`settings.memory`, Settings › Global memory: the user's own items only, the newest within 30,000 bytes);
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
  a file's `FileChip`; `id`: R79, the Board's Undo of a delete puts it back with its id, unless taken), `todoRm`;
- `noticeShow` (as `alertShow`, and `to`: a tab, `@name` or `<workspace>[/<tab>]`, a workspace without an agent the
  workspace; not refused with no app connected): `laki notice`'s card in the app's windows (the `notice` event, with
  `to: { ws, tab?, name }`), kept until answered or closed and sent to each window as it connects; `alertAnswer` answers
  or closes it (`{ ok }`, `alertDone` to every window).
- `modelStats` (A19, laki_model_stats: `project` an id or name, `days` 1 to 90, 30 by default): Usage › Models' numbers
  (meters.ts `outcomesOf`, scoresOf) per agent and model: `runs`, `firstTryPct`, `avgRetries`, `merged`,
  `medianCostUsd`; read only. `botBatchStep` (the window's: a proposed batch's step's `preset`, `model`, `effort`; Laki's
  `rec` goes): botBatch.ts' `route` filled each step it wasn't given from shared/modelRoute.ts `recommendModel` (its size
  S/M/L, said or by its words; the profiles of claude, codex, grok and agy with the models `agentModels` last heard
  (`modelsKnown`, none: the default); each agent's busiest window, one at `HOT` (85%) or more to the back; the higher
  first-try share, 3 checks or more), its reason on the card and in the view's `steps`.
- `popupShow` also takes (F34, F35, A45; laki_show, `laki_popup` its name of before, gone in the release after 0.100;
  showWhat.ts): `files` (12 at most: a path through showFile.ts, else a whole name, else every word of it in a storage
  folder's paths, `latest` the newest screenshot; several match: `{ shown: false, ask, candidates }` and no window),
  `compare` (2 pictures), `html` (2 MB, written to `scratch/show/<id>/index.html`, served at `/artifact/…?show=1`), `ui`
  (the kit's JSON, 16 KB) and `form` (askForm.ts). The event has names, kinds and paths in the workspace, never bytes or a path on the disk;
  the window reads each with `popupFile { id, n }` (its path checked again; never an agent). It waits with `choices`, a
  form, a page that calls `laki.answer` or a control that runs; `popupAnswer` then takes `choice`, `values` (checked by
  elicitContent: what won't do throws and the window stays), `value` (showBridge.ts) or `action` with `value`. All alerts,
  notices and popups together: 8 a minute (`LAKI_ALERTS_A_MINUTE`, tests'), beside each tab's 5.
- `popupShow { id, … }` (A46, alerts.ts `popupUpdate`): the window of that id changed in place: what's given replaces what it had
  (files, html, ui and form as one), the rest stays; `close: true` closes it. Its opener's only (`ownerOf`: the tab, the bot's
  chat, or a shell, as main.ts knows the caller); the last `LIVE` (20), in memory. No card, notification or count in the
  minute's; `LIVE_MS` (500) apart at least, those between as one. The `popup` event has `update` (showQueue.ts `showPatch`:
  nothing comes up). `{ id, shown, updated }`, `{ id, closed }` once you closed it, or the answer when it now waits.
- A window that waits goes to your phone as an ask does (F36, phone.ts `phonePopup`, once waitOn has it): its row in Settings ›
  Notifications (a question), held at the Mac for `pushAfter`, then checked again (answered, closed, muted, quiet or hidden
  since: nothing). F37: its choices, or the options of a form of one field (`POPUP_TAPS`, 6), are buttons where an ask's
  are (`awaiting.popup`; a tap is `popupHooks.pick`, popupAnswer); anything else says *Open Laki on your Mac to answer*.
  A choice with a secret's shape in it: no buttons. The view's `popups` (`popupWaits`) are in every count too.
- `phoneSend { path, caption }` (phoneFile.ts; `laki phone send`): the caller's workspace's file to Telegram and Slack;
  `{ sent, name, size, failed? }`, or why nothing went. `{ ws, path, byUser: true }` (U61, the window's: an agent's is
  refused): yours, while quiet too, `from you` in its caption; every other rule holds. C62: a bot's that went is on the tool
  line that sent it (`AiMsg.sent`, botSteps.ts `phoneSaid`), drawn by PhoneSentCard.tsx, never a message to the model. A bot's (A49; `laki_show`'s `to: 'phone'`,
  a file after another): `chat` is main.ts' own word, the file one of showFile's for that chat, not while Recording mode is on or
  its `alerts` are off on its own turn, 10 in 10 minutes a bot.
- `showsRecent` (U60, showWhat.ts `past`): the last 20 windows `popupShow` opened (`id`, `title`, `name`, `at`, `files`' names,
  `tab`, `ws`), none of a workspace Recording mode hides; `showAgain { id }` gives one back as a window to look at (a new
  id, its files checked again, those missing in `gone`, no choice, form or answer). Never an agent's to call. `{ id, tab }`
  (F39, a card in that tab's chat): one it has forgotten is found in what the chat says it showed (meters.ts `chatShow`,
  never a file the caller names), its files by the names the agent gave, as its own agent's.
- `popupShow` (A20: `title`, `body` Markdown or HTML, `SHOWN_MAX`, its `<script>`s dropped; `mode` modal or
  popover, a popover while quiet; `choices` up to 6; `notify`): the `popup` event, drawn by Shown.tsx as a workflow's Show
  you (a frame with no script, pictures only); with choices it waits as an alert does and `popupAnswer` (alertAnswer's)
  answers or closes it, `alertDone` to every window; refused with no app, from a workspace Recording mode hides, and from
  Laki AI or a bot while it's on. A bot's (`by: 'ai'`, its chat) on a turn not from the user's message (alerts.ts
  `botShows`): its `alerts` (botSet, the window's only): off none, notice (the default, kept as none) notices and
  popovers, all alerts and modals too; `POPUP_RATE` (3) an hour at most.
- `alertShow` (`text`, `title`, `choices` up to 6, `image`, `progress`, `note`; `from` the caller's tab; refused with no app connected): `laki alert`'s
  card on screen (the `alert` event; App's card, a browser's dialog); with choices it resolves as `alertAnswer` (`id`,
  a `choice` of its own, or none: closed; refused from an agent) comes, else `timedOut` after `ALERT_WAIT`, then the
  `alertDone` event (daemon/alerts.ts). One without choices from a tab (`tells`) goes (`alertDone`) once a focused
  window's `view` shows that tab (`alertsSeen`, main.ts' `view`). Laki AI's (`aiRpc` adds `by: 'ai'` and its `chat`):
  refused unless ai.ts `aiMayAlert` (its chat's last message or *Your instructions* say alert, or `settings.ai.alerts`).
  An alert card's text is Markdown (ask.ts: `lineBreaks`, `markdownHtml`, `imgsAsLinks`; its links through main's
  window-open handler to the browser); any other card's (an ask's command beside its Allow) stays as written. `timer`'s `important` (Laki AI's `laki_timer`): a timer that ends as a card.
- the calendar's reminders (`settings.calendar`, on unless false; off: refused, none in the view; done ones in it for 92 days, `REMINDERS_DONE`): `reminderAdd` (`at`: ms or
  `when.ts` `parseAt`'s words, or words that repeat (`whenOf`: its next time and `every`), `every`, `text`, `ws`, `project`, `by`; `REMINDERS_MAX`: past it the oldest rung ones go, none rung: refused), `reminderSet` (`text`, `at`: moved later, it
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

S82: the look settings the window reads as they are (`railHide`, `railOrder`, `toolbar`, `layouts`, `railPlans`,
`deskTiles`, `rowMarks`, `railColors`…) have a shape in shared/settingsShape.ts (`shapeNo`): `settingsOk` refuses another
one, naming the key; `load` leaves such a key out of a state.json and logs it, so the window opens; settingsSync.ts'
`readIn` skips any key `settingsOk` refuses, logged, and takes the rest. A new list or object an agent may set
(gates.ts `AGENT_SETTINGS_OK`) gets a row there.
