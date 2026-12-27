### Disk (Settings › Resources)

`resources.ts` `diskScan`: for each project's workspaces (not a host's), `du -sk` under `nice -n 10`, one path a call
and two at once at most (`limited`), 2 minutes each: a live worktree, the dependency folders in it (`CLONE_DIRS` and
.laki.json's `clone`; `shared` when core's `cloneDirs` cloned it, `ws.cloned`), its storage folder; and `git rev-list
--objects --disk-usage` (git 2.38 on; else left out) of what only its kept turns' refs (`--glob=refs/laki/turns/<ws>/*`)
or an archive's `refs/laki/archived/<ws>` hold (`--not --branches --tags --remotes`). A path gone meanwhile (du fails)
is left out. `diskUsage` keeps the result 10 minutes (`again`: now), measured only when asked (the page, `laki doctor
--disk`); `free` is `statfs` of the data folder. A workspace's `bytes` are its parts but the dependency folders (in its
worktree). turns.ts is imported as each runs (it reads core's as it loads, and core imports resources.ts).
`diskTidy({ what, days, dry })`: `turns`, kept turns that ended over `days` ago of workspaces with no tab running
(turns.ts `turnsDrop`, their refs out of the repo); `storage`, archived workspaces whose PR merged (`ws.merged`, set
as it's archived, or the PR seen merged) with a storage folder of their own (`storageFull`), moved to the trash
(`storageTrash`); `archives`, archived over `days`: `archivedTidy(now, days)`, its notice and trash as archivedDays'
(a noticed one keeps its `soon.days` for the hourly run). `dry` says what would go, by name. Both are the user's
(AGENT_NO); a phone reads `diskUsage` (REMOTE_OK, ANSWER), never `diskTidy`. The page: SettingsResources.tsx `Disk`.

Build output of idle workspaces (#2, buildOut.ts): `diskTidy` `build` (`days` unset: `BUILD_DAYS`, 3; also `bytes`),
`buildTick` (hourly, once a day with `settings.buildClean` true; in AGENT_SETTINGS_NO), `laki doctor --disk` (dry).
`buildSweep`: this Mac's live worktrees, not archived or a project's archived, untouched `days` (pr.ts `lastTouch`,
archive when idle's) with nothing at work (pr.ts `busyWhy`: a queue, an agent, a busy terminal, a dev server or port, a
workflow). Each of `BUILD_OUT`, or the trusted `.laki.json` `buildOutput` (`trustedCfg`: relative, no `..`, 20 at most),
that `lstat`s as a folder, `realpath`s to itself under the worktree's realpath (no link on its way), wasn't written in
`days` (its own and its entries' mtime: ponytail, not deeper) and `git check-ignore` prints, with no tracked file in it (`git ls-files`: one added with -f keeps its folder). DerivedData
(`~/Library/Developer/Xcode/DerivedData/*`, not `ModuleCache.noindex` or `SymbolCache.noindex`): its `info.plist`
`WorkspacePath` (XML by a regex, else `plutil`) in an idle worktree, or under a project's `worktreesOf` and gone. Before
each `rm`, its workspace's `busyWhy` again. `state.buildFreed` (at, bytes, ws) is `diskUsage`'s `built`, the page's
line. One sweep at a time (`going`). Tested in `test/build-out.test.ts`.

A project's git, weekly (B8, gitTidy.ts): `gitTidyTick` (hourly, `settings.gitTidy` unless false) takes the first
project due (`TIDY_DAYS`, 7, since its `tidied.at`, or never; git, not Terminals or Browsers, not archived) that isn't
busy (an agent of it running, a workspace of it in `making` or its setup running, a tidy of it going), one a tick.
`gitTidy`: skipped, with why, where its git says `maintenance.auto=false` or `maintenance.repo` lists it (`git
maintenance start`'s); else `nice -n 10 git worktree prune` (not while a live worktree of Laki's is missing: a volume
unplugged would lose its record) and `git -c gc.reflogExpire=never -c gc.reflogExpireUnreachable=never maintenance
run --auto` (gc's own grace periods; reflogs, and so stashes, kept; refs never touched), each 10 minutes at most,
through `exec` (an SSH project's on its host). `p.tidied` keeps `at` and `skipped` or `failed`: a failure logged once
and tried again a week on, thrown only to `gitTidy` (*Tidy now*: the user's, AGENT_NO, REMOTE_NO). `gitFacts` (the
Disk page's project row, `DiskUsage.projects[].git`): the git dir's `du`, `git count-objects -v`'s `count` (loose) and
`packs`, `tidied`; `laki doctor` says each project over `LOOSE_MANY` (20,000) loose objects (`gitLoose`: count-objects
alone; core's `gitTidyMod.loose`, main.ts sets it: core doesn't import gitTidy.ts).

A workspace on an existing local branch (`wsNew`'s `branch`, `laki new --branch`, the new-workspace page's *Existing branch*):
`branchFree` finds it as git lists it and refuses one a worktree has (`branchesOut`, by `git worktree list`: its folder, its
workspace), then the worktree is added on it with no `-b`, no spare one and no `madeBranch`; its base (the diff's) is the one
asked for, else the repo's main one, and its name the branch's last part. `branches` has `out` for the page's menu and for the line under its
field (V88, text.ts `branchLine`: matches counted while you type, a branch that isn't there warned of once you leave it).
Branches (`branchTidy.ts`): `wsRm` (core) ends with `branchGone` unless the trash kept the workspace (`state.wsTrash` has
its id; wsTrash.ts `drop` calls it as a record goes for good, not `untrash`'s): a worktree's branch Laki made
(`ws.madeBranch`, set by wsNew's `-b`; one from before by the prefix rule: its project's own prefix or Settings',
`laki/` unset; never an imported one's), on this Mac, merged (`merge-base --is-ancestor` into its base, or its PR
merged), checked out in no worktree: `git branch -d`, a refusal logged and the branch left. `branchTidy` (the user's:
Disk's *Clean up merged…*): per local project, `git branch --merged` into the checkout's HEAD and `origin/HEAD`, less
the branches of its workspaces (archived ones too) and of the trash's records and any checked out, kept to the prefix
rule (each with its rule); not dry, those (or `only`'s) deleted with `git branch -d`, `{ list, gone, kept }`.

### Copied files behind the checkout (API 284)

`copied.ts`: `copyIncludes` ends with `copiedKeep`: each file of its list the worktree has as the checkout has it (just
copied, or already there: a spare's, a restore's) kept in the storage folder's `.laki-copied.json` (its hash, the
checkout's size and mtime then; the first 200 files of up to 1 MB). `copiedTick` (a minute, `LAKI_COPIED_MS`; live
local worktrees, not a host's or a codespace's): a checkout's file whose size or mtime moved is hashed with the
worktree's: *behind* (the worktree's still as copied), *diverged* (both changed); touched but the same, or both the same
now: the record moves on; a deleted source drops out; the worktree's copy deleted: its own choice, nothing. The view's
`copied` `{ behind, diverged }`. `copiedUpdate` (`{ ws, files? }`: every behind one, a diverged one only when named;
`{ project }`: its workspaces' behind ones) copies again, never through a link; `copiedKeys` (`{ ws, file }`, an
`.env`-like one): the keys only in the checkout's, only the worktree's, or that differ, by name, never a value. Both
the user's. Info's *copied* rows (Update; a diverged file's Keys and Overwrite… with a yes), the project page's *Update
all n*.

### Laki's own work (Settings › Resources)

`toolStop.ts` `workCount`, in `run` (every execFile of the daemon's): each start counted by the program's basename, git
and gh by their command too (the first argument past flags, `-c`/`-C` with theirs: `git status`, `gh pr`), in a Map for
the hour (from the daemon's start, an hour at a time) and the last full hour's (none when an hour with no call came
between); a Map's add, in a try: never a throw. An agent's commands run in its terminal and an extension's in
widgetEvents' `spawn`: neither is counted. `ownWork` (API 292, cap `own.work`; the user's and a phone's read; not an
agent's, so not a trusted client's either: a client never gets what an agent can't) returns `{ since, now, lastHour }`, each `[name, n][]`, most first. The page's *Laki's
own work* card folds it: opened, it loads once (again on each open, never polled), the last full hour's 8 most with
bars against the first (this hour's while none is full). core.ts' `ghCount` and `ghHour`'s log line stay as they were.
Thresholds and hints: later. Test: `test/own-work.test.ts`.

`git worktree prune` only through gitTidy.ts `pruneSafe` (R123): never while a live workspace's folder isn't there (a
volume unplugged: its index and HEAD are in the record a prune drops); the workspace being removed or made again loses
its own record alone. A new workspace on an existing branch (`branchFree`) prunes nothing: the branch of a live
workspace whose folder is away is refused, naming it; any other worktree's record that holds it goes, that one only.

R124: an archived local worktree's commit is kept at `refs/laki/archived-head/<id>` (files.ts `archiveHead`), files of
its own or not; Restore (`branchBack`) makes its branch there again when it's gone (an archive from before: at the
parent of `refs/laki/archived/<id>`; neither: an error naming where its files are), then drops it; the archive's delete
drops both (`archiveDrop`). `branchGone` keeps a branch another workspace, an archived one or a trash record needs
(`taken`, `mergedOf`'s too), said in the log.

An archive only if clean (`ifClean`: the automatic ones, a workflow's, an agent's) is refused while the workspace's folder
isn't there (R135: a volume unplugged): its uncommitted files can't be looked at. Yours goes through, asked with that said;
the workspace's log says they weren't kept.

An archive is refused while git has a merge, rebase, cherry-pick or revert paused in it (R128: pr.ts `opOf`; its state is
in the worktree's own git dir, gone with it), before a tab stops; the automatic ones log it. A delete isn't: `wsPeek`'s
`op` names it in every delete question.

A delete or an archive whose folder can't be removed whole (R121: another user's file, a folder with no write in it)
goes on: `teardown` logs it and returns the path (`left`), which the toast and the CLI name; its files are in the trash's
ref or the archive's. `untrash` takes that copy back only when the delete stopped before anything went (a lock, a
codespace GitHub kept, a branch git couldn't make): `begun` marks a workspace whose worktree began to go.

A deleted workspace's artifacts (storage.ts `rmStorage`): moved into `<storage>/.kept` (docs/dev/agents/agents-and-hooks.md).
R120: when they can't be (`storageDir` on a volume that isn't mounted, a full disk), the folder stays where it is, a
line in daemon.log and a notice say where, and only a copy cut short is removed. It goes only with *Also delete its
artifacts*, `keepStorage` off, or nothing of its own in it. R142: a folder that can't be read (`storageHas`: `unknown`; a
root that isn't there, EIO, EMFILE) counts as full, never as empty: it stays, said the same way.

**The battery** (F90, `battery.ts`): `batteryTick`, every 5 minutes (`LAKI_BATTERY_MS`) while a turn runs, reads `pmset -g batt`; under
20% and discharging: one notice (*Keep going*, *Stop all N*) and `phoneBattery`'s push a spell, over once it charges or is past 30%
(its notice closes then; `pmset` not answering: not over). *Stop all N* is `stopAll` with N: another count by then, it asks again. `lowBattery` is schedule.ts' rule
for a catch-up run too. Tests: `<home>/test-battery`.

### Keys an .env lacks (F119)

`envMissing.ts` `envScan`: for each live local worktree, the example files (`.env.example`, `.sample`, `.template`, `.dist`: one a folder, tracked
by git) at its root and in its project's folders (5 at most) against every other `.env*` beside them, Settings' and the project's env, and
the project's `envSkip` (Not needed): a key with no value or a placeholder there that nobody set (`shared/envFile.ts`). After the copy of a
new or restored workspace, an Update, and with `copiedTick`, only when a file's size or mtime moved; not while its setup runs. The view's
`envMissing` has names only; `EnvStrip.tsx` shows them; `envAct` adds a value (the user's: `gates.ts`), never through a link, in no log: to `.env`, else to one
git doesn't track (never a tracked `.env.test`; none: the example's copy is offered).
