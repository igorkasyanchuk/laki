// F19: a lock file's change as packages (shared/lockDiff.ts): npm's 1, 2 and 3, pnpm's, yarn's 1 and berry's, Cargo's,
// Bundler's, uv's, Poetry's, Bun's (F26); what can't be read gives none (the raw diff)
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { LOCK_MAX, lockAll, lockDiff, type LockChange, lockOdd, manifestOf } from '../src/shared/lockDiff.ts'
import { preShipBrief } from '../src/shared/preShip.ts'
import { lockReadable } from '../src/shared/overlap.ts'
import { fresh } from './helpers.ts'

const says = (c: LockChange) => `${c.name} ${c.from ?? '-'} ${c.to ?? '-'}${c.direct ? ' direct' : ''}${c.major ? ' major' : ''}${c.script ? ' script' : ''}${c.source ? ` ${c.source}` : ''}${c.swapped ? ' swapped' : ''}${c.tarball ? ` tarball of ${c.tarball}` : ''}`
const list = (before: string, after: string, file: string) => lockDiff(before, after, file)!.changes.map(says)

test('lockDiff: package-lock 3: direct and not, a major, an install script, two versions of one, another source', () => {
  const lock = (root: object, pk: object) => JSON.stringify({ lockfileVersion: 3, packages: { '': { dependencies: root }, 'packages/app': { devDependencies: { vite: '^6' } }, 'node_modules/app': { link: true, resolved: 'packages/app' }, ...pk } })
  const r = undefined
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

// S43: the same version with other contents
test('lockDiff: a hash swapped under one version, an address that is another package, and what is neither', () => {
  const npm = (p: object, at = 'node_modules/ms') => JSON.stringify({ lockfileVersion: 3, packages: { '': { dependencies: { ms: '2' } }, [at]: { version: '2.0.0', resolved: 'https://registry.npmjs.org/ms/-/ms-2.0.0.tgz', integrity: 'sha512-a==', ...p } } })
  const l = (a: string, b: string) => list(a, b, 'package-lock.json')
  assert.deepEqual(l(npm({}), npm({ integrity: 'sha512-b==' })), ['ms 2.0.0 2.0.0 direct swapped'])
  assert.deepEqual(l(npm({}), npm({ resolved: 'https://registry.npmjs.org/@evil%2fms/-/ms-2.0.0.tgz' })), ['ms 2.0.0 2.0.0 direct tarball of @evil/ms'])
  assert.deepEqual(l('', npm({ resolved: 'https://registry.yarnpkg.com/evil/-/evil-2.0.0.tgz' })), ['ms - 2.0.0 direct tarball of evil'])
  const alias = { name: 'new', resolved: 'https://registry.npmjs.org/new/-/new-2.0.0.tgz' }
  assert.deepEqual(l('', npm(alias)), ['ms -> new - 2.0.0 direct'], 'an npm: alias says its name')
  assert.deepEqual(l(npm({ integrity: 'sha1-a=' }), npm({ integrity: 'sha512-b==' })), [], 'sha1 to sha512')
  assert.deepEqual(l(npm({ integrity: undefined }), npm({})), [], 'a hash now there')
  assert.deepEqual(l(npm({ integrity: 'sha1-a=' }), npm({ integrity: 'sha1-a= sha512-b==' })), [], 'one more')
  assert.deepEqual(l(npm({}), JSON.stringify({ lockfileVersion: 3, packages: { ...JSON.parse(npm({})).packages, 'node_modules/a/node_modules/ms': { version: '2.0.0', integrity: 'sha512-b==' } } })), ['ms 2.0.0 2.0.0 direct swapped'], 'a second copy of it, with other contents')
  assert.deepEqual((d => [d.changed, d.added])(lockDiff(npm({}), npm({ integrity: 'sha512-b==' }), 'package-lock.json')!), [1, 0])

  const pnpm = (sum: string, more = '') => `lockfileVersion: '9.0'\n\npackages:\n\n  b@1.0.0:\n    resolution: {integrity: ${sum}${more}}\n`
  assert.deepEqual(list(pnpm('sha512-a=='), pnpm('sha512-b=='), 'pnpm-lock.yaml'), ['b 1.0.0 1.0.0 swapped'])
  assert.deepEqual(list(pnpm('sha512-a=='), pnpm('sha512-a==', ', tarball: https://registry.npmjs.org/evil/-/evil-1.0.0.tgz'), 'pnpm-lock.yaml'), ['b 1.0.0 1.0.0 tarball of evil'])
  const yarn = (sum: string, key = 'ms@^2.0.0', name = 'ms') => `# yarn lockfile v1\n\n\n${key}:\n  version "2.0.0"\n  resolved "https://registry.yarnpkg.com/${name}/-/${name}-2.0.0.tgz#${'a'.repeat(40)}"\n  integrity ${sum}\n`
  assert.deepEqual(list(yarn('sha512-a=='), yarn('sha512-b=='), 'yarn.lock'), ['ms 2.0.0 2.0.0 direct swapped'])
  assert.deepEqual(list(yarn('sha512-a=='), yarn('sha512-a==', undefined, 'evil'), 'yarn.lock'), ['ms 2.0.0 2.0.0 direct tarball of evil'])
  assert.deepEqual(list('', yarn('sha512-a==', '"ms@npm:new@^2.0.0"', 'new'), 'yarn.lock'), ['ms - 2.0.0 direct'])
  const berry = (sum: string, res = 'ms@npm:2.0.0', key = 'ms@npm:^2') => `__metadata:\n  version: 8\n  cacheKey: 10c0\n\n"${key}":\n  version: 2.0.0\n  resolution: "${res}"\n  checksum: ${sum}\n`
  assert.deepEqual(list(berry('10c0/aa'), berry('10c0/bb'), 'yarn.lock'), ['ms 2.0.0 2.0.0 swapped'])
  assert.deepEqual(list(berry('10c0/aa'), berry('10/bb'), 'yarn.lock'), [], 'another compression of its zip')
  assert.deepEqual(list(berry('10c0/aa'), berry('10c0/aa', 'evil@npm:2.0.0'), 'yarn.lock'), ['ms 2.0.0 2.0.0 tarball of evil'])
  assert.deepEqual(list('', berry('10c0/aa', 'new@npm:2.0.0', 'ms@npm:new@^2'), 'yarn.lock'), ['ms - 2.0.0'])
  const cargo = (sum: string) => `version = 4\n\n[[package]]\nname = "serde"\nversion = "1.0.0"\nsource = "registry+https://github.com/rust-lang/crates.io-index"\nchecksum = "${sum}"\n`
  assert.deepEqual(list(cargo('aa'), cargo('bb'), 'Cargo.lock'), ['serde 1.0.0 1.0.0 swapped'])
  const gem = (sum: string) => `GEM\n  remote: https://rubygems.org/\n  specs:\n    rack (3.0.0)\n\nCHECKSUMS\n  rack (3.0.0) sha256=${sum}\n`
  assert.deepEqual(list(gem('aa'), gem('bb'), 'Gemfile.lock'), ['rack 3.0.0 3.0.0 swapped'])
  const bun = (sum: string) => `{ "lockfileVersion": 1, "packages": { "ms": ["ms@2.0.0", "", {}, "${sum}"] } }`
  assert.deepEqual(list(bun('sha512-a=='), bun('sha512-b=='), 'bun.lock'), ['ms 2.0.0 2.0.0 swapped'])
  // uv and Poetry: by file; a wheel more is no swap
  const uv = (...files: string[]) => `version = 1\n\n[[package]]\nname = "idna"\nversion = "3.7"\nsource = { registry = "https://pypi.org/simple" }\nwheels = [\n${files.map(f => `    { url = "https://files.pythonhosted.org/packages/${f.split(' ')[0]}", hash = "sha256:${f.split(' ')[1]}", size = 1 },\n`).join('')}]\n`
  assert.deepEqual(list(uv('a.whl aa'), uv('a.whl aa', 'b.whl bb'), 'uv.lock'), [])
  assert.deepEqual(list(uv('a.whl aa', 'b.whl bb'), uv('a.whl aa', 'b.whl cc'), 'uv.lock'), ['idna 3.7 3.7 swapped'])
  const poetry = (sum: string) => `[[package]]\nname = "idna"\nversion = "3.7"\nfiles = [\n    {file = "idna.whl", hash = "sha256:${sum}"},\n]\n\n[metadata]\nlock-version = "2.0"\n`
  assert.deepEqual(list(poetry('aa'), poetry('bb'), 'poetry.lock'), ['idna 3.7 3.7 direct swapped'])
  const old = (sum: string) => `[[package]]\nname = "Idna"\nversion = "3.7"\n\n[metadata]\nlock-version = "1.1"\n\n[metadata.files]\nidna = [\n    {file = "idna.whl", hash = "sha256:${sum}"},\n]\n`
  assert.deepEqual(list(old('aa'), old('bb'), 'poetry.lock'), ['Idna 3.7 3.7 direct swapped'])
  // Quick check's brief names it
  const path = 'package-lock.json'
  const brief = preShipBrief({ diff: '', files: [{ path, add: 1, del: 1 }], locks: [{ path, d: lockDiff(npm({}), npm({ integrity: 'sha512-b==' }), path)! }] })
  assert.match(brief, /ms 2\.0\.0 to 2\.0\.0, the same version with another hash/)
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

test('F26: uv.lock: what the project asks for, majors, a git, a private index, a wheel from elsewhere', () => {
  const pkg = (name: string, v: string, source = 'registry = "https://pypi.org/simple"', more = '') => `\n[[package]]\nname = "${name}"\nversion = "${v}"\nsource = { ${source} }\n${more}sdist = { url = "https://files.pythonhosted.org/packages/${name}-${v}.tar.gz", hash = "sha256:ab", size = 1 }\n`
  const app = '\n[[package]]\nname = "app"\nversion = "0.1.0"\nsource = { virtual = "." }\ndependencies = [\n    { name = "anyio" },\n    { name = "httpx", extra = ["http2"] },\n]\n\n[package.metadata]\nrequires-dist = [{ name = "anyio", specifier = ">=3" }]\n'
  const lock = (...p: string[]) => `version = 1\nrequires-python = ">=3.12"\n${app}${p.join('')}`
  assert.deepEqual(list(lock(pkg('anyio', '3.7.1'), pkg('sniffio', '1.3.0')), lock(pkg('anyio', '4.4.0', undefined, 'dependencies = [\n    { name = "idna" },\n]\n'), pkg('idna', '3.7')), 'uv.lock'), ['anyio 3.7.1 4.4.0 direct major', 'idna - 3.7', 'sniffio 1.3.0 -'])
  assert.deepEqual(list(lock(), lock(pkg('httpx', '1.0', 'git = "https://me:fake-secret@github.com/me/httpx?rev=main#abc"')), 'uv.lock'), ['httpx - 1.0 direct https://github.com/me/httpx?rev=main#abc'])
  assert.deepEqual(list(lock(), lock(pkg('inner', '1.0', 'registry = "https://pypi.corp.example/simple"')), 'uv.lock'), ['inner - 1.0 https://pypi.corp.example/simple'])
  assert.deepEqual(list(lock(pkg('idna', '3.7')), lock(pkg('idna', '3.7').replace('files.pythonhosted.org', 'evil.example')), 'uv.lock'), ['idna 3.7 3.7 https://evil.example/packages/idna-3.7.tar.gz'])
  assert.equal(lockDiff('', lock('\n[[package]]\nversion = "1"\n'), 'uv.lock'), undefined, 'a package of no name')
  assert.equal(manifestOf('api/uv.lock'), 'api/pyproject.toml')
})

test('F26: poetry.lock: what nothing needs is asked for, names as PEP 503 has them, a git and a private index', () => {
  const pkg = (name: string, v: string, more = '') => `[[package]]\nname = "${name}"\nversion = "${v}"\ndescription = "x"\noptional = false\nfiles = [\n    {file = "${name}.whl", hash = "sha256:ab"},\n]\n${more}\n`
  const lock = (...p: string[]) => `# This file is automatically @generated by Poetry 1.8.2 and should not be changed by hand.\n\n${p.join('')}[metadata]\nlock-version = "2.0"\npython-versions = "^3.11"\ncontent-hash = "ab"\n`
  const needs = '\n[package.dependencies]\ntyping_extensions = ">=4"\n"zope.interface" = {version = "*", optional = true}\n\n[package.extras]\nextra-only = ["x"]\n'
  assert.deepEqual(list(lock(pkg('Django', '4.2', needs), pkg('typing-extensions', '4.0.1'), pkg('zope-interface', '5.0')), lock(pkg('Django', '5.0', needs), pkg('typing-extensions', '4.1.0'), pkg('extra-only', '1.0')), 'poetry.lock'), ['Django 4.2 5.0 direct major', 'extra-only - 1.0 direct', 'typing-extensions 4.0.1 4.1.0', 'zope-interface 5.0 -'])
  const git = '\n[package.source]\ntype = "git"\nurl = "https://github.com/me/fork.git"\nreference = "main"\n'
  assert.deepEqual(list(lock(), lock(pkg('fork', '1.0', git)), 'poetry.lock'), ['fork - 1.0 direct https://github.com/me/fork.git'])
  assert.deepEqual(list(lock(), lock(pkg('a', '1.0', git.replace('"git"', '"legacy"').replace('https://github.com/me/fork.git', 'https://pypi.org/simple'))), 'poetry.lock'), ['a - 1.0 direct'], 'the usual index, named')
  assert.equal(lockDiff('', 'package = []\n', 'poetry.lock'), undefined, 'no [metadata]: not whole')
})

test('F26: bun.lock: its own commas, workspaces, an alias, a git, scripts it trusts', () => {
  const lock = (packages: string, more = '') => `{\n  "lockfileVersion": 1,\n  "workspaces": {\n    "": {\n      "name": "app",\n      "dependencies": {\n        "react": "^18",\n        "old": "npm:new@1",\n      },\n    },\n    "packages/ui": { "devDependencies": { "esbuild": "1", }, },\n  },${more}\n  "packages": {\n${packages}\n  }\n}\n`
  const was = '    "react": ["react@18.2.0", "", { "dependencies": { "loose": "^1" } }, "sha512-a,]=="],\n    "loose": ["loose@1.0.0", "", {}, "sha512-b"],\n    "ui": ["ui@workspace:packages/ui"],'
  const now = '    "react": ["react@19.0.0", "", {}, "sha512-c"],\n    "react/@s/loose": ["@s/loose@2.0.0", "", {}, "sha512-d"],\n    "ui": ["ui@workspace:packages/ui"],\n    "old": ["new@1.0.0", "https://npm.corp.example/", {}, "sha512-e"],\n    "esbuild": ["esbuild@1.0.0", "", {}, "x"],\n    "fork": ["fork@github:me/fork#abc", {}, "me-fork-abc"],'
  assert.deepEqual(list(lock(was), lock(now, '\n  "trustedDependencies": ["esbuild"],'), 'bun.lock'), ['esbuild - 1.0.0 direct script', 'fork -  github:me/fork#abc', 'old -> new - 1.0.0 direct https://npm.corp.example/', 'react 18.2.0 19.0.0 direct major', '@s/loose - 2.0.0', 'loose 1.0.0 -'])
  for (const bad of ['{', '{}', '{"lockfileVersion": 1, "packages": [}']) assert.equal(lockDiff('', bad, 'bun.lock'), undefined, bad)
})

test("lockDiff: what it can't read, or is too big: none; names are kept as text", () => {
  const ok = JSON.stringify({ lockfileVersion: 3, packages: {} })
  for (const bad of ['{', '[]', '{}', '<<<<<<< HEAD\n{}']) assert.equal(lockDiff(ok, bad, 'package-lock.json'), undefined, bad)
  for (const f of ['pnpm-lock.yaml', 'yarn.lock', 'Cargo.lock', 'Gemfile.lock', 'uv.lock', 'poetry.lock', 'bun.lock']) assert.equal(lockDiff('', 'what is this', f), undefined, f)
  assert.equal(lockDiff('', ok, 'go.sum'), undefined)
  assert.equal(lockDiff('', ' '.repeat(LOCK_MAX) + ok, 'package-lock.json'), undefined, 'over the cap')
  const odd = JSON.stringify({ lockfileVersion: 3, packages: { 'node_modules/__proto__': { version: '1.0.0' }, 'node_modules/<b>x': { version: '1.0.0' } } })
  assert.deepEqual(list('', odd, 'package-lock.json'), ['<b>x - 1.0.0', '__proto__ - 1.0.0'])
  // a change of thousands: counted, the first 300 sent
  const many = JSON.stringify({ lockfileVersion: 3, packages: Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`node_modules/p${i}`, { version: '1.0.0' }])) })
  assert.deepEqual((d => [d.changes.length, d.added, d.more])(lockDiff('', many, 'package-lock.json')!), [300, 1000, 700])
  for (const f of ['package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'yarn.lock', 'Cargo.lock', 'Gemfile.lock', 'go.sum', 'xyarn.lock', 'poetry.lock', 'uv.lock', 'bun.lock', 'bun.lockb']) assert.equal(lockReadable(`a/${f}`), !!manifestOf(`a/${f}`), f)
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

// U91: All N keeps the risky first and drops nothing: lockOrder's, then the rest in the file's order
test('U91: lockAll: every change, the odd ones first, then the majors and direct, then the rest as the file has them', () => {
  const cs: LockChange[] = [
    { name: 'a', from: '1.0.0', to: '1.0.1' },
    { name: 'b', from: '1.0.0', to: '2.0.0', major: true },
    { name: 'c', to: '1.0.0' },
    { name: 'd', to: '1.0.0', script: true },
    { name: 'e', from: '1.0.0', to: '1.1.0', direct: true },
    { name: 'f', from: '1.0.0', to: '1.0.0', swapped: true },
    { name: 'g', from: '1.0.0' },
  ]
  const all = lockAll(cs)
  assert.equal(all.length, cs.length, 'none lost')
  assert.deepEqual(new Set(all), new Set(cs))
  assert.deepEqual(all.map(c => c.name), ['d', 'f', 'b', 'e', 'a', 'c', 'g'])
  const firstPlain = all.findIndex(c => !lockOdd(c))
  assert.ok(all.slice(firstPlain).every(c => !lockOdd(c)), 'every odd one before the rest')
})
