### Projects

A project is a git repository (its top level) or any other folder (`git: false`: local workspaces only,
no branches, diff, PRs or ship). New worktrees go to `worktreesOf` (the folders it makes 0700, a folder you had as it is): the project's `config.worktrees` (the app's only; relative: to the repo),
else `settings.worktrees` (`~` is home) with a folder per project, else `<data>/worktrees/<project>`; a host's stay in
`~/.laki-host`. Made ones keep their path. `config` (setup, run, teardown, expose), set in the app, wins field by field over
the repo's `.laki.json` (F82: a setup that ends with a code but 0, not closed by you, is `ws.setupFail` (`setupFailed`: its code, tab, last 4 lines `redact`ed), till
`runSetup` runs it again or `wsSet`'s `setupFail: null`, Dismiss, the user's alone: SetupStrip, the row's mark, nextStep's *Run setup again*) (`projectConfig`: the project's own folder only, never a worktree's, so a branch, a PR's checkout
or a fork can't swap in its own setup, teardown, run, env, copy or ports). Its branch prefix (#5, core.ts `branchPrefix`):
the project's own `config.branchPrefix`, else a trusted file's, else `settings.branchPrefix`, else `laki/`, each
through shared/types.ts `prefixOk` (one git won't take is skipped, not an error); the view's project `branchPrefix`
(`ownPrefix`) is what WsActions' `shortBranch` cuts. Some folders of a monorepo (F6, `paths`, daemon/sparse.ts): a new worktree
checks out only those and the root's files (`sparseAdd`: `git worktree add --no-checkout`, `sparse-checkout set --cone`, `checkout`, all `SAFE_GIT`; the spare
one too, `sparseAs`), and keeps them as its own `ws.paths`, so a change in Settings never moves a chat's folder. `wsDir(ws)` is where its tabs, setup,
Run, checks, Suspend and Resume, workflow commands and teardown start: use it, not `ws.path`, for a process that stands for the agent or the project's
scripts; git, the diff and paths in the app stay from `ws.path`. The agent is told so (`partNote`) and gets the rest by `--add-dir` (`besideDirs`;
a sandboxed codex: `writable_roots`). Its trust: a project's `trusted` (`cfgHash`,
sha256 of its JSON); a file that isn't that gives its `ports` only (`cfgWait`, the view's project `cfgWait`: App's
status bar *.laki.json waits for you* and `cfgSheet`, also after the new-workspace page makes one); `projectTrust` (no
`hash`: its text and hash; with the shown one: trusted, then each `setupWait` workspace (made meanwhile) gets
`copyIncludes` and its setup, a `noSetup` one's copy only). `shared/repoEnv.ts` `repoEnvNo` (`ZDOTDIR`, `BASH_ENV`, `ENV`, `NODE_OPTIONS`, `PATH`, `DYLD_*`, `LD_*`,
`*_BASE_URL`, `CLAUDE_CONFIG_DIR`, `CODEX_HOME`; C53, in any case: the proxy and TLS names) never comes from the file, trusted or not, each said once in
daemon.log. `load` trusts projects from before (no `state.cfgTrust`) as their file is (a host's `as-read`: at its first
read). Tests: the rig's `projectAdd` trusts (`rig.trust`) unless `untrusted: true`.

