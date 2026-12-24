#!/bin/bash
# Smoke test of the packaged app: its daemon and CLI run as node on Laki Node inside Laki.app (Electron's node,
# node-pty from the bundle), the app's own binary doesn't (its runAsNode fuse is off), fake agents report through the
# bundled hook command, then the app window connects (app://laki origin) and captures a screenshot. Temp home; nothing
# real is touched.
set -e
unset LAKI_TAB LAKI_TAB_TOKEN LAKI_TAB_TOKEN_FILE LAKI_HOOK LAKI_HOOK_FILE LAKI_WORKSPACE LAKI_DAEMON_PORT # run in a Laki tab: this world is no tab's (src/shared/env.ts leaveTab)
ROOT=$(cd "$(dirname "$0")/.." && pwd)
if [ "$(uname)" = Linux ]; then # a display from Xvfb; Chromium's sandbox wants a setuid helper or user namespaces
  APP=${APP:-$ROOT/dist/$([ "$(uname -m)" = aarch64 ] && echo linux-arm64-unpacked || echo linux-unpacked)}
  BIN="$APP/laki" NODEBIN="$APP/laki-node" RES="$APP/resources/app/out/main" X="xvfb-run -a" NOSB=--no-sandbox
else
  APP=${APP:-$ROOT/dist/$([ "$(uname -m)" = arm64 ] && echo mac-arm64 || echo mac)/Laki.app} # APP=…/dist/mac/Laki.app: the Intel build, under Rosetta
  BIN="$APP/Contents/MacOS/Laki" NODEBIN="$APP/Contents/Frameworks/Laki Node.app/Contents/MacOS/Laki Node" RES="$APP/Contents/Resources/app/out/main"
fi
H=${1:-/tmp/laki-pack}
NODE_DIR=$(dirname "$(node -p process.execPath)") # before HOME moves (version managers)
rm -rf "$H" && mkdir -p "$H/repo"
export HOME=$H LAKI_HOME=$H/data FAKE_LOG=$H/fake.log FAKE_TURN_MS=1500 SHELL=$ROOT/test/fakes/tsh
export PATH=$ROOT/test/fakes:$NODE_DIR:/usr/bin:/bin:/usr/sbin:/sbin
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t
cd "$H/repo" && git init -q -b main && echo hi > README.md && echo '{"setup":"echo setup-ran"}' > .laki.json && git add -A && git commit -qm init
# docs/dev/helper.md: the app's binary runs no JavaScript as node (an old launcher's call ends at once, with a word,
# never as a window: perl's alarm if it did), Laki Node does
# (90 s: Rosetta translates the whole of a new Intel build at its first start)
OUT=$(ELECTRON_RUN_AS_NODE=1 perl -e 'alarm 90; exec @ARGV' "$BIN" -e 'console.log("ran" + "-as-node")' 2>&1 || true)
case $OUT in *ran-as-node*) echo "the app's binary still runs JavaScript as node (the runAsNode fuse is on)"; exit 1 ;; esac
[ "$(uname)" = Linux ] || case $OUT in *"doesn't run scripts"*) ;; *) echo "the app's binary as node didn't end with its word: $OUT"; exit 1 ;; esac
[ "$(ELECTRON_RUN_AS_NODE=1 "$NODEBIN" -e 'console.log("ran" + "-as-node")')" = ran-as-node ] || { echo "Laki Node doesn't run as node: $NODEBIN"; exit 1; }
echo "the app's binary runs no JavaScript as node; Laki Node does"
# Laki --version: its version, and gone with 0 within 5 s, no window or daemon (src/main/single.ts' flag, before the single-instance lock)
V=$(perl -e 'alarm 5; exec @ARGV' "$BIN" --version $NOSB 2> /dev/null) || { echo "Laki --version didn't end with 0 within 5 s: $V"; exit 1; }
[ "$V" = "Laki $(node -p "require('$ROOT/package.json').version")" ] || { echo "Laki --version said: $V"; exit 1; }
echo "$V"
# the talk key's on-device engine (native/laki-speech.swift): built in by after-pack when swiftc was there
if [ "$(uname)" = Darwin ]; then
  SPEECH="$APP/Contents/MacOS/laki-speech"
  if [ -x "$SPEECH" ]; then
    "$SPEECH" --version 2>/dev/null | grep -q '"version"' || { echo "laki-speech doesn't print its version: $SPEECH"; exit 1; }
    echo "laki-speech: $("$SPEECH" --version 2>/dev/null)"
  else
    echo "laki-speech: not in this build (no swiftc at pack): the talk key has Cloud only"
  fi
  HAPTIC="$APP/Contents/MacOS/laki-haptic" # the trackpad's taps (native/laki-haptic.swift)
  if [ -x "$HAPTIC" ]; then
    "$HAPTIC" --version 2>/dev/null | grep -q '"version"' || { echo "laki-haptic doesn't print its version: $HAPTIC"; exit 1; }
    echo "laki-haptic: $("$HAPTIC" --version 2>/dev/null)"
  else
    echo "laki-haptic: not in this build (no swiftc at pack): no trackpad taps"
  fi
  MODEL="$APP/Contents/MacOS/laki-model" # quick asks on Apple's model (native/laki-model.swift)
  if [ -x "$MODEL" ]; then
    echo '{"op":"status"}' | "$MODEL" 2>/dev/null | grep -q '"state"' || { echo "laki-model doesn't say its state: $MODEL"; exit 1; }
    echo "laki-model: $(echo '{"op":"status"}' | "$MODEL" 2>/dev/null)"
  else
    echo "laki-model: not in this build (no macOS 26 SDK at pack): no quick asks on Apple's model"
  fi
