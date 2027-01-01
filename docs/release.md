# Releasing Laki

A build here (`npm run pack`, `npm run dmg`) is ad-hoc signed (`mac.identity: "-"`; unsigned, a download reads as "damaged"), not notarized, one architecture per build; its Update is a link to the release's page, since only a signed app replaces itself (see the guide's limits).

`npm run release` runs these steps for every platform, signed and notarized with your Developer ID, and uploads a
draft to the public releases repo: [manual-release.md](manual-release.md).

1. Start from a clean `main`: `git status` shows nothing to commit.
2. Bump `version` in `package.json` (About shows it). Bump `API` in `src/shared/types.ts` if the renderer now relies
   on a new daemon method or behavior, and say what it added at the end of [docs/api-history.md](api-history.md).
3. Check:
   ```bash
   npm ci
   npm run typecheck
   npm run test:release
   ```
   `npm run test:release` (`scripts/test-rerun.ts`, what `scripts/release.sh` runs, on Linux too) is `npm test`, then each file that
   failed in it, or left no result (it didn't load, or was killed), run once more alone (`npm run test:one`, one after another): it passes when every rerun does, printing
   `flaky: <file>` for each, and fails listing the files that failed twice. A rerun's line in the test history (`<git common dir>/laki/test-history.jsonl`) says
   `rerun: true`, and `npm run test:report` lists the file as flaky (*passed alone after a release's run*). A flake is
   still one to look at, not to ship past for good.
   Then `npm run audit:deps` (`scripts/audit.ts`): `npm audit` of the production dependencies (what ships in the app and
   the daemon), a line per advisory (package, version, severity, id, the fix); a high or critical one fails unless
   `scripts/audit-allow.json` allows it (`{ id, package, reason, until }`: past its date it no longer does, and is named).
   The build tools' high and critical ones only warn. The registry not answering warns and passes, unless
   `LAKI_AUDIT_STRICT=1` (release.sh sets it); `LAKI_SKIP_AUDIT=1` skips it loudly. package.json's `overrides`
   (electron-builder's own copies, build tools only) stay until electron-builder takes them itself (27): minimatch
   7–11.0.0 to 11.0.25 or later (GHSA-g3hv-75wg-m249; the older 3.x and 5.x copies stay, their API went in 11), glob to
   15.0.14 or later (GHSA-c6wh-w8c3-cv3g and two later ones; no 14.x has their fix), tar to 8.2.3 (six advisories to
   8.2.1) and, with glob, `@electron/asar` to 4: 3.x calls glob with a callback, which 14 and later never call. js-yaml has
   no override: 4.3.3 (GHSA-2xrw-5p2q-h55j) is in its range. `test/release.test.ts` holds package-lock.json to these.
   semver 7.7.4 under app-builder-lib (GHSA-rfgr-cjwv-66j6, moderate; its fix is past the ~7.7.3 it asks for) is left
   until electron-builder takes a later one.
   html-to-image (a diagram's PNG, one call) stays at 1.11.13: 2.x is 20 times its size (287 KB more in the app) and had
   over 50 releases in its first week (21 to 27 Dec 2026). Look again once it has settled.
   Then Laki AI's evals (`npm run eval:ai -- --release --model <id>`, `scripts/ai-evals.ts`): the asks marked
   `"release"` in `scripts/ai-evals.json` (a dozen, each tool group the evals cover once) against a real model; at most 2
   may fail (`--max-fail`). release.sh runs it on its `EVAL_MODEL` when `OPENROUTER_API_KEY` is set (from your
   environment only: never written, never echoed), warns loudly and goes on without one; `LAKI_SKIP_EVAL=1` skips it,
   loudly. Results in `dist/ai-evals`. A local gate, no CI.
   Then `npm run prices` (`scripts/prices.ts`): LiteLLM's model price table, fetched, into `src/shared/prices.json`
   (the claude-*, gpt-5*, grok-* and gemini-* rows Laki prices transcripts by, dated); read its diff (a price that moved,
   a model gone) and commit it. A model LiteLLM lacks or gets wrong goes in `src/shared/types.ts` `PRICE_OWN`, which wins;
   `test/meter.test.ts` fails while a model the test fixtures name has no price. The app never fetches prices; `npm run
   dmg` prints a warning when the file is over 30 days old.
   It does the same for the README's stills when no commit has touched `docs/img` in 30 days (retake them with
   `LAKI_DEMO_RICH=1 npm run test:ui`).
   Then `npm run agent:tested` (`scripts/agent-tested.ts`), once you've tried the agents' flows by hand or with test:ui
   on the CLIs installed here (an Esc, a resume, an ask): `src/shared/agentTested.ts`' `TESTED` set to their versions,
   for Versions' and laki doctor's *newer than Laki was checked with*. A reworded message: capture it
   (`laki dev capture`, docs/dev/agents/screen-fixtures.md) and fix `src/shared/screens.ts`. `npm run dmg` warns while
   an installed CLI is newer than `TESTED`.
4. Build:
   ```bash
   npm run pack       # this Mac's architecture: dist/mac-arm64/Laki.app (Intel: dist/mac)
   npm run pack:x64   # the Intel app from an Apple silicon Mac: dist/mac/Laki.app
   ```
   A disk image to hand out: `npm run dmg` (`scripts/dmg.sh`) runs `npm run check` and the dependency audit (step 3)
   at once (both to the end, both exit codes said), bumps the minor version (`npm version minor`, no tag; put back on
   any failure), builds once, holds the window's first load to its budget (`npm run size`: package.json's `lakiSize`,
   3% allowed; `-- --write` sets it on purpose), builds the unpacked app (`electron-builder --dir`), then at once walks
   the real window on that build (`npm run test:ui`: it shows on your screen for about half a minute; its log's tail and
   screenshots in `dist/ui-smoke` when it fails; `LAKI_SKIP_UI=1` skips it, loudly) and runs `scripts/pack-smoke.sh`
   on the app (step 5; under `script -q`, its log's tail shown when it fails), each in a temp HOME and LAKI_HOME of its
   own; both joined, either failing stops it with the version as it was, and only then writes `dist/release/Laki-<version>-arm64.dmg`
   from that same app (`--prepackaged`): what was tested is what ships (its own folder: a running
   `dist/mac-arm64/Laki.app` and its daemon stay as they are). A failed step stops it with no dmg, the version and the
   release notes as they were, and no smoke daemon left. `LAKI_SKIP_SMOKE=1` skips the smoke and says so loudly (a
   release then shipped a daemon that didn't start once). Each run is a new minor version, and
   `docs/release-notes.md`'s `## Next` becomes it (Settings › Release notes): add a line there for each user-visible
   change before.
5. Run `scripts/pack-smoke.sh` once before a release: it runs the packaged app's daemon, CLI and hooks on Electron's
   node (Laki Node) with fake agents, in a temp home, checks the app's own binary runs no JavaScript as node, and takes a window screenshot. Quit Laki.app first (the daemon can stay): macOS keeps
   the app's data folder under the real home, so a running one holds the single-instance lock and the smoke's window quits. For the Intel build:
   `APP=$PWD/dist/mac/Laki.app scripts/pack-smoke.sh` (under Rosetta).
   Then `npm run mem` on the same build: the daemon's, the window's and the pty host's memory against package.json's
   `lakiMem`, 10% allowed (`npm run release` runs it; it uses a `--user-data-dir` of its own, so an open Laki can stay;
   `npm run mem -- --write` raises the budget on purpose). `npm run mem -- --big` (E45, `scripts/memBig.ts`): the same in a
   world as full as a working day (25 workspaces, 5,000 lines in each shell, a chat of 600 messages, a 20,000-line diff), against `lakiMem.big`; the release runs it
   once that is set (`-- --big --write`, the middle of three runs). Each run adds a line to `dist/mem-runs.jsonl` (a release's: beside its runs) and says what moved since the version before. Go back (Settings › General › Updates) is checked by hand once on a
   signed build: update it, then *Go back to <version>*.
   `npm run release -- --sheet` (or `LAKI_WITH_SHEET=1`) also compares the contact sheet with the last one a published
   release kept (`npm run test:sheet` with `LAKI_SHEET_BASE=~/.laki-release/sheet/base`: the default look and Frosted, dark
   and light) after `test:ui`: it says what changed and goes on, never asks. A release with no `--sheet` makes none.
   It holds the first load and the main window to `lakiSize` right after its build (`npm run size`, as dmg does), and starts both Linux
   builds in Docker in the background as the macOS signing and notarization begin (after `test:ui`, and a sheet asked for, whose
   timing Docker's load would throw off), waiting for them before `npm run mem`; a failure on the way stops them and
   their containers (`linuxStop`, from its EXIT trap). With no Mac build (`--skip=mac-arm64,mac-x64`), Linux runs alone. Intel and Linux are made every tenth minor version, or with `--intel`, `--linux` ([release-from-laki.md](dev/release-from-laki.md#which-platforms)).
   Linux copies update themselves only from a release whose `SHA256SUMS.txt.sig` verifies with `src/shared/update.ts`
   `SUMS_KEY`: `scripts/release.sh` signs it with the Keychain's release key (`scripts/sums-key.ts`, made once:
   [manual-release.md](manual-release.md) › Once) and stops if that key isn't `SUMS_KEY`; with none it uploads no
   signature, loudly.
6. Open the app once by hand: a project, a workspace with an agent, a turn's notification, Settings.
7. Commit (`Release x.y.z`), tag `vx.y.z`.

Users' daemons outlive app updates: an older one gets a yellow bar at the top, *Restart Laki's daemon*. Their
`state.json` carries over; `state.json.bak` is the last one that loaded.

After the version bump, `node --experimental-strip-types scripts/state-fixture.ts` writes this release's `state.json` to
`test/fixtures/state/<version>.json` (the demo world's; the five newest stay): commit it. `test/state-compat.test.ts` opens each one and
fails on a field that's gone, by its path (E46). By hand: the release doesn't run it, nor tries an older daemon on a newer state.