Settings' MCP servers (#6, `settings.mcp`: every project's; `mcpAll` puts a project's after them, the same name the
project's; `settingsSet` keeps them through `mcpOk` too, `maskSettings` masks their env, `envKeys.ts` keeps a secret's
value out of state.json, and an agent or remote access can't change them: `AGENT_SETTINGS_NO`, `REMOTE_KEYS`). OpenCode
gets them in `OPENCODE_CONFIG_CONTENT`'s `mcp` (`openCodeMcp`; env as `environment`, in its environment, never argv).
An argument that starts with `~/` is the home folder's (`mcpHomed`: agentCmd's `mcpOf`, mcpShare's `spawnOf`; no shell
expands it). *Playwright browser* (beside *Add a server*, while none is named playwright) adds `MCP_PLAYWRIGHT`:
`npx -y @playwright/mcp@latest --user-data-dir ~/.laki-playwright`, one profile for every workspace (Playwright's own
default is one per workspace: a sign-in each); one browser at a time. Its uploads, as Claude in Chrome's, take only the
agent's workspace's files: `LAKI_NOTE` (core.ts) tells every agent to copy a file in first, `botSystem` a bot to give
its full path.
C68: a URL server's `headers` (16 at most, `headersNo`): all secrets whatever their names (envKeys.ts `spots`), masked by types.ts `maskMcp`, a Bearer as `Bearer •••` so the form (SettingsProject.tsx `McpAuth`) knows
its kind; one with no value yet is kept and never sent (`headersOf`). claude: in its 0600 file; OpenCode: its inline config; codex: `bearer_token_env_var` for a Bearer, `env_http_headers` for the rest (codex merges them with a server of that name in its own config), the values in
its environment (`LAKI_MCP_<i>_BEARER`, `_H_<j>`), never argv. A bot's linked server can't use them: its vault's token (botTools.ts `linked`). Settings Sync stops at one with a value, as at a secret env's (settingsSync.ts `secretsOf`).
`mcpImport` (sees.ts, the user's: AGENT_NO, REMOTE_NO) lists the agents' own (claude's `~/.claude.json` user servers,
codex's `config.toml`, agy's `~/.gemini/settings.json`, opencode's `opencode.json`; `mcpFrom` in Laki's shape) masked,
then copies the picked ones (`pick`: `agent:name`) whole, daemon side; theirs are never written. A claude profile's
`mcpOnly`: `--strict-mcp-config`, Laki's own server (`lakiMcp`) in a file of its own unless one is named `laki`.
A58: before New workspace starts a claude or codex agent, `mcpCheck` (sees.ts; user only) reads `agentContext`'s servers
(Laki's flags', its own config's, a repo's `.mcp.json`) against `Project.mcpSeen` (`agent:scope:name` → `mcpPrint`: a
sha256 of scope, name, command, args and URL as sees shows them, secrets masked, never env): one seen first and pinned
becomes its baseline silently; `npx -y` of a package with no `@version` (`shared/mcp.ts npxLoose`), or a fingerprint
that changed, goes on one card (panels.tsx `mcpOk`: each exact command; *Start anyway* calls `mcpConfirm`). Settings'
MCP servers rows say so for an unpinned `npx -y`. Nothing is installed; other starts (a tab, a schedule) aren't asked.

A project's MCP servers (`config.mcp`, `shared/mcp.ts`; Settings › the project › *MCP servers*): each a name
(`MCP_NAME`), a command with its args and env or an http(s) URL, and the profiles it's on for (`presets`: none is all).
`projectSet` keeps them through `mcpOk` (a masked env value back is the same-named server's; refused whole otherwise);
agents can't send `config` and remote access's page can't change `mcp` (main.ts `SCRIPT_KEYS`). `agentCmd` passes the
ones on for the tab's profile (`mcpFor`) as it starts, this Mac's tabs only: claude one more `--mcp-config` of a 0600
`<data>/mcp/<tab>.json` (`mcpFile`, gone with the tab), codex `-c mcp_servers.<name>.command|args|url` (`codexMcpArgs`:
TOML strings quoted by `tomlString`); an env's values never on argv: `codexMcpArgs` gives them back as `env`,
`LAKI_MCP_<i>_<NAME>` (the server's index), which `agentCmd` puts in codex's environment, with `env_vars` naming them
(codex 0.171: names forwarded from its environment, not renamed, so the server's command is `/bin/sh -c 'export
NAME="$LAKI_MCP_<i>_<NAME>"; unset …; exec "$0" "$@"' <command> <args…>`, names only). Laki's note
(`developer_instructions`, the user's memory out of it in a file: `codexMemory`) stays on argv: codex reads it from config only (checked on 0.171: no env var or per-run file;
`-p` reads `$CODEX_HOME/<name>.config.toml`, in `~/.codex`, never written; `model_instructions_file` replaces its own
prompt instead); SECURITY.md says so; gemini, grok and opencode none yet (the page says so). What it sees lists them as
`scope: 'laki'`, *from Laki*.

#6 A workspace's tools (`daemon/wsTools.ts`): `ws.mcp` (a server's name → on or off over the default: `mcpFor`'s
third argument, in `mcpOf`) and `ws.skillsOff` (`skillsOffArgs`: claude's `--disallowedTools Skill(<name>)`, codex's
`-c skills.config=[{name=…,enabled=false}]`), set by Tools… (`wsTools`) or `laki new --mcp/--no-mcp/--no-skill`; a
workspace an agent makes takes its own workspace's (`toolsNew`, by `from`); any other with no list of its own, its
project's (`projectSkillsOff`: `Project.skills` from Settings › Skills, `projectSkills`, and the trusted `.laki.json`'s
`skills`; deny less allow), which is also Tools…' Defaults (`skillsOff: null`). #5 Share my skills (`shareSkills.ts`): the
other agents' skills a Claude Code tab lacks are links in `<data>/shared-skills/skills` (a plugin, `--plugin-dir`),
rebuilt at each start; a Pi tab gets `--skill` each. Codex and Grok can't take one for a session: `sharedIndex` (each
SKILL.md's front matter, shared/skillAudit.ts `skillIndex`: name, the description's first line, its real path) goes in
the tab's 0600 note file with the user's memory (agentCmd.ts `codexMemory`), and the wrapper sandbox reads those folders
back (shared/wrap.ts `skills`: after the denies, never one in a secret or the data folder, nor one holding a denied
folder such as `~` or `~/.claude`). Antigravity, Cursor and Copilot get none.

No project (`kind: 'scratch'`, core.ts `scratchProject`): one project, made on first use and first in the list, named
*No project*; `wsNew`'s `noProject` (or project `':none'`, `NO_PROJECT`, the new-workspace page's menu) puts a workspace
in a folder of its own under `<data>/scratch/<id>` (no git, no worktree, no PR; its id from the name or the prompt's
title). Archive stops its tabs and keeps the folder; restore makes the folder again if it's gone. `wsToProject`
(⋯ › *Make it a project…*, gated as `from`/`own`) adds that folder as a project (`projectAdd`) and moves the workspace
to it. The renderer reads `quickKind` (appCtx.ts) for Shells and Browsers only, so scratch rows are a project's.
Tested in `test/api-workspaces.test.ts` (*No project*).

