### Presets

`settings.presets` (default: plain `claude` and `codex`) say how agents start: `agent` (claude, codex,
command), `args` (appended raw before the prompt), `cmd`, `env`, `laki` (false: no `LAKI_NOTE`; Settings' *Tell it about Laki*, claude and codex), `off` (Settings' switch: out of the renderer's
pickers, the new-tab menu, the new-workspace page and its races, scheduled tasks; the daemon still starts it). A tab keeps `preset` = what the agent is
(hooks, resume, colors) and `profile` = the preset's name, looked up at every start (`presetOf`), so edits
apply on restart. Env order: process < `settings.env` (global) < project (`.laki.json`, then the app's) <
preset < Laki's own vars.

Your shell's aliases (core.ts `aliasOf`, `ownArgs`): agents run in `$SHELL -lic`, so an alias for an agent's command
expands and its flags go in beside Laki's. As the daemon starts, `adoptLoginPath` (the app's PATH probe, now always run)
lists `alias` in that shell; `types.ts` `aliasFlags` keeps, by agent, the flags an alias adds after the agent's own
command (`alias codex='codex --dangerously-bypass-approvals-and-sandbox'`, or its short form `--yolo`, which clap's error
names by the long one; an alias to another command or with none: none). Its PATH (the app's daemon, `LAKI_FROM_APP`):
kept in `<data>/login-path` (0600) after each good read; a shell that fails or passes its 5 s (`LAKI_LOGIN_MS`, tests'
under `inRig`) is logged with why and how long, and the kept PATH used (none: the daemon's own); a read over 1 s is
logged too. `pathFrom` is the doctor's `path` row (`shell` and its ms, `kept`, `bare`, `start`: a daemon started
elsewhere), with a fix line for `kept` and `bare` in `laki doctor` and on the first-run screen.
`ownArgs(agent, pr.args)` (the profile's args and those) is what `permInArgs`, `neverAsks`, `sandboxOff` and the policy
see: an alias that sets how freely it acts takes the place of Laki's mode (codex refuses `--approve-for-me` beside
`--dangerously-bypass-approvals-and-sandbox`), and counts for the never-asks gates. An agent that exits at once
refusing its arguments (`ARGS_REFUSED`: clap's and others' words) gets a line saying what adds flags, the alias named.
One whose alias sets its mode or sandbox (`aliasPermOf`: `permInArgs` or `neverAsks` of the alias's flags alone) gets one
amber line in its terminal as it starts (`spawnTab`: 120 characters at most; not on a host, not an adopted session),
and `aliasPerm` (the flags) on its `TabView` while it runs: Reader's *Alias mode* chip beside the mode, its tip the flags.
ponytail: the default shell's, read once; a tab's own shell and a host's aren't. `test/presets.test.ts`.

A group's defaults (`Sep`: `preset`, `where`, `perm`, `model`, `effort`, `base`; Edit group: panels.tsx `GroupEdit`: with
its agent picked, that agent's models from `agentModels` by name (its id kept: a name typed is taken as its id), the
picked model's efforts (none said: the agent's), the agent's permission modes; another agent clears them) apply to a
new workspace there: the new-workspace page's (text.ts `groupNew`) and `laki new --group` / `laki_new_workspace`'s
(tools.ts `groupOf`, `groupDefaults`: where and base always, mode, model and effort when it starts the group's agent;
an effort that agent doesn't take left out). `test/presets.test.ts`.

A tab's `model` and `effort` (`wsNew`, `tabNew`, kept by `wsFork`; `modelCheck` before a worktree is made: a name, an
effort of `EFFORTS`) become flags at every start (`agentCmd`): claude `--model`/`--effort`, codex `-m` and `-c
model_reasoning_effort="…"`, opencode its inline config (above), the others `-m`. Likewise `perm` (`PERMS`: claude's `--permission-mode`; codex's
`--approve-for-me`, `-s workspace-write -a never`, `-s read-only`, `--dangerously-bypass-approvals-and-sandbox`) and
`sandbox` (`SANDBOX`, a profile's *Sandbox*, the tab's over it, kept for restarts and forks; `sandboxOff`: none with
bypass permissions, its mode or its flags, refused by `modelCheck`, `tabSpec` and `presetSave` as `SANDBOX_NO`, and an
agent's `sandbox: false` by main.ts' `agentNo`): claude's `--settings` gets `-sandbox` (`sandbox.enabled`,
`autoAllowBashIfSandboxed`, `excludedCommands`: `laki *` and `LAKI_CLI`, so the CLI reaches the daemon; S6: the data
folder in `filesystem.denyRead`, `allowRead` giving back `images/`, `files/`, the storage folders and `worktrees/` when
they're in it, and the Read tool's deny rules each other entry of it plus `DATA_SECRETS`: claude's allow rules can't
carve out of a deny; hooks and the status line run outside the sandbox, `laki` calls with the tab's token) and `--add-dir`,
first (it takes every word up to a flag), for each folder `git commit` writes in (gitFence.ts `gitWrites`, from `.git` and
`commondir`, realpath'd: a worktree's own folder, the index and HEAD, and the shared `objects`, `refs` and `logs`; never
the shared `hooks` or `config`, which git runs outside the sandbox, Laki's own git included; the repo itself, a local
workspace: its `objects`, `refs` and `logs` only, so its index, HEAD, hooks and config stay read-only and `git commit`
there runs outside the sandbox); codex `codexBox`: `-s workspace-write` unless its mode or flags pick a sandbox (read-only
stays; an approval flag like `-a never` picks none), `sandbox_workspace_write.network_access=true` and `writable_roots`
with those folders, a worktree's own folder as the files git writes there (`OWN_WRITES`: the index, HEAD, a merge's
files, `SQUASH_MSG`, each with its lock, `logs`, `refs`; and the repo's `packed-refs`, its `.lock` (else each commit says it can't lock it) and `.new` (a rewrite: a packed branch deleted, `fetch --prune`)), never the folder: its `commondir`, `gitdir` and `config.worktree` say where git
finds the repo and its config, so one the agent wrote (`core.fsmonitor`, `core.hooksPath`) would run as you in Laki's
scans and your git (a nested repo the agent makes in its worktree has a config of its own, out of reach of all this: `exec`'s and `turns.ts` `g`'s `noNested` keep git out of it by flags, `files.ts` `treeOf` takes gitlinks off its index first, as `add -A` has no flag, putting a submodule never checked out back after, Ship stages `treeOf`'s tree with `read-tree --reset` (a host's worktree too: `treeOf` runs there over ssh, `gAt`, its index `turnIndex`, in `~/.laki-host/<mac>/turns`) and refuses, before its script, a gitlink that isn't both in the merge base with `ws.base` and in your own checkout's index, which the sandbox can't write as it can refs (`nestedRepos`, by path; a submodule new on the base waits until your checkout has it), and a real submodule whose `.git` isn't git's own for it, a file naming a folder under the worktree's git dir's `modules/` (`swapped`: a repo put in its place). Then no git of Ship's goes into a submodule: `gh pr create` always gets `--head` (`<origin's owner>:<branch>` when a repo was picked with `gh repo set-default`; without it gh runs plain `git status`) and `--base` where origin has the workspace's base, `glab mr create` its `--source-branch` and `--target-branch`; the index their git reads, `<data>/turns/<ws>.ship` (Laki's, out of the agent's reach), has its gitlinks taken off, so a status of theirs enters none, whatever its config is by then (a sandboxed claude can write a real submodule's: `modules/` is in the folder `--add-dir` gets); and the script exports `GIT_CONFIG_COUNT`/`KEY`/`VALUE` with `core.fsmonitor=false` for every git it starts, a submodule's child too (git hands them on). Not `core.hooksPath`: Ship runs your pre-commit and pre-push hooks, as before. ponytail: your `push.recurseSubmodules=on-demand` still pushes inside a submodule, under its config. A folder project's git is refused there too, and `boxNo` refuses `projectAdd`); a rebase's or cherry-pick's sequence (`rebase-merge`, `sequencer`: a todo's `exec`) is left out too
and asks, as do `git stash` and `git commit <paths>` (their temp index is named by its pid: `index.stash.<pid>`,
`next-index-<pid>.lock`) (codex keeps that folder and `.git` read-only itself; checked with `codex sandbox`, 0.162.1). claude gets the folder
(`--add-dir` takes folders): its sandbox keeps `.git`, `commondir`, `config.worktree` and `.git/config` read-only itself
(2.1.319, checked with `claude -p`). ponytail: an older claude's isn't checked, and claude's leaves `rebase-merge`,
`sequencer` and `modules/` writable there (a todo's `exec` runs as you when you continue that rebase): Ship and Update
refuse a worktree whose own git folder has one (gitFence.ts `gitTampered`, `gitGuard`: a todo's `exec`/`x` line, a `strategy` that isn't git's; in
its `config.worktree` or any config under its `modules/`, a key git runs as a program or that names another config (`RUNS`:
`core.sshCommand`, `filter.*.clean`, `credential.helper`, `hook.*.command`, `[include]`…), read as git reads it (`configRuns`); its `config.worktree`'s
`core.worktree` (another folder's files staged as this one's); a `commondir` there, a link to a folder or a config, a
file over 64 KB or over 2,000 entries under `modules/`: refused, never followed or read), your own git in a terminal
doesn't. Hooks
and codex's notify run outside the sandbox (the agent's own runner), so `laki hook` isn't touched. ponytail: a host's git
folders aren't added. A new install's default profiles (`presets()` with no saved list) start claude and codex in their
sandbox (claude's network on its list, `net: 'list'`): `settings.sandboxNew`, set by `load` only when there was no state before (a test's daemon only with
`LAKI_TEST_LEAN=1`, as Labs; one from before stays unset, its
profiles as they were; a phone's or an agent's `settingsSet` can't change it: REMOTE_KEYS). A command the sandbox
stopped (`sandboxStop`: claude's `PostToolUseFailure` for Bash whose `error` has the sandbox's words, `SANDBOX_DENIED`,
or its `PermissionRequest` to run one again with `dangerouslyDisableSandbox`) is the tab's `boxed` (`{ cmd, why }`, while
waiting or idle, until its next prompt): its Needs you card says so and offers *Restart without sandbox*, which asks
first, then `tabUnbox` (the user's: AGENT_NO, REMOTE_NO) sets the tab's `sandbox: false` (its profile keeps its own) and
starts it again, its chat resumed. The ask to run one outside (C2: `boxed.ask`) offers *Allow this command once* first,
the restart quieter beside it: `tabBoxOnce` (AGENT_NO, REMOTE_NO as well) answers that ask with its menu's plain Yes
(`answer`, the label checked), nothing restarts and `sandbox` stays; both say so in `daemon.log`. S66: each
`PermissionRequest` sets `boxed` to its own `sandboxStop` (none for an ask that isn't the sandbox's, never the older
one kept), and `tabBoxOnce` refuses unless the ask's `permCmd` first line is `boxed.cmd`. A proxy's refusal (no
ask) keeps the restart only. ponytail: codex's denials reach no hook, so it gets no card.
The macOS wrapper sandbox (a profile's `wrap: 'macos'`, `shared/wrap.ts`; Settings' *Wrapper sandbox (macOS)*, `laki
preset set <name> --wrap|--no-wrap`): for an agent whose own sandbox is off or that has none (wrap.ts' header lists each
agent's, from its docs: OpenCode has none; agy's `--sandbox` and Grok's are theirs, off unless a profile's flags (Grok's env too) turn them
on, `ownBoxOn`). wrapBox.ts' `wrapped(tab)` (core re-exports it, `sandboxBin`, `realOf`, `WRAP_MISSING`, `netProxyUp`) (a Mac, this Mac's workspace, not `sandboxed`, not `ownBoxOn`, the tab's
`wrap` not false) makes `agentCmd` return `wrapCmd`: `<sandbox-exec> -f "$LAKI_SB_FILE" -D "$LAKI_SB_D0" … /bin/sh -c
"$LAKI_SB_CMD"`, every path in the tab's env, never in the line; the profile in a 0600 `tabkeys/<tab>/sandbox.sb` (S9:
never on argv, where `ps aux` reads it; gone with the tab's keys). `wrapProfile`: allow default, signals to
its own sandbox's processes only (S29: `(deny signal)` with `(target same-sandbox)` allowed, `mcpProfile` too; `(target others)` denied stops nothing), deny writes
but the worktree, `gitWrites`' folders, /tmp and $TMPDIR's folder, the agent's own (`AGENT_WRITES`), its storage folder, its
account's folder, claude's status line folder; deny reads of Laki's whole data folder (`file-read-data` only: its files
and listings, never a stat, so a worktree or storage folder in it is still walked to; trusted clients' tokens and any
secret added later too), read back what it works in that's in it and `wrapReads` (claude's settings and plugin,
opencode's folder, statusline.sh), its own workspace's pasted `images/<ws>/` and `files/<ws>/` (never another's) and the
`_global` ones its first prompt names, each alone (`keptNamed`: the `LAKI_ARG_*` env), its own `mcp/<tab>.json`, `claude/notes/<tab>.md`
(Laki's note, `--append-system-prompt-file`) and `codex/notes/<tab>.md` (the memory `codexMemory` names), its account's folder and its project's
checkout (a repo in the data folder, the sample: git reads its `.git`; S34: a git project's alone, as No project's folder holds every one of its workspaces'); then deny reads of
`SECRET_HOME` and every other agent's folders (as `file-read*` and `file-read-data` both: macOS gives a `file-read-data`
rule the win over a `file-read*` one, wherever it is); each path `realOf` (realpath, or its nearest folder's) and a
`-D P<n>=<path>` (`test/units-more.test.ts` runs the profile under the real sandbox-exec). Its network (`net`, `WRAP_NET`: `all`, unset,
as it is; `list`): `(deny network-outbound)` but `(remote ip "localhost:*")`, a unix socket's denied too (DNS, ssh-agent),
and the tab's env gets `HTTPS_PROXY`, `HTTP_PROXY` (and their lower case, curl's) as `daemon/netProxy.ts`' URL for it,
`NO_PROXY=localhost,127.0.0.1`. netProxy: node:http on 127.0.0.1, one per daemon (`netProxyUp` before `restoreAll`,
main.ts), a CONNECT or a plain http request answered only with the tab's own `Proxy-Authorization` (Basic, its id and a
password new each start: `proxyFor`; another tab's or none: 407; S9: its `verifyPeer` hook, wrapBox's, checks the
connection's process is that tab's own (callers.ts `peerOn`: lsof, up its parents) or, for a bot's, under the daemon in no tab (never just in none: a double fork leaves its tab's tree),
once a connection: a password read off a sibling's env with `ps eww` is refused, 407) to a host on its list now (core's hook: `netList` as
claude's, its project's `netAllow` read at each request, `hostOn`: the name or a `*.`'s subdomain); else 403 and its
card (`boxed` with `host`, `wrap`: *Allow this domain in this project*, `projectNetAllow`, the user's alone, AGENT_NO).
Any port of a listed host; F41: an entry may say `host:port` (`netEntryOk`; `projectNetAllow` takes it), that port only (`hostOn`'s port), and a project's `localhost:<port>` drops `netList`'s default bare `localhost`: then the profile (macOS) allows `localhost:<p>` for the daemon's, the proxy's, `$PORT` and those ports only (WrapIn `ports`, `netPorts`), never `localhost:*`; bwrap shares the loopback as before, and claude's own `allowedDomains` gets the host alone. A CONNECT's port outside 1 to 65535 is 400 before
`connect` (which throws there, synchronously: in the listener that was the daemon's uncaughtException), and any other
throw of `connect` is a 502 (plain http's `new URL` refuses a bad port itself: 400). A listed name is looked up once
(`target`: netAddr.ts' `publicAddr`, the hooks' `lookup` in tests) and refused, 403 and no card, when an address is this
Mac's, a private network's, link-local (a cloud's metadata), or none; no such host is 502. The connection then goes to
the address checked (CONNECT's `connect`, plain http's `lookup`), so a second lookup can't rebind it. `localhost` by
name is this Mac's, never looked up, but not the daemon's port (core's `ports` hook) nor the proxy's own.
Its port and passwords in `<data>/net-proxy.json` (0600, `DATA_SECRETS`): the next daemon listens on that port again and
a kept terminal's URL (the pty host's) goes on; `proxyDrop` as a tab closes. `MODEL_HOST` has gemini's, grok's and
codex's sign-in hosts for a wrapped one (OpenCode's provider: its card). `test/net-proxy.test.ts` (the proxy alone),
`test/presets.test.ts` (a wrapped agy's). `LAKI_DAEMON_PORT` in its env: its laki calls go with its
tab's token, daemon.json unread (conn.ts `daemonInfo`). No sandbox-exec (`sandboxBin` on PATH; a test's
`LAKI_TEST_NO_SANDBOX_EXEC`): the tab doesn't start, a notice and the workspace's log say why. S13, Linux: the same
`wrap` runs it under bubblewrap (`wrapBin`: `bwrap` on PATH or in /usr/bin, found once; missing: `WRAP_MISSING` with
the distributions' install lines): `wrapCmd` writes `bwrapArgv`'s arguments (shared/wrap.ts, pure: `test/wrap.test.ts`)
NUL-separated to `bwrap.args` in the tab's keys and starts `bwrap --args 3 /bin/sh -c "$LAKI_SB_CMD" 3<"$LAKI_SB_FILE"`:
`/` read-only, a fresh /dev and /proc (`--unshare-pid`), the data folder a tmpfs with its reads bound back read-only,
the writes bound (`--bind-try`), `.git` read-only and `gitDirs` writable again, then SECRET_HOME, `LINUX_SECRET_HOME`,
SECRET_FILES and other agents' folders hidden (a tmpfs, a file under /dev/null; only those there), shared skills after,
the pty host's socket under /dev/null; `list` its proxy's env only (a namespace would cut the daemon and the proxy on
the host's loopback); `off` nothing, as on a Mac (codex's own flag: `--unshare-net` would cut codex off its model). Its temp folders: /tmp and `$TMPDIR` (a Mac's: `$TMPDIR`'s parent).
Its hook spool file is made before it starts (a bind needs it there). A refused write there says *Read-only file
system* (`wrapRefused`). A write it refuses
(`wrapRefused` in the tab's output: *Operation not permitted*, on Linux *Read-only file system*, for a path out of the worktree) is `boxed` with `wrap: true`:
the card's *Restart without the wrapper* (`tabUnbox`: the tab's `wrap: false`). An agent's `presetSave` can't touch `wrap`
(main.ts' `agentNo`); `presetSave` refuses it with the agent's own sandbox on (`test/presets.test.ts`, `test/units-more.test.ts`).
The daemon's own environment is its starter's (conn.ts `ensureDaemon` spawns it with `process.env`), less
`shared/env.ts` `STARTER_ENV`: `daemon/starterEnv.ts`, main.ts' first import, deletes those names from `process.env`
once, before any other module loads (a git hook's `GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE`, `GIT_OBJECT_DIRECTORY`,
`GIT_ALTERNATE_OBJECT_DIRECTORIES`, `GIT_COMMON_DIR`, `GIT_PREFIX`, a tool's `GIT_CONFIG_PARAMETERS`, `GIT_CONFIG_COUNT`,
`GIT_CONFIG_KEY_n`, `GIT_CONFIG_VALUE_n`; `FORCE_COLOR`, `NO_COLOR`, `CI`, `INIT_CWD`, `npm_*`), so its git and gh,
extensions' runs and every tab (`plainEnv` then drops `ELECTRON_*`, `LAKI_*`, `CLAUDECODE`, `CLAUDE_CODE_*`) start
without them; `doctor`'s `starterEnv` names them, never their values (`test/api.test.ts`, daemon start). PATH, HOME,
SSH_AUTH_SOCK, LANG and proxies stay.
`settings.hideSecrets` (Settings › Agents & profiles; a new install's on, `load`, a test's daemon only with
`LAKI_TEST_LEAN=1`; one from before is asked once by a notice, main.ts, `hideSecretsAsked`): an agent tab's environment
(`childEnv`, not shells, setup or Run) is `shared/env.ts` `envSplit` over `plainEnv()`: `SECRET_ENV`'s names held but
`HARMLESS` and `envAllowOf` (`AGENT_KEY_ENV`, the agent's own sign-in key, and the profile's `envAllow`, its *Let
through*); Settings', the project's and the profile's env go on top as ever. `agentContext` (What it sees) gives
`held` (names only) and `profile`, whose *Allow for this profile* is `presetSave`'s `envAllow`; `doctor`'s `secrets`
counts them. An agent's `hideSecrets`, `hideSecretsAsked` (AGENT_SETTINGS_NO, REMOTE_KEYS) and `envAllow` (`agentNo`) are refused.
A sandboxed profile's `net` (`Net`: `all` unset, `list`, `off`; `NET_OK` per agent, `NET_NO` why not; `presetSave` refuses
the rest, an agent's `net` refused by `agentNo`). From the agents' docs (Nov 2026): Claude Code's sandbox routes a
command's connections through a proxy that checks each host against `sandbox.network.allowedDomains` (empty by default:
a new host is asked about) and names a refused host in the command's result; it has no switch for no network at all.
Codex's workspace-write has only `sandbox_workspace_write.network_access` (on or off); its domain list sits behind the
experimental `features.network_proxy`, not used here. So: claude's `list` is `netFile`, `<data>/net/<tab>.json` (0600,
written at each start, out of the sandbox's reach): the `-sandbox` variant with `allowedDomains` from `netList` (the
registries the worktree's files show, `REGISTRIES`, GitHub and its API, the agent's model host, `localhost`, then the
project's `netAllow`); `all` is the variant as it is; codex's `off` is `network_access=false` (`codexBox`). A refused
host (`sandboxStop`: `Connection to <host> blocked`, from PostToolUse's output or PostToolUseFailure's error) is
`boxed.host`; the card's *Allow this domain in this project* is `projectNetAllow` (`{ project, host, rm? }`, `NET_HOST`,
the user's: AGENT_NO, REMOTE_NO). ponytail: a host's tabs (ssh) get the variant without the list; a closed tab's file
stays until the data folder is tidied.
`fast` (`FAST`: claude's `--settings` is `claude-settings-fast.json` (or `-fast-gated`), the same with `fastMode`; codex `-c
service_tier="fast"`); the new-workspace page sets them (a race's agents keep their own). A tab's unset `perm`/`fast`
is its profile's, read at each start; `''` (*Ask first*) and `false` are none over the profile's (`addTab` keeps them):
the page shows the profile's as picked and sends only a change from it (`permSent`, `fastSent`). A profile whose `args`
set a mode (`permInArgs`: claude's `--permission-mode`, `--dangerously-skip-permissions`; codex's `-s`, `-a`,
`--full-auto`…) gets none of Laki's, the page no picker, Settings' select off. `view` gives a running or waiting tab `runAt`, its turn's start (set
there: each change of status comes with `changed()`), for the turn timers (`settings.timers`).

**A model for one message** (U66, `daemon/turnModel.ts`): `send`'s `model`, `effort` and `keep` (the Reader's *Model ▾*,
Slack's and Telegram's leading `!model` / `!effort`, `turnPrefix`) go through `sendWith`: `turnPick` checks them (claude's
`MODELS` or a `claude-…` id, `EFFORTS[preset]`), keep writes them on the tab (agentCmd.ts' flags at its next start), and
for a live idle claude it types its own `/model <name>` and `/effort <level>` (C27) and waits for its screen's *Set model
to*, *Set effort level to* (`LAKI_MODEL_WAIT_MS`) before the message; this turn only keeps the ones before (the model: the
tab's, its profile's, else `default`; the effort: its status line's, `statusOf().effort`, else the tab's, its profile's;
not known: refused) and `turnBack` (core's `turnEnds`) types them back as the turn ends, or a queued one's after it.
Claude (2.1.357) says *Set effort level to high (saved as your default for new sessions)* (max: this session only) and
writes it in the account's settings.json, as `/model` does (`model`, `modelSettings[<id>].effortLevel`): put back, that's
the one before. What to put back is on the tab (`Tab.turnOnly`, R144) with the defaults read before (`savedOf`, read
only): `turnBackTick` (2 s) does it for one whose turn's end was missed (a daemon restart, asleep), and says once, with the
command to type, what one gone before its turn's end left changed. A tab whose own model or effort isn't the default is
put to sleep and woken with this turn's as flags (`turnOnly.flags`, agentCmd.ts), then with its own: flags save nothing (it waits while you're typing there or a usage limit holds its turn). A claude that says nothing in time, and
codex, whose `/model` is a picker, need keep (from the next restart). No tab is added and no profile written. `test/presets.test.ts`,
`test/slack.test.ts`, `test/telegram.test.ts`.

A86 (codex 0.179 calls `-c`/`--config` deprecated): agentCli.ts' `codex-help` probe reads `codex --help`; where it lists
them, `--enable async_compaction` replaces `-c features.async_compaction=true` and `--add-dir <dir>` each replaces
`-c sandbox_workspace_write.writable_roots=[…]` (checked on 0.179: those folders are writable under `-s workspace-write`);
an older codex keeps the keys. What has no flag of its own stays `-c`: `notify`, `developer_instructions`,
`model_reasoning_effort` (codex's own help still names it), `service_tier`, `agents.max_threads`, `mcp_servers.*`,
`skills.config`, `sandbox_workspace_write.network_access`, `suppress_unstable_features_warning`. `-p` reads only
`$CODEX_HOME/<name>.config.toml` and an isolated CODEX_HOME loses the user's sign-in: Laki writes neither (~/.codex is
never written); these move once codex takes a config file of ours.
