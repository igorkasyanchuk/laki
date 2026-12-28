# A release started from Laki

`npm run release:laki` (`scripts/release-run.ts`) releases Laki from a tab of the Laki you work in. `scripts/release.sh`
still does the releasing, with every check it has in a terminal ([manual-release.md](../manual-release.md)); this runs it
as a process of its own, away from your Laki, and shows it in the tab.

## Once

The project's Settings › Scripts › *Deploy*: `npm run release:laki`. Not in a `.laki.json`: one in the repo would hold
back every new workspace's setup until it's trusted. What a release needs besides (the Developer ID, `.env`, the notary
profile, `gh`, the release key) is [manual-release.md › Once](../manual-release.md#once).

## Each release

1. `## Next` written in the notes, everything on `origin/main`, your `main` pulled (Docker and Rosetta only for a
   version with Linux or Intel, below). On battery the lid stays open: closed, the Mac sleeps. Laki stays open.
2. In a workspace at `main` as origin has it: Run ▾ › *Deploy…*, and a capital `Y` to *Release 0.114.0 from origin/main at 4f166142
   to a draft?*. `n` and ⏎ are a no, unlike most `[Y/n]`; anything else (`y`, a Cyrillic У) is asked again. The tab shows the stages,
   and the log; it asks nothing more till the draft is up. Close the tab, quit Laki, restart its daemon: it goes on;
   *Deploy…* again shows it. Keep the Mac unlocked until the notarization is done.
3. At the end: the draft's link, the files, their checksums; the report is in the workspace's Artifacts too. Read the
   draft, open a download of it.
4. *Deploy…* again, and a capital `Y` to *Publish 0.114.0?* (`n` or ⏎ leaves it a draft): the tag is pushed, the draft goes live, the Homebrew tap follows, and the
   release commit is pushed to `main` (moved meanwhile: it says what to merge). Then `git pull` in your checkout.

| `npm run release:laki --` … | |
|---|---|
| (nothing) | the one under way; else a stopped one (⏎ goes on, `n` starts over); else a draft to publish (`fresh` or `new`: a new one instead, for a draft you deleted); else a new one |
| `--sheet` (or `LAKI_WITH_SHEET=1`) | the contact sheet too, after the window's walk: what changed since the last one kept, printed and gone on from; it never asks, nor stops the release |
| `--intel`, `--linux` | an Intel Mac's or Linux's builds in this version too: a hotfix for them (`patch --intel`) |
| `patch`, `1.0.0`, `--skip=linux-x64`… | a new one with release.sh's options, but `--from` and `--any-branch`; the last one's very options: as with nothing, so a Deploy script may have some |
| `status [--json]`, `follow` | where it is |
| `resume`, `fresh` | go on with the one that stopped, from the stage it stopped in; a new one |
| `publish`, `answer y`, `stop` | make the draft live, once you say `Y` (the last draft that waits, a later run or not); answer what it asks from another terminal; end it |
| `--dry-run` with any of these | a rehearsal (below), with a folder and a lock of its own |

A real start, resume, publish, answer or stop wants a terminal and refuses Claude Code's shell: a release is the user's.
A start waits for that `Y` too: an agent's `laki run <ws> deploy` opens the same tab as the button does.
That keeps an agent from starting one by mistake, it isn't a wall: one you let run anything can open a terminal.

## Which platforms

Every tenth minor version (0.120.0, 0.130.0, 1.0.0) is made for all four: Apple silicon, Intel, Linux arm64 and x64. The
ones between, patches too, are Apple silicon alone, so *Deploy…* with no options is `--skip=mac-x64,linux-arm64,linux-x64`
then, and needs neither Docker nor Rosetta. One rule (`withPlatforms`, `scripts/release-state.ts`) for `npm run release`,
this and its dry run; the answer is in the run's `args`, so the plan, the report and `state` say what was left out, and a
run gone on with keeps what it began with.

- `--intel` or `--linux` puts those back into any version; `--skip=` names what to leave out by itself (`--skip=` alone:
  nothing). Each platform that ships has its smoke test.
- What isn't in a release stays at its newest: the draft's notes link it by tag, the Homebrew cask keeps Intel at the
  newest version with an x64 dmg, an Intel copy of Laki is offered the newest release with `update-mac-x64.json`
  (`releaseFor`, `src/shared/update.ts`), and README, install.md and guide.md name that release (a version with an Intel build
  moves their links in its release commit).

## How it works

- **The process.** The tab starts a detached worker (`_work`: a session and a process group of its own, its output in
  `release.log`) and only reads what it writes, so nothing of Laki's holds it: not the tab, the pty host or the daemon.
  Its environment is what `releaseEnv` names, as `env -i` would: no variable of the tab, no path of a Laki. A key it
  needs (`OPENROUTER_API_KEY`, `GH_TOKEN`) goes through the environment and into no file.
- **The folder**: `~/.laki-release/` (`lock.json`, `runs/<id>/`, and release.sh's `sheet/`). A run has `run.json`,
  `release.log`, `report.md` and `src`, a clone at `origin/main`: no worktree's `out/` or `dist/` is read or written.
  A new run removes the clones of those before it, but a draft's, or one's that stopped in its upload: until it's live,
  its commit, tag and builds are there.
- **What it releases**: `origin/main`, only. It refuses a workspace, or your `main`, that isn't exactly there, or has
  changes not committed; release.sh checks its clone again (on main, clean, at origin/main).
- **One at a time.** `lock.json` has the holder's pid and start time, so one whose process is gone, or whose pid is
  another program's now, is taken over (`takeLock`: one taker of many). `npm run release` in a terminal takes the same
  lock, and ends what a crashed run left first. A second start is refused and shows the first.
- **No version twice.** Before anything is built: no tag `v<x>` here or on origin, no draft or release on the releases
  repo. release.sh asks again as the version moves and before it uploads. `publish` run again goes on from where it
  stopped: a release that's live with this very tag isn't published again, a cask already written isn't committed again,
  and one that isn't the latest any more is refused, so the tap never goes back.
- **After a crash** (`run.json` says running and nobody holds the lock): what it left running ends first (its process
  group, when it works in the run's folder; whatever runs from its clone; its Linux containers), the clone goes back to its commit, and
  release.sh goes on at the stage it was in (`--from`, `fromOf`), what it did after its worker died counted (`stop` only ends what it left). Stages
  before it passed on that very commit in that clone; `origin/main` moved on since: it says to start a new one. Committed and tagged already: only the upload is done again, into the same draft.
- **Stages.** release.sh's `mark` writes a line at each into the run's `stages`; `stagesOf` reads them. Its questions go
  through `ask` and `answer` files (`askRun`), so they wait for a tab to come.

### `run.json`

`v` (1), `id`, `mode` (`real`, `dry`), `job` (`release`, `publish`), `status` (`running`, `failed`, `stopped`, `built`:
`--no-upload`, `drafted`, `published`), `given` (the options typed), `args` (with the platforms left out), `repo`, `sha`, `version`, `tries`, `startedAt`, `updatedAt`, `endedAt`,
`pid`, `stages` (`id`, `state`: `todo`, `run`, `done`, `skip`, `fail`; `at`, `end`), `ask`, `error`, `draft`, `live`,
`out`, `files` (`name`, `size`, `sha256`), `left`, `retried` (`on`, `file`, `passed`: the test files that failed and ran
once more alone, on macOS and on Linux, in the report and in the tab too). Written whole, by rename, by the lock's holder only. `status --json`
adds `crashed` and `dir`.

### Where it stands (`state`)

`npm run release:laki -- state [--json]` prints one list, from the merged PRs to Homebrew (`scripts/release-state.ts`, pure;
`release-run.ts` `factsNow` gathers it): main and the PRs since the last tag, this checkout's `dist` app, the last rehearsal of
main's very tree, the last real run, its platforms (one left out is named), the GitHub release, the cask, and the Laki that
runs now with the folder it runs from. A row is ✓ only by its proof:

- A build says its commit and tree itself (`electron.vite.config.ts`' `__BUILD__`: `sha`, `tree`, `dirty`, `at`; the three
  files a release stamps aside), as does the daemon (`ping`'s `build` and `from`, `laki version --json`). Another tree, or
  changes not committed: ✗. An older app that doesn't say: `?`.
- A run is ✓ once each stage it was asked for is done (`missing`; left out on purpose: `--skip`, `--from`, `--no-upload`,
  `LAKI_SKIP_*`, kept in `run.json`'s `skips`). A release.sh that ends with 0 past a stage that never ran is `failed`: *exit 0,
  but Memory budget didn't run*.
- A rehearsal never fills the real run's row. Its folder is a temp one, so the last good one of a tree is kept in
  `~/.laki-release/rehearsals/<tree>.json`.
- GitHub or the tap not reached is `?`, never ✓ and never "not there".
- Once published for real, the worker reads the release back with no sign-in (`readBack`): the page, each download's size, the
  Apple silicon dmg's checksum; `run.json`'s `checked`, in the report too. Not tried on a real release yet.

What needs you (the draft to publish, a stage that failed) is one card in Laki's window from the Deploy tab
(`laki notice`, when `laki` is on its PATH), once per version, stage and try (`told.json` in the run's folder, written first).
There's no card in a chat for it, and no page of the changes: the report and this list are what there is.

### Apart from your Laki

Before the window's walk, the sheet, each packaged app's smoke test and the memory budget, `scripts/isolated.ts` prints
where the checkout, the temp folder, the empty `LAKI_HOME` and the app are, and which Lakis run now. The release stops
if one of them meets `~/.laki`, `~/.laki-electron`, the data folder of the Laki you started it from, the window's
`~/Library/Application Support/Laki`, the installed app or a running one, if a tab's variable is left, or if a process of the run has a file of those open. `pack-smoke.sh`
asks the same of the app, daemon and pty host it started (`--running`). Each window under test has a `--user-data-dir`
of its own, so yours can stay open (from a terminal, `npm run release` still wants it quit), and such a copy doesn't
register for `laki://` links.

Still shared, as macOS keeps them by the app's id or for the whole Mac: its preferences domain (`dev.laki.app`), the
Dock, notifications, and the screen: test windows show over your work for a few minutes.

### The Intel app's smoke test

Only in a version with an Intel build (above). It runs under Rosetta, which translates JavaScript's machine code as V8 makes it: a start of the daemon, the first
opening of a page and the like take ten times as long as on arm64 (a hook 850 ms, not 60), and the daemon doesn't answer
for seconds at a time. A new build's very first start also waits about 50 s while Rosetta translates the binary. On an M3, in seconds:

| | arm64 | x64 | x64, the Mac busy |
|---|---|---|---|
| the window's screenshot (its splash, on x64) | 4 | 10 to 16 | 20 to 50 |
| then: the window, connected | 0 | 11 to 26 | 27 to 68 |
| the ask's notification | 1 | 27 to 39 | 22 to 44 |
| the whole test | 14 | 120 to 160 | 190 to 400 |

- **An ask made before the window is connected** wasn't notified up to 0.111.0: an event for the windows there were (since
  R174 the first window that connects gets it, `lateAsks.ts`). The test waited 10 s for the window and went on without a word, then 30 s for the notification. 0.110.0
  went out without its Intel app for that. Now it asks once the window has drawn the agent's terminal (its size changes).
- **What a hook tells may get lost** there: a hook ends itself after 1 s so as never to hold an agent up (`hook.ts`), and its
  start takes 0.85 s, 1.9 on a busy Mac. A connected window no longer misses an ask whose state comes late (40 ms on arm64,
  1 to 8 s on x64: it keeps the ask, `shared/askHold.ts`); a lost hook still is one. So on a
  translated build the agent's answer and the ask have up to five goes, a minute each; on a native one, a single one.
- *daemon already running*, *hasn't answered 3 pings in a row* and *the window isn't responding* are that slowness, not a
  second Laki: a daemon too busy to answer in 1.5 s is started again, and the new one finds the lock and ends. The
  daemon's own log is `daemon.out` in the test's folder (*the event loop was blocked for …*).
- A wait that ends says what didn't come, then the load, the processes and the logs, then the reason once more: a run's
  report has only its log's end. `resume` tries the stage again.
- A test killed halfway leaves its window and daemon: the next one in that folder ends them first, and only them
  (`scripts/smoke-home.ts`); one still running there is said, and left alone. By hand each run has a new folder, and the
  next one ends what any before it left, and removes their folders.
- By hand, on a build in `dist/mac`: `APP=$PWD/dist/mac/Laki.app bash scripts/pack-smoke.sh`, in a terminal.

## The dry run

```bash
npm run release:laki -- --dry-run [--intel] [--linux]
npm run release:laki -- publish --dry-run --confirm=Y
```

The same worker, clone and release.sh, on the checkout's own `HEAD` (committed, any branch), in
`$TMPDIR/laki-release-dry`, with an empty `HOME`. An agent may run it. Mind the `--` before `--dry-run`: npm keeps the
option for itself without it, and the script refuses then. What's real: `npm ci`, the checks, the build,
the window's walk, the packaging, `codesign --verify`, the smoke tests, the memory budget, the commit, the tag, the
checksums. What isn't, each said in the log with `[dry run]`:

| | instead |
|---|---|
| GitHub: the draft, the release, the tap | `scripts/release-gh.ts`, a `gh` that keeps them in `<run>/github` |
| `git push` | `<run>/origin.git`, a bare repo |
| the Developer ID, notarization, `spctl`, `stapler` | `--adhoc`: ad-hoc signed, nothing goes to Apple |
| the release key's signature of `SHA256SUMS.txt` | none: the Keychain isn't read |
| Laki AI's evals (they cost money) | skipped, as with no key |

release.sh refuses `LAKI_DRY_RUN=1` without that `gh` and that origin. `--from=build` leaves the checks out, loudly.

Tests: `test/release-run.test.ts` runs the real release.sh in a toy repo: whole, refused twice, stopped, killed in a
smoke test, an upload and a publish, and compares your `HOME` before and after.

## Going back

`npm run release` in a terminal works as it did. A run in the way: `stop`, then `rm -rf ~/.laki-release/runs/<id>`; the
lock of a process that's gone is nobody's. A draft you don't want, a bad release:
[manual-release.md](../manual-release.md#when-something-fails).
