// F24: an LCOV report against a diff (shared/lcov.ts), and the daemon's read of it (files.ts coverage)
import assert from 'node:assert/strict'
import { mkdirSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { askTests, covered, LCOV_MAX, parseLcov, spans } from '../src/shared/lcov.ts'
import { fresh } from './helpers.ts'

const rec = (f: string, ...da: string[]) => `TN:\nSF:${f}\nFN:1,x\n${da.map(d => `DA:${d}`).join('\n')}\nLF:2\nend_of_record\n`
const got = (text: string, want: string[], at?: string) => Object.fromEntries(parseLcov(text, ['/w/app', '/real/app'], new Set(want), at))

test('F24: parseLcov: hit and missed lines, two records of a file added up, only what was asked for', () => {
  assert.deepEqual(got(rec('src/a.ts', '1,2', '2,0', '3,0') + rec('src/b.ts', '1,1') + rec('src/a.ts', '2,0', '3,4', '9,0,abc'), ['src/a.ts']), { 'src/a.ts': { hit: [1, 3], miss: [2, 9] } })
  assert.deepEqual(got(rec('src/a.ts', '1,1').replaceAll('\n', '\r\n'), ['src/a.ts']), { 'src/a.ts': { hit: [1], miss: [] } }, 'CRLF')
  assert.deepEqual(got('SF:a.ts\nDA:1,1\nend_of_record\nDA:5,1\n', ['a.ts']), { 'a.ts': { hit: [1], miss: [] } }, 'a line of no file')
  assert.deepEqual(got('SF:a.ts\nDA:0,1\nDA:-4,1\nDA:x,1\nDA:1e9,1\nDA:99999999,1\nDA:2,\nDA:3,7', ['a.ts']), { 'a.ts': { hit: [3], miss: [] } }, 'what is no line or count; cut short')
  assert.deepEqual(got('', ['a.ts']), {})
})

test('F24: parseLcov: its paths, as the runner said them, never out of the workspace', () => {
  const want = ['src/a.ts', 'pkg/ui/src/x.ts', 'constructor']
  for (const f of ['/w/app/src/a.ts', '/real/app/src/a.ts', './src/a.ts', 'src/lib/../a.ts', 'src\\a.ts', '/w/app//src/./a.ts']) assert.deepEqual(Object.keys(got(rec(f, '1,1'), want)), ['src/a.ts'], f)
  for (const f of ['/w/app2/src/a.ts', '/src/a.ts', '../app/src/a.ts', '/w/app/../app/src/a.ts', 'src/../../src/a.ts', '/etc/passwd', '', '/w/app/', 'src/a.ts\0']) assert.deepEqual(got(rec(f, '1,1'), [...want, '../app/src/a.ts', '/etc/passwd']), {}, JSON.stringify(f))
  assert.deepEqual(Object.keys(got(rec('src/x.ts', '1,1'), want, 'pkg/ui/coverage/lcov.info')), ['pkg/ui/src/x.ts'], "a package's own")
  assert.deepEqual(got(rec('src/x.ts', '1,1'), want, 'coverage/lcov.info'), {})
  assert.deepEqual(Object.keys(got(rec('constructor', '1,0'), want)), ['constructor'])
  assert.deepEqual(got(rec('src/a.ts', '1,1') + ' '.repeat(LCOV_MAX), want), {}, 'over the cap')
})

test('F24: what of the added lines a test ran, and the ask for the rest', () => {
  assert.deepEqual(covered([1, 2, 3, 4, 5], { hit: [1, 9], miss: [3, 4, 8] }), { hit: 1, of: 3, missed: [3, 4] })
  assert.deepEqual(covered([1], undefined), { hit: 0, of: 0, missed: [] })
  assert.equal(spans([9, 3, 4, 5, 4, 11]), '3-5, 9, 11')
  assert.match(askTests('src/a.ts', [3, 4, 8]), /^Write tests for lines 3-4, 8 of src\/a\.ts: /)
  assert.match(askTests('src/a.ts', [3]), /^Write tests for line 3 of src\/a\.ts: no test runs it yet/)
})

test('F24: coverage reads the report that is there: the usual places, .laki.json’s, older than a file, no link out', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const read = (paths: unknown = ['a.ts', 'b.ts']) => rig.rpc('coverage', { ws: ws.id, paths })
  assert.equal(await read(), null)
  const put = (f: string, text: string, at: number) => (writeFileSync(join(ws.path, f), text), utimesSync(join(ws.path, f), at, at))
  put('a.ts', 'x\n', 1000), put('b.ts', 'x\n', 3000)
  put('lcov.info', rec(join(ws.path, 'a.ts'), '1,1') + rec('b.ts', '1,0') + rec('c.ts', '1,0'), 2000)
  assert.deepEqual(await read(), { path: 'lcov.info', at: 2_000_000, files: { 'a.ts': { hit: [1], miss: [] }, 'b.ts': { hit: [], miss: [1], old: true } } })
  mkdirSync(join(ws.path, 'coverage'))
  put('coverage/lcov.info', rec('a.ts', '1,0'), 2000)
  assert.deepEqual((await read()).files, { 'a.ts': { hit: [], miss: [1] } }, "coverage/ first")
  assert.deepEqual((await read('a.ts')).files, {}, 'no list: none')
  // the project's own path: once trusted, inside the worktree alone
  const cfg = async (coverage: string) => {
    writeFileSync(join(rig.repo, '.laki.json'), JSON.stringify({ coverage }))
    const { hash } = await rig.rpc('projectTrust', { id: p.id })
    await rig.rpc('projectTrust', { id: p.id, hash })
  }
  mkdirSync(join(ws.path, 'out'))
  put('out/cov.info', rec('b.ts', '1,5'), 4000)
  writeFileSync(join(rig.repo, '.laki.json'), JSON.stringify({ coverage: 'out/cov.info' }))
  assert.equal((await read()).path, 'coverage/lcov.info', 'not trusted yet')
  await cfg('out/cov.info')
  assert.deepEqual((({ path, files }) => ({ path, files }))(await read()), { path: 'out/cov.info', files: { 'b.ts': { hit: [1], miss: [] } } })
  writeFileSync(join(rig.repo, 'secret.info'), rec('a.ts', '1,1'))
  symlinkSync(join(rig.repo, 'secret.info'), join(ws.path, 'link.info'))
  for (const out of ['link.info', join(rig.repo, 'secret.info'), '../secret.info']) {
    await cfg(out)
    assert.equal(await read().catch(e => /inside the workspace/.test(e.message) && null), null, out)
  }
})
