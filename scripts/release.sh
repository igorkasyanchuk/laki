#!/bin/bash
# A release from this Mac to every platform (docs/manual-release.md): the checks, a new version, macOS arm64 and x64
# (signed and notarized with the Developer ID in the Keychain), Linux arm64 and x64 AppImages (Docker), each one
# smoke-tested (and the window walked first: npm run test:ui, LAKI_SKIP_UI=1 skips it, loudly; then the contact sheet against the last release's, LAKI_SKIP_SHEET=1; the memory budget after: npm run mem, LAKI_SKIP_MEM=1), then a draft release on the public releases repo (package.json's build.publish). Nothing goes live
# until `publish`.
#   scripts/release.sh [minor|patch|major|<x.y.z>] [--no-upload] [--adhoc] [--intel] [--linux] [--skip=mac-x64,linux-x64,…] [--any-branch] [--fresh-install] [--retest] [--from=build|sign|smoke|upload]
#   scripts/release.sh upload <x.y.z>     upload dist/release/<x.y.z> to its draft (again, after a failed upload)
#   scripts/release.sh publish <x.y.z>    push the tag, and the draft goes live, then the Homebrew tap follows it
#   scripts/release.sh tidy <x.y.z>       the other published releases' builds out of every worktree's dist/release (publish's)
#   scripts/release.sh tap <x.y.z>        the tap's cask to a published release (again, after a failed bump)
#   scripts/release.sh cask <x.y.z> <SHA256SUMS.txt> [<Intel's x.y.z> <its SHA256SUMS.txt>]   print that cask
# Started from Laki (Run ▾ › Deploy, npm run release:laki: scripts/release-run.ts, docs/dev/release-from-laki.md) it's this
# script too, in a clone of its own, with LAKI_RELEASE_RUN: the run's folder, where it says its stages and asks.
# LAKI_DRY_RUN=1 (that one's --dry-run): the same steps against a fake GitHub on this Mac
set -eo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT"
REPO=$(node -p "const p = [].concat(require('./package.json').build.publish)[0]; p.owner + '/' + p.repo")
TAP=${REPO%%/*}/homebrew-laki # brew install --cask <owner>/laki/laki
# the contact sheet's pictures between releases, out of dist and the checkout (a release's worktree goes): base, the
# last published release's; <version>, a release's own until publish makes it the base
SHEETS=$HOME/.laki-release/sheet
RUN=${LAKI_RELEASE_RUN:-}
say() { printf '\n\033[1m== %s\033[0m\n' "$*"; }
die() { [ -z "${RUN:-}" ] || printf '%s\n' "$*" > "$RUN/error"; printf '\033[31m%s\033[0m\n' "$*" >&2; exit 1; }
# mark <stage> [value]: where it is, a line of the run's stages file (release-run.ts STAGES reads it); version, draft and
# live carry theirs. Nothing outside such a run
mark() { [ -z "$RUN" ] || printf '%s\t%s\t%s\n' "$(date +%s)" "$1" "${2:-}" >> "$RUN/stages"; }
# the test files run once more alone (test-rerun.ts), from what a platform's tests said ($2: flaky: <file>, failed twice:
# <files>): each said here, and in a run from Laki on its report
retried() {
  local how f
  local -x LC_ALL=C # bytes: one in the log that isn't UTF-8 would stop macOS's sed before these lines, at its end
  while read -r how f; do
    printf '\033[1;33m!!! Tests, %s: %s failed; run again alone, it %s\033[0m\n' "$1" "$f" "$how"
    [ -z "$RUN" ] || printf '%s\t%s\t%s\n' "$1" "$f" "$how" >> "$RUN/retried"
  done < <(sed -n 's/^flaky: /passed /p' "$2" 2> /dev/null; sed -n 's/^failed twice: //p' "$2" 2> /dev/null | tr ' ' '\n' | sed '/^$/d; s/^/failed /')
}
# before each smoke test of a run from Laki: a new empty LAKI_HOME, its folders printed and checked to be its own, no
# process of it with a file of your Laki open (scripts/isolated.ts)
apart() {
  [ -n "$RUN" ] || return 0
  LAKI_HOME=$(mktemp -d "$TMPDIR/laki-home.XXXXXX")
  export LAKI_HOME
  node --experimental-strip-types --no-warnings scripts/isolated.ts "$@" || die "not apart from the Laki you work in (above): no release"
}
# a dry run never reaches GitHub, Apple or your Keychain: its gh is the fake, its origin a folder of the run
if [ "${LAKI_DRY_RUN:-}" = 1 ]; then
  [ -n "$RUN" ] && [ "$(command -v gh)" = "$RUN/bin/gh" ] && [ "$(git remote get-url --push origin)" = "$RUN/origin.git" ] ||
    die "LAKI_DRY_RUN=1 is npm run release:laki -- --dry-run's: no fake GitHub here"
fi
# v<v> on the releases repo: draft, published or none; anything else gh says stops the script (in $(…) too: an
# assignment's status is the substitution's), so a failed look never reads as "none" and makes a second draft
rel() {
  local o
  if o=$(gh release view "v$1" -R "$REPO" --json isDraft -q .isDraft 2>&1); then
    [ "$o" = true ] && echo draft || echo published
  elif [[ $o == *"not found"* ]]; then
    echo none
  else
    die "gh release view v$1 -R $REPO: $o"
  fi
}

# the newest published release (no draft, no pre-release) with a file that ends in $1, without its v; none: nothing
newest() {
  gh api "repos/$REPO/releases?per_page=100" -q ".[] | select((.draft or .prerelease) | not) | select(any(.assets[]; .name | endswith(\"$1\"))) | .tag_name" | sed 's/^v//' | sort -V | tail -1
}

# what a release holds, besides SHA256SUMS.txt: the downloads and the updaters' feeds (latest-mac.yml…)
files() { (cd "$ROOT/dist/release/$1" && shopt -s nullglob && printf '%s\n' Laki-"$1"-*.dmg Laki-"$1"-*.zip Laki-"$1"-*.AppImage \
  *.blockmap *-mac.yml *-linux*.yml update-mac-*.json); }

upload() {
  local v=$1 dir=dist/release/$1 f notes a bin
  [ -d "$dir" ] || die "no $dir: build it first"
  [ -n "$(files "$v")" ] || die "nothing to upload in $dir"
  mark upload
  notes=$(mktemp) # this version's section of docs/release-notes.md (scripts/notes.ts stamped it "## <v> · <date>")
  awk -v h="## $v" 'index($0, h " ") == 1 || $0 == h { on = 1; next } on && /^## / { exit } on' docs/release-notes.md > "$notes"
  [ -s "$notes" ] || echo "Laki $v" > "$notes"
  for a in arm64 x64; do # the app's Update (src/main/update.ts): Squirrel.Mac's feed for each Mac's zip
    rm -f "$dir/update-mac-$a.json"
    [ -f "$dir/Laki-$v-$a.zip" ] || continue
    # only a Developer ID build: Squirrel.Mac turns down an ad-hoc one for a signed install (its Download stays)
    bin=$(mktemp)
    unzip -p "$dir/Laki-$v-$a.zip" Laki.app/Contents/MacOS/Laki > "$bin" || true
    case $(codesign -dv --verbose=2 "$bin" 2>&1) in # no pipe into grep -q: pipefail and SIGPIPE
      *'Authority=Developer ID Application:'*) rm -f "$bin" ;;
      *) rm -f "$bin"; echo "Laki-$v-$a.zip isn't Developer ID signed: no update feed for it" >&2; continue ;;
    esac
    node --experimental-strip-types --no-warnings -e 'import("./src/shared/update.ts").then(m => { const [v, a, repo, notes] = process.argv.slice(1); console.log(m.feedOf(v, a, require("fs").readFileSync(notes, "utf8").trim(), new Date().toISOString(), repo)) })' \
      "$v" "$a" "$REPO" "$notes" > "$dir/update-mac-$a.json"
  done
  # E82: made without Intel or Linux (every tenth minor has them): the page says which release has the newest, for the
  # copies out there too (they're told of the latest release, whatever it holds)
  local kind new
  for kind in 'an Intel Mac:-x64.dmg' 'Linux:.AppImage'; do
    case $(files "$v") in *"${kind#*:}"*) continue ;; esac
    new=$(newest "${kind#*:}")
    [ -z "$new" ] || printf -- '- On %s, %s stays the newest: [its downloads](https://github.com/%s/releases/tag/v%s).\n' "${kind%%:*}" "$new" "$REPO" "$new" >> "$notes"
  done
  # the release page's notes (not the app's feed above) end with the way to Laki's own repo: its source, guide and issues
  printf '\n---\n\n[Laki on GitHub](https://github.com/%s): the source, the guide, issues and discussions.\n' "$(node -p "require('./package.json').repository.replace(/^github:/, '')")" >> "$notes"
  f=$(files "$v")
  (cd "$dir" && shasum -a 256 $f > SHA256SUMS.txt)
  f="$f SHA256SUMS.txt"
  # the Linux updater's trust (src/main/appimage.ts): SHA256SUMS.txt signed with the Keychain's release key, its .sig
  # uploaded beside it; no key here (an ad-hoc build): said loudly, no .sig, and Linux copies won't update from it
  local k=0
  if [ "${LAKI_DRY_RUN:-}" = 1 ]; then k=dry; else node --experimental-strip-types --no-warnings scripts/sums-key.ts sign "$dir/SHA256SUMS.txt" || k=$?; fi
  case $k in
    dry) echo "[dry run] SHA256SUMS.txt not signed: the Keychain's release key isn't read" ;;
    0) f="$f SHA256SUMS.txt.sig" ;;
    3)
      rm -f "$dir/SHA256SUMS.txt.sig"
      printf '\n!!! NO RELEASE KEY in the Keychain: SHA256SUMS.txt is NOT signed, so Linux copies will not update\n!!! themselves from v%s (scripts/sums-key.ts makes one: docs/manual-release.md › Once)\n\n' "$v" >&2
      ;;
    *) rm -f "$notes"; die "SHA256SUMS.txt not signed (above): nothing uploaded" ;;
  esac
  local s
  s=$(rel "$v")
  case $s in
    draft)
      # ponytail: --clobber replaces files of the same name; one an earlier upload had and this one doesn't stays
      (cd "$dir" && gh release upload "v$v" -R "$REPO" --clobber $f)
      gh release edit "v$v" -R "$REPO" --notes-file "$notes"
      ;;
    published) rm -f "$notes"; die "v$v is already published on $REPO" ;;
    none)
      # gh says "not found" when the tag lookup 404s and the draft lookup fails: look at the list once more
      local tags
      tags=$(gh release list -R "$REPO" --json tagName -q '.[].tagName') # no pipe into grep -q: pipefail and SIGPIPE
      case $'\n'$tags$'\n' in *$'\n'"v$v"$'\n'*) die "v$v is on $REPO but gh couldn't read it: try again" ;; esac
      local pre=
      case $v in *-*) pre=--prerelease ;; esac
      (cd "$dir" && gh release create "v$v" -R "$REPO" --draft $pre --title "Laki $v" --notes-file "$notes" $f)
      ;;
  esac
  rm -f "$notes"
  s=$(gh release view "v$v" -R "$REPO" --json url -q .url)
  mark draft "$s"
  echo "Draft: $s"
}

# a published release's contact sheet pictures become the next release's baseline; none kept (LAKI_SKIP_SHEET): it stays
sheetKeep() {
  [ -d "$SHEETS/$1" ] || { echo "No contact sheet kept for v$1: the baseline stays as it was."; return 0; }
  rm -rf "$SHEETS/base" && mv "$SHEETS/$1" "$SHEETS/base" && echo "Contact sheet baseline: v$1's ($SHEETS/base)"
}

# run again after it stopped halfway, it goes on from there: live already with this very tag, nothing is published twice
publish() {
  local v=$1 s tag latest=
  s=$(rel "$v")
  [ "$s" != none ] || die "no draft v$v on $REPO (it's $s)"
  tag=$(git rev-parse -q --verify "refs/tags/v$v") || die "no tag v$v here: scripts/release.sh makes it"
  mark publish
  # an older one than the latest is refused, live already or a draft: latest and the tap would go back to it
  case $v in *-*) ;; *) latest=$(gh release list -R "$REPO" --json tagName,isLatest -q '.[] | select(.isLatest) | .tagName') ;; esac
  if [ "$s" = published ]; then
    s=$(git ls-remote origin "refs/tags/v$v")
    [ "${s%%$'\t'*}" = "$tag" ] || die "v$v is published on $REPO already, and origin's tag v$v isn't this one: nothing done"
    case $v in
      *-*) ;;
      *) [ "$latest" = "v$v" ] || die "v$v is published already and isn't the latest (${latest:-none is}): nothing done. Its cask alone: scripts/release.sh tap $v" ;;
    esac
    echo "v$v is live already: only what comes after it is left"
  else
    [ -z "$latest" ] || [ "$(printf '%s\n' "$latest" "v$v" | sort -V | tail -1)" = "v$v" ] || die "$latest is live and newer than v$v: nothing done, every Laki would be offered the older one"
    git push origin "refs/tags/v$v"
    case $v in
      *-*) gh release edit "v$v" -R "$REPO" --draft=false ;;
      *) gh release edit "v$v" -R "$REPO" --draft=false --latest ;;
    esac
  fi
  s=$(gh release view "v$v" -R "$REPO" --json url -q .url)
  mark live "$s"
  echo "Live: $s"
  sheetKeep "$v"
  tidy "$v"
  echo "Push $(git branch --show-current) when you're ready: the release commit is on it."
  tap "$v"
}

# once v$1 is live: every other published release's builds (dist/release/<v>, ~1.3 GB each, all on the releases repo)
# go from each worktree of this repo; v$1's stay (an upload again, an install), and a draft's. Never fails a publish.
# ponytail: dist/release only; a release's own worktree goes by hand (git worktree remove)
tidy() {
  local v=$1 tags w d x gone=
  tags=$'\n'$(gh release list -R "$REPO" --limit 1000 --json tagName,isDraft -q '.[] | select(.isDraft | not) | .tagName')$'\n' ||
    { echo "Couldn't list $REPO's releases: dist/release stays as it is." >&2; return 0; }
  while IFS= read -r w; do
    for d in "$w"/dist/release/*/; do
      [ -d "$d" ] || continue # no match: the pattern itself
      x=$(basename "$d")
      [ "$x" != "$v" ] && [[ $tags == *$'\n'"v$x"$'\n'* ]] || continue
      rm -rf "$d" && gone="$gone ${d%/}"
    done
  done < <(git worktree list --porcelain | sed -n 's/^worktree //p')
  if [ -n "$gone" ]; then echo "Removed the builds of published releases:$gone"; else echo "No older published release's builds here."; fi
}

