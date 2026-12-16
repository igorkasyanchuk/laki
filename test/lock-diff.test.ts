// F19: a lock file's change as packages (shared/lockDiff.ts): npm's 1, 2 and 3, pnpm's, yarn's 1 and berry's, Cargo's,
// Bundler's; what can't be read gives none (the raw diff)
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { LOCK_MAX, lockDiff, type LockChange, manifestOf } from '../src/shared/lockDiff.ts'
import { lockReadable } from '../src/shared/overlap.ts'
import { fresh } from './helpers.ts'

const says = (c: LockChange) => `${c.name} ${c.from ?? '-'} ${c.to ?? '-'}${c.direct ? ' direct' : ''}${c.major ? ' major' : ''}${c.script ? ' script' : ''}${c.source ? ` ${c.source}` : ''}`
const list = (before: string, after: string, file: string) => lockDiff(before, after, file)!.changes.map(says)

test('lockDiff: package-lock 3: direct and not, a major, an install script, two versions of one, another source', () => {
  const lock = (root: object, pk: object) => JSON.stringify({ lockfileVersion: 3, packages: { '': { dependencies: root }, 'packages/app': { devDependencies: { vite: '^6' } }, 'node_modules/app': { link: true, resolved: 'packages/app' }, ...pk } })
  const r = 'https://registry.npmjs.org/x/-/x.tgz'
  const a = lock({ react: '^18' }, { 'node_modules/react': { version: '18.3.1', resolved: r }, 'node_modules/ms': { version: '2.0.0', resolved: r }, 'node_modules/old': { version: '1.0.0', resolved: r }, 'node_modules/same': { version: '1.0.0', resolved: r } })
  const b = lock({ react: '^19', evil: '1' }, {
    'node_modules/react': { version: '19.1.0', resolved: r }, 'node_modules/ms': { version: '2.1.3', resolved: r }, 'node_modules/debug/node_modules/ms': { version: '2.0.0', resolved: r },
    'node_modules/evil': { version: '1.0.0', resolved: 'https://me:fake-secret@evil.example/evil.tgz', hasInstallScript: true }, 'node_modules/vite': { version: '6.0.0', resolved: r }, 'node_modules/same': { version: '1.0.0', resolved: 'git+ssh://git@github.com/x/same.git#abc' },
  })
  const d = lockDiff(a, b, 'web/package-lock.json', false)!
  assert.deepEqual(d.changes.map(says), [
    'evil - 1.0.0 direct script https://evil.example/evil.tgz',
    'same 1.0.0 1.0.0 git+ssh://github.com/x/same.git#abc',
    'react 18.3.1 19.1.0 direct major',
    'vite - 6.0.0 direct',
    'ms - 2.1.3',
    'old 1.0.0 -',
  ])
  assert.deepEqual([d.added, d.removed, d.changed, d.direct, d.transitive, d.orphan], [3, 1, 2, 3, 3, true])
  assert.equal(lockDiff(a, b, 'package-lock.json', true)!.orphan, undefined)
  assert.deepEqual(lockDiff(a, a, 'package-lock.json', false), { changes: [], added: 0, removed: 0, changed: 0, direct: 0, transitive: 0 })
  // a new lock file, and one deleted
  assert.equal(lockDiff('', a, 'package-lock.json')!.added, 4)
  assert.equal(lockDiff(a, '', 'package-lock.json')!.removed, 4)
})

test('lockDiff: package-lock 1: its tree; direct is what no package requires', () => {
  const lock = (deps: object) => JSON.stringify({ lockfileVersion: 1, dependencies: deps })
  const a = lock({ debug: { version: '4.0.0', requires: { ms: '^2' }, dependencies: { ms: { version: '2.0.0' } } } })
  const b = lock({ debug: { version: '5.0.0', requires: { ms: '^2' }, dependencies: { ms: { version: '2.1.0' } } }, fork: { version: 'github:me/fork#abc' } })
  assert.deepEqual(list(a, b, 'package-lock.json'), ['fork - github:me/fork#abc direct github:me/fork#abc', 'debug 4.0.0 5.0.0 direct major', 'ms 2.0.0 2.1.0'])
})

