import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { fileURLToPath } from 'node:url'
import { tmp } from './tmp.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const a = 'a'.repeat(64)
const b = 'b'.repeat(64)
const caskOf = (t: TestContext, sums: string) => {
  const f = join(tmp(t, 'cask'), 'SHA256SUMS.txt')
  writeFileSync(f, sums)
  return spawnSync('bash', ['scripts/release.sh', 'cask', 'v1.2.3', f], { cwd: root, encoding: 'utf8' })
}

test("the Homebrew tap's cask: both Macs, Apple silicon only, none without an arm64 dmg", t => {
  const cask = (sums: string) => caskOf(t, sums)
  const both = cask(`${a}  Laki-1.2.3-arm64.dmg\n${b}  Laki-1.2.3-x64.dmg\n${b}  Laki-1.2.3-arm64.zip\n`)
  assert.equal(both.status, 0, both.stderr)
  assert.match(both.stdout, /^cask "laki" do\n {2}arch arm: "arm64", intel: "x64"\n\n {2}version "1\.2\.3"\n/)
  assert.ok(both.stdout.includes(`sha256 arm:   "${a}",\n         intel: "${b}"\n`))
  assert.ok(both.stdout.includes('/laki-releases/releases/download/v#{version}/Laki-#{version}-#{arch}.dmg"'))
  assert.doesNotMatch(both.stdout, /depends_on arch/)

  const arm = cask(`${a}  Laki-1.2.3-arm64.dmg\n`)
  assert.equal(arm.status, 0, arm.stderr)
  assert.ok(arm.stdout.includes(`  sha256 "${a}"\n`))
  assert.ok(arm.stdout.includes('Laki-#{version}-arm64.dmg"'))
  assert.ok(arm.stdout.includes('  depends_on arch: :arm64\n  depends_on macos: ">= :ventura"\n'))
  assert.match(arm.stdout, /auto_updates true/)
  assert.match(arm.stdout, /uninstall quit: "dev\.laki\.app"/)

  assert.equal(cask(`${b}  Laki-1.2.3-x64.dmg\n`).status, 1)
})