# the tap's Casks/laki.rb for version $1 from its SHA256SUMS.txt ($2): both Macs; with no Intel build in it (E82), Intel
# stays at the newest version that has one ($3, its SHA256SUMS.txt $4); Apple silicon only when there's none. zap leaves ~/.laki: worktrees with work not committed live there
cask() {
  local v=$1 arm x64 iv= arch=$'  arch arm: "arm64", intel: "x64"\n\n' which dmg='#{arch}' dep=
  arm=$(awk -v f="Laki-$v-arm64.dmg" '$2 == f { print $1 }' "$2")
  x64=$(awk -v f="Laki-$v-x64.dmg" '$2 == f { print $1 }' "$2")
  [ -n "$arm" ] || return 1
  if [ -z "$x64" ] && [ -n "$3" ]; then
    iv=$3 x64=$(awk -v f="Laki-$3-x64.dmg" '$2 == f { print $1 }' "$4")
    [ -n "$x64" ] || return 1
  fi
  if [ -n "$iv" ]; then
    which="on_arm do
    version \"$v\"
    sha256 \"$arm\"
  end
  on_intel do
    version \"$iv\"
    sha256 \"$x64\"
  end"
  elif [ -n "$x64" ]; then
    which="version \"$v\"
  sha256 arm:   \"$arm\",
         intel: \"$x64\""
  else
    arch= which="version \"$v\"
  sha256 \"$arm\"" dmg=arm64 dep=$'  depends_on arch: :arm64\n'
  fi
  cat << EOF
cask "laki" do
${arch}  $which

  url "https://github.com/$REPO/releases/download/v#{version}/Laki-#{version}-$dmg.dmg"
  name "Laki"
  desc "Runs coding agents side by side, each task in its own git worktree"
  homepage "https://laki.sh"

  auto_updates true
${dep}  depends_on macos: ">= :ventura"

  app "Laki.app"

  uninstall quit: "dev.laki.app"

  zap trash: [
    "~/Library/Application Support/Laki",
    "~/Library/Preferences/dev.laki.app.plist",
    "~/Library/Saved Application State/dev.laki.app.savedState",
  ]
end
EOF
}