fi
laki() { ELECTRON_RUN_AS_NODE=1 "$NODEBIN" "$RES/cli.js" "$@"; }
# a Laki you work in may run from this very app, this terminal in it: not what's tried here (pgrep leaves its ancestors out)
WAS=$(ps -axo pid=,command= | grep -F "$APP/Contents/" | awk '{ print $1 }' | tr '\n' ',')
ELECTRON_RUN_AS_NODE=1 "$NODEBIN" "$RES/daemon.js" > "$H/daemon.out" 2>&1 &
APP_PID=
# a failed step (set -e) leaves no window, daemon or pty host behind (a running one stops the next release at its
# preflight); the pty host, which laki stop doesn't always end in time, by its socket, its terminals with it
# ponytail: a data folder whose pty.sock path is too long for a socket (proto.ts' sockPath) has it in the temp folder
reap() {
  set +e # a trap under set -e stops at its first failing command: kill with no APP_PID yet, laki stop with no daemon
  [ -n "$APP_PID" ] && kill $APP_PID 2> /dev/null
  laki stop > /dev/null 2>&1
  for p in $(lsof -t "$LAKI_HOME/pty.sock" 2> /dev/null); do pkill -P "$p" 2> /dev/null; kill "$p" 2> /dev/null; done
  true
}
trap reap EXIT
for i in $(seq 600); do [ -f "$LAKI_HOME/daemon.json" ] && break; sleep 0.1; done # a minute at most: an Intel build under Rosetta, Docker beside it
laki project add "$H/repo"
laki new repo --preset claude --name packed --prompt "hello from the bundle"
for i in $(seq 100); do laki ls | grep -q "○● claude" && break; sleep 0.1; done
laki ls
echo "--- hook command:"; grep -o '"command": "[^"]*hook idle' "$LAKI_HOME/claude-settings.json"
# docs/dev/helper.md: the hook on Laki Node, with a bundle id of its own (macOS), and how long a hook takes to start
grep -q "${NODEBIN#$APP/}" "$LAKI_HOME/claude-settings.json" || { echo "the hook doesn't run on Laki Node"; exit 1; }
if [ "$(uname)" != Linux ]; then
  [ "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$APP/Contents/Frameworks/Laki Node.app/Contents/Info.plist")" != "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$APP/Contents/Info.plist")" ] || { echo 'Laki Node has the app'"'"'s bundle id'; exit 1; }
  codesign --verify --deep --strict "$APP" || { echo "the app's signature doesn't verify"; exit 1; }
