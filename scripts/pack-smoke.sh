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
NODE_DIR=$(dirname "$(node -p process.execPath)") # before HOME moves (version managers)
# a folder of its own each run, or the one given (its caller's): one a killed run left something in, ended first; one in
# use by another, no run (scripts/smoke-home.ts; Linux runs in a new container)
own() { [ "$(uname)" = Linux ] || node --experimental-strip-types --no-warnings "$ROOT/scripts/smoke-home.ts" "$1" "$H"; }
if [ -z "$1" ] && [ "$(uname)" != Linux ]; then # the folders of the runs before, a new one each: a killed one's processes end too, one still at it keeps its own, one just starting too (no smoke.pid yet)
  for H in /tmp/laki-pack.??????; do [ -f "$H/smoke.pid" ] && own claim 2> /dev/null && { rm -rf "$H" || true; }; done
fi
H=${1:-$(mktemp -d /tmp/laki-pack.XXXXXX)}
own claim
rm -rf "$H" && mkdir -p "$H/repo"
H=$(cd "$H" && pwd -P) # as its processes have it (/private/tmp)
echo $$ > "$H/smoke.pid"
# polls until a command holds; the seconds over, or the daemon or the window gone meanwhile, says so and fails. An Intel
# build under Rosetta takes ten times as long as a native one, more beside Docker (docs/dev/release-from-laki.md)
SLOW=300
QUICK=5 # s, for what ends at once: a minute translated, its main process still busy starting
TRIES=1 EACH=$SLOW # goes at what a hook must tell, and s for each. A hook ends itself after 1 s (src/cli/hook.ts), and its
# start alone takes that long translated: one may tell nothing, so there it's tried again. A native build has one go
[ "$(uname)" = Linux ] || file -b "$BIN" | grep -q "$(uname -m)" || QUICK=60 TRIES=5 EACH=60 # -b: the type only, not a path with arm64 in it
# an emulated Linux (x64 on Apple silicon: Rosetta or qemu) has the emulator as every process's /proc/<pid>/exe (this
# shell's own: a process just started has its parent's for a moment, and a busy native machine read as emulated)
emulated() { [ "$(uname)" = Linux ] && [ "$(readlink "/proc/$$/exe")" != "$(readlink -f "$BASH")" ]; }
emulated && TRIES=5 EACH=60 # a hook's start: 0.5 s there on an idle Mac, not 0.03, and the arm64 tests run beside it
WHY= # why it failed: said as it happens and again after the logs (reap), as the callers show only the end
no() { WHY=$1; echo "$1"; return 1; }
waitfor() { # <seconds> <what> <command…>
  local s=$1 what=$2 t=$SECONDS p; shift 2
  until "$@" > /dev/null 2>&1; do
    for p in $DAEMON_PID $APP_PID; do kill -0 "$p" 2> /dev/null || { no "$what: not there, and process $p ended"; return 1; }; done
    [ $((SECONDS - t)) -lt "$s" ] || { no "$what: not there in $s s"; return 1; }
    sleep 0.2
  done
  echo "$what: after $((SECONDS - t)) s"
}
tries() { # <what> <command that holds once told> <command that asks for it, given the go's number>; 1: never told, 2: the asking failed, or the daemon or the window ended
  local i p
  for i in $(seq $TRIES); do
    WHY= # the go before's
    "$3" $i || return 2
    if waitfor $EACH "$1 (go $i of $TRIES at most)" "$2"; then return 0; fi
    for p in $DAEMON_PID $APP_PID; do kill -0 "$p" 2> /dev/null || return 2; done # ended: no use trying again, and laki would start another daemon
  done
  return 1
}
export HOME=$H LAKI_HOME=$H/data FAKE_LOG=$H/fake.log FAKE_TURN_MS=1500 SHELL=$ROOT/test/fakes/tsh
export PATH=$ROOT/test/fakes:$NODE_DIR:/usr/bin:/bin:/usr/sbin:/sbin
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t
cd "$H/repo" && git init -q -b main && echo hi > README.md && echo '{"setup":"echo setup-ran"}' > .laki.json && git add -A && git commit -qm init
# docs/dev/helper.md: the app's binary runs no JavaScript as node (an old launcher's call ends at once, with a word,
# never as a window: perl's alarm if it did), Laki Node does
# (Rosetta translates the whole of a new Intel build at its first start: 50 s and more)
OUT=$(ELECTRON_RUN_AS_NODE=1 perl -e "alarm $SLOW; exec @ARGV" "$BIN" -e 'console.log("ran" + "-as-node")' 2>&1 || true)
case $OUT in *ran-as-node*) echo "the app's binary still runs JavaScript as node (the runAsNode fuse is on)"; exit 1 ;; esac
[ "$(uname)" = Linux ] || case $OUT in *"doesn't run scripts"*) ;; *) echo "the app's binary as node didn't end with its word: $OUT"; exit 1 ;; esac
[ "$(ELECTRON_RUN_AS_NODE=1 "$NODEBIN" -e 'console.log("ran" + "-as-node")')" = ran-as-node ] || { echo "Laki Node doesn't run as node: $NODEBIN"; exit 1; }
echo "the app's binary runs no JavaScript as node; Laki Node does"
# Laki --version: its version, and gone with 0 at once ($QUICK), no window or daemon (src/main/single.ts' flag, before the single-instance lock)
V=$(perl -e "alarm $QUICK; exec @ARGV" "$BIN" --version $NOSB 2> /dev/null) || { echo "Laki --version didn't end with 0 within $QUICK s: $V"; exit 1; }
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
laki() { ELECTRON_RUN_AS_NODE=1 "$NODEBIN" "$RES/cli.js" "$@" || { WHY=${WHY:-laki $*: exit $?}; return 1; }; } # set -e ends it in here, where the ERR trap below doesn't hear it
# a Laki you work in may run from this very app, this terminal in it: not what's tried here (pgrep leaves its ancestors out)
WAS=$(ps -axo pid=,command= | grep -F "$APP/Contents/" | awk '{ print $1 }' | tr '\n' ',')
DAEMON_PID= APP_PID=
# a failed step (set -e) leaves no window, daemon or pty host behind (a running one stops the next release at its
# preflight); the pty host, which laki stop doesn't always end in time, by its socket, its terminals with it
# ponytail: a data folder whose pty.sock path is too long for a socket (proto.ts' sockPath) has it in the temp folder
reap() {
  local code=$?
  WHY=${WHY:-exit $code}
  set +e # a trap under set -e stops at its first failing command: kill with no APP_PID yet, laki stop with no daemon
  [ $code = 0 ] || dump
  [ -n "$APP_PID" ] && kill $APP_PID 2> /dev/null
  [ -f "$LAKI_HOME/daemon.json" ] && laki stop > /dev/null 2>&1 # not by $DAEMON_PID: one that died, the app or laki has started again
  for p in $(lsof -t "$LAKI_HOME/pty.sock" 2> /dev/null); do pkill -P "$p" 2> /dev/null; kill "$p" 2> /dev/null; done
  own end
  [ $code = 0 ] || echo "--- the smoke test failed: $WHY"
  true
}
# what a failure needs: the load, what runs, the logs' ends (the daemon's own is daemon.out: daemon.log has only the
# starts that found it running, one for each time it was too busy to answer in 1.5 s)
dump() {
  echo "--- failed after $SECONDS s in $H; $(uptime)"
  for p in $DAEMON_PID $APP_PID; do ps -o pid=,etime=,%cpu=,stat=,command= -p $p | cut -c1-160; done
  if [ -n "$DAEMON_PID" ] && kill -0 $DAEMON_PID 2> /dev/null; then # none running: laki would start one
    laki ls; for w in packed other1; do [ ! -d "$LAKI_HOME/worktrees/repo/$w" ] || { echo "--- $w's screen:"; laki screen $w | tail -n 15; }; done
  fi
  ls -la "$H/shot.png" "$H/notify.log" 2>&1
  for f in app.out data/app.log daemon.out data/daemon.log; do echo "--- $f:"; tail -n 30 "$H/$f" 2>&1; done
}
trap reap EXIT
trap 'WHY=${WHY:-line $LINENO: $BASH_COMMAND}' ERR # a command that failed with no word of its own
ELECTRON_RUN_AS_NODE=1 "$NODEBIN" "$RES/daemon.js" > "$H/daemon.out" 2>&1 &
DAEMON_PID=$!
waitfor $SLOW "the daemon" [ -f "$LAKI_HOME/daemon.json" ]
laki project add "$H/repo"
hello() { if [ $1 = 1 ]; then laki new repo --preset claude --name packed --prompt "hello from the bundle"; else laki send packed "hello from the bundle"; fi; }
answered() { laki ls | grep -q "○● claude"; } # ●: its turn's end came through the hook, not only a screen gone quiet
tries "the agent's answer" answered hello
laki ls
echo "--- hook command:"; grep -o '"command": "[^"]*hook idle' "$LAKI_HOME/claude-settings.json"
# docs/dev/helper.md: the hook on Laki Node, with a bundle id of its own (macOS), and how long a hook takes to start
grep -q "${NODEBIN#$APP/}" "$LAKI_HOME/claude-settings.json" || no "the hook doesn't run on Laki Node"
if [ "$(uname)" != Linux ]; then
  [ "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$APP/Contents/Frameworks/Laki Node.app/Contents/Info.plist")" != "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$APP/Contents/Info.plist")" ] || no 'Laki Node has the app'"'"'s bundle id'
  codesign --verify --deep --strict "$APP" || no "the app's signature doesn't verify"