## Archive and Restore keep work

R109: `wsArchive` (wsArchive.ts) keeps the uncommitted files (files.ts `archiveKeep`, strict) before anything stops: one git
can't make (a nested repo with no commit, an unreadable file) refuses the archive (`ARCHIVE_FAILED`, git's own reason by
`gitWhy`), tabs still running, nothing removed. `allowLose` goes on without them, logged: the user's second yes in the
window (*Archive anyway*, WsRemove.tsx `loseAsk`); an agent's, a bot's, Laki AI's and a trusted client's is refused.
Automatic archives (on merge, when idle, a scheduled task's old runs, a workflow's, a fold's) leave the workspace alone
and say why in its log.

R113: an edit in a tracked file marked skip-worktree or assume-unchanged, which `git status` and `git add -A` leave out:
files.ts `hiddenEdits` (`git ls-files -v`, those there and inside the workspace's folders, compared on a copy of the index
with both bits off, each look on a copy of its own name) adds them to `unsaved`'s `dirty` and `files` (Archive if clean, the automatic archives, the dialogs),
and `archiveKeep` alone has them in its tree (`treeOf`'s `hidden`, on an index of its own). Ship (it takes `wsPeek`'s
`hidden` off `dirty`), turns and the workspace's own index never do; Restore brings the edit back as a plain change, unmarked.

R114: the copy Restore brings back is taken twice, by `wsArchive` and by a delete's `trashKeep`: once with the tabs still
running, to see that git can keep it at all, then `stopWsWait` (each tab's session ended, 6 s at most) and once more, so what
an agent, a dev server or a shell wrote last is in it. The second one failing removes nothing and starts the tabs that ran
again (`startAgain`: as after a restart, never a setup's, a Ship's or a script's; the other agents asleep). One of these at a
time on a workspace (`alone`, `wsArchive` and the `wsRm` call): another one meanwhile is refused. What may refuse it otherwise (a locked worktree, R110's branch) is asked before anything stops (`mayStop`).

R115: a Restore whose files git can't put back (`archiveBack`: a conflict with commits the branch got meanwhile, its markers
left; a file in the way) moves their ref to `refs/laki/unrestored/<ws>-<time>`, read back before the old one goes, so no
later archive writes over it. `filesBack` (`wsRestore`, `wsRepair`'s Recreate, `wsTrashRestore`) sets `Workspace.unrestored`
(`ref`, `why`, `at`) and says it once as a notice; the workspace's bar has *Try again* (`wsFilesBack`, the user's: refused
over a file that changed since, named) and *Dismiss* (the bar goes, the ref stays). The refs go with `wsTrashDays` only.

R116: `wsRestore` runs once however often it's asked (`restoring`, by workspace) and goes on from what a cut one left (the
daemon stopped after `git worktree add`): a folder at its path that the repo lists as a worktree, soundly linked
(`brokenOf`) and on its branch (`leftThere`; one whose files weren't checked out yet gets them). Any other folder there is
refused in words, untouched. The later steps are safe to repeat: `copyIncludes` skips what's there, `archiveBack` with no ref
does nothing. `wsTrashRestore` too (R131): `leftThere` with the workspace its record makes, which joins the state with its
tabs, its record out, only once its files are back, in one save.

R385: one thing at a time per workspace. `wsRestore` and `wsTrashRestore` refuse one being archived or deleted (`leavingNo`),
as `alone` refuses one being restored (the archive's days go through it too); `wsTrashRm` refuses one coming back, Delete all
and `wsTrashTidy` leave it. `trashKeep` writes its record to disk before the teardown: a crash in it leaves the workspace in the trash.

R130: a Restore puts the workspace's own files back first, then `copyIncludes`, which fills what's missing (its unrestored
ones and their folders left out, so *Try again* finds nothing in its way).

R110: commits made on a detached HEAD go on a branch of their own first (worktreeOps.ts `keepDetached`, `teardown`'s first
step): `<branch>-detached`, `-2`, `-3` while taken, none when a branch, a remote's or a tag has them. One git can't make
throws, so the folder stays. `wsArchive` and `wsRm` return it (`detached { branch, commits }`) for the toast.

R111: an id in the trash (`state.wsTrash`) is taken (`uniqueWsId`), as `refs/laki/trash/<id>` is by id. A pair of equal ids
from before that: as the second one is deleted, `trashKeep` moves the first aside (`aside`: a new id, its ref copied and
read back, then the old one removed; a move git refuses stops the delete).

R145: the trash never has ignored files (often secrets or big: a ref would put a `.env` in the repo's objects for days) nor a
submodule's changes or commits, so a workspace with only those gets no record, and the question says so. An archived
one's kept files are looked for by `refAt`: git failing stops the delete, it isn't none kept.

**A failed setup is told** (A128, stuck.ts `setupTold`, called at core's `setupFailed`'s end, so never for one you closed nor
an archive): a bot that follows the workspace gets an event (`followHooks.setup`), a lead a line in its chat (the output
fenced), the window `ev: 'setupFailed'` (a notification unless that workspace is in front), the phone `phoneOver` while
`setupFail` still stands, neither when a mute or its bot keeps it from you. `laki_state` has `setupFailed: { code }`.

**A failed teardown, suspend or resume is told** (R366, scriptLogs.ts `scriptRan`): its output is kept (`<data>/script-logs`, redacted, with development
mode off too; one that went well only with it on, nor a setup you closed), a daemon.log line and the window's `scriptFailed` (a toast with *Show log*:
`Dialog`'s `{ scriptLogs: at }`), a suspend's or resume's once till one goes well there. An archive goes on. The view's `scriptRuns`: something is kept
(Settings' and ⌘K's *Setup & teardown*).

C51: a worktree with another one of its repository inside its folder (`wsArchive.ts` `nestedNo`: `git worktree list`, real paths) is never
archived nor deleted, by you or by itself (the trash's `mayStop` too), whatever is allowed; the window's toast shows it in Finder. A record
whose folder is gone doesn't count; a clone inside, and an SSH host's, aren't looked for.

S111 (`daemon/forkHeld.ts`): `makeWs` asks whose code it is before the worktree (`prForeign`: gh's `isCrossRepository` not false, or a
PR's repository none of the project's remotes names; `branchForeign`: an existing branch or base of a held workspace, or one with
gh's fork config) and saves it as `ws.forkHeld`. The checks are in `copyIncludes`, `subsInit` and `runSetup` themselves (and in `teardown` and `wsScript`: nothing of the project's runs there by itself), so the
trust loop, a restore, the trash (`WsTrashed.forkHeld`) and prove.ts' worktree (a copy of the workspace's record) meet them; the
spare worktree isn't taken (it has the files already). One made on a held one's commits by their id (`turnFork`, `wsSplitApply`, a batch's next step,
`workStart` by its backup's manifest) is told so (`NewWs.forkHeld`); an imported worktree is asked by its branch (`branchForeign`). `forkSetup` wants the head its look said.

A345: a shared MCP server's `Stat.fail` (mcpShare.ts `failed`: a spawn that throws, a start refused or silent, an end Laki didn't
cause: idle, Restart, a changed env and a stop take it out of `kids` first) is one masked line; a call it answers, or a Restart whose
initialize succeeds, clears it. `mcpShareFails` gives health.ts a row each, `mcpShareStats` the server's own row in Settings.

R306, `raceBase.ts`: a new worktree's base is settled by `settle` (`synced`: Sync the base branch; then origin's when only origin
has it). A race's (`wsFan`) is settled once, before its first worktree (`raceTip`), and each racer is cut at that commit
(`NewWs.tip`, dropped from an RPC as `snap` is: `git worktree add` and `spareTake`), its `base` still the branch; `Workspace.raceBase`
`{ ref, sha }` keeps it. `raceFrom` (API 525) is Compare's line: the commit, how far the base has gone since as last fetched, or, for
a race from before, each one's merge base when they differ.

E111, `cloneDir.ts`: a dependency folder (worktreeOps.ts `cloneDirs`) is cloned by one `clonefile(2)` through osascript on macOS (27,838
entries of node_modules: 0.4 to 0.6 s, where `cp -cR` took 3.7), else by `cp`; made in `<folder>.laki-part` (its own `.gitignore`: git sees none of it), then moved out. All of
`cloneDirs`' checks come before it; the workspace's log says which way and how long.