# a published release into the tap: its cask written through GitHub's API (no clone); a pre-release leaves it be
tap() {
  local v=$1 sums file sha was iv= isums=
  case $v in *-*) echo "v$v is a pre-release: the tap stays as it is"; return ;; esac
  [ "$(rel "$v")" = published ] || die "v$v isn't published on $REPO: the tap stays as it is"
  sums=$(mktemp) file=$(mktemp)
  gh release download "v$v" -R "$REPO" -p SHA256SUMS.txt -O "$sums" --clobber
  case $(cat "$sums") in
    *"Laki-$v-x64.dmg"*) ;;
    *)
      iv=$(newest -x64.dmg)
      if [ -n "$iv" ]; then
        isums=$(mktemp)
        gh release download "v$iv" -R "$REPO" -p SHA256SUMS.txt -O "$isums" --clobber
        echo "Tap: Intel Macs stay at $iv, the newest with a build for them"
      fi
      ;;
  esac
  cask "$v" "$sums" "$iv" "$isums" > "$file" || die "no Laki-$v-arm64.dmg in v$v's SHA256SUMS.txt: the tap stays as it is"
  was=$(gh api "repos/$TAP/contents/Casks/laki.rb" -q .content 2> /dev/null | base64 -d 2> /dev/null) || was=
  if [ -n "$was" ] && [ "$was" = "$(cat "$file")" ]; then # run again: no second commit of the same cask
    rm -f "$sums" "$file" "$isums"
    echo "Tap: at $v already"
    return
  fi
  mark tap
  sha=$(gh api "repos/$TAP/contents/Casks/laki.rb" -q .sha 2> /dev/null) || sha= # none yet: the first one
  gh api -X PUT "repos/$TAP/contents/Casks/laki.rb" -f message="laki $v" -f content="$(base64 < "$file")" \
    ${sha:+-f "sha=$sha"} > /dev/null || die "$TAP's cask wasn't written: scripts/release.sh tap $v"
  rm -f "$sums" "$file" "$isums"
  echo "Tap: brew install --cask ${TAP%%/*}/laki/laki ($v)"
}