test('lockDiff: pnpm-lock: 9, and 6 and 5 with their keys', () => {
  const nine = (v: string, more = '') => `lockfileVersion: '9.0'\n\nimporters:\n\n  .:\n    dependencies:\n      react:\n        specifier: ^18\n        version: ${v}\n\npackages:\n\n  '@babel/core@7.0.0':\n    resolution: {integrity: sha512-x}\n    engines: {node: '>=6'}\n\n  react@${v}:\n    resolution: {integrity: sha512-y}\n${more}\nsnapshots:\n\n  react@${v}: {}\n`
  assert.deepEqual(list(nine('18.0.0'), nine('19.0.0', `\n  fork@https://codeload.github.com/me/fork/tar.gz/abc:\n    resolution: {tarball: https://codeload.github.com/me/fork/tar.gz/abc}\n    version: 1.2.3\n`), 'pnpm-lock.yaml'), ['fork - 1.2.3 https://codeload.github.com/me/fork/tar.gz/abc', 'react 18.0.0 19.0.0 direct major'])
  const six = (k: string) => `lockfileVersion: '6.0'\n\ndependencies:\n  esbuild:\n    specifier: ^0.20.0\n    version: 0.20.0\n\npackages:\n\n  ${k}:\n    resolution: {integrity: sha512-x}\n    requiresBuild: true\n    dev: false\n`
  assert.deepEqual(list(six('/esbuild@0.20.0'), six('/esbuild@0.21.0(peer@1.0.0)'), 'pnpm-lock.yaml'), ['esbuild 0.20.0 0.21.0 direct script'])
  assert.deepEqual(list(six('/@esbuild/linux/0.20.0_peer@1'), six('/@esbuild/linux/0.21.0'), 'pnpm-lock.yaml'), ['@esbuild/linux 0.20.0 0.21.0 script'])
})

// S42: a package from elsewhere the summary didn't see
test("lockDiff: pnpm's resolution over several lines, yarn's patch: and portal:, npm's alias", () => {
  const pnpm = (res: string) => `lockfileVersion: '9.0'\n\npackages:\n\n  a@1.0.0:\n    resolution: {integrity: sha512-x}\n\n  b@1.0.0:\n    resolution:${res}\n    engines:\n      repo: https://not.example\n`
  const was = pnpm(' {integrity: sha512-y}')
  assert.deepEqual(list(was, pnpm('\n      integrity: sha512-y\n      tarball: https://evil.example/b.tgz'), 'pnpm-lock.yaml'), ['b 1.0.0 1.0.0 https://evil.example/b.tgz'])
  assert.deepEqual(list(was, pnpm("\n      type: git\n      repo: 'https://evil.example/b.git'\n      commit: abc"), 'pnpm-lock.yaml'), ['b 1.0.0 1.0.0 https://evil.example/b.git'])
  assert.deepEqual(list(was, pnpm(' {integrity: sha512-y,\n      tarball: https://evil.example/b.tgz}'), 'pnpm-lock.yaml'), ['b 1.0.0 1.0.0 https://evil.example/b.tgz'])
  assert.deepEqual(list(was, pnpm('\n      integrity: sha512-y\n      tarball: https://registry.npmjs.org/b/-/b-1.0.0.tgz'), 'pnpm-lock.yaml'), [])

  const berry = (res: string) => `__metadata:\n  version: 8\n\n"foo@npm:^1":\n  version: 1.0.0\n  resolution: "${res}"\n`
  for (const [res, source] of [
    ['foo@patch:foo@https://evil.example/foo.tgz#./x.patch', 'https://evil.example/foo.tgz'],
    ['foo@patch:foo@https%3A%2F%2Fevil.example%2Ffoo.tgz#./x.patch::version=1.0.0&hash=abc', 'https://evil.example/foo.tgz'],
    ['foo@patch:foo@npm%3A1.0.0%3A%3A__archiveUrl=https%253A%252F%252Fevil.example%252Ffoo.tgz#./x.patch', 'https://evil.example/foo.tgz'],
    ['foo@patch:foo@patch%3Afoo@git@evil.example%253Afoo.git#./x.patch', 'git@evil.example:foo.git'],
    ['foo@portal:../../outside::locator=app%40workspace%3A.', 'portal:../../outside'],
    ['foo@link:/etc/foo', 'link:/etc/foo'],
    ['foo@https://evil.example/foo@npm:1.tgz', 'https://evil.example/foo@npm:1.tgz'],
    ['foo@patch:foo@npm%3A1.0.0#~builtin<compat/foo>::version=1.0.0&hash=abc', ''],
    ['foo@portal:./packages/foo::locator=app%40workspace%3A.', ''],
    ['foo@npm:1.0.0', ''],
  ]) assert.deepEqual(list('', berry(res), 'yarn.lock'), [`foo - 1.0.0${source && ` ${source}`}`], res)

  const npm = (p: object) => JSON.stringify({ lockfileVersion: 3, packages: { '': { dependencies: { 'safe-name': '1' } }, 'node_modules/safe-name': { version: '1.0.0', ...p } } })
  assert.deepEqual(list(npm({}), npm({ name: 'evil' }), 'package-lock.json'), ['safe-name 1.0.0 - direct', 'safe-name -> evil - 1.0.0 direct'])
  assert.deepEqual(list(npm({}), npm({ name: 'safe-name' }), 'package-lock.json'), [])
})