fi
node -e 'const { spawnSync } = require("node:child_process"); const ms = []; for (let i = 0; i < 10; i++) { const s = process.hrtime.bigint(); const r = spawnSync(process.argv[1], [process.argv[2], "hook", "ping"], { env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" } }); if (r.status !== 0) throw new Error("hook ping: exit " + r.status); ms.push(Number(process.hrtime.bigint() - s) / 1e6) } console.log(`--- hook start on Laki Node, ms (10 runs, the median): ${ms.sort((a, b) => a - b)[5].toFixed(0)}`)' "$NODEBIN" "$RES/hook.js"
echo "--- screen:"; laki screen packed
# emulated: the daemon's peer check (clients.ts progOf) can't see the app is Laki, gives it no token, and no window means
# no notification. Said and skipped there; a real x64 machine checks it
# its own userData: Laki open on this Mac would hold the single-instance lock (the app would quit at once)
TTY=/dev/$(ps -o tty= -p "$(pgrep -f "fakes/claude .*$H/" | head -1)" | tr -d ' ')
[ -c "$TTY" ] || no "the agent has no terminal: $TTY"
SIZE=$(stty size < "$TTY")
$X "$BIN" $NOSB --user-data-dir="$H/userdata" --laki-capture="$H/shot.png" --laki-notify-log="$H/notify.log" > "$H/app.out" 2>&1 &
APP_PID=$!
waitfor $SLOW "the window's screenshot" [ -f "$H/shot.png" ]
# the page may still be on its splash then. It's connected once it draws the agent's terminal, which takes the pane's
# size: an ask before that is an event no window hears, and its notification never comes, however long it's waited for
drawn() { local now; now=$(stty size < "$TTY") && [ "$now" != "$SIZE" ]; } # a terminal that's gone has no size: not drawn
emulated || waitfor $SLOW "the window, connected" drawn
# its window, daemon and pty host have no file of your Laki's open (scripts/isolated.ts; a container has none)
[ "$(uname)" = Linux ] || node --experimental-strip-types --no-warnings "$ROOT/scripts/isolated.ts" --running="$APP" --but="$WAS" || no "the app under test isn't apart from your Laki (above)"
# an agent that asks in a workspace the window doesn't show: the app posts a notification (a finished turn doesn't on a
# new install, as this one is: core's NEW_DEFAULTS)
# (the window posts it if the state that shows the wait is there 0.8 s after the ask's event, useDaemon.ts' post: 40 ms
# natively, 1 to 8 s under Rosetta: another reason to try again there, in a new workspace)
menu() { laki new repo --preset claude --name "other$1" --prompt "menu" > /dev/null; }
asked() { grep -q '^{"title":"other' "$H/notify.log"; }
echo "--- notifications:"
if emulated; then TRIES=1 EACH=30; fi # none comes there: only that the workspace is made, and all still runs
TOLD=0; tries "the ask's notification" asked menu || TOLD=$?
if asked; then cat "$H/notify.log"
elif [ $TOLD = 1 ] && emulated; then WHY=; echo "skipped: emulated (a process's exe is $(readlink /proc/$$/exe)): the app gets no token here"
else exit 1
fi
# a second start on its userData hands over and ends at once (single.ts), the first left running. After the ask: the first
# one's main process answers it, and under Rosetta that's busy for a while as the window opens
S=$SECONDS; perl -e "alarm $QUICK; exec @ARGV" $X "$BIN" $NOSB --user-data-dir="$H/userdata" > /dev/null 2>&1 || no "a second start didn't hand over and end within $QUICK s"
kill -0 $APP_PID || no "a second start ended the first"
echo "a second start hands over: after $((SECONDS - S)) s"
sleep 0.5
grep -i refused "$H/daemon.out" || echo "no refused connections"
# About's licenses: a bundled package (react) and a shipped one (ws, npm ls's)
NOTICES=$RES/../renderer/THIRD_PARTY_NOTICES.txt
grep -q '^react@' "$NOTICES" && grep -q '^ws@' "$NOTICES" || no "no license notices in the app: $NOTICES"
echo "license notices in the app"
ls -la "$H/shot.png"