test('E82: after a release with no Intel build, the cask keeps Intel at the newest version that has one', t => {
  const d = tmp(t, 'cask2')
  const sums = (v: string, s: string) => (f => (writeFileSync(f, s), f))(join(d, v))
  const now = sums('1.3.0', `${a}  Laki-1.3.0-arm64.dmg\n`)
  const r = spawnSync('bash', ['scripts/release.sh', 'cask', '1.3.0', now, 'v1.2.0', sums('1.2.0', `${a}  Laki-1.2.0-arm64.dmg\n${b}  Laki-1.2.0-x64.dmg\n`)], { cwd: root, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /^cask "laki" do\n {2}arch arm: "arm64", intel: "x64"\n\n {2}on_arm do\n {4}version "1\.3\.0"\n {4}sha256 "a{64}"\n {2}end\n {2}on_intel do\n {4}version "1\.2\.0"\n {4}sha256 "b{64}"\n {2}end\n\n {2}url "[^"]*\/v#\{version\}\/Laki-#\{version\}-#\{arch\}\.dmg"/)
  assert.doesNotMatch(r.stdout, /depends_on arch/)
  // an Intel version whose checksums don't have its dmg: refused, never a cask with a hole
  assert.equal(spawnSync('bash', ['scripts/release.sh', 'cask', '1.3.0', now, '1.2.0', now], { cwd: root }).status, 1)
})

test('E82: README, install.md and guide.md name one release for an Intel Mac by its tag; notes.ts moves them for a version that has one', t => {
  const docs = ['README.md', 'docs/install.md', 'docs/guide.md']
  const link = /\[Laki ([\d.]+) for Intel Macs\]\(https:\/\/github\.com\/igorkasyanchuk\/laki-releases\/releases\/tag\/v([\d.]+)\)/g
  const named = (dir: string) => docs.map(f => [...readFileSync(join(dir, f), 'utf8').matchAll(link)].flatMap(m => [m[1], m[2]]))
  const now = named(root)
  assert.ok(now.every(x => x.length === 2 && x[0] === x[1] && x[0] === now[0][0]), JSON.stringify(now))
  const d = tmp(t, 'stamp')
  mkdirSync(join(d, 'docs'))
  writeFileSync(join(d, 'package.json'), '{"version":"9.10.0"}')
  for (const f of [...docs, 'docs/release-notes.md']) cpSync(join(root, f), join(d, f))
  const stamp = (...f: string[]) => assert.equal(spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', join(root, 'scripts/notes.ts'), ...f], { cwd: d }).status, 0)
  stamp()
  assert.deepEqual(named(d), now, 'no Intel build: they stay')
  stamp(...docs)
  assert.deepEqual(named(d), docs.map(() => ['9.10.0', '9.10.0']))
})

test("package-lock.json: the build tools' packages at their fixed versions (S115, docs/release.md)", () => {
  const { packages } = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')) as { packages: Record<string, { version?: string }> }
  const num = (v: string) => v.split('.').reduce((n, x) => n * 1000 + parseInt(x, 10), 0)
  for (const [name, from, fixed] of [['tar', 0, '8.2.3'], ['js-yaml', 4, '4.3.3'], ['minimatch', 7, '11.0.25'], ['glob', 9, '15.0.14']] as const) {
    const at = Object.entries(packages).filter(([p, x]) => p.endsWith(`node_modules/${name}`) && parseInt(x.version ?? '', 10) >= from)
    assert.ok(at.length, `${name} is in the lock file (gone: drop its override and this row)`)
    for (const [p, x] of at) assert.ok(num(x.version!) >= num(fixed), `${p} ${x.version}: ${fixed} or later`)
  }
})

test('the dependency audit (scripts/audit.ts auditOf): a high production advisory fails, allowed passes, an expired allowance fails and is named, moderate ones warn', async () => {
  const { auditOf } = await import('../scripts/audit.ts')
  const adv = (name: string, severity: string, ghsa: string) => ({ name, severity, via: [{ source: 1, name, title: `${name} is bad`, url: `https://github.com/advisories/${ghsa}`, severity }], nodes: [`node_modules/${name}`], fixAvailable: { name, version: '9.9.9' } })
  const npm = { vulnerabilities: { ws: adv('ws', 'high', 'GHSA-aaaa-bbbb-cccc'), qs: adv('qs', 'moderate', 'GHSA-dddd-eeee-ffff'), dep: { name: 'dep', severity: 'high', via: ['ws'] } } }
  const now = Date.parse('2026-11-18')
  const plain = auditOf(npm, [], now)
  assert.deepEqual(plain.fail.map(f => [f.package, f.id, f.severity, f.fixed]), [['ws', 'GHSA-aaaa-bbbb-cccc', 'high', 'ws@9.9.9']], 'a via by name is its dependency’s, listed once')
  assert.deepEqual(plain.warn.map(f => f.package), ['qs'], 'moderate: a warning')
  const allowed = auditOf(npm, [{ id: 'GHSA-aaaa-bbbb-cccc', package: 'ws', reason: 'not reachable', until: '2026-12-31' }], now)
  assert.deepEqual([allowed.fail, allowed.expired], [[], []])
  const old = { id: 'GHSA-aaaa-bbbb-cccc', package: 'ws', reason: 'not reachable', until: '2026-11-01' }
  const expired = auditOf(npm, [old], now)
  assert.deepEqual([expired.fail.map(f => f.package), expired.expired], [['ws'], [old]])
  assert.deepEqual(auditOf(npm, [{ ...old, package: 'qs', until: '2027-01-01' }], now).fail.length, 1, 'an allowance is for its package')
})

test('the window is a gate: release.sh runs npm run test:ui before signing, dmg.sh beside pack-smoke before the dmg, LAKI_SKIP_UI=1 skips it loudly', () => {
  const release = readFileSync(join(root, 'scripts/release.sh'), 'utf8')
  const dmg = readFileSync(join(root, 'scripts/dmg.sh'), 'utf8')
  for (const [name, s, at, before] of [['release.sh', release, 'npm run test:ui ||', 'npx electron-builder --mac dmg zip'], ['dmg.sh', dmg, 'npm run test:ui >', 'npx electron-builder --mac dmg']] as const) {
    const ui = s.indexOf(at)
    assert.ok(ui > 0, `${name} runs npm run test:ui, its failure stopping it`)
    assert.ok(ui < s.indexOf(before), `${name}: test:ui before ${before}`)
    assert.match(s, /"\$\{LAKI_SKIP_UI:-\}" = 1 \]; then\n\s+(loud "|printf '\\n\\033\[1;31m!!! )LAKI_SKIP_UI=1: the window is NOT smoke-tested/, `${name}: LAKI_SKIP_UI=1 skips it, loudly`)
    assert.match(s, /shows on your screen for about half a minute/, `${name} says the window will show`)
    assert.match(s, /dist\/ui-smoke/, `${name} says where the screenshots are`)
  }
  assert.ok(release.indexOf('npm run build\n') < release.indexOf('npm run test:ui ||'), 'release.sh: the build first')
  assert.ok(dmg.indexOf('npm run check') < dmg.indexOf('npm run test:ui >'), 'dmg.sh: after check')
  assert.ok(dmg.indexOf('npx electron-builder --mac --dir') < dmg.indexOf('npm run test:ui >'), 'dmg.sh: on the build it packed')
  // dmg.sh: the walk in the background beside pack-smoke, both joined and either failing stops it, before the dmg
  const join2 = dmg.indexOf('wait "$UI" || UI_CODE=$?')
  assert.ok(dmg.indexOf('UI=$!') < dmg.indexOf('bash scripts/pack-smoke.sh "$2"') && dmg.indexOf('bash scripts/pack-smoke.sh "$2"') < join2, 'dmg.sh: test:ui runs while pack-smoke does')
  assert.ok(join2 < dmg.indexOf('[ "$UI_CODE" = 0 ] && [ "$SMOKE_CODE" = 0 ] || exit 1') && dmg.indexOf('|| exit 1') < dmg.indexOf('npx electron-builder --mac dmg'), 'dmg.sh: both joined before the dmg')
  // the checks and the audit at once, both exit codes judged
  assert.ok(dmg.indexOf('npm run -s audit:deps > "$T/audit.log" 2>&1 &') < dmg.indexOf('npm run check || CHECK_CODE=$?') && dmg.indexOf('wait "$AUDIT" || AUDIT_CODE=$?') > dmg.indexOf('npm run check || CHECK_CODE=$?'), 'dmg.sh: audit:deps beside check')
  // dmg.sh builds once: the version and the notes move first (undo puts them back on a failure), then the walk on that build
  assert.equal(dmg.match(/npx electron-vite build/g)?.length, 1, 'dmg.sh: one build')
  assert.ok(dmg.indexOf('trap undo EXIT') < dmg.indexOf('npm version minor') && dmg.indexOf('scripts/notes.ts') < dmg.indexOf('npx electron-vite build'), 'dmg.sh: the bump undone on a failure, before the build')
})

// the script's own lines, run with an npm that fails: under its set -e a failed one once ended before its code was written
test("release.sh: a failed audit or evals stops the release, one that was killed too; both passed: it goes on", t => {
  const sh = readFileSync(join(root, 'scripts/release.sh'), 'utf8')
  const from = sh.indexOf('BG=$(mktemp'), end = 'rm -rf "$BG"\nelse skipped'
  const part = sh.slice(from, sh.indexOf(end, from)) + 'rm -rf "$BG"\necho went on\n'
  assert.ok(from > 0 && part.includes('audit.code') && part.includes('eval.code'))
  const bin = tmp(t, 'npm')
  writeFileSync(join(bin, 'npm'), '#!/bin/sh\ncase "$*" in *audit:deps*) r=$AUDIT;; *eval:ai*) r=$EVAL;; *test:release*) sleep 1; r=$TESTS;; *) r=0;; esac\n[ "$r" = killed ] && kill -9 $PPID\nexit $r\n', { mode: 0o755 })
  writeFileSync(join(bin, 'node'), '#!/bin/sh\n[ "$TESTS" = 0 ] && echo tests: passed\n', { mode: 0o755 }) // the stamp's: no test run, unless they're to fail
  writeFileSync(join(bin, 'git'), '#!/bin/sh\n[ "$1" != rev-parse ] || echo tree\n', { mode: 0o755 }) // linux.sh's copy has no .git
  const run = (AUDIT: string, EVAL: string, TESTS = '0') => {
    const { LAKI_SKIP_AUDIT: _a, LAKI_SKIP_EVAL: _e, ...env } = process.env
    const r = spawnSync('bash', ['-c', `set -eo pipefail\nROOT=. RETEST=0\n${sh.match(/^(say|die)\(\) .*$/gm)!.join('\n')}\n${sh.match(/^retried\(\) \{\n[\s\S]*?\n\}\n/m)![0]}${part}`], { cwd: root, encoding: 'utf8', env: { ...env, PATH: `${bin}:${process.env.PATH}`, TMPDIR: bin, OPENROUTER_API_KEY: 'fake-key', AUDIT, EVAL, TESTS } })
    return [r.status, r.stdout.includes('went on'), /(the dependency audit|Laki AI's evals|the tests) failed/.exec(r.stderr)?.[1]]
  }
  assert.deepEqual(run('0', '0'), [0, true, undefined])
  for (const bad of ['1', 'killed']) {
    assert.deepEqual(run(bad, '0'), [1, false, 'the dependency audit'], `the audit: ${bad}`)
    assert.deepEqual(run('0', bad), [1, false, "Laki AI's evals"], `the evals: ${bad}`)
  }
  assert.deepEqual(run('0', '0', '1'), [1, false, 'the tests'], 'the tests failed, both done by then: said so all the same')
})

test("release.sh: the audit and Laki AI's evals beside the tests, judged after them; both Linux arches at once, each in its own folder", () => {
  const release = readFileSync(join(root, 'scripts/release.sh'), 'utf8')
  const tests = release.indexOf('npm run test:release --')
  assert.ok(tests > 0)
  for (const [what, line] of [['audit', 'LAKI_AUDIT_STRICT=1 npm run audit:deps > "$BG/audit.log"'], ['eval', 'npm run eval:ai -- --release --model "$EVAL_MODEL" > "$BG/eval.log"']]) {
    assert.ok(release.indexOf(line) > 0 && release.indexOf(line) < tests, `${what} started before the tests`)
    assert.ok(release.indexOf(`[ "$(cat "$BG/${what}.code")" = 0 ] || die`, tests) > tests, `${what}'s failure stops the release, after the tests`)
  }
  assert.ok(release.indexOf('[ ${#bg[@]} = 0 ] || wait') > tests && release.indexOf('[ ${#bg[@]} = 0 ] || wait') < release.indexOf('say "Version"'), 'waited for before the version moves')
  assert.match(release, /LINUX_OUT=\$ROOT\/dist\/linux-\$a bash scripts\/linux\.sh > "dist\/linux-\$a\.log" 2>&1\) & lp\+=\(\$!\)/)
  // Linux in the background as macOS signing begins (after test:ui and the sheet), waited for before npm run mem; a
  // failure on the way stops it (the EXIT trap), its containers by name
  const sign = release.indexOf('npx electron-builder --mac dmg zip')
  assert.ok(release.indexOf('npm run test:sheet;') < release.indexOf('  linuxStart #') && release.indexOf('  linuxStart #') < sign, 'started after the sheet, before signing')
  assert.ok(sign < release.indexOf('  linuxWait #') && release.indexOf('  linuxWait #') < release.indexOf('npm run mem ||'), 'waited for before mem')
  assert.match(release, /trap 'linuxStop; undo' EXIT/)
  assert.match(release, /docker kill "laki-release-\$a-\$\$"/)
  assert.match(release, /LINUX_NAME=laki-release-\$a-\$\$ /)
  assert.match(readFileSync(join(root, 'scripts/linux.sh'), 'utf8'), /docker run --rm --name "\$\{LINUX_NAME:-laki-linux-\$ARCH-\$\$\}"/)
  assert.ok(release.indexOf('linuxStart\nlinuxWait\n') > release.indexOf('npm run mem ||'), 'no Mac build: Linux after the Mac part')
  assert.match(release, /\[ -z "\$LSTARTED" \] \|\| return 0\n  LSTARTED=1/, "once: with a Mac build, the end's linuxStart doesn't build Linux again")
  // the first load's size, right after the build, as dmg.sh
  assert.ok(release.indexOf('npm run build\n') < release.indexOf('npm run size ||') && release.indexOf('npm run size ||') < release.indexOf('npm run test:ui ||'), 'size after the build')
  const linux = readFileSync(join(root, 'scripts/linux.sh'), 'utf8')
  assert.match(linux, /OUT=\$\{LINUX_OUT:-\$ROOT\/dist\/linux\}/)
  // its tests as the Mac's: a file that failed once more alone, twice stops it (its exit code), both in its log
  assert.match(linux, /&& npm run test:release" > \/out\/test\.log 2>&1 \|\| r=\$\?/)
  const shown = new RegExp(/grep -E "([^"]+)" \/out\/test\.log \|\| true; exit \$r/.exec(linux)![1])
  for (const l of ['ℹ fail 1', '✖ a test (3ms)', 'test/a.test.ts failed: once more, alone', 'flaky: test/a.test.ts', 'failed twice: test/a.test.ts test/b.test.ts']) assert.match(l, shown, l)
})

test('memory is a gate: release.sh runs npm run mem on its own build after electron-builder, LAKI_SKIP_MEM=1 skips it loudly', () => {
  const release = readFileSync(join(root, 'scripts/release.sh'), 'utf8')
  const mem = release.indexOf('npm run mem ||')
  assert.ok(mem > 0, 'release.sh runs npm run mem, its failure stopping it')
  assert.ok(release.indexOf('npx electron-builder --mac dmg zip') < mem, 'after the build')
  assert.match(release, /APP=\$ROOT\/\$OUT\/\$HOSTMAC\/Laki\.app npm run mem/, "this Mac's build")
  assert.match(release, /"\$\{LAKI_SKIP_MEM:-\}" = 1 \]; then\n\s+printf '\\n\\033\[1;31m!!! LAKI_SKIP_MEM=1: the memory budget is NOT checked/, 'LAKI_SKIP_MEM=1 skips it, loudly')
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  assert.match(pkg.scripts.mem, /scripts\/mem\.ts/)
  for (const k of ['daemon', 'renderer', 'ptyhost']) assert.ok(pkg.lakiMem?.[k] > 0, `lakiMem.${k}`)
})

test('E113: the contact sheet only with --sheet or LAKI_WITH_SHEET=1, after test:ui and before signing; it asks nothing and stops nothing; test:ui stays', t => {
  const release = readFileSync(join(root, 'scripts/release.sh'), 'utf8')
  const sheet = release.indexOf('npm run test:sheet;')
  assert.ok(release.indexOf('npm run test:ui ||') < sheet && sheet < release.indexOf('npx electron-builder --mac dmg zip'), 'after test:ui, before electron-builder')
  assert.match(release, /npm run test:ui \|\| die /, 'the window walk still stops a release')
  // the block itself, with a fake npm: off, on, changed pages, a sheet that fails
  const block = release.slice(release.indexOf('  if [ $SHEET = 1 ]; then'), release.indexOf("  else skipped \"the build, its size"))
  assert.doesNotMatch(release, /askRun|Looked at the sheet/)
  assert.doesNotMatch(block, /\bread\b|\bdie\b/)
  const args = release.slice(release.indexOf('BUMP=minor UPLOAD=1'), release.indexOf('case $BUMP in'))
  const go = (home: string, a: string[], env: Record<string, string> = {}, npm = 'echo changed: 6 of 323') =>
    spawnSync('bash', ['-c', `set -eo pipefail; ROOT=${home}; cd ${home}; SHEETS=${home}/sheet; V=1.2.3; say() { echo "== $*"; }; mark() { echo "mark $1"; }; apart() { :; }; die() { echo "died: $*"; exit 1; }; npm() { ${npm}; }\n${args}\n${block}\necho on it goes`, 'x', ...a], { encoding: 'utf8', input: '', env: { PATH: process.env.PATH, ...env } })
  const home = tmp(t, 'sheet-block')
  assert.equal(go(home, []).stdout, 'on it goes\n', 'off by default')
  for (const r of [go(home, ['--sheet']), go(home, [], { LAKI_WITH_SHEET: '1' })]) {
    assert.match(r.stdout, /mark sheet[\s\S]*changed: 6 of 323[\s\S]*The sheet: .*index\.html\non it goes/, r.stdout + r.stderr)
  }
  writeFileSync(join(home, 'sheet/base/version'), 'v1.2.0')
  assert.match(go(home, ['--sheet']).stdout, /Against v1\.2\.0's pictures/)
  const bad = go(home, ['--sheet'], {}, 'return 1')
  assert.deepEqual([bad.status, /did not run: the release goes on/.test(bad.stdout), bad.stdout.endsWith('on it goes\n')], [0, true, true])
})

test("publish's sheetKeep: the release's pictures replace the baseline; none kept, the baseline stays", t => {
  const home = tmp(t, 'sheets')
  const fn = readFileSync(join(root, 'scripts/release.sh'), 'utf8').match(/^sheetKeep\(\) \{\n[\s\S]*?\n\}\n/m)![0]
  const keep = (v: string) => spawnSync('bash', ['-c', `SHEETS=${home}/sheet\n${fn}sheetKeep ${v}`], { encoding: 'utf8' })
  const sheet = join(home, 'sheet')
  for (const [d, f] of [['base', 'old.png'], ['1.2.3', 'a.png'], ['1.2.3', 'b.png']]) {
    spawnSync('mkdir', ['-p', join(sheet, d)])
    writeFileSync(join(sheet, d, f), 'x')
  }
  const r = keep('1.2.3')
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /Contact sheet baseline: v1\.2\.3's/)
  assert.deepEqual(readdirSync(join(sheet, 'base')).sort(), ['a.png', 'b.png', 'version'], 'the release pictures, the old ones gone')
  assert.equal(readFileSync(join(sheet, 'base/version'), 'utf8'), 'v1.2.3\n')
  assert.ok(!existsSync(join(sheet, '1.2.3')))
  const none = keep('1.2.4')
  assert.equal(none.status, 0)
  assert.equal(none.stdout, '', 'nothing to say')
  assert.deepEqual(readdirSync(join(sheet, 'base')).sort(), ['a.png', 'b.png', 'version'])
})

test("publish's tidy: other published releases' builds go from every worktree's dist/release; this one's and a draft's stay; gh failing removes nothing", t => {
  const dir = tmp(t, 'tidy')
  const fn = readFileSync(join(root, 'scripts/release.sh'), 'utf8').match(/^tidy\(\) \{\n[\s\S]*?\n\}\n/m)![0]
  const main = join(dir, 'repo')
  const other = join(dir, 'wt')
  const git = (...a: string[]) => assert.equal(spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: main }).status, 0, a.join(' '))
  spawnSync('mkdir', ['-p', main, join(dir, 'bin')])
  git('init', '-q')
  git('commit', '-q', '--allow-empty', '-m', 'x')
  git('worktree', 'add', '-q', other)
  const builds = { [main]: ['1.0.0', '1.1.0', '1.2.0', '1.3.0'], [other]: ['1.0.0'] }
  for (const [w, vs] of Object.entries(builds))
    for (const v of vs) {
      spawnSync('mkdir', ['-p', join(w, 'dist/release', v)])
      writeFileSync(join(w, 'dist/release', v, `Laki-${v}-arm64.dmg`), 'x')
    }
  const tidy = (gh: string) => {
    writeFileSync(join(dir, 'bin/gh'), `#!/bin/sh\n${gh}\n`, { mode: 0o755 })
    return spawnSync('bash', ['-c', `set -eo pipefail\nREPO=o/r\n${fn}tidy 1.2.0`], { cwd: main, encoding: 'utf8', env: { ...process.env, PATH: `${join(dir, 'bin')}:${process.env.PATH}` } })
  }
  const left = (w: string) => readdirSync(join(w, 'dist/release')).sort()
  const failed = tidy('echo "HTTP 502" >&2; exit 1')
  assert.equal(failed.status, 0, failed.stderr)
  assert.match(failed.stderr, /Couldn't list o\/r's releases/)
  assert.deepEqual(left(main), ['1.0.0', '1.1.0', '1.2.0', '1.3.0'], 'gh failing: nothing removed')
  const r = tidy('printf "v1.2.0\\nv1.1.0\\nv1.0.0\\n"') // 1.3.0: a draft, not listed as published
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /Removed the builds of published releases:/)
  assert.deepEqual(left(main), ['1.2.0', '1.3.0'], "this release's and a draft's stay")
  assert.deepEqual(left(other), [], "another worktree's go too")
  const again = tidy('printf "v1.2.0\\nv1.1.0\\nv1.0.0\\n"')
  assert.match(again.stdout, /No older published release's builds here/)
})

test("release.sh's Intel build gets node-pty's binary as pack:x64 does: scripts/x64-pty.ts (package-lock.json's tarball, its integrity checked), never npm i --force", () => {
  const release = readFileSync(join(root, 'scripts/release.sh'), 'utf8')
  const x64 = release.indexOf('if want mac-x64; then')
  assert.ok(x64 > 0 && release.indexOf('scripts/x64-pty.ts', x64) > x64 && release.indexOf('scripts/x64-pty.ts', x64) < release.indexOf('npm run build', x64), 'x64-pty.ts before the build')
  assert.doesNotMatch(release, /npm i(nstall)? [^\n]*--no-save[^\n]*--force|npm i(nstall)? [^\n]*--force[^\n]*--no-save/)
  assert.match(readFileSync(join(root, 'package.json'), 'utf8'), /"pack:x64": "node --experimental-strip-types --no-warnings scripts\/x64-pty\.ts/)
})

test("release.sh's awake: a build's run starts again under caffeinate once, on macOS; LAKI_CAFFEINATED=1 or Linux runs on as it is", t => {
  const dir = tmp(t, 'awake')
  const fn = readFileSync(join(root, 'scripts/release.sh'), 'utf8').match(/^awake\(\) \{\n[\s\S]*?\n\}\n/m)![0]
  spawnSync('mkdir', ['-p', join(dir, 'bin')])
  const fake = (name: string, body: string) => (writeFileSync(join(dir, 'bin', name), `#!/bin/sh\n${body}\n`), spawnSync('chmod', ['+x', join(dir, 'bin', name)]))
  fake('caffeinate', 'echo "caffeinate $*"')
  const awake = (os: string, env: Record<string, string> = {}) => {
    fake('uname', `echo ${os}`)
    return spawnSync('bash', ['-c', `ROOT=/r\n${fn}awake minor --skip=linux-x64\necho on as it is`], { encoding: 'utf8', env: { ...process.env, PATH: `${join(dir, 'bin')}:${process.env.PATH}`, LAKI_CAFFEINATED: '', ...env } }).stdout
  }
  assert.equal(awake('Darwin'), 'Under caffeinate -dimsu: the Mac stays awake until the release ends\ncaffeinate -dimsu env LAKI_CAFFEINATED=1 bash /r/scripts/release.sh minor --skip=linux-x64\n')
  assert.equal(awake('Darwin', { LAKI_CAFFEINATED: '1' }), 'on as it is\n', 'once only')
  assert.equal(awake('Linux'), 'on as it is\n', 'macOS only')
  const release = readFileSync(join(root, 'scripts/release.sh'), 'utf8')
  assert.ok(release.indexOf('\nawake "$@"\n') > release.indexOf('\ncase $1 in\n  upload | publish | tap | tidy)'), 'after the quick subcommands')
  const notarize = release.indexOf('npx electron-builder --mac dmg zip')
  assert.ok(release.lastIndexOf('the notary credentials are not readable now (a locked screen hides them)', notarize) > release.indexOf('say "Checks"'), 'asked again right before the notarization')
})

test('E151: a release and its dry run start on battery too: release.sh never asks how the Mac is powered', () => {
  assert.doesNotMatch(readFileSync(join(root, 'scripts/release.sh'), 'utf8'), /pmset|Battery|on battery: plug/)
})

// E4: a release's rerun on the very clean tree whose tests passed skips them (scripts/test-stamp.ts), loudly; anything
// else runs them: another tree, another node, a dirty tree, --retest, no stamp or a broken one
test("release.sh's test stamp: the same clean tree and node skip the tests; another tree, node, a dirty tree or --retest run them", async () => {
  const { stampSkip } = await import('../scripts/test-stamp.ts')
  const stamp = JSON.stringify({ tree: 'abc123', node: 'v26.13.1', at: '2026-12-11T10:00:00.000Z' })
  assert.equal(stampSkip(stamp, { tree: 'abc123', node: 'v26.13.1' }), 'tests: passed on this tree at 2026-12-11T10:00:00.000Z, skipped (--retest runs them)')
  assert.equal(stampSkip(stamp, { tree: 'def456', node: 'v26.13.1' }), undefined, 'another tree')
  assert.equal(stampSkip(stamp, { tree: 'abc123', node: 'v24.0.0' }), undefined, 'another node')
  assert.equal(stampSkip(stamp, { tree: 'abc123', node: 'v26.13.1', dirty: true }), undefined, 'a dirty tree')
  assert.equal(stampSkip(stamp, { tree: 'abc123', node: 'v26.13.1', retest: true }), undefined, '--retest')
  assert.equal(stampSkip(undefined, { tree: 'abc123', node: 'v26.13.1' }), undefined, 'no stamp')
  assert.equal(stampSkip('{', { tree: 'abc123', node: 'v26.13.1' }), undefined, 'a broken one')
  const bad = spawnSync('bash', ['scripts/release.sh', '--from=deploy'], { cwd: root, encoding: 'utf8' })
  assert.equal(bad.status, 1)
  assert.match(bad.stderr, /--from: build, sign, smoke or upload/)
})

test('E143: linux.sh stops at a failed electron-builder with its code and the end of its output, before any copy; done with no AppImage fails too', t => {
  const sh = readFileSync(join(root, 'scripts/linux.sh'), 'utf8').replaceAll("'$ARCH'", 'arm64')
  const part = sh.slice(sh.indexOf('code=0; npx electron-builder'), sh.indexOf('echo "--- smoke test"')).replaceAll('/tmp/builder.log', 'builder.log')
  const d = tmp(t, 'laki-linux-sh-')
  mkdirSync(join(d, 'bin'))
  writeFileSync(join(d, 'bin/cp'), '#!/bin/sh\necho "cp $*" >> ran\n', { mode: 0o755 })
  const run = (npx: string) => {
    rmSync(join(d, 'dist'), { recursive: true, force: true }), mkdirSync(join(d, 'dist')), writeFileSync(join(d, 'ran'), '')
    writeFileSync(join(d, 'bin/npx'), `#!/bin/sh\necho "npx $*" >> ran\n${npx}\n`, { mode: 0o755 })
    const r = spawnSync('bash', ['-c', `set -e\n${part}`], { cwd: d, encoding: 'utf8', env: { ...process.env, PATH: `${join(d, 'bin')}:${process.env.PATH}` } })
    return { code: r.status, out: r.stdout, ran: readFileSync(join(d, 'ran'), 'utf8').trim().split('\n') }
  }
  const npx = 'npx electron-builder --linux AppImage --arm64 --publish never'
  const bad = run('touch dist/half.AppImage; i=0; while [ $i -lt 60 ]; do echo "line $i"; i=$((i+1)); done; echo "the real reason" >&2; exit 9')
  assert.deepEqual([bad.code, bad.ran], [9, [npx]])
  assert.match(bad.out, /electron-builder failed \(9\)[^]*line 59\nthe real reason\n$/)
  assert.doesNotMatch(bad.out, /line 20\n/, 'its last 40 lines')
  const good = run('touch dist/Laki.AppImage dist/latest-linux-arm64.yml') // nothing grep would show
  assert.deepEqual([good.code, good.ran], [0, [npx, 'cp dist/Laki.AppImage /out/', 'cp dist/latest-linux-arm64.yml /out/']])
  const none = run('echo building')
  assert.deepEqual([none.code, none.ran], [1, [npx]])
  assert.match(none.out, /made no AppImage/)
})
