// E43: where a release stands: a row is ok by its proof alone, never by an exit code (scripts/release-state.ts)
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { builtHere, readBack, type Stage, type StageId, STAGES, tellOnce, withSkips } from '../scripts/release-run.ts'
import { type Facts, missing, releaseState, type RunFacts, stateText, withPlatforms } from '../scripts/release-state.ts'
import { tmp } from './tmp.ts'

const A = 'a'.repeat(40)
const B = 'b'.repeat(40)
const stages = (not: Partial<Record<StageId, Stage['state']>> = {}): Stage[] => STAGES.map(s => ({ id: s.id, state: not[s.id] ?? (s.id === 'publish' || s.id === 'tap' ? 'todo' : 'done') }))
const run = (o: Partial<RunFacts> = {}): RunFacts => ({ mode: 'real', job: 'release', status: 'drafted', sha: A, tree: A, args: [], stages: stages(), version: '0.112.0', draft: 'https://x/draft', ...o })
const main = { sha: A, tree: A }
const row = (f: Facts, id: string) => (r => [r.state, r.words])(releaseState(f).rows.find(x => x.id === id)!)

test('a run is ready only when every wanted stage was done; what it was asked to leave out is no miss', () => {
  assert.deepEqual(missing(run()), [])
  assert.deepEqual(missing(run({ stages: stages({ memory: 'skip', smoke: 'skip' }) })), ['smoke', 'memory'])
  assert.deepEqual(missing(run({ stages: stages({ memory: 'skip' }), args: ['--skip=mac-x64'] })), ['memory'], 'this Mac’s own build is measured')
  assert.deepEqual(missing(run({ stages: stages({ memory: 'skip' }), args: ['--skip=mac-arm64'] })), [])
  assert.deepEqual(missing(run({ stages: stages({ linux: 'skip' }), args: ['--skip=linux-x64'] })), ['linux'])
  assert.deepEqual(missing(run({ stages: stages({ linux: 'skip' }), args: ['--skip=linux-x64,linux-arm64'] })), [])
  assert.deepEqual(missing(run({ stages: stages({ window: 'skip', sheet: 'skip' }), skips: ['LAKI_SKIP_UI'] })), [], 'E113: a sheet nobody asked for is no miss')
  for (const o of [{ args: ['--sheet'] }, { skips: ['LAKI_WITH_SHEET'] }]) assert.deepEqual(missing(run({ stages: stages({ sheet: 'skip' }), ...o })), ['sheet'])
  assert.deepEqual(missing(run({ stages: stages({ commit: 'todo', upload: 'todo' }), args: ['--no-upload'] })), [])
  assert.deepEqual(missing(run({ stages: stages({ checks: 'skip', build: 'skip', window: 'skip', sheet: 'skip' }), args: ['--from=sign'] })), [])
  for (const s of ['fail', 'skip', 'todo'] as const) {
    const f = { main, real: run({ stages: stages({ verify: s }) }) }
    assert.deepEqual([row(f, 'real'), releaseState(f).ready], [['bad', 'not ready: verify didn’t run'], false], s)
  }
  assert.equal(releaseState({ main, real: run() }).ready, true)
  assert.deepEqual([withSkips(undefined, {}), withSkips(undefined, { LAKI_SKIP_UI: '1', LAKI_SKIP_MEM: '0' }), withSkips(['LAKI_SKIP_UI'], { LAKI_WITH_SHEET: '1', LAKI_SKIP_UI: '1' })], [undefined, ['LAKI_SKIP_UI'], ['LAKI_SKIP_UI', 'LAKI_WITH_SHEET']], 'a later try\'s too')
})

