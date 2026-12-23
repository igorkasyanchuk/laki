#!/bin/bash
# Memory with 3 workspaces x 2 tabs (fake claude + shell): the packaged app starts its daemon itself.
set -e
unset LAKI_TAB LAKI_TAB_TOKEN LAKI_TAB_TOKEN_FILE LAKI_HOOK LAKI_HOOK_FILE LAKI_WORKSPACE LAKI_DAEMON_PORT # run in a Laki tab: this world is no tab's (src/shared/env.ts leaveTab)
ROOT=$(cd "$(dirname "$0")/.." && pwd)
APP=${APP:-$ROOT/dist/$([ "$(uname -m)" = arm64 ] && echo mac-arm64 || echo mac)/Laki.app} # APP=…/dist/mac/Laki.app: the Intel build, under Rosetta
BIN="$APP/Contents/MacOS/Laki"
NODE_DIR=$(dirname "$(node -p process.execPath)")
H=${1:-/tmp/laki-mem}
rm -rf "$H" && mkdir -p "$H/repo"
export HOME=$H LAKI_HOME=$H/data SHELL=$ROOT/test/fakes/tsh FAKE_LOG=$H/fake.log
export PATH=$ROOT/test/fakes:$NODE_DIR:/usr/bin:/bin:/usr/sbin:/sbin
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t
cd "$H/repo" && git init -q -b main && echo hi > README.md && git add -A && git commit -qm init
laki() { ELECTRON_RUN_AS_NODE=1 "$APP/Contents/Frameworks/Laki Node.app/Contents/MacOS/Laki Node" "$APP/Contents/Resources/app/out/main/cli.js" "$@"; } # docs/dev/helper.md: the app binary runs no node
"$BIN" > "$H/app.out" 2>&1 &
APP_PID=$!
for i in $(seq 100); do [ -f "$LAKI_HOME/daemon.json" ] && break; sleep 0.1; done
sleep 1
laki project add "$H/repo" > /dev/null
for n in one two three; do laki new repo --name $n --preset claude --prompt "task $n" > /dev/null; laki tab $n > /dev/null; done
sleep 6
DPID=$(python3 -c "import json; print(json.load(open('$LAKI_HOME/daemon.json'))['pid'])")
rss() { ps -o rss= -p "$1" | awk '{printf "%.1f", $1/1024}'; }
echo "daemon (Electron as node, pid $DPID): $(rss $DPID) MB"
total=0
for p in $(pgrep -f "$APP/Contents" | grep -v "^$DPID$"); do
  kind=$(ps -o command= -p $p | sed -E 's/.*--type=([a-z-]+).*/\1/; s/.*MacOS\/Laki.*/main/' | cut -c1-20)
  echo "electron $kind (pid $p): $(rss $p) MB"
done
echo "agents/shells under the daemon (fake claude = node):"
# each tab: the login shell the daemon spawns, and what it runs
for c in $(pgrep -P $DPID); do
  for p in $c $(pgrep -P $c); do echo "  $(ps -o rss=,command= -p $p | awk '{printf "%.1f MB  %s %s", $1/1024, $2, $3}')"; done
done
laki ls
# idle CPU: the window closed (no client), the daemon alone for IDLE_S seconds (60); its own CPU time, not what it
# spawns (ps, lsof, git, gh: short-lived children)
kill $APP_PID || true
sleep 5
cpu() { ps -o time= -p "$1" | awk -F: '{ s = 0; for (i = 1; i <= NF; i++) s = s * 60 + $i; print s }'; }
c0=$(cpu $DPID); sleep "${IDLE_S:-60}"; c1=$(cpu $DPID)
echo "daemon idle CPU, no window, ${IDLE_S:-60} s: $(echo "$c0 $c1 ${IDLE_S:-60}" | awk '{ printf "%.2f%% (%.2f s)", ($2 - $1) / $3 * 100, $2 - $1 }')"
laki stop
