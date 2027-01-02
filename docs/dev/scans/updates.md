### Updates

`src/main/update.ts` (main) and `src/shared/update.ts` (pure, tested in `test/update.test.ts`; R7: `verdict` decides none, passed, held or offer; *Skip this version* keeps `pass` in update.json, the state's `passed`, *Offer it again* clears it; it's main's file, no setting an agent could change): `updater` checks
`api.github.com/repos/<RELEASES>/releases/latest` (`RELEASES`: package.json's `build.publish`, the test holds them
equal; pre-releases and drafts never answer) through `net.fetch`, `newer` than `app.getVersion()`: `available`
with `releaseOf`'s notes, page and `feed` (the release has `update-mac-<arch>.json`); a 404 (none published) is up to
date. Only Settings' auto checks (`updateCheck`, on unless false: App's `updateAuto` once settings come, `auto`: 10 s
after the first, then `UPDATE_EVERY`, 4 hours) announce a version, once (`found`, userData's `update.json` `told`: App's
toast, *See what's new*); App's `upd` (the state as it opens, then each change) keeps `.sb-update` in the status bar
while `latest` is there (*Update to x.y*, *Downloading…*, *Restart to update*: Settings › Updates). Nothing downloads until `download` (Settings' *Update to x.y*), only with `install`
(packaged, macOS, `codesign -dv` says Developer ID; on Linux an AppImage it may replace) and the feed: Electron's `autoUpdater` (Squirrel.Mac, `serverType:
'json'`, that version's feed, `feedOf`: its zip), `ready` on `update-downloaded`, then `install` is `quitAndInstall`
(main sets `quitting` on autoUpdater's `before-quit-for-update`: the window's close would only hide it). A check has
30 s (`AbortSignal.timeout`) and sets `checking` before any await, so a second one meanwhile returns its state; `auto`
the same again (a window's reload) keeps the timer. Else *Download* is the release's page. The
daemon outlives it: the stale bar, as before. IPC `update` (state, check, download, install; `from(e)`), `update-auto`,
the `update` event; preload's `update`, `updateAuto` (on, delay, Settings' Outbound proxy), `onUpdate` (returns its unsubscribe).
With an outbound proxy the check and every download go through `session.fromPartition('laki-update')`'s `setProxy`
(fixed servers, no direct fallback, `<local>` bypassed; the windows' session untouched; `proxyOf`: its rules never
hold the name or password). A proxy address with a name and password: those requests go through `net.request` (`authed`:
net.fetch raises no login), its `login` answered for that proxy's host and port only, once a request, from memory only,
never logged. Errors through it are said as the proxy's (`proxyWhy`: didn't answer, wants a name and password; its
address only). Squirrel.Mac ignores the session's proxy, so with one set `download` never gives it GitHub's address:
`updateFeed.ts` `localFeed` fetches the feed through the proxy first (down: the download fails there, nothing
listens), then serves it with its zip's URL rewritten to a one-shot server on 127.0.0.1 under a random 32-hex path,
the zip fetched through the proxy as Squirrel asks (once; closed after it, on Squirrel's downloaded or error, or after
15 minutes). Squirrel still checks the downloaded app's signature. None set: the system's, Squirrel's own way. The app menu's *Check for
Updates…* is `laki://settings/general?spot=Updates` (links.ts' settings `spot`) and a check. `scripts/release.sh`
`upload` writes each Mac zip's `update-mac-<arch>.json` (`feedOf` through `node -e`) before the checksums, only for a
Developer ID one (its `Laki.app/Contents/MacOS/Laki` through `codesign -dv`: Squirrel.Mac turns an ad-hoc one down). The
app's Info.plist has `ElectronSquirrelPreventDowngrades` (`build.mac.extendInfo`): Squirrel.Mac refuses a downloaded app
older than the one running, whatever the release's tag says (an older signed build tagged as new). Settings ›
General's `UpdatesField`. ponytail: no channels, no daemon restart.
On Linux (`src/main/appimage.ts`, no electron in it: `test/appimage.test.ts` runs it on node with a local server):
`install` is `appImageOf` (packaged, `$APPIMAGE` an absolute file it can write, in a folder it can write); the feed is
`releaseOf`'s Linux one (`appImageName` for this arch, x64 as x86_64, and `SHA256SUMS.txt` both in the release).
`download` is `appImageGet`: the sums first, used only once `sumsGet` verifies `SHA256SUMS.txt.sig` (Ed25519, base64)
over the file's exact bytes with `SUMS_KEY` (shared/update.ts; none built in, a missing `.sig` or a bad one: refused,
said in the error line; `scripts/sums-key.ts` signs at release), then `sumOf`; the AppImage streamed to `.<name>.download` beside it (0600,
`wx`, hashed as it comes, net.fetch with a 30-minute timeout), refused and removed on a mismatch, then given the running
one's mode; `ready` keeps its path in memory (`appImageTidy` removes one a quit left, as the updater starts). `install`
is `appImageSwap` (the running file to `<name>.previous`, the download to its name, put back if that fails;
`previous-appimage.json` in userData: `{ version, stateV }`), then `app.relaunch({ execPath: <the AppImage> })` and
`app.quit()`. `lookBack` offers `back` at once (`keptOf`: the record and its file; `backWhy`: an older version only),
and `update-back` is `appImageBack` (the two swapped through `<name>.swap`, the record now this version's), update.json's
`pass`, relaunch. `sandboxOff`: started with `--no-sandbox` (the AppImage's AppRun adds it when `unshare -Ur true`
fails: Ubuntu 23.10+'s AppArmor user namespace rule), Settings' line links `SANDBOX_DOCS` (install.md's profile).
ponytail: the trust limit is TLS plus a checksum from the same release, no signature (docs/trust.md).
`scripts/linux-matrix.sh` runs the built AppImages on Ubuntu 24.04 and 22.04, Debian 12 and Fedora 40 in Docker.

Go back (#G1, `src/main/back.ts`; pure parts in `src/shared/update.ts`: `keepWhy`, `backRefused`, `backOf`, in
`test/update.test.ts`): on `update-downloaded`, `keepNow` copies the running bundle (a clone, else `ditto`) to
`userData/previous.noindex/next/Laki.app`, then in place of `previous.noindex/Laki.app` (one kept; `.noindex`: Spotlight leaves it out, so no second Laki shows there to open by mistake), and writes `previous.json`
(`{ version, stateV }`: `STATE_V`, moved to shared/update.ts, core re-exports it); none under `BACK_FREE` (1 GB) free or
off the packaged Mac app. `install` waits for it 20 s at most (`keepWait`: a copy still going is killed, none kept, a line in app.log). The copy is an APFS clone first (`cp -c -R`: copy-on-write, instant), else `ditto` (another volume; shared/update.ts `copyApp`), and goBack's copy beside the bundle the same. The
first `update` state ask looks at it 10 s later (`lookBack`): `refused` (the Info.plist's
`CFBundleShortVersionString` equals the record's version, older than this one, `codesign --verify --deep --strict`,
`codesign -dv`'s Team ID for a Developer ID authority, the same as this bundle's) or the state's `back`
(`{ version, newerData }`: the record's `stateV` below this one's). IPC `update-back` (guards.ts `backAsk`: `fromApp`
and the main window's own webContents; `test/main-guards.test.ts`) runs `goBack`: checks, moves the copy beside the bundle
(`Laki.app.back`; `ditto` across disks), checks it again there, stops the daemon (shared/update.ts `backSteps`: `shutdown { keep: true }`, the
pty host's terminals go on, else conn.ts `stopDaemon`; one that won't stop: the copy put back, nothing swapped), renames
this bundle to `Laki.app.gone` and the copy into its place (any failure puts both back), sets update.json's `pass` to
this version, notes `.gone` in userData's `back-gone.json`, `app.relaunch()`, `app.exit(0)`. The relaunched app starts
its own daemon, then `backTidy` (its `conn`) removes `.gone` once no process runs from it (`goneFree` over `ps -axo
command`: a pty host kept through the restart leaves it for the next launch), never a timer's `rm -rf` under a live
daemon. A daemon that outlived that (the earlier app's `newerDaemon`, AppParts.tsx: its `built` later than this build's,
on `app:` only) shows the stale bar with its own words, whose Restart starts the earlier daemon (an older `STATE_V` then
keeps state.json aside, R7's `newerData`). The swap is checked by
hand on a packaged, signed app (scripts/pack-smoke.sh's build), not in tests.

What's new (U13): settings' `seenVersion` is the version whose card was closed (core's `load`: a new install's own
`VERSION`, one from before U13 `''`). While it isn't this app's version (package.json's), App loads the release notes
(`?raw`, only then) and `update.ts` `newsSince(md, seenVersion, version)` picks the lines (`## <version> ·`'s bullets,
a line's trailing `[Try it](laki://…)` apart as its link): one version (seen the one before, unknown, or not in the
file): `notesOf`'s first three; versions skipped (every section newer than seen, up to this one, newest first): each
line with a Try link, then each version's first line not picked yet, up to 5, with the count left out and the range's
versions. panels.tsx `WhatsNew` shows them top right, titled with the range when it's more than one (*New in 0.75 to
0.77*): *Try* routes the link (App's `setLink`), the last row (*All changes*, or *n more in Release notes* when lines
were left out) opens Settings › Release notes (for everyone now, its ⌘K item too), × or that row sets `seenVersion`. A version with no section (a build between releases) shows nothing. ui-smoke's
`whats-new` steps (smoke.ts): shown for an old `seenVersion`, the range in the title with 0.75.0 seen, closed, gone after a
reload.

**After an update** (S9, conn.ts `freshDaemon`, main's `daemon()` once per app start): a daemon whose `ping { caps }` says an API under 167 (`daemonStale`: no app://laki), or a plain `pong`, is asked for `shutdown { keep: true }`; one that refuses (the app before the update started it: this app's token isn't the one it gave) is stopped by SIGTERM (`stopDaemon`, only a pid whose command line runs `out/main/daemon.js`: `isDaemonCmd`), then a current one starts. `test/upgrade.test.ts`: a fake old daemon that refuses, and one another copy started that stops by its shutdown.

**The data before an update** (R188, `daemon/beforeUpdate.ts`): the daemon's first start as another version (`<data>/last-version`),
its lock taken and nothing read yet, clones `BACKUP_KEEP`'s names into `<data>/before-<old version>` (`earlier`: a Laki before that
file; `COPYFILE_FICLONE`: APFS, btrfs, XFS; no links, dataBackup.ts' `SKIP` left out, 0700, a `.part` until whole, removed at the
next start). 5 s at most, else `beforeLate` runs laki backup into it once Laki is up; under 1 GB free: none, one log line. The
newest two stay. `dataRestore { file: 'before-…' }` stages one through the usual `pending` and `moveIn`; Go back's dialog
(`beforeCopies`, a dry run's rows) asks with `hold: true`: it moves in as `stopForBack` stops the daemon, or `restoreDrop` if the
swap was refused. No agent reads one (`DATA_SECRETS`: with `.backup-*`, `.restore-*`, `backup-before-restore-*`).

R257: a held restore goes in only on `shutdown { back: true }` (main's `stopForBack`, Linux too, before its swap: both by `backSteps`) or a SIGTERM with `<data>/stop-back` (`stopBackMark`, a minute old at most, read by `backAsked`: that call wasn't answered); a second stop meanwhile starts nothing, and only ends the kept terminals if it's one that keeps none (main.ts `shutting`, R384); any other stop, 10
minutes or `restoreDrop` drops it. `apply` then notes its moves in `went-back.json` with the state's hash (`backMark`): the same
version starting on that same state means the swap failed, and `backUndo` puts today's data back before anything reads it. An older
Laki ignores the note; its first save makes it stale. `beforeLate`'s copy says `late`, `by` and `stateV`.

R256: `dataRestore` hears its caller go (`gone`, main.ts) and, once the archive is read, puts nothing in if it did or if an agent began
meanwhile (without `--force`). The CLI waits an hour for it, as for `laki backup`, with the size and the seconds on a terminal.

R364: no copy made before an update (under 1 GB free, a copy that failed, a slow one whose .tgz failed later): `beforeMissed`,
kept in `<data>/copy-missed.json` for that version, cleared as a copy lands; `missedSaid` (dataBackup.ts) tells it once with
*Back up now*, GoBack's text and the doctor while it holds.