test('E82: every tenth minor from 0.120.0 has all four platforms; between them Apple silicon alone, --intel and --linux put theirs back, --skip has the last word', () => {
  const ALL = '--skip=mac-x64,linux-arm64,linux-x64'
  for (const [v, args, want] of [
    ['0.113.0', [], [ALL]], ['0.119.0', [], [ALL]], ['0.121.0', [], [ALL]], ['0.120.1', ['patch'], ['patch', ALL]], ['0.110.0', [], [ALL]], ['', ['prerelease'], ['prerelease', ALL]],
    ['0.120.0', [], []], ['0.130.0', ['--adhoc'], ['--adhoc']], ['0.200.0', [], []], ['1.0.0', ['major'], ['major']], ['1.10.0', [], []],
    ['0.113.1', ['patch', '--intel'], ['patch', '--intel', '--skip=linux-arm64,linux-x64']], ['0.113.1', ['--linux'], ['--linux', '--skip=mac-x64']], ['0.113.1', ['--intel', '--linux'], ['--intel', '--linux']],
    ['0.113.0', ['--skip=linux-x64'], ['--skip=linux-x64']], ['0.113.0', ['--intel', '--skip=mac-x64'], ['--intel', '--skip=mac-x64']], ['0.120.0', ['--skip=mac-x64'], ['--skip=mac-x64']], ['0.113.0', ['--skip='], ['--skip=']],
  ] as [string, string[], string[]][]) assert.deepEqual(withPlatforms(args, v), want, `${v} ${args}`)
  assert.deepEqual(row({ main, real: run({ args: withPlatforms([], '0.114.0') }) }, 'platforms'), ['skipped', 'macOS Apple silicon; not in this release: macOS Intel, Linux arm64, Linux x64'])
})

test('a stale tree, a dirty build, one that doesn’t say, another workspace’s dist: never ok', () => {
  assert.deepEqual(row({ main, build: { sha: A, tree: A, from: '/w/dist/mac-arm64/Laki.app' } }, 'build')[0], 'ok')
  assert.deepEqual(row({ main, build: { sha: B, tree: A } }, 'build')[0], 'ok', 'another commit of the same tree')
  assert.deepEqual(row({ main, build: { sha: B, tree: B } }, 'build'), ['bad', 'stale: main is at aaaaaaaa'])
  assert.deepEqual(row({ main, build: { sha: A, tree: A, dirty: true } }, 'build')[0], 'bad')
  assert.deepEqual(row({ main, build: {} }, 'build')[0], 'unknown')
  assert.deepEqual(row({ build: { sha: A, tree: A } }, 'build')[0], 'unknown')
  assert.deepEqual(row({ main: { sha: B, tree: B }, real: run() }, 'real'), ['bad', 'stale: of aaaaaaaa, main is at bbbbbbbb'])
  assert.equal(releaseState({ main: { sha: B, tree: B }, real: run() }).ready, false)
})