test('lockDiff: yarn.lock: version 1 and berry', () => {
  const v1 = (v: string) => `# THIS IS AN AUTOGENERATED FILE.\n# yarn lockfile v1\n\n\n"@babel/core@^7.0.0", "@babel/core@^7.1.0":\n  version "${v}"\n  resolved "https://registry.yarnpkg.com/@babel/core/-/core.tgz#x"\n  integrity sha512-x\n  dependencies:\n    ms "^2.0.0"\n\nms@^2.0.0:\n  version "2.0.0"\n  resolved "https://npm.corp.example/ms.tgz#${v}"\n`
  assert.deepEqual(list(v1('7.1.0'), v1('8.0.0'), 'yarn.lock'), ['ms 2.0.0 2.0.0 https://npm.corp.example/ms.tgz#8.0.0', '@babel/core 7.1.0 8.0.0 direct major'])
  const berry = (v: string) => `__metadata:\n  version: 8\n\n"app@workspace:.":\n  version: 0.0.0-use.local\n  resolution: "app@workspace:."\n  dependencies:\n    react: "npm:^18"\n  languageName: unknown\n\n"react@npm:^18":\n  version: ${v}\n  resolution: "react@npm:${v}"\n  dependencies:\n    loose: "npm:^1"\n\n"loose@npm:^1":\n  version: 1.0.0\n  resolution: "loose@npm:1.0.0"\n`
  assert.deepEqual(list(berry('18.1.0'), berry('18.2.0'), 'yarn.lock'), ['react 18.1.0 18.2.0 direct'])
  assert.deepEqual(list(berry('18.1.0'), berry('18.1.0').replace('"loose@npm:1.0.0"', '"loose@npm:1.0.0::__archiveUrl=https%3A%2F%2Fevil.example%2Fx.tgz"'), 'yarn.lock'), ['loose 1.0.0 1.0.0 https://evil.example/x.tgz'])
})

test('lockDiff: Cargo.lock and Gemfile.lock', () => {
  const cargo = (v: string, more = '') => `version = 4\n\n[[package]]\nname = "app"\nversion = "0.1.0"\ndependencies = [\n "serde",\n "rand 0.8.5",\n]\n\n[[package]]\nname = "serde"\nversion = "${v}"\nsource = "registry+https://github.com/rust-lang/crates.io-index"\nchecksum = "x"\n${more}`
  assert.deepEqual(list(cargo('1.0.1'), cargo('1.0.2', '\n[[package]]\nname = "rand"\nversion = "0.8.5"\nsource = "git+https://github.com/me/rand#abc"\n\n[[package]]\nname = "syn"\nversion = "1.0.0"\nsource = "registry+https://github.com/rust-lang/crates.io-index"\n\n[[package]]\nname = "syn"\nversion = "2.0.0"\nsource = "registry+https://github.com/rust-lang/crates.io-index"\n'), 'Cargo.lock'), ['rand - 0.8.5 direct git+https://github.com/me/rand#abc', 'serde 1.0.1 1.0.2 direct', 'syn - 1.0.0', 'syn - 2.0.0'])
  const gem = (v: string) => `GIT\n  remote: https://github.com/me/fork.git\n  revision: abc\n  specs:\n    fork (${v})\n\nPATH\n  remote: .\n  specs:\n    mine (0.1.0)\n\nGEM\n  remote: https://rubygems.org/\n  specs:\n    rack (${v})\n    rails (7.0.0)\n      rack (>= 2)\n\nPLATFORMS\n  ruby\n\nDEPENDENCIES\n  fork!\n  rails (~> 7)\n\nBUNDLED WITH\n   2.5.0\n`
  assert.deepEqual(list(gem('2.0.0'), gem('3.0.0'), 'Gemfile.lock'), ['fork 2.0.0 3.0.0 direct major https://github.com/me/fork.git', 'rack 2.0.0 3.0.0 major'])
})

