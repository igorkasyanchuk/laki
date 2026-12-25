#!/bin/bash
# npm run dmg (docs/release.md): the checks, the dependency audit, the version (minor +1) and its notes, the unpacked app
# built and smoke-tested (scripts/pack-smoke.sh: its daemon, CLI and hooks inside the bundle, a window), and only then
# the dmg, from that same app (--prepackaged): what was tested is what ships. A failed step stops it: exit non-zero,
# package.json, package-lock.json and the release notes as they were, no partial dmg, no smoke daemon left running.
# The checks and the audit run at once; so do the window's walk (npm run test:ui, on the build that was packaged) and the
# packaged app's smoke, each in a temp HOME and LAKI_HOME of its own, after the version moves (undo puts it back if
# either fails). LAKI_SKIP_AUDIT=1, LAKI_SKIP_SMOKE=1 and LAKI_SKIP_UI=1 skip those, loudly. macOS only (the Linux build: npm run pack:linux).
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT"
loud() { printf '\n\033[1;31m!!! %s\033[0m\n\n' "$*"; }
OUT=dist/release
APP=$ROOT/$OUT/$([ "$(uname -m)" = arm64 ] && echo mac-arm64 || echo mac)/Laki.app
V=
DONE=0
T=$(mktemp -d "${TMPDIR:-/tmp}/laki-dmg.XXXXXX")
T=$(cd "$T" && pwd -P) # as pack-smoke.sh's processes have it: lsof finds a socket (undo's pty.sock) by that very path
H=$T/smoke # pack-smoke's own HOME and LAKI_HOME (never ~/.laki)

# the checks and the dependency audit at once: both run to the end, both exit codes said, then either fails it
if [ "${LAKI_SKIP_AUDIT:-}" = 1 ]; then
  loud "LAKI_SKIP_AUDIT=1: the dependency audit is SKIPPED"
  npm run check || { rm -rf "$T"; exit 1; }
else
  npm run -s audit:deps > "$T/audit.log" 2>&1 &
  AUDIT=$!
  CHECK_CODE=0
  npm run check || CHECK_CODE=$?
  AUDIT_CODE=0
  wait "$AUDIT" || AUDIT_CODE=$?
  cat "$T/audit.log"
  if [ "$CHECK_CODE" != 0 ] || [ "$AUDIT_CODE" != 0 ]; then
    loud "no dmg: npm run check exited $CHECK_CODE, npm run audit:deps $AUDIT_CODE"
    rm -rf "$T"
    exit 1
  fi
fi

echo "The oldest security shortcuts (npm run debt -- --old):" # never fails the build
npm run -s debt -- --old 2> /dev/null | grep '  security  ' | head -3 || true
# the price table and the context windows (src/shared/prices.json, models.json; npm run prices): a warning past 30 days, never a failure
node -e 'for (const f of ["prices", "models"]) { const d = require(`./src/shared/${f}.json`).date; const n = Math.floor((Date.now() - Date.parse(d)) / 864e5); if (!(n <= 30)) console.log(`\x1b[33mWARNING: src/shared/${f}.json is ${n} days old (${d}): npm run prices, then check its diff\x1b[0m`) }' || true
# the agents' CLIs installed here newer than Laki was checked with (src/shared/agentTested.ts, npm run agent:tested): a warning, never a failure
node --experimental-strip-types --no-warnings scripts/agent-tested.ts --check || true
# the README's stills (docs/img, the newest commit that touched it): a warning past 30 days, never a failure
node -e 'const t = +require("child_process").execFileSync("git", ["log", "-1", "--format=%ct", "--", "docs/img"]); const n = Math.floor((Date.now() / 1e3 - t) / 86400); if (t && n > 30) console.log(`\x1b[33mWARNING: the README stills (docs/img) are ${n} days old: LAKI_DEMO_RICH=1 npm run test:ui, then commit them\x1b[0m`)' 2> /dev/null || true