case $1 in
  upload | publish | tap | tidy) [ -n "$2" ] || die "usage: scripts/release.sh $1 <version>"; "$1" "${2#v}"; exit ;;
  cask) [ -f "$3" ] || die "usage: scripts/release.sh cask <version> <SHA256SUMS.txt> [<Intel's version> <its SHA256SUMS.txt>]"; cask "${2#v}" "$3" "${4#v}" "$5" || die "no Laki-${2#v}-arm64.dmg in $3"; exit ;;
esac

BUMP=minor UPLOAD=1 ADHOC=0 SKIP= ANY=0 FRESH=0 RETEST=0 FROM=
for a in "$@"; do
  case $a in
    --no-upload) UPLOAD=0 ;;
    --adhoc) ADHOC=1 ;;
    --any-branch) ANY=1 ;;
    --fresh-install) FRESH=1 ;;
    --retest) RETEST=1 ;;
    --from=build | --from=sign | --from=smoke | --from=upload) FROM=${a#--from=} ;;
    --from=*) die "--from: build, sign, smoke or upload" ;;
    --skip=* | --intel | --linux) ;; # which platforms: _skip, below
    -h | --help) sed -n '2,8p' "$0"; exit ;;
    -*) die "unknown option $a (--help)" ;;
    *) BUMP=$a ;;
  esac
done
case $BUMP in # npm version's words or a version; anything else is a typo, caught before the checks' minutes
  major | minor | patch | premajor | preminor | prepatch | prerelease | [0-9]*.[0-9]*.[0-9]*) ;;
  *) die "not a version or a bump: $BUMP (--help)" ;;
