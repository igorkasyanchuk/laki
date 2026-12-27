import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { askedMerge, PART_MAX, readMore, readWords, reviewParts } from '../src/shared/reviewParts.ts'
import { fresh, until } from './helpers.ts'

const file = (name: string, n: number, word = 'x') => `diff --git a/${name} b/${name}\n--- a/${name}\n+++ b/${name}\n@@ -0,0 +1 @@\n+${word.repeat(n)}\n`

test('R301: a diff in parts: code, tests, docs; lock and generated files named, never sent; what is left named', () => {
  const small = reviewParts(file('README.md', 10) + file('test/a.test.ts', 10) + file('package-lock.json', 90_000) + file('src/a.ts', 10) + file('dist/x.js', 10))
  assert.equal(small.parts.length, 1)
  assert.deepEqual([...small.parts[0].matchAll(/^\+\+\+ b\/(.+)$/gm)].map(m => m[1]), ['src/a.ts', 'test/a.test.ts', 'README.md'])
  assert.match(small.parts[0], /generated or a lock file, not shown: package-lock\.json, dist\/x\.js/)
  assert.deepEqual(small.read, { files: 3, of: 3 })
  assert.equal(readWords(small.read), '')
  // ten of 40,000: one a part (a second doesn't fit), four parts, six left; a small one still finds room
  const big = Array.from({ length: 10 }, (_, i) => file(`src/f${i}.ts`, 40_000)).join('') + file('test/small.test.ts', 100)
  const r = reviewParts(big)
  assert.equal(r.parts.length, 4)
  assert.ok(r.parts.every(p => p.length <= PART_MAX))
  assert.deepEqual(r.read, { files: 5, of: 11, left: ['src/f4.ts', 'src/f5.ts', 'src/f6.ts', 'src/f7.ts', 'src/f8.ts', 'src/f9.ts'] })
  assert.equal(readWords(r.read), 'read 5 of 11 files')
  const rest = reviewParts(big, r.read.left)
  assert.equal(rest.parts.length, 4)
  assert.deepEqual(readMore(r.read, rest.read), { files: 9, of: 11, left: ['src/f8.ts', 'src/f9.ts'] })
  // one over a part: its start, and how far is said; Read the rest goes on from there, to its end
  const long = file('src/giant.ts', 100_000) + file('src/z.ts', 10)
  const giant = reviewParts(long)
  assert.deepEqual([giant.parts.length, giant.read], [2, { files: 1, of: 2, left: ['src/giant.ts (its first 60000 characters only)'] }])
  assert.match(giant.parts[0], /cut at 60000 characters/)
  const more = reviewParts(long, giant.read.left)
  assert.match(more.parts[0], /^\n\(src\/giant\.ts's diff, from its character 60000 on\)\nx+\n$/)
  assert.deepEqual(readMore(giant.read, more.read), { files: 2, of: 2 })
  // every file left is named, however many: the rest is never taken for read
  const many = Array.from({ length: 900 }, (_, i) => file(`src/m${i}.ts`, 900)).join('')
  let read = reviewParts(many).read
  while (read.left) read = readMore(read, reviewParts(many, read.left).read)
  assert.deepEqual(read, { files: 900, of: 900 })
  assert.match(reviewParts(file('package-lock.json', 10)).parts[0], /not shown: package-lock\.json/, 'nothing else changed: said all the same')
  assert.deepEqual(reviewParts(''), { parts: [], read: { files: 0, of: 0 } })
})

test('R301: what you asked, over the parts: done by any; not done only when all of it was read, else not known', () => {
  const parts = [[{ done: false, text: 'Add a test' }, { done: true, text: 'fix the total' }], [{ done: true, text: 'add a test.' }, { done: false, text: 'fix the total' }, { done: false, text: 'update the docs' }]]
  assert.deepEqual(askedMerge(parts, true), [{ done: true, text: 'Add a test' }, { done: true, text: 'fix the total' }, { done: false, text: 'update the docs' }])
  assert.deepEqual(askedMerge(parts, false)[2], { done: false, text: 'update the docs', unknown: true })
})

test('R301: a bug in the last file of a 150 KB diff is found; of 400 KB what was not read is said, and Read the rest reads it', async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '200' } })
  await rig.rpc('settingsSet', { env: { FAKE_REVIEW: 'find' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { check: { steps: [], review: 'claude' } } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  await until(() => rig.tab(ws.id), 'its agent')
  mkdirSync(join(ws.path, 'src'), { recursive: true })
  const put = (n: number) => { for (let i = 0; i < n; i++) writeFileSync(join(ws.path, `src/f${i}.js`), '// line\n'.repeat(5000)) }
  const calls = () => rig.fakeLog().filter((l: any) => l.bin === 'claude' && l.args[0] === '-p').length
  const checked = async () => {
    const now = async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).check
    const was = (await now())?.at
    await rig.rpc('checkAgain', { ws: ws.id })
    return until(async () => (c => c && c.at !== was && c.status !== 'checking' && c)(await now()), 'its check') as any
  }
  put(3)
  writeFileSync(join(ws.path, 'src/z.js'), 'BUG_HERE\n')
  const one = await checked()
  assert.deepEqual([one.status, one.review.state, one.review.read], ['passed', 'note', undefined])
  assert.match(one.review.note, /z\.js:1 it drops the last row/)
  assert.ok(calls() >= 3, 'a call a part')
  // every part's notes are kept, not the first five of them all
  await rig.rpc('settingsSet', { env: { FAKE_REVIEW: 'src/a.js:1 one\nsrc/a.js:2 two\nsrc/a.js:3 three' } })
  const parts = await checked()
  assert.ok(parts.review.note.split('\n').length >= 9, parts.review.note)
  await rig.rpc('settingsSet', { env: { FAKE_REVIEW: 'find' } })
  // 400 KB, the bug where it isn't read
  put(9)
  writeFileSync(join(ws.path, 'src/z.js'), `BUG_HERE\n${'// line\n'.repeat(5000)}`)
  const two = await checked()
  assert.deepEqual([two.review.state, two.review.read.files, two.review.read.of, two.review.read.left.at(-1)], ['pass', 4, 10, 'src/z.js'])
  await rig.rpc('checkAgain', { ws: ws.id, rest: true })
  await rig.rpc('checkAgain', { ws: ws.id, rest: true })
  const three = (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).check
  assert.deepEqual([three.review.state, three.review.read], ['note', undefined], 'all of it read now')
  await assert.rejects(rig.rpc('checkAgain', { ws: ws.id, rest: true }), /it read all of it/)
  // Second opinion the same
  const op = await rig.rpc('secondOpinion', { ws: ws.id, agent: 'claude' })
  assert.deepEqual([op.lgtm, op.read.files, op.read.of], [true, 4, 10])
  await rig.rpc('secondOpinion', { ws: ws.id, agent: 'claude', rest: true })
  const all = await rig.rpc('secondOpinion', { ws: ws.id, agent: 'claude', rest: true })
  assert.deepEqual([all.lgtm, all.findings.length, all.read], [false, 1, undefined])
  // the diff changed between the two reads: the kept one stays as old as its first part
  await rig.rpc('secondOpinion', { ws: ws.id, agent: 'claude' })
  writeFileSync(join(ws.path, 'src/f0.js'), '// changed\n'.repeat(5000))
  await rig.rpc('secondOpinion', { ws: ws.id, agent: 'claude', rest: true })
  assert.equal((await rig.rpc('opinionLast', { ws: ws.id })).stale, true)
  // a turn that ends while Read the rest runs is checked once it's over, not dropped
  const four = await checked()
  const tab = (await rig.tab(ws.id)) as any
  const going = rig.rpc('checkAgain', { ws: ws.id, rest: true })
  writeFileSync(join(ws.path, 'src/late.js'), 'late\n')
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await rig.rpc('hook', { tab: tab.id, state: 'done', payload: { last_assistant_message: 'done' } })
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).check.at, four.at, 'it waits')
  await going
  await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).check.at !== four.at, 'its own check')
})