# what the version and the notes were: put back unless the dmg is made (an edit to them meanwhile too, as release.sh does)
cp package.json package-lock.json docs/release-notes.md "$T/"
undo() {
  local code=$?
  set +e # errexit would stop the trap at its first failing command (a pkill that finds no terminal), before the files are put back
  [ -n "${UI:-}" ] && kill "$UI" 2> /dev/null # the window's walk, still going (a failure or ^C before its join)
  if [ -f "$H/data/daemon.json" ]; then # a smoke that failed before its own trap ran: its daemon, by the pid it wrote
    pid=$(node -p "require('$H/data/daemon.json').pid" 2> /dev/null || true)
    # only the bundle's own daemon (a stale file's pid may be another process's now)
    if [ -n "$pid" ] && ps -o command= -p "$pid" 2> /dev/null | grep -qF "$APP/Contents/Resources/app/out/main/daemon.js"; then kill "$pid" 2> /dev/null || true; fi
  fi
  for p in $(lsof -t "$H/data/pty.sock" 2> /dev/null); do pkill -P "$p" 2> /dev/null; kill "$p" 2> /dev/null; done # its pty host, its terminals with it
  if [ $DONE = 0 ]; then
    cp "$T/package.json" "$T/package-lock.json" . && cp "$T/release-notes.md" docs/
    [ -n "$V" ] && rm -f "$OUT/Laki-$V-"*.dmg "$OUT/Laki-$V-"*.dmg.blockmap
    echo "No dmg: the version and the release notes are as they were."
  fi
  rm -rf "$T"
  exit $code
}
trap undo EXIT

npm version minor --no-git-tag-version > /dev/null
V=$(node -p "require('./package.json').version")
node --experimental-strip-types --no-warnings scripts/notes.ts
echo "Laki $V"
npx electron-vite build # once: the window's walk below and the app are this build (the version and the notes in it)
npm run size
npx electron-builder --mac --dir --publish never "-c.directories.output=$OUT"

# the real window walked page by page and through the risky flows (scripts/ui-smoke.ts: out/, this build, in a temp HOME
# and LAKI_HOME of its own) and the packaged app's smoke (pack-smoke.sh, in $H) at once; both joined before the dmg
UI=
if [ "${LAKI_SKIP_UI:-}" = 1 ]; then
  loud "LAKI_SKIP_UI=1: the window is NOT smoke-tested (npm run test:ui)"
else
  echo "npm run test:ui: Laki's window shows on your screen for about half a minute (its output: $T/ui.log)"
  npm run test:ui > "$T/ui.log" 2>&1 &
  UI=$!
fi
SMOKE_CODE=0
if [ "${LAKI_SKIP_SMOKE:-}" = 1 ]; then
  loud "LAKI_SKIP_SMOKE=1: the packaged app is NOT smoke-tested: its daemon may not start"
else
  # the daemon's "who's calling" check wants a terminal: script gives it one (from a tool's shell too), its output in a log
  LOG=$T/smoke.log
  script -q "$LOG" bash -c 'APP="$1" bash scripts/pack-smoke.sh "$2"; echo $? > "$3"' _ "$APP" "$H" "$T/smoke.status" < /dev/null > /dev/null || true
  SMOKE_CODE=$(cat "$T/smoke.status" 2> /dev/null || echo 1)
fi
UI_CODE=0
if [ -n "$UI" ]; then wait "$UI" || UI_CODE=$?; UI_DONE=$UI; UI=; fi
if [ "$UI_CODE" != 0 ]; then
  tail -40 "$T/ui.log"
  loud "the window's smoke test failed: no dmg. Its screenshots: $ROOT/dist/ui-smoke"
fi
if [ "$SMOKE_CODE" != 0 ]; then
  tail -40 "$LOG"
  loud "the packaged app's smoke test failed: no dmg"
fi
[ "$UI_CODE" = 0 ] && [ "$SMOKE_CODE" = 0 ] || exit 1
[ -n "${UI_DONE:-}" ] && tail -3 "$T/ui.log"
[ "${LAKI_SKIP_SMOKE:-}" = 1 ] || tail -5 "$LOG"

npx electron-builder --mac dmg --prepackaged "$APP" --publish never "-c.directories.output=$OUT"
DONE=1
ls -la "$OUT/Laki-$V-"*.dmg
