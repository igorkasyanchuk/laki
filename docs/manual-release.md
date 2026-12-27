# Releasing every platform from your Mac

One command builds Laki for macOS on Apple silicon and, every tenth minor version (or `--intel`, `--linux`), for Intel
Macs and Linux (arm64 and x64) too, tests and smoke-tests each build, and uploads them as a draft release on the public releases repo,
[igorkasyanchuk/laki-releases](https://github.com/igorkasyanchuk/laki-releases) (`build.publish` in `package.json`).
Nothing goes live until you publish the draft. It costs nothing but the Apple Developer Program. People download it
from [the latest release](https://github.com/igorkasyanchuk/laki-releases/releases/latest), or with Homebrew:
`brew install --cask igorkasyanchuk/laki/laki` (the tap, [igorkasyanchuk/homebrew-laki](https://github.com/igorkasyanchuk/homebrew-laki),
follows each publish).

Each time, after Once below (`## Next` written in the notes, Laki.app quit, from the main checkout on a
clean, up-to-date `main`):

```bash
npm run release                          # the next minor version: 0.24.0 → 0.25.0, as a draft
scripts/release.sh publish 0.25.0        # after reading the draft: it goes live, and the Homebrew tap with it
git push                                 # the release commit
```

Or from Laki itself, with Laki open: Run ▾ › *Deploy…* (`npm run release:laki`), the same script in a process and a clone
of its own, with a dry run that uploads nothing: [dev/release-from-laki.md](dev/release-from-laki.md).

[docs/release.md](release.md) is the checklist behind it; `npm run dmg` still makes a quick local dmg, ad-hoc, uploaded
nowhere.

## What a release holds

| file | for |
|---|---|
| `Laki-<v>-arm64.dmg`, `Laki-<v>-x64.dmg` | downloads for Apple silicon and Intel Macs |
| `Laki-<v>-arm64.zip`, `Laki-<v>-x64.zip` | what the app's *Update* downloads (Squirrel.Mac takes the zip) |
| `update-mac-arm64.json`, `update-mac-x64.json` | the app's update feed per Mac (`src/shared/update.ts` `feedOf`): this version's zip |
| `latest-mac.yml` | electron-updater's feed, unused by the app |
| `Laki-<v>-arm64.AppImage`, `Laki-<v>-x86_64.AppImage` | Linux downloads |
| `latest-linux.yml`, `latest-linux-arm64.yml` | electron-updater's Linux feeds, unused by the app |
| `*.blockmap` | electron-updater's differential updates, unused by the app (Squirrel.Mac takes the whole zip) |
| `SHA256SUMS.txt` | checksums of everything above |

The app (`src/main/update.ts`) asks GitHub for the repo's latest release at launch and daily, compares its tag with
its own version, and, when you click *Update*, downloads through Electron's autoUpdater from that release's
`update-mac-<arch>.json`. Only a Developer ID signed app replaces itself; an ad-hoc one links to the release's page.
`upload` writes a feed only for a Developer ID signed zip (Squirrel.Mac turns an ad-hoc build down), so an `--adhoc`
release, like one published before these feeds existed, is offered as *Download* only.

## Once

1. **A Developer ID.** Join the [Apple Developer Program](https://developer.apple.com/programs/enroll/) ($99 a year;
   as yourself, approved in a day or two; as a company, a [D-U-N-S number](https://developer.apple.com/enroll/duns-lookup/)
   first, a week or more. Pick once: an update must be signed by the same team), then in Xcode › Settings › Accounts ›
   *Manage Certificates…* › + › *Developer ID Application*, or on the
   [certificates page](https://developer.apple.com/account/resources/certificates/list) (G2 Sub-CA) with a request from
   Keychain Access › Certificate Assistant. Only the account holder can make one. Not *Developer ID Installer* (a
   `.pkg`'s) nor *Apple Distribution* (the Mac App Store's). It goes into your login Keychain; check with
   `security find-identity -v -p codesigning`: `Developer ID Application: <name> (<team id>)`. Put the part after
   the colon in `.env` (gitignored; copy `.env.example`) as `LAKI_SIGN_ID`, so the script signs with that one. Listed only without `-v`, as not trusted: Apple's *Developer ID - G2* intermediate is
   missing ([apple.com/certificateauthority](https://www.apple.com/certificateauthority/)).

   Back it up: Keychain Access › My Certificates, its right click › *Export*, a `.p12` with a password, into a password
   manager (not a synced folder). It holds the private key; without it, another Mac can't sign as you. Check one:
   `openssl pkcs12 -in laki.p12 -info -noout -legacy` shows a `Certificate bag` and a `Shrouded Keybag` (OpenSSL 3 needs
   `-legacy` for the Keychain's RC2; a wrong password says `Mac verify error`).
2. **Notarization credentials**, kept in the Keychain as the profile `laki-notary`. With your Apple ID, at once: an
   app-specific password from [account.apple.com](https://account.apple.com) › Sign-In and Security ›
   App-Specific Passwords, then
   ```bash
   xcrun notarytool store-credentials laki-notary --apple-id <your Apple ID> --team-id <your team id>
   ```
   (it asks for the password: none in the shell's history). Or with an App Store Connect API key, once the account
   holder's *Request Access* under [Users and Access › Integrations](https://appstoreconnect.apple.com/access/integrations/api)
   is granted: Team Keys › +, Developer access, the `.p8` (it downloads once):
   ```bash
   xcrun notarytool store-credentials laki-notary --key ~/keys/AuthKey_ABC123.p8 --key-id ABC123 --issuer <issuer-id>
   ```
   Check with `xcrun notarytool history --keychain-profile laki-notary` (*No submission history* is fine).
   Another profile name: `APPLE_KEYCHAIN_PROFILE=<name>` in `.env`, or before `npm run release`.
3. **The releases repo**, public (an updater reads its releases with no token): [igorkasyanchuk/laki-releases](https://github.com/igorkasyanchuk/laki-releases),
   made. It stays apart from the source repo: the cask, the update feed and every installed Laki point there (moving
   them is a migration), and it keeps the app's downloads off the code's releases page. Its
   README is what visitors read: the download link (`/releases/latest`) and what Laki needs. Another one:
   `gh repo create <owner>/<repo> --public --add-readme`, and `build.publish` in `package.json`.
4. **The Homebrew tap**, public, the releases repo's owner's `homebrew-laki` (`TAP` in the script; Homebrew reads
   `<owner>/laki` as `github.com/<owner>/homebrew-laki`): [igorkasyanchuk/homebrew-laki](https://github.com/igorkasyanchuk/homebrew-laki),
   made, a README only until the first publish writes `Casks/laki.rb`.
5. **The release key** for Linux updates, in the Keychain:
   ```bash
   node --experimental-strip-types scripts/sums-key.ts
   ```
   makes an Ed25519 pair once (another run prints the public half again), keeps the private half as the Keychain's
   *Laki release key* and prints the public half: commit it as `src/shared/update.ts`' `SUMS_KEY`. Each upload signs
   `SHA256SUMS.txt` with it (`SHA256SUMS.txt.sig`, `sums-key.ts sign`); with no key the script says so loudly and
   uploads no signature, and Linux copies won't update themselves from that release; a key that isn't `SUMS_KEY`
   stops the upload. Back it up as you do the Developer ID (Keychain Access › the item › *Show password*, into a
   password manager): a new key means every copy out there refuses updates until it's downloaded again.
6. **Tools**: an Apple silicon Mac (it builds Intel too, and runs it under Rosetta); `gh auth login`; for a version with them (*Options*, `--intel` and `--linux`): Docker Desktop running (the Linux builds), Rosetta (the Intel smoke test)
   (`softwareupdate --install-rosetta --agree-to-license`).

No Developer ID yet? `npm run release -- --adhoc` signs as `npm run dmg` does: the release works, but a download
opens only through System Settings › Privacy & Security › *Open Anyway*, and it can never update itself.

## The first signed one

Rehearse it: `npm run release -- --no-upload` signs, notarizes and smoke-tests the
Apple silicon app into `dist/release/<v>`, then puts the version back (no repo needed). A new team's first notarization
can take hours. Send the dmg to another Mac (AirDrop or a download, so it's quarantined) and open it: a plain
double-click, no warning. The hardened runtime is new to these, so try each: the daemon and CLI, a terminal, an agent's
hooks and notifications, the mic (dictation, Voice), screenshots (Screen Recording), `laki://` links, *Install the laki
command*.

The Developer ID gives the app a new identity: macOS asks once more for the mic and Screen Recording. Say so in that
version's notes.

## Each release

1. Write what changed under `## Next` in [docs/release-notes.md](release-notes.md). The script refuses to run without
   it: it becomes the version's heading, the GitHub release's text and Settings › Release notes.
2. Quit Laki.app (⌘Q). Its daemon and your agents keep running; the smoke test opens the packaged app, and a running
   Laki holds the single-instance lock. The script keeps the Mac awake (`caffeinate -dimsu`) but can't stop a lock of
   yours: a locked screen hides the notary credentials, so leave it unlocked until the notarization is done.
3. A version with Linux builds (every tenth minor, or `--linux`): start Docker Desktop. Run it from the main checkout on a
   clean, up-to-date `main`:
   ```bash
   npm run release                         # minor
   npm run release -- patch                # or major, or a version: 1.0.0
   npm run release -- 0.19.0-beta.1        # a pre-release: marked so on GitHub, never "latest"
   ```
4. Read the draft it links to. Download a dmg in a browser and open it: a notarized build opens with a plain
   double-click.
5. Publish it, then push `main` (the release commit is on it):
   ```bash
   scripts/release.sh publish 0.18.0       # pushes the tag v0.18.0, the draft goes live, the tap's cask follows
   git push
   ```
   `brew update && brew upgrade --cask laki` (or `brew install --cask igorkasyanchuk/laki/laki`) then gets it.
   The release's builds link their docs (Help's guide, About's, Settings') at this tag (`LAKI_RELEASE=1`: types.ts
   `docUrl`), so until it's pushed those links are dead; `npm run dmg`'s build links main.
6. Clean up: `publish` already deleted the older published releases' builds (`dist/release/<v>`, about 1.3 GB each,
   all on GitHub) from every worktree of this repo, and kept this one's. Ran it from a worktree of its own? Remove the
   one the release before had: `git worktree remove <its folder>` (it's on `main` and clean; check with `git status`).

A full run takes 30 to 60 minutes; Linux x64, emulated on Apple silicon, is the slow part. Leave `package.json`,
`package-lock.json` and the release notes alone meanwhile: a run that fails puts all three back as they were.

## What it does

1. **Preflight**: the Mac plugged in; a clean tree on `main`, not behind `origin`; `## Next` in the notes; `gh` signed in and the
   releases repo public; Docker running; Laki.app quit; Rosetta; the Developer ID in the Keychain and the notary
   profile answering. It stops here, before anything changes, if one is missing.
2. **Checks**: `npm ci`, `npm run typecheck`, `npm run test:release`, and beside it (each into a log, read out and judged once the
   tests are done; stopped if they fail) the dependency audit and Laki AI's evals (niced) when
   `OPENROUTER_API_KEY` is in your environment: `npm run eval:ai -- --release` on `EVAL_MODEL` (one variable in the
   script, an inexpensive model), the dozen asks marked `"release"` in `scripts/ai-evals.json`; more than 2 failing stops
   the release, as a failed audit does, and one that ended with no result (killed); results in `dist/ai-evals`. The key is read from the environment only, never echoed or written. No key:
   a loud warning, and the release goes on; `LAKI_SKIP_EVAL=1` skips it, loudly.
3. **Version**: `npm version <bump>` and `scripts/notes.ts` (`## Next` becomes `## <v> · <date>`). If anything fails
   from here until the commit, `package.json`, `package-lock.json` and the notes are put back.
4. **macOS**: node-pty's Intel binary beside this Mac's (as `pack:x64`), `electron-vite build`, `npm run test:ui` (the
   real window walked page by page and through the risky flows: it shows on your screen for about half a minute; a
   failure stops the release before anything is signed, its screenshots in `dist/ui-smoke`; `LAKI_SKIP_UI=1` skips it,
   loudly), then the contact sheet (`npm run test:sheet` with `LAKI_SHEET_BASE`: the default look and Frosted, dark and
   light, compared with the last published release's pictures in `~/.laki-release/sheet/base`, made empty on the first
   run and said so; this run's kept in `~/.laki-release/sheet/<v>`). With changed pages it prints them (20 at most) and
   the sheet's `index.html`, and asks *Looked at the sheet? [y/N]*: no stops the release (`LAKI_SHEET_YES=1` doesn't
   ask; `LAKI_SKIP_SHEET=1` skips the step, loudly). Then one `electron-builder --mac dmg zip --arm64 --x64` into `dist/release/<v>`. With the Developer ID: hardened runtime,
   [build/entitlements.mac.plist](../build/entitlements.mac.plist), notarized, the ticket stapled to each app.
5. **Verify**: `codesign --verify --deep --strict`; signed, also `spctl -a` (Gatekeeper's "Notarized Developer ID")
   and `stapler validate`.
6. **Smoke tests**: [scripts/pack-smoke.sh](../scripts/pack-smoke.sh) against each app, the Intel one under Rosetta.
7. **Linux**: [scripts/linux.sh](../scripts/linux.sh) for arm64 and x64: an AppImage (AppImage's static runtime,
   `build.toolsets.appimage`: it starts with no libfuse2 or `libz.so`), its smoke test under Xvfb, and the test suite on
   this Mac's own architecture (`npm run test:release`, as on the Mac: a file that failed runs once more alone, one that
   fails twice stops the release, each is said). Both at once, each in its own folder (`dist/linux-<arch>`, `LINUX_OUT`) with its log
   (`dist/linux-<arch>.log`, the tails shown).
8. **Commit and tag**: `Release <v>` (only `package.json`, `package-lock.json`, the notes, and with an Intel build the links to it in README, install.md and guide.md) and the tag `v<v>`, here only.
9. **Upload**: `SHA256SUMS.txt`, then a draft `v<v>` on the releases repo with the files above and this version's notes.
10. **Publish** (`scripts/release.sh publish`, yours to run): the tag, the release live, then the tap: `Casks/laki.rb`
    written through GitHub's API from the release's `SHA256SUMS.txt`, both Macs; with no
    Intel build in it, Intel stays at the newest release that has one (`on_arm`, `on_intel`). A pre-release leaves the tap be. The release's contact sheet
    (`~/.laki-release/sheet/<v>`) becomes the next one's baseline. `zap` leaves `~/.laki`: worktrees with
    work not committed live there. Last, `tidy`: every other published release's `dist/release/<v>` goes from each
    worktree of this repo (`git worktree list`); this one's and a draft's stay. If `gh` can't list the releases,
    nothing goes, and it says so.

## Options

| | |
|---|---|
| `--no-upload` | build and check everything into `dist/release/<v>`, then put the version back: no commit, tag or upload. A rehearsal |
| `--intel`, `--linux` | an Intel Mac's or Linux's builds too, in a version that has none by itself: every tenth minor (0.120.0, 0.130.0) has all four platforms, the others Apple silicon alone ([release-from-laki.md](dev/release-from-laki.md#which-platforms)) |
| `--skip=mac-x64,linux-x64` | leave these platforms out, whatever the version (`--skip=`: none) (`mac-arm64`, `mac-x64`, `linux-arm64`, `linux-x64`) |
| `--adhoc` | no Developer ID: ad-hoc signed, not notarized |
| `--any-branch` | release from a branch other than `main` |
| `--fresh-install` | `npm ci` even when package-lock.json and node are as at the last release (it skips it then) |
| `--retest` | the tests even when they passed on this very clean tree and node (`node_modules/.laki-tests-ok`, `scripts/test-stamp.ts`: a rerun skips them then, said loudly; a tree with anything uncommitted always runs them) |
| `--from=build\|sign\|smoke\|upload` | a rerun after a later stage failed starts there, each stage before it skipped loudly (the checks too): `build` (the build, its size, the window's smoke test, the sheet), `sign` (electron-builder: signing, notarizing), `smoke` (pack-smoke, the memory budget), `upload` (commit, tag, upload); each needs what the one before left in `dist/release/<v>` |
| `scripts/release.sh upload <v>` | upload `dist/release/<v>` to its draft again (`--clobber`), e.g. after a failed upload |
| `scripts/release.sh publish <v>` | push the tag `v<v>`; the draft goes live and, unless it's a pre-release, *latest* and the tap's cask; its contact sheet becomes the baseline. Again after it stopped halfway: only what's left |
| `LAKI_SKIP_EVAL=1` | no Laki AI evals against a model (said loudly); without `OPENROUTER_API_KEY` they're skipped with a warning too |
| `LAKI_SKIP_SHEET=1` | no contact sheet against the last release's (said loudly); `LAKI_SHEET_YES=1`: the sheet runs, but changed pages don't ask |
| `scripts/release.sh tap <v>` | the tap's cask to a published `v<v>` again, e.g. after a failed bump |
| `scripts/release.sh tidy <v>` | publish's cleanup again: the other published releases' builds out of every worktree's `dist/release`, `v<v>`'s kept |
| `scripts/release.sh cask <v> <SHA256SUMS.txt>` | print the cask it would write (`test/release.test.ts`) |

## When something fails

- **Before the commit** (checks, a build, a smoke test): the version and notes are back as they were. Fix it, run again:
  on the same clean tree the tests are skipped (`--retest` runs them); `--from=<stage>` starts at the stage that failed.
- **The upload**: the commit, the tag and the builds are kept. `scripts/release.sh upload <v>`.
- **The tap**: the release is live anyway. `scripts/release.sh tap <v>`.
- **Notarization rejected**: `xcrun notarytool history --keychain-profile laki-notary`, then
  `xcrun notarytool log <id> --keychain-profile laki-notary` says which file and why.
- **A draft you don't want**: `gh release delete v<v> -R igorkasyanchuk/laki-releases --yes`, then `git tag -d v<v>`
  and, if the release commit is the last one and not pushed, `git reset --hard HEAD~1`.
- **A bad published release**: don't delete or replace it; release a patch (`npm run release -- patch`). An older
  build must never follow a newer one: a newer daemon may already have written `state.json`.

## Pulling a bad release

The app asks GitHub for the releases repo's *latest* release, so that is the one switch:

1. On the releases repo, edit the bad release and tick **Set as a pre-release** (or delete it). *Latest* is then the
   one before it, and no copy is offered the bad one from the next check on (at launch, then every 4 hours).
2. Copies that already updated stay on it: the app never goes down a version by itself. Tell those users to take the
   earlier dmg from the releases page (Settings › General › Updates has the *Earlier versions* link) and install it over
   their copy; their data in `~/.laki` stays. If the bad version changed state.json's shape, say so in the release's notes.
3. Ship the fix as the next version. Users who clicked *Skip this version* on the bad one are offered it as usual.
4. The Homebrew cask: `scripts/release.sh tap <previous version>` writes the tap's cask for that version again.

## Not yet

- The daemon restarting itself after an update once agents are idle (the yellow bar asks you); the AppImage updating
  itself (Linux gets *Download*).
- Homebrew's own `homebrew/cask` (`brew install --cask laki`): it takes notable apps only
  ([Acceptable Casks](https://docs.brew.sh/Acceptable-Casks)); the tap until then.
- Windows.