esac
# a release takes an hour or more: a Mac that sleeps meanwhile hides the notary credentials (Keychain) and the
# notarization fails late. A build's run (not upload, publish, tidy, tap or cask: quick ones, dispatched above) goes on
# under caffeinate, started once (LAKI_CAFFEINATED=1), macOS only. ponytail: no caffeinate stops a lock of yours (⌃⌘Q)
awake() {
  [ "$(uname)" = Darwin ] && [ "${LAKI_CAFFEINATED:-}" != 1 ] || return 0
  echo "Under caffeinate -dimsu: the Mac stays awake until the release ends"
  exec caffeinate -dimsu env LAKI_CAFFEINATED=1 bash "$ROOT/scripts/release.sh" "$@"
}
awake "$@"
# one release at a time on this Mac, a run from Laki or this one (~/.laki-release/lock.json, by pid and start time)
[ -n "$RUN" ] || node --experimental-strip-types --no-warnings scripts/release-run.ts _lock $$ || exit 1
export LAKI_RELEASE=1 # its builds' doc links at its own tag (types.ts docUrl), pushed at publish; linux.sh passes it on
# a question for you in a run from Laki: its deploy tab asks it (release-run.ts follow) and leaves your answer here; it
# waits as long as you take, a tab closed or Laki restarted meanwhile too
askRun() {
  rm -f "$RUN/answer"
  printf '%s\n' "$1" > "$RUN/ask"
  while [ ! -f "$RUN/answer" ]; do sleep 1; done
  cat "$RUN/answer"
  rm -f "$RUN/ask" "$RUN/answer"
}
# pack-smoke.sh on a Mac build: <its folder in $OUT> <arch>. The daemon's "who's calling" check wants a terminal, and a run
# from Laki has none: script gives it one, its output shown after (as dmg.sh does)
smoke() {
  local app=$ROOT/$OUT/$1/Laki.app h=$T/laki-smoke-$2
  apart "the packaged app ($2)" --app="$app" --home="$h"
  if [ -z "$RUN" ]; then APP=$app bash scripts/pack-smoke.sh "$h"; return; fi
  rm -f "$T/smoke.status"
  script -q "$T/smoke.log" bash -c 'APP="$1" bash scripts/pack-smoke.sh "$2"; echo $? > "$3"' _ "$app" "$h" "$T/smoke.status" < /dev/null > /dev/null || true
  cat "$T/smoke.log"
  [ "$(cat "$T/smoke.status" 2> /dev/null)" = 0 ] || die "the packaged app's smoke test ($2) failed: no release"
}
# E82: between every tenth minor (0.120.0, 0.130.0) Apple silicon alone, unless --intel, --linux or a --skip of its own
# (release-state.ts withPlatforms; a run from Laki has it worked out already)
SKIP=$(node --experimental-strip-types --no-warnings scripts/release-run.ts _skip "$@") || die "which platforms? (above)"
want() { case ",$SKIP," in *",$1,"*) return 1 ;; esac; }
for s in ${SKIP//,/ }; do case $s in mac-arm64 | mac-x64 | linux-arm64 | linux-x64) ;; *) die "--skip: no $s (mac-arm64, mac-x64, linux-arm64, linux-x64)" ;; esac; done
want mac-arm64 || want mac-x64 || want linux-arm64 || want linux-x64 || die "--skip leaves nothing to build"

say "Preflight"
mark preflight
[ -z "$SKIP" ] || echo "Not in this release: ${SKIP//,/, } (every tenth minor version has them all; --intel, --linux: this one too)"
# ponytail: Apple silicon only. An Intel Mac has only node-pty's x64 binary and can't run the arm64 smoke test
[ "$(uname)" = Darwin ] && [ "$(uname -m)" = arm64 ] || die "release from an Apple silicon Mac"
# an hour or more of work, and under 20% the spare worktree's tests fail (worktreeOps.ts onPower)
case $(pmset -g batt 2> /dev/null) in *"'Battery Power'"*) die "on battery: plug the Mac in first" ;; esac
[ -z "$(git status --porcelain)" ] || die "commit first: the release commit takes only the version and the notes"
BRANCH=$(git branch --show-current)
[ "$BRANCH" = main ] || [ $ANY = 1 ] || die "on ${BRANCH:-a detached HEAD}: release from main (or --any-branch)"
git fetch -q origin
[ -z "$RUN" ] || [ "$(git rev-parse HEAD)" = "$(git rev-parse refs/remotes/origin/main)" ] || die "origin/main has moved on since this release began (at $(git rev-parse --short HEAD)): start a new one (npm run release:laki -- fresh)"
[ "$(git rev-list --count 'HEAD..@{upstream}' 2> /dev/null || echo 0)" = 0 ] || die "$BRANCH is behind its upstream: pull first"
grep -qx '## Next' docs/release-notes.md || die "docs/release-notes.md has no '## Next': add this release's lines under it"
if [ $UPLOAD = 1 ]; then
  gh auth status > /dev/null 2>&1 || die "gh isn't signed in: gh auth login"
  [ "$(gh repo view "$REPO" --json visibility -q .visibility 2> /dev/null)" = PUBLIC ] ||
    die "$REPO must exist and be public: gh repo create $REPO --public --add-readme"
fi
if want linux-arm64 || want linux-x64; then
  docker info > /dev/null 2>&1 || die "start Docker for the Linux builds (or --skip=linux-arm64,linux-x64)"
fi
# the smoke test opens the packaged app, and Laki.app holds the single-instance lock. A run from Laki leaves yours open:
# each window it opens has a --user-data-dir and a LAKI_HOME of its own, checked before each (apart)
if [ -z "$RUN" ] && { want mac-arm64 || want mac-x64; }; then
  [ "$(osascript -e 'application id "dev.laki.app" is running' 2> /dev/null)" != true ] ||
    die "quit Laki.app first (⌘Q: its daemon and agents keep running)"
fi
if want mac-x64; then
  arch -x86_64 /usr/bin/true 2> /dev/null || die "the Intel smoke test needs Rosetta: softwareupdate --install-rosetta (or --skip=mac-x64)"
fi
SIGN=()
# .env (gitignored, .env.example): who signs and notarizes, so no name or team id lives in the repo; read here only,
# so cask, tap, upload and publish never depend on it
if [ -f "$ROOT/.env" ]; then set -a; . "$ROOT/.env" || die ".env: not a shell file (quote a value with spaces)"; set +a; fi
PROFILE=${APPLE_KEYCHAIN_PROFILE:-laki-notary}
if [ $ADHOC = 1 ]; then # package.json's identity "-": what `npm run dmg` makes; nothing to notarize with
  unset APPLE_ID APPLE_APP_SPECIFIC_PASSWORD APPLE_API_KEY APPLE_API_KEY_ID APPLE_API_ISSUER APPLE_KEYCHAIN_PROFILE
  [ "${LAKI_DRY_RUN:-}" != 1 ] || echo "[dry run] notarization: nothing goes to Apple"
  echo "Ad-hoc: a download opens only through System Settings › Privacy & Security › Open Anyway, and can't auto-update."
elif [ "${LAKI_DRY_RUN:-}" = 1 ]; then
  die "a dry run is --adhoc: it never signs with your Developer ID or notarizes"
else
  IDS=$(security find-identity -v -p codesigning | sed -n 's/.*"Developer ID Application: \(.*\)"$/\1/p')
  if [ -n "$LAKI_SIGN_ID" ]; then # .env's: that one, never another the Keychain happens to list first
    grep -qxF "$LAKI_SIGN_ID" <<< "$IDS" || die "no 'Developer ID Application: $LAKI_SIGN_ID' in the Keychain (.env's LAKI_SIGN_ID)"
    ID=$LAKI_SIGN_ID
  else
    ID=${IDS%%$'\n'*} # the first one; not `| head -1`: with pipefail, its early exit can SIGPIPE the pipeline
  fi
  [ -n "$ID" ] || die "no Developer ID Application certificate in the Keychain (docs/manual-release.md › Once), or --adhoc"
  xcrun notarytool history --keychain-profile "$PROFILE" > /dev/null 2>&1 ||
    die "no working notary credentials '$PROFILE': xcrun notarytool store-credentials $PROFILE … (docs/manual-release.md › Once)"
  export APPLE_KEYCHAIN_PROFILE=$PROFILE
  SIGN=("-c.mac.identity=$ID" -c.mac.hardenedRuntime=true
    -c.mac.entitlements=build/entitlements.mac.plist -c.mac.entitlementsInherit=build/entitlements.mac.plist)
  echo "Signing as: Developer ID Application: $ID; notarizing with '$PROFILE'"