fi
node -e 'const { spawnSync } = require("node:child_process"); const ms = []; for (let i = 0; i < 10; i++) { const s = process.hrtime.bigint(); const r = spawnSync(process.argv[1], [process.argv[2], "hook", "ping"], { env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" } }); if (r.status !== 0) throw new Error("hook ping: exit " + r.status); ms.push(Number(process.hrtime.bigint() - s) / 1e6) } console.log(`--- hook start on Laki Node, ms (10 runs, the median): ${ms.sort((a, b) => a - b)[5].toFixed(0)}`)' "$NODEBIN" "$RES/hook.js"
echo "--- screen:"; laki screen packed
# its own userData: Laki open on this Mac would hold the single-instance lock (the app would quit at once)
$X "$BIN" $NOSB --user-data-dir="$H/userdata" --laki-capture="$H/shot.png" --laki-notify-log="$H/notify.log" > "$H/app.out" 2>&1 &
APP_PID=$!
for i in $(seq 100); do [ -f "$H/shot.png" ] && break; sleep 0.1; done
# a second start on its userData hands over and ends at once (single.ts), the first left running
S=$(date +%s); $X "$BIN" $NOSB --user-data-dir="$H/userdata" > /dev/null 2>&1
[ $(($(date +%s) - S)) -le 4 ] && kill -0 $APP_PID || { echo "a second start didn't hand over and end at once"; exit 1; }
echo "a second start hands over"
# its window, daemon and pty host have no file of your Laki's open (scripts/isolated.ts; a container has none)
[ "$(uname)" = Linux ] || node --experimental-strip-types --no-warnings "$ROOT/scripts/isolated.ts" --running="$APP" --but="$WAS" || { echo "the app under test isn't apart from your Laki (above)"; exit 1; }
# an agent that asks in a workspace the window doesn't show: the app posts a notification (a finished turn doesn't on a
# new install, as this one is: core's NEW_DEFAULTS)
laki new repo --preset claude --name other --prompt "menu" > /dev/null
for i in $(seq 300); do [ -s "$H/notify.log" ] && break; sleep 0.1; done # 30 s: an emulated x64 beside the arm64 tests took over 10
echo "--- notifications:"
# an emulated Linux (x64 on Apple silicon: Rosetta or qemu) has the emulator as every process's /proc/<pid>/exe: the
# daemon's peer check (clients.ts progOf) can't see the app is Laki, gives it no token, and no window means no
# notification. Said and skipped there; a real x64 machine checks it
emulated() { [ "$(uname)" = Linux ] || return 1; sleep 3 & local p=$! e; e=$(readlink "/proc/$p/exe"); kill $p 2> /dev/null; [ "$e" != "$(readlink -f "$(command -v sleep)")" ]; }
if [ -s "$H/notify.log" ]; then cat "$H/notify.log"
elif emulated; then echo "skipped: emulated (a process's exe is $(sleep 3 & readlink /proc/$!/exe)): the app gets no token here"
else echo "none in 30 s"; laki ls; laki screen other | tail -n 15; echo "--- app:"; tail -n 30 "$H/app.out"; echo "--- daemon:"; tail -n 30 "$LAKI_HOME/daemon.log"; exit 1
fi
sleep 0.5
grep -i refused "$H/daemon.out" || echo "no refused connections"
# About's licenses: a bundled package (react) and a shipped one (ws, npm ls's)
NOTICES=$RES/../renderer/THIRD_PARTY_NOTICES.txt
grep -q '^react@' "$NOTICES" && grep -q '^ws@' "$NOTICES" || { echo "no license notices in the app: $NOTICES"; exit 1; }
echo "license notices in the app"
ls -la "$H/shot.png"
