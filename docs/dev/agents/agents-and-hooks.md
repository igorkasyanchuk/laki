### Agents and hooks

Commands run as `$SHELL -lic '<cmd>'`. An agent's values (its prompt, Laki's note, paths, flags: `agentCmd`) are
never quoted into that line: a plain word (`PLAIN`) goes in as it is, anything else in the tab's env as `LAKI_ARG_n`,
named `"$LAKI_ARG_n"` (sh, bash, zsh and fish expand it whole; fish reads `\'` inside single quotes as an escape); S12:
the line starts with `LAKI_ARG_0= …` (not in fish, nor on a host): sh, bash and zsh expand the words first, so the
agent gets them whole and its own environment has them empty, and its children never inherit the prompt; on an
SSH host the generated `/bin/sh` script exports them. A preset's `args` stay as written. The environment adds:
- `TERM=xterm-256color`, `COLORTERM=truecolor`, `LAKI_APP=true`;
- an agent's `FORCE_HYPERLINK=1` (claude's links as OSC 8; an env may say 0; not shells': piped output would get
  them): `Session` snapshots keep them (`keepLinks`: the serialize addon drops them);
- `LAKI_WORKSPACE`, `LAKI_TAB`, `PORT`; `LAKI_TAB_TOKEN` (S12, a token per start: its `laki` calls' bearer, by which the
  daemon knows an agent tab's caller: `docs/dev/api.md`); `LAKI_HOOK` (a key per start, the Session's `hookKey`: `laki hook` sends it, and
  main.ts' `hookWho` takes a tab's state with its key only, else from a process of that tab or of none (`peerOf`: tests'
  direct `hook` calls), never another tab's; never from remote access, `REMOTE_NO`);
- `LAKI_STORAGE_FOLDER` (storage.ts `storageOf`; `STORAGE_NOTE`, the start note's and the laki skill's words: files, and a
  link for each thing an agent publishes, kept in its `LINKS`, `.laki-links.json`; `linkPin` pins one first (`pin`, viewOf sorts them first; `you`: one pasted,
  gone as it's unpinned, not as its star is taken off; http(s), no user or password, `PIN_MAX` 8; the Reader's `PinLink` beside an answer's web link,
  Info's pin, the ⋯'s *Pin a link…*; `test/link-pin.test.ts`); a `.url` file it saves is moved in, read by `urlOf`): the workspace's own folder for what its agents keep for you, `<settings.storageDir
  or <data>/storage>/<name>-<id>`, named and made at its first tab, kept as `ws.storage` (a rename doesn't move it); none
  for Terminals, Browsers and hosts. `wsRm` and `projectRm` (and `archivedTidy`) move it to `<storage>/.kept/<name>-<id>`
  (C5, `rmStorage`: only a `…<id>` folder; its `chats/` and `.laki-secrets/` dropped; `.laki-kept.json` its id, name, project, branch and
  when; hidden, so the storage tidy skips it), deleted instead with `wsRm`'s `dropArtifacts` or `settings.keepStorage`
  false (unset: on); archive keeps it in place. artifacts.ts' `keptList`, `keptOpen`, `keptRm` are Settings › Resources'.

B6: a project with `inRepo` (this Mac's state; projectSet's `inRepo`, the user's only) keeps its notes and memory in its
repo: `.laki/notes.md` and `.laki/memory.md` (projectMemory.ts' `notesOf`, `memoryOf`, `notesSet`, `memorySet`, `memoryParse` and
`memoryText`: `- <date> · <id> · [learned · ]<text>`, newest first; a line written by hand is the user's, its id a hash
of its text). The view's project `notes` and `memory` are the checkout's files then (`p.notes`, `p.memory` kept as they
were: switching moves nothing). `memoryRoot`: an agent's workspace's own folder for its start (`memoryNote`'s `root`),
`memoryAdd` and `memoryRm` (their `tab`), else the checkout; memory.ts' compaction and Laki AI read and write it too.
`.laki` or a file in it as a link (a branch's `.laki/memory.md -> ~/.zshrc`) is never read or written through
(`repoFile`, `repoWrite`: lstat, one link only (no hard link), then `O_NOFOLLOW` without `O_TRUNC`, emptied once the open
file is still the one checked; a write says it isn't a plain file; `repoRead` the same way: `O_RDONLY | O_NOFOLLOW`,
the open file's fstat a plain one with one link and the same ino and dev as the path's lstat, 1 MB at most, else as if
missing). `test/repo-memory.test.ts`.

Claude and Codex are told about Laki at every start (`LAKI_NOTE` and Settings' global memory, then the project's, `memoryNote`, unless the preset's `laki` is false; then
`PROGRESS_NOTE` with `settings.progress`; one text through `--append-system-prompt-file` (a 0600 file of the tab's,
`<data>/claude/notes/<tab>.md`: `memoryFile`, gone in `tabFilesGone`) when the claude on the daemon's PATH names that flag in
its `--help` (agentCli.ts `claudeNoteFile`: read once per binary's real path and mtime; else `--append-system-prompt` with
the text) / `-c developer_instructions` (codex: on argv, no file of its own; the memory part of `memoryNote`,
`memoryParts`' `mem`, goes in `<data>/codex/notes/<tab>.md`, 0600, which the note names: `codexMemory`, gone in
`tabFilesGone`, readable in the wrapper sandbox), not when
the preset's args set their own, nor for codex when its `config.toml` has `developer_instructions` (`codexOwn`: `-c` would
replace them), not on a host): what Laki is, `laki rename .`, `laki pr .`, `laki new .`, `laki browser`,
`$LAKI_STORAGE_FOLDER` (`STORAGE_NOTE`: files, and a link to what it publishes). The CLI's `rename`/`pr` take `.` for `$LAKI_WORKSPACE` (`wsSet` name, `prAttach`).
The other agents get the same text (its byte cap and control-character filter are `memoryNote`'s), each its own way
(types.ts `MEMORY_HOW`, shown in What it sees): grok by `--rules` ("extra rules to append to the system prompt", from its
`--help`; each start, a resume too: not in the chat), OpenCode by its config's `instructions` (`OPENCODE_CONFIG_CONTENT`,
with a profile's own and its model: a 0600 file of the tab's, `<data>/opencode/notes/<tab>.md`, `memoryFile`, gone with
the tab), and agy, which has no flag or setting for it, in front of a new chat's first message (`memoryFirst`: fenced,
introduced as background rules, the task after it): its `-i` prompt, else the first message Laki types into it (the
tab's `noteDue`: `send` and a queued one's `deliver`, `noteFirst`); a resumed agy chat isn't told again.

Hooks in the background: this Mac's claude runs its PreToolUse and PostToolUse hooks with `"async": true` (claude
2.1.318 has it; it doesn't wait, and it enforces no timeout on them), so a tool call no longer waits for two starts of
`laki hook` (Electron as node: ~45 ms to start, ~60 ms a hook here; 10 tool calls of the fake claude: 1.8 s of hooks a
turn before, ~40 ms after). S8: one started with none on is kept in core.ts' `ungated`; once a gate is on (`toolGateOn`) the view marks it (`ungated`: the tab's *No gate* mark, a count on the extension's page) and `gateRestart` (`{ tab? }`, the user's) starts the idle, not asking ones again, resumed (`{ restarted, left }`). A tab started while a tool gate is on gets `-gated`, whose PreToolUse is waited for (it may
answer); a gate turned on later reaches running tabs as they start again (Turn on says so). `laki hook` sends `at`, its
process's start (`performance.timeOrigin`), and `turn` keeps the newest it took (`Runtime.hookAt`): one that started
before it (a PostToolUse after the turn's Stop, a PreToolUse after the ask PermissionRequest made) changes no state,
`perm`, `bg` or `compacting`, only its plan and published links. A host's hooks stay waited for (its script sends no
`at`). R2: a Stop, StopFailure, Notification or codex notify the daemon didn't answer (restarting, a stall) goes (R187: at the latest as the hook's own second is over, on a Mac too busy for the call to give up in time; a
  tab adopted mid-turn takes its newest kept end since that turn began at any age, its notice, card and history with the time it ended) to `<data>/hooks-late/<tab>/events.jsonl` with its key and `at` (a wrapped agent may write its own tab's folder only; R22: a folder, so bubblewrap binds it whole and the daemon's rename of the file never strands the tab's later lines; an older laki hook's flat `<tab>.jsonl` is still read; a closed tab's folder goes at the next sweep); `hookSpool.ts` takes them with each sweep: the live start's key, under 30 minutes old, newer than `hookAt` (the daemon took it after all: dropped). At start `kcWarm` reads the bot vault's, quotas' and kept secrets' Keychain items too, so a sync read doesn't stall the loop as hooks come in. Not done: a node compile cache or an http.request in place of fetch (~5 ms of the ~60), a /bin/sh + curl hook.
Electron's Node snapshot for `ELECTRON_RUN_AS_NODE` children (electron/electron#52873) was merged on Aug 17, 2026 but
isn't in 45.2.3's notes (the newest stable on Nov 6, 2026): no release past 45.2.2 is known to have it.

Claude gets `--settings <data>/claude-settings.json` (`claudeFile`: `-fast` for `fastMode`, `-gated` when an extension's
tool gate is on as the tab starts, `existsSync(toolFlag())`; `hookFiles` writes every mix, each with `cleanupPeriodDays`: settings.chatKeepDays, `CHAT_KEEP_DAYS` 365 unset, at least 1; claude's own 30 would delete the transcripts the Reader, resume and search read; `settingsSet` writes them again; a claude started outside Laki keeps its own) and, on this Mac (not a host: no laki CLI there), `--plugin-dir
<data>/claude-plugin` (`claudePlugin`, written by `writeHooks`): a plugin named laki whose `commands/new.md` is
`/laki:new <task> [with <agent>]`, a new workspace in this project through `laki new .` (the CLI's `.`: the project of
`$LAKI_WORKSPACE`'s workspace; `allowed-tools` lets it run only that `laki new` unasked); the laki skill's more.md says the same for the other agents.

The skills (skill.ts `files`, A1): a skill loads whole each time it triggers, so each SKILL.md holds what every use
needs (under 8 KB: `test/daemon.test.ts`) and names files beside it, written with it, for the rest: the laki skill's
`commands.md` (USAGE; `laki help <command>` first), `more.md` (PRs, `laki show`, `laki-ui`, secrets, alerts, extensions'
tools, specs, memory, `/laki:new`, SSH, issues and PRs), `workflows.md`, `schedule.md` and `browser.md`; laki-widget's
`widget-json.md` (every key), `ui-kit.md` (the elements) and `widget-html.md`, cut from `widgetFormat` by its `##` heads
(`/laki:extension` and Settings' prompt keep the whole guide). `installed` means every file matches, as before.
Other modules add commands through `pluginFiles` (core can't import them): skill.ts' `commands/extension.md`,
`/laki:extension <what>`, the laki-widget skill's guide (`widgetGuide`) with `LAKI_CLI` as its command, only you start
it (`disable-model-invocation`), and only `READ_ONLY`'s `laki widget` subcommands allowed unasked (N10: new, dev, set,
on and the rest ask in Claude's own prompt). Its hooks run `laki hook <state>`, using an absolute
node/Electron path and `hook.js` (`src/cli/hook.ts`, core's `hookArgv`: conn.ts only, so a tool call's hook doesn't load the
whole CLI; `laki hook` through the CLI imports it), and map to states:

| hook | state |
|---|---|
| SessionStart | records the resume id |
| UserPromptSubmit, Pre/PostToolUse | running; a prompt's files (C12, pasted.ts `askedFiles`): its payload's `attachments` (claude's, cursor's `beforeSubmitPrompt` passed on: an object's `path`, `filePath` or `file_path`, or a string) and what Laki's box sent with it (`send`'s `attached`, `filesSent`, a minute at most; not `files`, a bot's), 10 at most, by real path inside its workspace, its storage folder or the files Laki kept for it: the runtime's and the view's `askedFiles`, paths only, till its next prompt; the Reader's turn card says *asked with n pictures* |
| PermissionRequest | waiting, and the tab's `perm` (the tool, what it touches, the rule, an Edit's, MultiEdit's or Write's change: `permDiff`, a Write's file read first only inside its workspace, `priorOf`): prints nothing, so claude asks in its own menu. F15: one that touches a glob of the project's `alwaysAsk` (shared/ask.ts `alwaysAskOf`: an Edit, Write or MultiEdit of it, a Bash command naming it) is held from every rule (runtime `held`, the view's `tab.held`: its card's *Asked because it touches*; logged); your Allows in a row of one kind (`streakOf`: a command's first words, a file's folder; never a risky, chained or outside one, nor an interpreter or shell's first word alone, `RUNS_CODE`: `node -e …` would make a rule of `node`) are counted per project in `state.askStreaks` by main.ts' `answer` and a phone's tap (phone.ts) only (a rule's own Allow isn't), and at `STREAK_AT` askStreak.ts shows one notice with choices (Make it a rule: `projectSet`'s allow; No; Don't suggest again: `state.ruleNo`), each logged; a Deny resets its count, `streakReset` (a failed Done check, `turnUndo`, `turnRewind`, `hunkUndo`, `fileUndo`) the project's. F14: one a project rule matches (`project.allow`, shared/ask.ts `allowRuleOf` by tool and what) isn't told (`told`: Do not disturb, clients, phone, turn.waiting); core's `autoAllow` waits up to 3 s for its menu, checks it again with the menu (yes first, no last), then `answer`s the first choice, counts `hits`, logs it (daemon.log, the workspace's) and keeps it on the tab (`allowed`, the last 20: the Reader's *allowed by rule*); one it can't answer is told as any |
| Notification (permission prompts) | waiting |
| Stop | idle, plus the last answer, then delivers the next queued message; with `background_tasks` of agents still going (subagent, workflow: `bgAgents`; not a teammate, "running" from its start to its team's shutdown, idle or not: team.ts below), running instead (`Runtime.bg`: no ●, no done notice, no turn's end; sweepRunning leaves it `BG_MAX`): they report back as a new turn. Any other task still running (a shell, a monitor; not a teammate) with `settings.bgHold` on: the turn ends, its telling held (bgHold.ts, below). Agent teams (team.ts): a Stop whose `background_tasks` has teammates (`in_process_teammate`) not yet idle holds the turn running (`Runtime.team` {n working, m}, the tab view's `team`: *team n/m working* on its row and in Reader, `Runtime.teamStop` the Stop held); `laki hook team` (TeammateIdle, TaskCreated: `teammate_name`) keeps `Runtime.teamIdle`, the names idle, and the last one idle replays the held Stop with no background tasks; `BG_MS` at most (sweepRunning's `teamSweep`). Teammates are counted, not named (the Stop's list names none) |
| StopFailure | usage limit (`limits.ts`) |
| PreCompact | running and `compacting` (the tab and row say *Compacting…*) until its next hook (SessionStart, source compact) |

Codex gets `-c notify=[…,"hook","done"]`, which reports the thread id and the end of a turn.

Looping (`shared/loop.ts`, core.ts `loopCount`): claude's Bash PostToolUse and PostToolUseFailure (not a subagent's,
not a late one, not an Esc's `is_interrupt`) feed `loopFeed` through `setImmediate`, after the hook has its answer. The
command normalized (`loopCmd`: whitespace collapsed, a leading `cd … &&` dropped, numbers in `/tmp` and `/var/folders`
paths masked) failing with the same first 200 characters of error (normalized the same way) 3 times in a row (among
Bash calls) or 5 times in a turn sets `Runtime.loop` `{ cmd, n, since }` once per spell, `n` kept up after; the view's
`tab.loop` while it runs (`needAt` its `since`). A success of that command clears it, `failDismiss` (Needs you's *Let it
work*) clears it and sets `loopLet` (none again this turn), a turn's start or end (`loopEnd`) forgets everything. As it's
set: a line in the workspace's log, the `loop` event (60 ms later, past the view that says so: a bot's workspace is
muted till then, M31; useDaemon: a notification unless `settings.notifyOn.loop` is
false, the tab is on screen and focused, or muted; Quiet: `notify`'s) and `phoneLong(…, 'loop')` (the same switch, drawn
without macOS's disabled state; held at the Mac, `holding`; its title the workspace and tab, the command, redacted,
the push's question: *titles only* drops it). Needs you's card (`failedNeed`, `needsTab`): *Nudge* (askText with the message, then `send`
steer), *Stop* (`stopAll` with its tab), *Let it work*; no ✕ or Snooze (any hook of a running turn ends a snooze). The
sidebar row's `ws-loop` mark says *looping ×n*; the Board puts it under Answer (`boardCol`), its next step is *<tab>
loops* (opens the tab), ⌘K's Needs you item says it loops; a running loop is never stale (`isStale`). Only claude's hooks say a call failed: codex's notify, OpenCode's plugin
(busy, idle, asks, errors), Antigravity and Grok (no hooks) and ACP (its `tool_call_update` failed is the Reader's, not
a hook's) never set it. Tested in `test/loop.test.ts` and `test/loop-daemon.test.ts`.

Hooks not heard (core.ts `hookTick`, every 30 s; `daemon/hookHealth.ts`): a live tab on this Mac of an agent whose hooks
say as a turn starts (`HEARS`: claude, opencode, pi, cursor; codex's notify comes only as one ends), its session started
`DEAF_AFTER` (2 minutes) ago, given a prompt (`prompted`, per Session: `typeInto`'s Enter, a typed Enter in `input`, its
start's) that its screen answered (`Session.lastOutput` since), and no hook from this start (`heardIn`, per Session: a restart under a moved app is checked anew): its view's `hookless`
is `hookCause`'s first that holds: `disableAllHooks` or `allowManagedHooksOnly` true in the worktree's
`.claude/settings.local.json`, `.claude/settings.json`, its config folder's (an account's, or `CLAUDE_CONFIG_DIR` from
an env), `~/.claude/settings.json` or the managed one (read only; the file and line as `detail`); the profile's args with
their own `--settings`; `CLAUDE_CONFIG_DIR` in the profile's, project's, Settings' or the daemon's env (no account);
`hookArgv`'s node or script gone or not executable (a moved app under a daemon that outlived it); else unknown. Any hook clears it (`hook`, `heard`: each agent's last, `hooksSeen`). panels.tsx `HookStrip` at
the pane's foot (Details, Copy; Dismiss: App's `hookHid`, per tab, in memory); `doctor`'s `hooks` runs `hookArgv` `hook
ping` (hook.ts exits 0 before any RPC) and `hookFiles` reads `hookFiles(localHooks)`' files back: Welcome's rows. Tested
in `test/hook-health.test.ts` (the fake claude runs no hook with `disableAllHooks` in `$HOME/.claude/settings.json`).

The other agents (`AGENTS` in `shared/types.ts`: the command is the id, `agentBin`, but gemini's `agy`; `presets()` defaults to claude,
codex and those on PATH, looked for again once the last look is 10 s old, `FOUND_MS`, and something asks: one installed
while the daemon runs shows without a restart, `changed()` telling open windows; a project's picture, core.ts
`pictureOf`, is read again when its file's mtime changes):
- **Antigravity** (the `gemini` agent, Gemini CLI's successor; the id stays for saved profiles and tabs): `agy -i
  <prompt>` (`-p` answers and exits), `--conversation=<id>` after: the id it prints as it exits (*Resume with -c …: agy
  --conversation=<id>*, `agyResume` on the last 12 lines as the session ends), else `agy -c` (its folder's latest: the
  worktree is the workspace's own). `--model`, `--effort`, permission modes as `--mode accept-edits|auto|plan` and
  `--dangerously-skip-permissions` (`PERMS`). Hooks only from `~/.gemini/config` or the repo's `.agents` (files Laki
  doesn't write), so none: it sends OSC 7501 once the terminal answers its query (Session does), and `programSeen`
  makes the root's state the tab's status (working: running, blocked: waiting, idle, done or error: idle; blocked
  `kind=auth` only with its login menu on screen, `rootOf`: agy says it as every start begins, before it reads its
  saved sign-in, and a resumed chat may say nothing after it), for any
  agent with no hooks (not `HOOKED`, no `Runtime.hooked`, not an ACP one); `sweepRunning` leaves a tab with a root
  record alone. Its ask's menu is read off the screen. Its version: `agy --version`, its update `agy update` (no npm).
  No plan-limit meter (Gemini CLI's quota went with it).
- **OpenCode**: `opencode --prompt <p>`, `--session <id>`; a model in `OPENCODE_CONFIG_CONTENT` (`{"model": …}` over a
  profile's own of it), never `-m` (some versions' TUI refuses it). `OPENCODE_CONFIG_DIR=<data>/opencode` (on top of the
  user's config) loads `plugin/laki.js` (`OPENCODE_PLUGIN`): session.created (not a subagent's: `parentID`) →
  start, session.status busy/idle (idle with the last answer, from `client.session.messages`),
  permission.asked/question.asked → waiting, session.error → failed (an Esc's `MessageAbortedError`: interrupted), and
  the idle after either says nothing; reports go one at a time, in order.
- **Pi** (`pi`, @mariozechner/pi-coding-agent; no ACP, no hooks of its own: a terminal agent as OpenCode is): `pi -e
  <data>/pi/laki.js [--session <id>] [--append-system-prompt <note file>] [--skill <data>/pi/skills/<name>]… [--model
  <provider/id>] [--thinking off…xhigh] <prompt>` (a prompt starting with `-` gets a space before it: pi has no `--`).
  Laki's extension (`PI_EXTENSION`, loaded by `-e`, never put in `~/.pi`): session_start → start with its session id
  (a /new, /resume or /fork too), agent_start → running, agent_end → idle with the last answer, or interrupted (its
  stopReason aborted: Esc) or failed (error, its errorMessage), each with `context_window` from `ctx.getContextUsage()`
  (`meters.ts piCtx`: the tab's context meter's max). Its reports go one at a time, never awaited by Pi, 10 s each at
  most. Laki's note in a 0600 file (`<data>/pi/notes/<tab>.md`, `memoryFile`; a host: the profile's text); Laki's skills
  written to `<data>/pi/skills` (`skill.ts piSkills`, as the daemon starts), never `~/.pi` or `~/.agents/skills` (Codex
  reads that one too). Its usage from its session file (`<PI_CODING_AGENT_DIR or ~/.pi/agent>/sessions/--<folder>--/
  <time>_<id>.jsonl`, `share.ts piMeter`): each assistant message's input, output, cacheRead and cacheWrite at Laki's
  prices, keyed by its entry's id and time (a /fork's copy is the first chat's); the machine scan reads every one.
  Resumable (sleep, a restart) by its id; `BUSY` "esc to interrupt"; no permission prompts and no MCP (What it sees says
  so; its rules: `<agent dir>/AGENTS.md`, then each folder's AGENTS.md or CLAUDE.md from `/` down). Its update: `pi update self`.
- **Cursor** (`cursor-agent`, Cursor's CLI; its old ACP profile, `cursor-agent acp`, still runs as one, C6): `cursor-agent
  --trust --plugin-dir <h.dir>/cursor-plugin [--resume <id>] [--model <id>] [--auto-review | --plan | --force] <prompt>`
  (agentCmd; never `-w`: the workspace is a worktree already). Laki's plugin (core.ts hookFiles: agentScripts.ts
  `CURSOR_PLUGIN`, `cursorHooks`; `~/.cursor` never written): sessionStart, beforeSubmitPrompt and stop each run `laki hook
  cursor` with Cursor's JSON on stdin; core.ts hook reads it first (agentCmd.ts `cursorHookOf`, shared/cursorHook.ts):
  sessionStart → start (its session_id, what --resume takes), beforeSubmitPrompt → running (claude's UserPromptSubmit, its
  prompt), stop → idle with the last answer from its transcript (`transcript_path`, only under `~/.cursor/projects` by its
  real path, its last 256 KB), interrupted when its last `turn_ended` is aborted (an Esc sends two stops, aborted then
  error: both), failed with its error. Its user_email and folders never go on (hook.ts drops them first). hook.ts spools
  a late stop (R2) and hookSpool.ts replays it. An older cursor-agent (its --help without --plugin-dir: agentCli.ts'
  `cursor-agent` probe, `cursorTooOld`) is refused with `cursor-agent update`. Its
  approvals say nothing to a hook: `sweepRunning` reads its screen's last 40 lines (`CURSOR_ASKS`, "Waiting for
  approval...": a long command's box sits above its menu), waiting
  while it shows; its menu (`→ Run (once) (y)`, unnumbered: shared/ask.ts `keyedMenu`, numbered by place) is answered as a
  numbered one (arrows, Enter); *Skip & tell the agent* takes a no's words (`TELL_WHY`). `BUSY` "ctrl+c to stop"; Laki's
  note in front of a new chat's first message (memoryFirst, as agy's); its models from `cursor-agent models`
  (`cursorModels`); no cost or limits yet (agentCaps.ts says why). F52: its context is its footer's share (`cursorPct`, the
  line under its prompt box, read by meters.ts each meterTick: `context.share`, a percent and no tokens); a shell command's
  end feeds the loop check (postToolUse and postToolUseFailure, matcher Shell, as claude's Bash; the failure's words are
  what afterShellExecution, just before, says it printed). `laki consult` runs it as `cursor-agent -p --mode ask`
  (cursorAsk.ts), and a batch's steps are routed to it too. Its transcripts have no token counts: no usage scan.
- **Grok**: `grok --session-id <uuid> <prompt>`: Laki picks the chat's id, `--resume <id>` after. Its TUI takes hooks
  only from `~/.grok` (or `~/.claude/settings.json`), so it has none: Enter or a prompt sets running; `sweepRunning`
  reads its window title (`Session.title`: `BUSY` while it works, `ASKS` "Action Required": waiting) and ends the
  turn after `QUIET` with no `BUSY` text, as a hook would (a done notification; a turn started by Enter only after 8s, `Runtime.since`: likely a menu). An agent whose
  hooks never come too, unless it speaks OSC 7501 (`Runtime.hooked`: a hook came from the tab; `turn` is `hook` without marking it).

**Modes of what agents and bots start** (A83): laki_new_tab, laki_new_workspace, laki_bot_plan's steps and scheduled
tasks take `perm` (`PERM_ASKS`: auto, acceptEdits, plan; never bypassPermissions). `startsAskless` refuses a mode that
never asks unless `codexBoxed` (codex's acceptEdits in its sandbox). A codex an agent or a bot starts naming no mode
gets `settings.codexAgentPerm` (unset: auto; acceptEdits only where boxed, else auto: agentWaits.ts `agentPerm`).

**The permission ceiling** (A85): `settings.agentPermMax`, set only by the window's `permCeiling { max, confirm }` (Bypass
permissions typed BYPASS; main.ts refuses `permWrites` from any other caller: an agent, a bot's turn, the CLI, MCP, remote
access). `PERM_RANK` orders plan, ask, acceptEdits, auto, bypassPermissions; `startsAskless` then refuses what ranks above
it (what never asks ranks as bypass, codex's boxed Accept edits as acceptEdits, a mode a profile's own flags set as that mode: `permOfArgs`), unset: the old rule (none that never
asks). Stored modes, the window's alone: `Bot.perm` (the agents a bot starts: agentWaits.ts `agentPerm`), a scheduled
task's `perm` (its profile's mode too: `runPerm`, S77), a `RunAction.perm`, each lowered to the ceiling at its next use (`permClamp`, a log line); a batch step's
`perm` (from the bot, within the ceiling), else its bot's, else the codex default.

**MCP tool rules** (C16): a project's `mcpRules`, `{ act: deny | ask, rule: server__tool(arg:glob) }` (shared/ask.ts `mcpRuleOk`: never a bare *, a chained or risky value; `mcpRuleOf`: deny wins over ask), set only in Laki's window on the Mac (projectSet: rpcGates' `remoteNo`, `agentNo`, S81's `permWrites` for any other caller; Settings › the project › MCP tool rules). S81: `teamMessages` and the groups (`seps`, a group's mode in them) are no agent's to change either; a caller that isn't the window may rename or move a group, not set its mode. At a PermissionRequest (mcpRules.ts): a deny answers its no as your click would (`denyOf`), no card, a line in daemon.log and the workspace's log; an ask holds it (`held`), so no allow rule, streak or hotkey answers it. At PreToolUse too, so a tool Claude Code would run unasked (allowed before, a mode that never asks) is held: while any project has MCP rules the tool-gates flag is on (widgetEvents.ts `toolGateFlag`), claude's hook waits for Laki's answer, and `toolGate` answers a deny with `permissionDecision: deny`, an ask with `ask`, before any extension's gate. ponytail: Laki not answering lets the call through, as a gate that isn't failClosed.

A85: the ceiling is `permCeiling`'s alone: settingsSet drops `agentPermMax`, so a Settings page's older copy sent back never undoes it. A bot's own wsNew and tabNew are held to it as an agent's are (agentWaits.ts `botAskless`), and a bot's mode goes only to an agent that has it (PERMS; others start in their own).

S74: `shared` (each workspace's shared facts, mailbox.ts `boardFile`) is in DATA_SECRETS, so a sandboxed claude's settings deny Read of `<data>/shared` and everything under it, there yet or not; it stays in BACKUP_KEEP (a backup carries it).