fi
echo "Releases: $REPO$([ $UPLOAD = 1 ] || echo ' (not this time: --no-upload)')"

# --from=<stage>: a rerun after a later stage failed starts there, the stages before taken as done, said loudly (the
# Checks too): build (the renderer's and main's build, size, the window's smoke test, the sheet), sign (electron-builder, its checks),
# smoke (pack-smoke, the memory budget), upload (commit, tag, upload); each needs what the one before left in dist
STAGES=(checks build sign smoke upload)
at() { # the stage $1 runs: none of --from's, or at or after it
  local s f=0
  [ -n "$FROM" ] || return 0
  for s in "${STAGES[@]}"; do
    [ "$s" = "$FROM" ] && f=1
    [ "$s" = "$1" ] && return $((1 - f))
  done
}
skipped() { printf '\n\033[1;31m!!! --from=%s: %s SKIPPED\033[0m\n\n' "$FROM" "$1"; }

say "Checks"
! at checks || mark checks
# npm ci only when package-lock.json or node changed since the last one here (node_modules/.laki-lock-sha), or
# --fresh-install: a release after another on the same dependencies skips the reinstall
LOCK_SHA="$(shasum -a 256 package-lock.json | cut -d' ' -f1) $(node -v)"
if [ $FRESH = 1 ] || [ "$(cat node_modules/.laki-lock-sha 2>/dev/null)" != "$LOCK_SHA" ]; then
  npm ci --no-audit --no-fund
  echo "$LOCK_SHA" > node_modules/.laki-lock-sha
else
  echo "npm ci: skipped, package-lock.json and node as at the last one (--fresh-install runs it)"
fi
if at checks; then
npm run typecheck
# the dependency audit and Laki AI's evals run beside the tests (the registry and a model: mostly waiting), each into
# a log of its own, read out and judged once the tests are done. bg: their pids, stopped if the tests fail. Each one's
# code is 1 from its start, 0 only once it passed: set -e ends a failed one's subshell right there, before any echo $?
BG=$(mktemp -d "${TMPDIR:-/tmp}/laki-release-bg.XXXXXX")
bg=()
# what ships has no high or critical advisory (scripts/audit.ts); strict: the registry not answering fails it too
if [ "${LAKI_SKIP_AUDIT:-}" = 1 ]; then printf '\n\033[1;31m!!! LAKI_SKIP_AUDIT=1: the dependency audit is SKIPPED\033[0m\n\n'; else echo 1 > "$BG/audit.code"; (LAKI_AUDIT_STRICT=1 npm run audit:deps > "$BG/audit.log" 2>&1 && echo 0 > "$BG/audit.code") & bg+=($!); fi
# Laki AI's tool choice against a real model (scripts/ai-evals.ts --release: the asks marked "release", at most 2
# failing), with OPENROUTER_API_KEY from your environment (never echoed or written: ai-evals.ts adds it in memory);
# none: said loudly and on; LAKI_SKIP_EVAL=1 skips it loudly. Its results: dist/ai-evals. Niced: the tests come first
EVAL_MODEL=anthropic/claude-haiku-5.5 # fixed and inexpensive, so runs compare
if [ "${LAKI_SKIP_EVAL:-}" = 1 ]; then
  printf '\n\033[1;31m!!! LAKI_SKIP_EVAL=1: Laki AI is NOT checked against a model (npm run eval:ai -- --release)\033[0m\n\n'
elif [ -z "${OPENROUTER_API_KEY:+set}" ]; then
  printf '\n\033[1;31m!!! No OPENROUTER_API_KEY: Laki AI is NOT checked against a model (npm run eval:ai -- --release). Set it, or LAKI_SKIP_EVAL=1\033[0m\n\n'
else
  echo "Laki AI's evals: the release asks on $EVAL_MODEL, beside the tests"
  echo 1 > "$BG/eval.code"
  (nice -n 10 npm run eval:ai -- --release --model "$EVAL_MODEL" > "$BG/eval.log" 2>&1 && echo 0 > "$BG/eval.code") & bg+=($!)
fi
bgStop() { for p in "${bg[@]}"; do pkill -TERM -P "$p" 2> /dev/null || true; kill "$p" 2> /dev/null || true; done; rm -rf "$BG"; } # each one's npm too (it ends its own child): the eval spends money; one done already fails neither (set -e)
# a rerun on the very clean tree whose tests passed (scripts/test-stamp.ts: node_modules/.laki-tests-ok, its tree and
# node) skips them, loudly; --retest runs them. A tree with anything uncommitted: always run, never stamped
TREE=$(git rev-parse 'HEAD^{tree}') DIRTY=$(git status --porcelain)
if said=$(node --experimental-strip-types --no-warnings scripts/test-stamp.ts check "$TREE" "$(node -v)" ${DIRTY:+dirty} $([ $RETEST = 1 ] && echo retest)); then
  printf '\n\033[1;33m!!! %s\033[0m\n\n' "$said"