test('a dry run beside a real one stays a rehearsal; GitHub away is unknown; all of it live and checked', () => {
  const dry = { main, dry: run({ mode: 'dry' }) }
  assert.deepEqual([row(dry, 'dry'), row(dry, 'real')[0], releaseState(dry).ready], [['ok', 'a rehearsal: nothing left this Mac'], 'todo', false])
  assert.deepEqual(row({ main, real: run(), page: { state: 'away' } }, 'page'), ['unknown', 'GitHub not reached'])
  assert.deepEqual(row({ main, real: run(), page: { state: 'draft' } }, 'page')[0], 'wait')
  assert.deepEqual(row({ main, real: run({ status: 'running', ask: 'Looked at the sheet?' }) }, 'real'), ['wait', 'waits for you: Looked at the sheet?'])
  assert.deepEqual(row({ main, real: run({ status: 'running', crashed: true }) }, 'real')[0], 'bad')
  assert.deepEqual(row({ main, real: run({ args: ['--skip=linux-arm64,linux-x64'] }) }, 'platforms'), ['skipped', 'macOS Apple silicon, macOS Intel; not in this release: Linux arm64, Linux x64'])
  const live: Facts = { main: { sha: B, tree: B }, prs: ['#28 A thing'], real: run({ job: 'publish', status: 'published', live: 'https://x/live' }), page: { state: 'live', url: 'https://x/live', checked: '' }, tap: { version: '0.112.0' }, now: { version: '0.111.0', sha: B, api: 437, from: '/Applications/Laki.app' } }
  assert.equal(releaseState(live).ready, true)
  assert.match(stateText(live), /^Laki 0\.112\.0: live and checked\n✓ Merged +#28 A thing {2}\(main at bbbbbbbb\)\n/)
  assert.match(stateText(live), /✓ Running now +0\.111\.0 · bbbbbbbb · API 437 {2}\(\/Applications\/Laki\.app\)$/)
  assert.equal(releaseState({ ...live, page: { state: 'live', checked: 'Laki.dmg isn’t there (404)' } }).ready, false)
  assert.equal(releaseState({ ...live, page: { state: 'live' } }).ready, false, 'nobody read it back')
  assert.deepEqual(row({ ...live, tap: { version: '0.111.0' } }, 'tap'), ['bad', 'the cask is 0.111.0, not 0.112.0'])
  assert.equal(releaseState({ ...live, tap: 'away' }).ready, false)
})

test('readBack: signed out, each file at its size, the dmg by its checksum; tellOnce: a key once, over a restart', async t => {
  const body = 'the dmg'
  const sha256 = '4d2f2f4d6c5fb0a5a4b0f2d5a7f5f0a2f0d1a7ad4b1c5a5d6b7c8d9e0f1a2b3c'
  const seen: string[] = []
  const get = (over: (u: string) => Response | undefined = () => undefined) => (async (u: string | URL | Request, o?: RequestInit) => (seen.push(`${o?.method ?? 'GET'} ${u}`), over(String(u)) ?? new Response(o?.method === 'HEAD' ? null : body, { headers: { 'content-length': String(body.length) } }))) as typeof fetch
  const file = { name: 'Laki-1.0.0-arm64.dmg', size: body.length, sha256 }
  assert.match(await readBack({ version: '1.0.0', files: [file] }, 'o/r', get()), /checksum isn’t the one that was built/)
  const { createHash } = await import('node:crypto')
  assert.equal(await readBack({ version: '1.0.0', files: [{ ...file, sha256: createHash('sha256').update(body).digest('hex') }] }, 'o/r', get()), '')
  assert.match(await readBack({ version: '1.0.0', files: [{ ...file, size: 9 }] }, 'o/r', get()), /is 7 bytes, not 9/)
  assert.match(await readBack({ version: '1.0.0', files: [file] }, 'o/r', get(u => (u.includes('/download/') ? new Response(null, { status: 404 }) : undefined))), /isn’t there \(404\)/)
  assert.equal(await readBack({ version: '1.0.0', files: [] }, 'o/r', get(() => new Response(null, { status: 404 }))), 'its page doesn’t open')
  assert.ok(seen.every(s => /^(HEAD|GET) https:\/\/github\.com\/o\/r\/releases\//.test(s)))
  const dir = tmp(t, 'told')
  assert.deepEqual([tellOnce(dir, '1:sheet:1'), tellOnce(dir, '1:sheet:1'), tellOnce(dir, '1:publish:1')], [true, false, true])
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'told.json'), 'utf8')), ['1:sheet:1', '1:publish:1'])
})

test('laki version --json says the build it is of, or its checkout when it runs from source', t => {
  const v = JSON.parse(execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '-e', `import('./src/shared/version.ts').then(v => console.log(JSON.stringify([v.BUILD, v.BUILT_FROM])))`], { encoding: 'utf8' }))
  assert.deepEqual(v[0], {})
  assert.equal(v[1], process.cwd())
  // the real build's stamp, read from an app's files
  const app = join(tmp(t, 'app'), 'Laki.app')
  const main = join(app, 'Contents/Resources/app/out/main')
  cpSync('out/main', main, { recursive: true })
  if (!existsSync('.git')) { // linux.sh builds a tarball without Git metadata
    assert.deepEqual(builtHere(app), { from: app })
    const stamp = { sha: A, tree: B, dirty: false, at: new Date().toISOString() }
    writeFileSync(join(main, 'stamp.js'), `const BUILD = ${JSON.stringify(stamp)}`)
    assert.deepEqual(builtHere(app), { from: app, ...stamp })
  }
  const b = builtHere(app)!
  assert.match(`${b.sha} ${b.tree}`, /^[0-9a-f]{40} [0-9a-f]{40}$/)
  assert.equal(typeof b.dirty, 'boolean')
  assert.equal(builtHere(join(app, 'none')), undefined)
})