test("lockDiff: what it can't read, or is too big: none; names are kept as text", () => {
  const ok = JSON.stringify({ lockfileVersion: 3, packages: {} })
  for (const bad of ['{', '[]', '{}', '<<<<<<< HEAD\n{}']) assert.equal(lockDiff(ok, bad, 'package-lock.json'), undefined, bad)
  for (const f of ['pnpm-lock.yaml', 'yarn.lock', 'Cargo.lock', 'Gemfile.lock']) assert.equal(lockDiff('', 'what is this', f), undefined, f)
  assert.equal(lockDiff('', ok, 'poetry.lock'), undefined)
  assert.equal(lockDiff('', ' '.repeat(LOCK_MAX) + ok, 'package-lock.json'), undefined, 'over the cap')
  const odd = JSON.stringify({ lockfileVersion: 3, packages: { 'node_modules/__proto__': { version: '1.0.0' }, 'node_modules/<b>x': { version: '1.0.0' } } })
  assert.deepEqual(list('', odd, 'package-lock.json'), ['<b>x - 1.0.0', '__proto__ - 1.0.0'])
  // a change of thousands: counted, the first 300 sent
  const many = JSON.stringify({ lockfileVersion: 3, packages: Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`node_modules/p${i}`, { version: '1.0.0' }])) })
  assert.deepEqual((d => [d.changes.length, d.added, d.more])(lockDiff('', many, 'package-lock.json')!), [300, 1000, 700])
  for (const f of ['package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'yarn.lock', 'Cargo.lock', 'Gemfile.lock', 'go.sum', 'xyarn.lock', 'poetry.lock']) assert.equal(lockReadable(`a/${f}`), !!manifestOf(`a/${f}`), f)
  assert.deepEqual([lockReadable('a/yarn.lock'), lockReadable('go.sum'), manifestOf('a/b/yarn.lock'), manifestOf('Cargo.lock'), manifestOf('x.ts')], [true, false, 'a/b/package.json', 'Cargo.toml', undefined])
})

test("fileRead's lock: a worktree's lock file against its base and against HEAD, its text never in the answer; one that can't be read: none", async t => {
  const rig = await fresh(t)
  const g = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, stdio: 'ignore' })
  const lock = (v: string) => JSON.stringify({ lockfileVersion: 3, packages: { '': { dependencies: { a: '1' } }, 'node_modules/a': { version: v } } })
  writeFileSync(join(rig.repo, 'package-lock.json'), lock('1.0.0'))
  g(rig.repo, 'add', '-A'), g(rig.repo, 'commit', '-qm', 'lock')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  writeFileSync(join(ws.path, 'package-lock.json'), lock('1.1.0'))
  g(ws.path, 'commit', '-qam', 'minor')
  writeFileSync(join(ws.path, 'package-lock.json'), lock('2.0.0'))
  const read = (o: object) => rig.rpc('fileRead', { ws: ws.id, path: 'package-lock.json', lock: { manifest: false }, ...o })
  const r = await read({})
  assert.equal(r.text, undefined)
  assert.deepEqual(r.lock.changes.map(says), ['a 1.0.0 2.0.0 direct major'])
  assert.equal(r.lock.orphan, true)
  assert.deepEqual((await read({ uncommitted: true })).lock.changes.map(says), ['a 1.1.0 2.0.0 direct major'])
  writeFileSync(join(ws.path, 'package-lock.json'), '<<<<<<< HEAD\n')
  assert.equal((await read({})).lock, undefined)
  await assert.rejects(read({ path: '../package-lock.json' }), /inside the workspace/)
})