else
  # not this run's: a test that starts this script would write its error and its stages into them
  env -u LAKI_RELEASE_RUN -u LAKI_DRY_RUN npm run test:release -- --said="$BG/tests.said" || { retried macOS "$BG/tests.said"; [ ${#bg[@]} = 0 ] || bgStop; die "the tests failed: no release"; } # npm test, then a file that failed run once more alone (scripts/test-rerun.ts)
  retried macOS "$BG/tests.said"
  [ -n "$DIRTY" ] || node --experimental-strip-types --no-warnings scripts/test-stamp.ts write "$TREE" "$(node -v)"
fi
[ ${#bg[@]} = 0 ] || wait "${bg[@]}" || true
if [ -f "$BG/audit.code" ]; then
  say "The dependency audit"
  cat "$BG/audit.log"
  [ "$(cat "$BG/audit.code")" = 0 ] || die "the dependency audit failed: no release"
fi
if [ -f "$BG/eval.code" ]; then
  say "Laki AI's evals"
  cat "$BG/eval.log"
  [ "$(cat "$BG/eval.code")" = 0 ] || die "Laki AI's evals failed more than 2 asks: no release. Its results: $ROOT/dist/ai-evals"
fi
rm -rf "$BG"
else skipped "the typecheck, the tests, the dependency audit and Laki AI's evals are"; fi

say "Version"
BUMPED=0 DONE=0
INTEL_DOCS=(README.md docs/install.md docs/guide.md) # they name the newest release with an Intel build (E82)
STAMPED=(package.json package-lock.json docs/release-notes.md) # what the release commit takes
undo() { # a run that didn't get to its commit puts the version and the notes back (edits to them meanwhile too)
  [ $BUMPED = 1 ] && [ $DONE = 0 ] || return 0
  git checkout -- "${STAMPED[@]}"
  echo "Version and release notes put back."
}
# both Linux arches at once, each in its own Docker run, container and folder (dist/linux-<arch>: its AppImage, its feed,
# its log), in the background: started as macOS signing begins (after the window's tests, whose timing Docker's load
# would throw off), so Apple's notarization and Docker overlap; waited for before npm run mem. A failure on the way
# (die) stops them: linuxStop, from the EXIT trap
LIN=()
for a in arm64 x64; do want "linux-$a" && LIN+=("$a"); done
lp=()
LSTARTED= # once a release: started beside signing, the end's call does nothing
linuxStart() {
  [ ${#LIN[@]} -gt 0 ] && [ -z "$LSTARTED" ] || return 0
  LSTARTED=1
  say "Linux ${LIN[*]} (Docker, in the background: each AppImage and its smoke test, the tests on arm64: native here; logs in dist/linux-<arch>.log)"
  for a in "${LIN[@]}"; do
    rm -rf "dist/linux-$a" && mkdir -p "dist/linux-$a"
    (LINUX_NAME=laki-release-$a-$$ ARCH=$a TESTS=$([ $a = arm64 ] && echo 1 || echo 0) LINUX_OUT=$ROOT/dist/linux-$a bash scripts/linux.sh > "dist/linux-$a.log" 2>&1) & lp+=($!)
  done
}
linuxWait() {
  [ ${#lp[@]} -gt 0 ] || return 0
  say "Linux ${LIN[*]}: waiting for Docker"
  mark linux
  local failed= i a
  for i in "${!LIN[@]}"; do wait "${lp[$i]}" || failed+=" ${LIN[$i]}"; done
  lp=()
  for a in "${LIN[@]}"; do echo "--- Linux $a"; tail -15 "dist/linux-$a.log"; retried "Linux $a" "dist/linux-$a/test.log"; done
  [ -z "$failed" ] || die "the Linux build failed:$failed (dist/linux-<arch>.log): no release"
  for a in "${LIN[@]}"; do cp "dist/linux-$a/Laki-$V-$([ $a = x64 ] && echo x86_64 || echo arm64).AppImage" "dist/linux-$a/"*-linux*.yml "$OUT/"; done
}
linuxStop() { # each background build: its subshell and script, and its container by name (killing the docker client may leave it)
  local p a
  for p in "${lp[@]}"; do pkill -TERM -P "$p" 2> /dev/null || true; kill "$p" 2> /dev/null || true; done # set -e holds in the trap: undo still runs
  [ ${#lp[@]} = 0 ] || for a in "${LIN[@]}"; do docker kill "laki-release-$a-$$" > /dev/null 2>&1 || true; done
  lp=()
  return 0
}
trap 'linuxStop; undo' EXIT
npm version "$BUMP" --no-git-tag-version > /dev/null
BUMPED=1
if want mac-x64; then STAMPED+=("${INTEL_DOCS[@]}"); fi
node --experimental-strip-types --no-warnings scripts/notes.ts "${STAMPED[@]:3}"
V=$(node -p "require('./package.json').version")
echo "Laki $V"
mark version "$V"
! git rev-parse -q --verify "refs/tags/v$V" > /dev/null || die "the tag v$V exists already"
s=$(git ls-remote origin "refs/tags/v$V") || die "origin doesn't say whether it has a tag v$V: try again"
[ -z "$s" ] || die "the tag v$V is on origin already"
if [ $UPLOAD = 1 ]; then
  s=$(rel "$V")
  [ "$s" = none ] || die "$REPO has a v$V already ($s)"
fi
OUT=dist/release/$V
# --from=smoke or upload: the builds a run before left here are what those stages take, so kept
! at sign || rm -rf "$OUT"
mkdir -p "$OUT"

MAC=()
want mac-arm64 && MAC+=(--arm64)
want mac-x64 && MAC+=(--x64)
if [ ${#MAC[@]} -gt 0 ]; then
  say "macOS: ${MAC[*]}"
  if want mac-x64; then # node-pty's Intel binary next to this Mac's (npm installs only the host's), as pack:x64 does: the tarball package-lock.json pins, its integrity checked
    node --experimental-strip-types --no-warnings scripts/x64-pty.ts || die "node-pty's Intel binary: not as package-lock.json pins it"
  fi
  if at build; then
  mark build
  npm run build
  # the window's first load against package.json's lakiSize (scripts/size.ts, 3% allowed), as dmg.sh checks it
  npm run size || die "over the first load's size budget: no release. Smaller, or raised on purpose: npm run size -- --write"
  # the real window walked page by page and through the risky flows (scripts/ui-smoke.ts), before anything is signed
  if [ "${LAKI_SKIP_UI:-}" = 1 ]; then
    printf '\n\033[1;31m!!! LAKI_SKIP_UI=1: the window is NOT smoke-tested (npm run test:ui)\033[0m\n\n'
  else
    say "Smoke test: the window (npm run test:ui: Laki's window shows on your screen for about half a minute)"
    mark window
    apart "the window (npm run test:ui)"
    npm run test:ui || die "the window's smoke test failed: no release. Its screenshots: $ROOT/dist/ui-smoke"
  fi
  # the contact sheet (scripts/ui-sheet.ts): the default look and Frosted, dark and light, against the last published
  # release's pictures ($SHEETS/base); a report, not a gate, but changed pages wait for your look
  if [ "${LAKI_SKIP_SHEET:-}" = 1 ]; then
    printf '\n\033[1;31m!!! LAKI_SKIP_SHEET=1: the contact sheet is NOT compared with the last release (npm run test:sheet)\033[0m\n\n'
  else
    say "Contact sheet: the default look and Frosted, dark and light, against the last release's (Laki's window shows for about a minute)"
    mark sheet
    apart "the contact sheet"
    [ -d "$SHEETS/base" ] || { mkdir -p "$SHEETS/base"; echo "No baseline yet: made $SHEETS/base. Once v$V is published, its pictures become it."; }
    SHEET_LOG=$(mktemp)
    LAKI_SHEET_LOOKS=classic,frosted LAKI_SHEET_THEMES= LAKI_SHEET_SET= LAKI_SHEET_BASE=$SHEETS/base npm run test:sheet | tee "$SHEET_LOG" ||
      die "the contact sheet didn't run: no release (LAKI_SKIP_SHEET=1 skips it)"
    rm -rf "${SHEETS:?}/$V" && mkdir -p "$SHEETS/$V" && { cp dist/ui-sheet/*.png "$SHEETS/$V/" 2> /dev/null || true; }
    if grep -Eq '^changed: [1-9]|, [0-9]+ failed: ' "$SHEET_LOG" && [ "${LAKI_SHEET_YES:-}" != 1 ]; then # changed or failed pages
      echo "The sheet: $ROOT/dist/ui-sheet/index.html"
      a=
      if [ -n "$RUN" ]; then a=$(askRun "Looked at the sheet? ($ROOT/dist/ui-sheet/index.html)"); else read -r -p "Looked at the sheet? [y/N] " a < /dev/tty || a=; fi
      [[ $a == [yY]* ]] || { rm -f "$SHEET_LOG"; die "the sheet's changed or failed pages weren't looked at: no release (LAKI_SHEET_YES=1 doesn't ask)"; }
    fi
    rm -f "$SHEET_LOG"
  fi
  else skipped "the build, its size, the window's smoke test and the sheet are"; fi
  linuxStart # Docker beside the signing and Apple's notarization
  if at sign; then
  mark sign
  if [ $ADHOC = 0 ]; then # asked at the preflight too, an hour of tests and builds ago: a locked screen hides them since
    xcrun notarytool history --keychain-profile "$PROFILE" > /dev/null 2>&1 ||
      die "the notary credentials are not readable now (a locked screen hides them): unlock the Mac and run npm run release again"
  fi
  npx electron-builder --mac dmg zip "${MAC[@]}" "${SIGN[@]}" --publish never "-c.directories.output=$OUT"
  mark verify
  for app in "$OUT"/mac*/Laki.app; do
    codesign --verify --deep --strict "$app"
    if [ $ADHOC = 0 ]; then
      spctl -a -t exec -vv "$app" # "source=Notarized Developer ID"
      xcrun stapler validate "$app"
    fi
  done
  else skipped "electron-builder (signing, notarizing) is: $OUT's builds as they are"; fi
  if at smoke; then
  mark smoke
  T=${TMPDIR:-/tmp}
  if want mac-arm64; then say "Smoke test: macOS arm64"; smoke mac-arm64 arm64; fi
  if want mac-x64; then say "Smoke test: macOS x64"; smoke mac x64; fi
  # the memory budget (scripts/mem.ts: package.json's lakiMem, 10% allowed) on this Mac's own build, in a demo world
  HOSTMAC=$([ "$(uname -m)" = arm64 ] && echo mac-arm64 || echo mac)
  linuxWait # Docker done first: its load would weigh on the memory samples
  if [ "${LAKI_SKIP_MEM:-}" = 1 ]; then
    printf '\n\033[1;31m!!! LAKI_SKIP_MEM=1: the memory budget is NOT checked (npm run mem)\033[0m\n\n'
  elif [ -d "$ROOT/$OUT/$HOSTMAC/Laki.app" ]; then
    say "Memory: the $HOSTMAC build in a demo world (npm run mem: its window shows for about a minute)"
    mark memory
    apart "the memory budget (npm run mem)" --app="$ROOT/$OUT/$HOSTMAC/Laki.app"
    APP=$ROOT/$OUT/$HOSTMAC/Laki.app npm run mem || die "over the memory budget: no release. Smaller, or raised on purpose: npm run mem -- --write"
  fi
  else skipped "the packaged app's smoke test and the memory budget are"; linuxWait; fi
fi

# no Mac build: Linux now; with one, it started as signing did
linuxStart
linuxWait

say "Release files"
mark files
(cd "$OUT" && ls -lh $(files "$V"))
if [ $UPLOAD = 0 ]; then
  echo "Built in $OUT. --no-upload: no commit, no tag, nothing uploaded."
  exit 0
fi

say "Commit and tag"
mark commit
git commit -qm "Release $V" -- "${STAMPED[@]}"
git tag -a "v$V" -m "Laki $V"
DONE=1

say "Upload"
echo "(If it fails, the builds stay in $OUT: scripts/release.sh upload $V)"
upload "$V"
cat << EOF

Laki $V is a draft on $REPO. Read it and try a download, then:
  scripts/release.sh publish $V
EOF
