# Working on Laki from Laki

Write, test, commit and open PRs for Laki in Laki itself: a workspace per task, as with any project. One thing is
special: the Laki you work in and the one you build want the same data folder, and only one daemon can have it. These
rules keep the build away from it.

## Every day

- **Keep one Laki on your data:** the installed `/Applications/Laki.app`. Builds go beside it, on data of their own (below).
- **A new worktree** has no `node_modules`: `npm ci`, or make that the project's setup script. If npm skipped
  Electron's download, `node node_modules/electron/install.js` gets it (`test:ui` and `pack` need it).
- **Checks are safe in a tab:** `npm run check`, `npm test`, `npm run test:one`, `npm run test:ui`, `npm run demo`. Each has a temp
  `HOME` and data folder, and drops what the tab gave it (`scripts/leave-tab.ts`: `LAKI_TAB`, `LAKI_HOME`, `PORT`…). On a
  branch cut before 0.110, put `env -u LAKI_TAB` before them.
- **One build or test run per worktree at a time.** They share `out/`: a second one swaps the build under the first, which
  then fails with `Cannot find module …/out/main/…`. Runs in two worktrees don't meet.
- **`main` is checked out in the repo's own folder**, so a worktree can't switch to it. Commit on the workspace's branch,
  then `git -C <repo> merge --ff-only <branch>`.

## Seeing a change

From the least to the most like the real thing; the first two are enough for most changes:

1. The UI in a browser, fake agents: `npm run demo -- /tmp/laki-x`, then `npm run dev:web`, and open the URL the demo
   printed. Stop it with `LAKI_HOME=/tmp/laki-x/data node out/main/cli.js stop`.
2. The real window walked page by page, with screenshots in `dist/ui-smoke`: `npm run build`, then `npm run test:ui`.
3. The packaged app beside yours, on an empty data folder: `npm run pack`, then

   ```bash
   T=/tmp/laki-try; mkdir -p $T; env -i HOME="$HOME" USER="$USER" LOGNAME="$USER" SHELL="$SHELL" TMPDIR="$TMPDIR" PATH=/usr/bin:/bin:/usr/sbin:/sbin LANG=en_US.UTF-8 /usr/bin/open -n --env LAKI_HOME=$T/data dist/mac-arm64/Laki.app --args --user-data-dir=$T/userdata
   ```

   `-n` and a `--user-data-dir` of its own let two Lakis run at once, `LAKI_HOME` keeps it off your data, and `env -i`
   keeps the agent's variables (`CLAUDECODE`, tokens) out of the daemon it starts and that daemon's agents. Its agents
   are real ones: they use your sign-ins. Quit it with *Quit Laki Completely* in its own menu.

Opened without a `--user-data-dir` of its own while your Laki runs, a build ends at once: Chromium's lock belongs to that
folder, not to `LAKI_HOME`, and the running copy comes forward. It says so in a sheet (*Another copy of Laki was opened*,
both paths and API numbers, as two builds of a day have one version), and the one that ended leaves a line in its
`app.log` (R171, `src/main/single.ts`, guards.ts `otherCopy`). The sheet is the running copy's: 0.110 and older only come
forward, and the new build's `app.log` line is all there is.

## A build on your real data

This replaces the daemon every agent runs under, the one that builds it included. So:

1. Turn on *Terminals outlive the daemon* (Settings › General › Power). Tabs opened **after** that go on through the
   switch, mid-turn too; the others stop, and agents resume their chats.
2. Both Lakis must be 0.110 or later. An older daemon ends every terminal when another copy of Laki stops it.
3. Copy the build out of the folder builds go to: `ditto dist/mac-arm64/Laki.app dist/live/Laki.app`. Don't rebuild or
   delete `dist/live` while its daemon runs, or while a tab started under it is open: that agent's hooks run from there.
4. Do it when no agent is mid-turn, and start it yourself, not from an agent's tab. Quit the Laki window, open
   `dist/live/Laki.app`, and press *Restart the daemon* if it asks.
5. The Dock, notifications and links open `/Applications/Laki.app`, which switches the daemon back.

## A release

The project's Deploy script (`npm run release:laki`, Run ▾ › *Deploy…*) releases `origin/main` from here, in a process
and a clone of its own that the switch above doesn't touch: [release-from-laki.md](release-from-laki.md). It's the
user's to start; an agent has `npm run release:laki -- --dry-run`. Plain `npm run release` still wants a terminal
outside Laki, with Laki quit.

## When it stopped anyway

- A build that opens and is gone at once (`open -n …/dist/mac-arm64/Laki.app` with no word): another copy runs on the same
  profile. `-n` starts a second process, but Chromium's one-copy lock is of the `--user-data-dir` folder, and both use
  `~/Library/Application Support/Laki` unless told otherwise, `LAKI_HOME` or not. `app.log` in the new build's data folder has
  *Laki (path, API n) ends: another copy already runs on this profile*; give the build a `--user-data-dir` of its own.
- The terminals went with a switch of builds: they were opened before *Terminals outlive the daemon* was on, or the daemon
  before the switch was 0.109 or older, which ends them whatever the setting (its SIGTERM is a plain shutdown). From
  0.110 on, `laki stop --keep` (in a terminal outside Laki) stops the daemon alone, and the next one, of either build, takes
  the kept terminals back (`test/ptyhost.test.ts`). A way out of 0.109 that keeps them hasn't been tried.
- `daemon.log` in the data folder says why: *the app stops the daemon (pid …): it refused this app's shutdown* is another
  copy of Laki; *shutting down* alone is *Quit Laki Completely*, `laki stop` or a signal; *shutting down, the terminals
  kept* is a restart that kept them.
- *laki in a Laki tab never starts one: open Laki*: no daemon runs for that data folder, and `LAKI_TAB` is set. In a script
  of the repo that starts a daemon of its own, import `./leave-tab.ts` first.
- `ps -axo pid,lstart,command | grep out/main/daemon.js` shows which copy of Laki each daemon runs from.
