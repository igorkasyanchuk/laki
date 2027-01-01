#!/bin/bash
# The Linux build, in Docker (npm ci there gets node-pty's Linux binary): an AppImage in dist/linux, then the tests and
# scripts/pack-smoke.sh against it under Xvfb (the window's screenshot: dist/linux/shot.png). The tests as on the Mac:
# npm run test:release, a file that failed run once more alone, twice stops it, both said. ARCH=x64 for Intel/AMD
# (emulated on Apple silicon: slow); TESTS=0 skips the tests; LINUX_OUT: another folder than dist/linux (release.sh's
# two arches at once, each its own); LINUX_NAME: its container's name (release.sh's, to stop it). netcat: a bot's
# sandbox reaches laki mcp through nc (daemon/mcpBridge.ts); without it its tests hang now and then. Node 24: the app's
# (Electron 45's); Node 22's recursive fs.watch reads the whole folder again at each new file (2,000 of them: the daemon
# stopped 4 to 5 s, and a test's kept connection with it), which the app never does
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
ARCH=${ARCH:-$(uname -m | sed 's/x86_64/x64/; s/aarch64/arm64/')}
PLAT=linux/$([ "$ARCH" = x64 ] && echo amd64 || echo arm64)
docker build -q --platform "$PLAT" -t "laki-linux-$ARCH" - > /dev/null <<'EOF'
FROM node:24-trixie
RUN apt-get update && apt-get install -y --no-install-recommends git jq lsof procps netcat-openbsd xvfb xauth libnss3 libatk1.0-0 \
    libatk-bridge2.0-0 libcups2 libdrm2 libgtk-3-0 libgbm1 libasound2t64 libxss1 libxshmfence1 libxkbcommon0 libnotify4 \
  && rm -rf /var/lib/apt/lists/* && useradd -m t
EOF
OUT=${LINUX_OUT:-$ROOT/dist/linux}
mkdir -p "$OUT"
docker run --rm --name "${LINUX_NAME:-laki-linux-$ARCH-$$}" --platform "$PLAT" -e TESTS -e LAKI_RELEASE -v "$ROOT":/src:ro -v "$OUT":/out -v "laki-npm-$ARCH":/root/.npm \
  -v "laki-cache-$ARCH":/root/.cache "laki-linux-$ARCH" bash -c '
set -e
mkdir /w && cd /src && tar --exclude=./node_modules --exclude=./out --exclude=./dist --exclude=./.git -cf - . | tar xf - -C /w
cd /w && npm ci --no-audit --no-fund --loglevel=error > /dev/null && npx electron-vite build > /dev/null
# E143: its own exit code (a pipe to grep lost it), and the end of what it said; then an AppImage there is
code=0; npx electron-builder --linux AppImage --'$ARCH' --publish never > /tmp/builder.log 2>&1 || code=$?
grep -E "building|error" /tmp/builder.log || true
[ "$code" = 0 ] || { echo "electron-builder failed ($code), the end of its output:"; tail -n 40 /tmp/builder.log; exit "$code"; }
set -- dist/*.AppImage; [ -e "$1" ] || { echo "electron-builder said it was done and made no AppImage"; exit 1; }
cp dist/*.AppImage /out/
cp dist/*-linux*.yml /out/ 2> /dev/null || true # the updater feed (package.json build.publish): latest-linux.yml, latest-linux-arm64.yml
echo "--- smoke test"; script -qec "bash scripts/pack-smoke.sh /tmp/laki-pack" /dev/null < /dev/null; cp /tmp/laki-pack/shot.png /out/ # under a pty: docker run gives no terminal, and the daemon (S1) refuses a caller with none
[ "$TESTS" = 0 ] && exit
echo "--- tests (dist/linux/test.log)"; chown -R t /w; r=0; su t -c "git config --global user.name t && git config --global user.email t@t.invalid && npm run test:release" > /out/test.log 2>&1 || r=$?
grep -E "^(#|ℹ) (tests|pass|fail) |^not ok|^✖|failed: once more, alone$|^flaky: |^failed twice: " /out/test.log || true; exit $r # the summary (node:test spec: ℹ, TAP: #); none found is no failure, the code of npm run test:release is
'
ls -la "$OUT"
