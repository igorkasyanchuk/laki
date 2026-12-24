// Changes' Revert: a hunk, picked lines of one, a whole file back to the base, and each one's Undo (hunkRedo)
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { blocksOf, inSpan, spanOf, splitRows } from '../src/renderer/src/text.ts'
import { fresh, shared, type Rig } from './helpers.ts'

const world = shared() // one daemon for this file's tests (helpers.ts shared)

// files committed to the repo's main, then a worktree off it
async function setup(rig: Rig, files: Record<string, string | Buffer>, host = '') {
  for (const [f, text] of Object.entries(files)) writeFileSync(join(rig.repo, f), text)
  const git = (...a: string[]) => execFileSync('git', a, { cwd: rig.repo, env: rig.env })
  git('add', '-A')
  git('commit', '-qm', 'base')
  const p = await rig.rpc('projectAdd', { path: host ? `${host}:${rig.repo}` : rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  return ws as { id: string; path: string }
}
const gitIn = (rig: Rig, ws: { path: string }, ...a: string[]) => execFileSync('git', a, { cwd: ws.path, env: rig.env, encoding: 'utf8' })
// a file's hunks as Changes reads them: the @@ line and its body up to the next @@ or file
async function hunks(rig: Rig, ws: { id: string }, path: string) {
  const all = (await rig.rpc('diff', { ws: ws.id })).diff.split('\n') as string[]
  const s = all.findIndex(l => l.startsWith('diff --git a/') && l.endsWith(` b/${path}`))
  assert.ok(s >= 0, `${path} in the diff`)
  const out: string[][] = []
  for (const l of all.slice(s + 1)) {
    if (l.startsWith('diff --git ')) break
    if (l.startsWith('@@')) out.push([l])
    else if (out.length) out.at(-1)!.push(l)
  }
  return out.map(h => h.join('\n'))
}
const read = (ws: { path: string }, f: string) => readFileSync(join(ws.path, f), 'utf8')
const lines = (n: number, f = (i: number) => `line ${i}`) => Array.from({ length: n }, (_, i) => f(i + 1)).join('\n') + '\n'

test('a whole hunk reverts, the others stay, and Undo puts it back', async t => {
  const rig = await world(t)
  const ws = await setup(rig, { 'a.txt': lines(30) })
  const now = lines(30, i => (i === 3 ? 'three!' : i === 25 ? 'twenty-five!' : `line ${i}`))
  writeFileSync(join(ws.path, 'a.txt'), now)
  const [h1, h2] = await hunks(rig, ws, 'a.txt')
  assert.ok(h1 && h2, 'two hunks')
  const { id } = await rig.rpc('hunkUndo', { ws: ws.id, path: 'a.txt', hunk: h1 })
  assert.equal(read(ws, 'a.txt'), lines(30, i => (i === 25 ? 'twenty-five!' : `line ${i}`)))
  assert.deepEqual(await hunks(rig, ws, 'a.txt'), [h2])
  await rig.rpc('hunkRedo', { ws: ws.id, id })
  assert.equal(read(ws, 'a.txt'), now)
  await assert.rejects(rig.rpc('hunkRedo', { ws: ws.id, id }), /nothing to undo/)
  assert.equal(gitIn(rig, ws, 'diff', '--cached', '--name-only'), '', 'nothing staged')
})

test("a revert's Undo survives a daemon restart (<data>/undos, 0600); gone with its workspace", async t => {
  const rig = await fresh(t) // stops and starts its daemon: not the shared one
  const ws = await setup(rig, { 'a.txt': lines(30) })
  const now = lines(30, i => (i === 3 ? 'three!' : `line ${i}`))
  writeFileSync(join(ws.path, 'a.txt'), now)
  const [h] = await hunks(rig, ws, 'a.txt')
  const { id } = await rig.rpc('hunkUndo', { ws: ws.id, path: 'a.txt', hunk: h })
  assert.equal(read(ws, 'a.txt'), lines(30))
  const file = join(rig.data, 'undos', `${ws.id}.json`)
  assert.equal(statSync(file).mode & 0o777, 0o600)
  assert.equal(statSync(join(rig.data, 'undos')).mode & 0o777, 0o700)
  await rig.stop()
  await rig.start()
  await rig.rpc('hunkRedo', { ws: ws.id, id })
  assert.equal(read(ws, 'a.txt'), now, 'Undo after the restart')
  assert.ok(!existsSync(file), 'used: none left to keep')
  await rig.rpc('hunkUndo', { ws: ws.id, path: 'a.txt', hunk: h })
  assert.ok(existsSync(file))
  await rig.rpc('wsRm', { id: ws.id, force: true })
  assert.ok(!existsSync(file), 'gone with its workspace')
})

test('picked lines revert alone; a hunk with no context lines (a count of 0)', async t => {
  const rig = await world(t)
  const ws = await setup(rig, { 'b.txt': '1\n2\n3\n', 'empty.txt': '', 'one.txt': 'x\n' })
  writeFileSync(join(ws.path, 'b.txt'), '1\nA\nB\n3\n')
  const [h] = await hunks(rig, ws, 'b.txt')
  assert.deepEqual(h.split('\n').slice(1), [' 1', '-2', '+A', '+B', ' 3'])
  await rig.rpc('hunkUndo', { ws: ws.id, path: 'b.txt', hunk: h, lines: [1, 3] }) // -2 and +B
  assert.equal(read(ws, 'b.txt'), '1\n2\nA\n3\n')
  await assert.rejects(rig.rpc('hunkUndo', { ws: ws.id, path: 'b.txt', hunk: (await hunks(rig, ws, 'b.txt'))[0], lines: [0] }), /pick a line the agent added or took out/)
  await assert.rejects(rig.rpc('hunkUndo', { ws: ws.id, path: 'b.txt', hunk: (await hunks(rig, ws, 'b.txt'))[0], lines: [99] }), /indexes into the hunk/)

  // a file that was empty: @@ -0,0 +1 @@, its undo @@ -1,1 +0,0 @@
  writeFileSync(join(ws.path, 'empty.txt'), 'x\n')
  const [e] = await hunks(rig, ws, 'empty.txt')
  assert.match(e, /^@@ -0,0 \+1 @@/)
  await rig.rpc('hunkUndo', { ws: ws.id, path: 'empty.txt', hunk: e })
  assert.equal(read(ws, 'empty.txt'), '')
  // and one emptied: @@ -1 +0,0 @@, its undo @@ -0,0 +1,1 @@
  writeFileSync(join(ws.path, 'one.txt'), '')
  const [o] = await hunks(rig, ws, 'one.txt')
  assert.match(o, /^@@ -1 \+0,0 @@/)
  const { id } = await rig.rpc('hunkUndo', { ws: ws.id, path: 'one.txt', hunk: o })
  assert.equal(read(ws, 'one.txt'), 'x\n')
  await rig.rpc('hunkRedo', { ws: ws.id, id })
  assert.equal(read(ws, 'one.txt'), '')
})

test("a new file's hunk takes the file away, a deleted file's brings it back, whole only", async t => {
  const rig = await world(t)
  const ws = await setup(rig, { 'gone.txt': 'one\ntwo\n' })
  writeFileSync(join(ws.path, 'new.txt'), 'hello\nworld\n')
  const [n] = await hunks(rig, ws, 'new.txt')
  const { id } = await rig.rpc('hunkUndo', { ws: ws.id, path: 'new.txt', hunk: n })
  assert.ok(!existsSync(join(ws.path, 'new.txt')))
  await rig.rpc('hunkRedo', { ws: ws.id, id })
  assert.equal(read(ws, 'new.txt'), 'hello\nworld\n')
  // some lines of a new file: it stays, without them
  await rig.rpc('hunkUndo', { ws: ws.id, path: 'new.txt', hunk: (await hunks(rig, ws, 'new.txt'))[0], lines: [1] })
  assert.equal(read(ws, 'new.txt'), 'hello\n')

  unlinkSync(join(ws.path, 'gone.txt'))
  const [d] = await hunks(rig, ws, 'gone.txt')
  await assert.rejects(rig.rpc('hunkUndo', { ws: ws.id, path: 'gone.txt', hunk: d, lines: [0] }), /whole or not at all/)
  await rig.rpc('hunkUndo', { ws: ws.id, path: 'gone.txt', hunk: d })
  assert.equal(read(ws, 'gone.txt'), 'one\ntwo\n')
})

test('a hunk changed since the diff was read is refused; a path outside too', async t => {
  const rig = await world(t)
  const ws = await setup(rig, { 'c.txt': '1\n2\n3\n' })
  writeFileSync(join(ws.path, 'c.txt'), '1\nB\n3\n')
  const [h] = await hunks(rig, ws, 'c.txt')
  writeFileSync(join(ws.path, 'c.txt'), '1\nC\n3\n') // the agent again
  await assert.rejects(rig.rpc('hunkUndo', { ws: ws.id, path: 'c.txt', hunk: h }), /c\.txt changed since you looked: refresh Changes/)
  assert.equal(read(ws, 'c.txt'), '1\nC\n3\n')
  await assert.rejects(rig.rpc('hunkUndo', { ws: ws.id, path: '../x', hunk: h }), /not a path inside the workspace/)
  await assert.rejects(rig.rpc('fileUndo', { ws: ws.id, path: 'README.md' }), /no changes to revert/)
})

test('a committed hunk reverts in the worktree, the commit stays', async t => {
  const rig = await world(t)
  const ws = await setup(rig, { 'd.txt': '1\n2\n3\n' })
  writeFileSync(join(ws.path, 'd.txt'), '1\ntwo\n3\n')
  gitIn(rig, ws, 'commit', '-qam', 'agent')
  const head = gitIn(rig, ws, 'rev-parse', 'HEAD')
  await rig.rpc('hunkUndo', { ws: ws.id, path: 'd.txt', hunk: (await hunks(rig, ws, 'd.txt'))[0] })
  assert.equal(read(ws, 'd.txt'), '1\n2\n3\n')
  assert.equal(gitIn(rig, ws, 'rev-parse', 'HEAD'), head)
  assert.equal(gitIn(rig, ws, 'status', '--porcelain'), ' M d.txt\n', 'changed in the worktree only')
})

test('a renamed file, a CRLF file, a file with no newline at its end', async t => {
  const rig = await world(t)
  const ws = await setup(rig, { 'r.txt': lines(10), 'crlf.txt': 'a\r\nb\r\nc\r\n', 'nl.txt': 'a\nb' })
  gitIn(rig, ws, 'mv', 'r.txt', 's.txt')
  writeFileSync(join(ws.path, 's.txt'), lines(10, i => (i === 5 ? 'five!' : `line ${i}`)))
  gitIn(rig, ws, 'commit', '-qam', 'renamed')
  const d = (await rig.rpc('diff', { ws: ws.id })).diff
  assert.match(d, /rename from r\.txt\nrename to s\.txt/)
  await rig.rpc('hunkUndo', { ws: ws.id, path: 's.txt', hunk: (await hunks(rig, ws, 's.txt'))[0] })
  assert.equal(read(ws, 's.txt'), lines(10))
  assert.ok(!existsSync(join(ws.path, 'r.txt')), 'it stays renamed')

  writeFileSync(join(ws.path, 'crlf.txt'), 'a\r\nB\r\nc\r\n')
  const [c] = await hunks(rig, ws, 'crlf.txt')
  assert.ok(c.includes('+B\r'), '\\r kept')
  await rig.rpc('hunkUndo', { ws: ws.id, path: 'crlf.txt', hunk: c })
  assert.equal(read(ws, 'crlf.txt'), 'a\r\nb\r\nc\r\n')

  writeFileSync(join(ws.path, 'nl.txt'), 'a\nc')
  const [n] = await hunks(rig, ws, 'nl.txt')
  assert.match(n, /\\ No newline at end of file/)
  const { id } = await rig.rpc('hunkUndo', { ws: ws.id, path: 'nl.txt', hunk: n })
  assert.equal(read(ws, 'nl.txt'), 'a\nb')
  await rig.rpc('hunkRedo', { ws: ws.id, id })
  assert.equal(read(ws, 'nl.txt'), 'a\nc')
  // only the + line: the - line stays out, so the file ends at a
  await rig.rpc('hunkUndo', { ws: ws.id, path: 'nl.txt', hunk: n, lines: [n.split('\n').slice(1).findIndex(l => l === '+c')] })
  assert.equal(read(ws, 'nl.txt'), 'a\n')
})

test('fileUndo: modified, added, deleted and binary files, each with Undo; nothing staged', async t => {
  const rig = await world(t)
  const bin = Buffer.from([0, 1, 2, 3, 255, 0, 7])
  const ws = await setup(rig, { 'm.txt': '1\n2\n', 'del.txt': 'bye\n', 'img.bin': bin })
  writeFileSync(join(ws.path, 'm.txt'), '1\ntwo\n')
  writeFileSync(join(ws.path, 'add.txt'), 'new\n')
  unlinkSync(join(ws.path, 'del.txt'))
  const bin2 = Buffer.from([9, 0, 9, 0])
  writeFileSync(join(ws.path, 'img.bin'), bin2)
  gitIn(rig, ws, 'add', 'm.txt') // staged before: it stays staged as it was
  const index = gitIn(rig, ws, 'ls-files', '--stage')
  const cached = gitIn(rig, ws, 'diff', '--cached', '--name-only')

  const m = await rig.rpc('fileUndo', { ws: ws.id, path: 'm.txt' })
  assert.equal(read(ws, 'm.txt'), '1\n2\n')
  const a = await rig.rpc('fileUndo', { ws: ws.id, path: 'add.txt' })
  assert.ok(!existsSync(join(ws.path, 'add.txt')))
  const d = await rig.rpc('fileUndo', { ws: ws.id, path: 'del.txt' })
  assert.equal(read(ws, 'del.txt'), 'bye\n')
  const b = await rig.rpc('fileUndo', { ws: ws.id, path: 'img.bin' })
  assert.deepEqual(readFileSync(join(ws.path, 'img.bin')), bin)
  assert.equal(gitIn(rig, ws, 'ls-files', '--stage'), index, 'the index as it was')
  assert.equal(gitIn(rig, ws, 'diff', '--cached', '--name-only'), cached)

  for (const u of [m, a, d, b]) await rig.rpc('hunkRedo', { ws: ws.id, id: u.id })
  assert.equal(read(ws, 'm.txt'), '1\ntwo\n')
  assert.equal(read(ws, 'add.txt'), 'new\n')
  assert.ok(!existsSync(join(ws.path, 'del.txt')))
  assert.deepEqual(readFileSync(join(ws.path, 'img.bin')), bin2)
  assert.equal(gitIn(rig, ws, 'ls-files', '--stage'), index)
})

test('a renamed file reverts whole: back to its old name', async t => {
  const rig = await world(t)
  const ws = await setup(rig, { 'old.txt': lines(10) })
  gitIn(rig, ws, 'mv', 'old.txt', 'new.txt')
  gitIn(rig, ws, 'commit', '-qm', 'renamed')
  const u = await rig.rpc('fileUndo', { ws: ws.id, path: 'new.txt' })
  assert.equal(read(ws, 'old.txt'), lines(10))
  assert.ok(!existsSync(join(ws.path, 'new.txt')))
  await rig.rpc('hunkRedo', { ws: ws.id, id: u.id })
  assert.equal(read(ws, 'new.txt'), lines(10))
  assert.ok(!existsSync(join(ws.path, 'old.txt')))
})

test('over SSH: a hunk, a file and their Undo on the host', async t => {
  const rig = await world(t)
  const ws = await setup(rig, { 'h.txt': '1\n2\n3\n' }, 'devbox')
  writeFileSync(join(ws.path, 'h.txt'), '1\nB\n3\n')
  writeFileSync(join(ws.path, 'n.txt'), 'new\n')
  const { id } = await rig.rpc('hunkUndo', { ws: ws.id, path: 'h.txt', hunk: (await hunks(rig, ws, 'h.txt'))[0] })
  assert.equal(read(ws, 'h.txt'), '1\n2\n3\n')
  await rig.rpc('hunkRedo', { ws: ws.id, id })
  assert.equal(read(ws, 'h.txt'), '1\nB\n3\n')
  const f = await rig.rpc('fileUndo', { ws: ws.id, path: 'h.txt' })
  assert.equal(read(ws, 'h.txt'), '1\n2\n3\n')
  await rig.rpc('hunkRedo', { ws: ws.id, id: f.id })
  assert.equal(read(ws, 'h.txt'), '1\nB\n3\n')
  await rig.rpc('fileUndo', { ws: ws.id, path: 'n.txt' })
  assert.ok(!existsSync(join(ws.path, 'n.txt')))
})

test("a folder without git can't revert", async t => {
  const rig = await world(t)
  const dir = mkdtempSync(join(rig.home, 'plain-'))
  writeFileSync(join(dir, 'f.txt'), 'x\n')
  const p = await rig.rpc('projectAdd', { path: dir })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  await assert.rejects(rig.rpc('hunkUndo', { ws: ws.id, path: 'f.txt', hunk: '@@ -1 +1 @@' }), /not a git repo/)
  await assert.rejects(rig.rpc('fileUndo', { ws: ws.id, path: 'f.txt' }), /not a git repo/)
})

test("Uncommitted: only what isn't committed (against HEAD), its hunks and files revert to the last commit", async t => {
  const rig = await world(t)
  const ws = await setup(rig, { 'a.txt': lines(30), 'b.txt': 'b\n' })
  // a commit on the branch, then an edit over it and a new file
  writeFileSync(join(ws.path, 'a.txt'), lines(30, i => (i === 3 ? 'three!' : `line ${i}`)))
  gitIn(rig, ws, 'commit', '-qam', 'on the branch')
  writeFileSync(join(ws.path, 'a.txt'), lines(30, i => (i === 3 ? 'three!' : i === 5 ? 'five!' : `line ${i}`)))
  writeFileSync(join(ws.path, 'b.txt'), 'b!\n')
  const all = await rig.rpc('diff', { ws: ws.id })
  const now = await rig.rpc('diff', { ws: ws.id, uncommitted: true })
  assert.match(all.diff, /\+three!\n.*\n\+five!/s, 'the branch: its commit and what is not committed, one hunk')
  assert.equal(now.from, 'HEAD')
  assert.deepEqual([now.diff.includes('+three!'), now.diff.includes(' three!'), now.diff.includes('+five!')], [false, true, true])
  const h = now.diff.split('\n').slice(now.diff.split('\n').findIndex((l: string) => l.startsWith('@@'))).join('\n').split('\ndiff --git')[0]
  // a hunk of Uncommitted isn't one of the branch's view: refused there, reverted here to HEAD (the commit stays)
  await assert.rejects(rig.rpc('hunkUndo', { ws: ws.id, path: 'a.txt', hunk: h }), /changed since you looked/)
  await rig.rpc('hunkUndo', { ws: ws.id, path: 'a.txt', hunk: h, uncommitted: true })
  assert.equal(read(ws, 'a.txt'), lines(30, i => (i === 3 ? 'three!' : `line ${i}`)))
  await rig.rpc('fileUndo', { ws: ws.id, path: 'b.txt', uncommitted: true })
  assert.equal(read(ws, 'b.txt'), 'b\n')
  assert.deepEqual((await rig.rpc('diff', { ws: ws.id, uncommitted: true })).files, [])
})

test("the user's diff.mnemonicPrefix or diff.noprefix: each file read by its name, a hunk still reverts", async t => {
  const rig = await world(t)
  const ws = await setup(rig, { 'a.txt': lines(5) })
  for (const c of ['diff.mnemonicPrefix', 'diff.noprefix']) {
    gitIn(rig, ws, 'config', c, 'true')
    writeFileSync(join(ws.path, 'a.txt'), lines(5, i => (i === 2 ? 'two!' : `line ${i}`)))
    writeFileSync(join(ws.path, 'new.txt'), 'n\n')
    const d = await rig.rpc('diff', { ws: ws.id })
    assert.deepEqual(d.diff.split('\n').filter((l: string) => l.startsWith('diff --git ')), ['diff --git a/a.txt b/a.txt', 'diff --git a/new.txt b/new.txt'], c)
    const [h] = await hunks(rig, ws, 'a.txt')
    await rig.rpc('hunkUndo', { ws: ws.id, path: 'a.txt', hunk: h })
    assert.equal(read(ws, 'a.txt'), lines(5), c)
    unlinkSync(join(ws.path, 'new.txt'))
    gitIn(rig, ws, 'config', '--unset', c)
  }
})

// Hide whitespace (Diff.tsx useHideSpace): diff's and turnDiff's noSpace is git diff -w for the text; the files' +/-
// stay git's, and a file whose changes are all whitespace is in files with no text of its own
test('Hide whitespace: an indented block shows only its real change; a whitespace-only file is listed, not in the text', async t => {
  const rig = await world(t)
  const ws = await setup(rig, { 'a.js': 'if (x) {\nf()\ng()\n}\n', 'b.txt': 'one\ntwo\n' })
  writeFileSync(join(ws.path, 'a.js'), 'if (x) {\n  f()\n  g()\n  h()\n}\n') // indented, and one new line
  writeFileSync(join(ws.path, 'b.txt'), 'one  \ntwo\n') // trailing spaces only
  const all = await rig.rpc('diff', { ws: ws.id })
  const hidden = await rig.rpc('diff', { ws: ws.id, noSpace: true })
  assert.deepEqual(hidden.files, all.files, 'the same files and counts: numstat as it is')
  assert.deepEqual(all.files.map((f: any) => [f.path, f.add, f.del]), [['a.js', 3, 2], ['b.txt', 1, 1]])
  const changed = (d: string) => d.split('\n').filter(l => /^[+-](?![+-])/.test(l))
  assert.deepEqual(changed(all.diff), ['-f()', '-g()', '+  f()', '+  g()', '+  h()', '-one', '+one  '])
  assert.deepEqual(changed(hidden.diff), ['+  h()'], 'only the real change')
  assert.match(hidden.diff, /^ {3}f\(\)$/m, 'the indented lines as context, their new text')
  assert.ok(!hidden.diff.includes('b/b.txt'), 'whitespace only: no text of its own')
  assert.ok(!(await rig.rpc('diff', { ws: ws.id, uncommitted: true, noSpace: true })).diff.includes('b/b.txt'), 'Uncommitted too')
})

// R153: Changes and Review ask again every few seconds with the sig they have: nothing moved, nothing read
test("R153: diff with the sig it has: same while nothing moved; an edit, a new file, a commit, another way of asking: whole", async t => {
  const rig = await world(t)
  const ws = await setup(rig, { 'a.js': 'one\ntwo\n', 'b.txt': 'b\n' })
  const ask = (have: string, o: object = {}) => rig.rpc('diff', { ws: ws.id, have, ...o })
  assert.equal((await rig.rpc('diff', { ws: ws.id })).sig, undefined, 'not asked: none made')
  writeFileSync(join(ws.path, 'a.js'), 'one\nTWO\n')
  let d = await ask('')
  assert.match(d.diff, /^\+TWO$/m)
  const whole = async (why: string, o: object = {}) => {
    const n = await ask(d.sig, o)
    assert.ok(!n.same && typeof n.diff === 'string' && n.sig !== d.sig, why)
    return n
  }
  assert.deepEqual(await ask(d.sig), { same: true })
  writeFileSync(join(ws.path, 'a.js'), 'one\nTOO\n') // the same size and status
  d = await whole('edited again')
  assert.match(d.diff, /^\+TOO$/m)
  mkdirSync(join(ws.path, 'näw dir'))
  writeFileSync(join(ws.path, 'näw dir', 'n.txt'), 'n1\n')
  d = await whole('a new file')
  assert.deepEqual(await ask(d.sig), { same: true })
  writeFileSync(join(ws.path, 'näw dir', 'n.txt'), 'n2\n')
  d = await whole('an untracked one edited, in a folder')
  await whole('Uncommitted', { uncommitted: true }), await whole('Hide whitespace', { noSpace: true }), await whole('one file', { path: 'a.js' })
  gitIn(rig, ws, 'add', '-A'), gitIn(rig, ws, 'commit', '-qm', 'x')
  d = await whole('a commit')
  assert.deepEqual(await ask(d.sig), { same: true })
})
test("R153: a submodule's next commit, which git's status says nothing new of, is read", async t => {
  const rig = await world(t)
  const ws = await setup(rig, { 'a.js': 'one\n' })
  const lib = join(ws.path, 'lib')
  const libGit = (...a: string[]) => execFileSync('git', ['-C', lib, ...a], { env: rig.env, encoding: 'utf8' }).trim()
  const next = (text: string) => (writeFileSync(join(lib, 'src', 'a.txt'), text), libGit('commit', '-qam', text.trim()), libGit('rev-parse', 'HEAD'))
  mkdirSync(join(lib, 'src'), { recursive: true })
  execFileSync('git', ['init', '-q', '-b', 'main', lib], { env: rig.env })
  writeFileSync(join(lib, 'src', 'a.txt'), 'a\n')
  libGit('add', '-A'), libGit('commit', '-qm', 'a')
  gitIn(rig, ws, 'add', 'lib'), gitIn(rig, ws, 'commit', '-qm', 'lib')
  const ask = (have: string) => rig.rpc('diff', { ws: ws.id, uncommitted: true, have })
  const b = next('b\n')
  const d = await ask('')
  assert.ok(d.diff.includes(`+Subproject commit ${b}`), d.diff)
  const c = next('c\n')
  assert.ok((await ask(d.sig ?? '')).diff?.includes(`+Subproject commit ${c}`), 'the new one')
})

test("R153: Review reads a file you loaded by itself again as the changes move, its counts as they were or not; gone or in the diff: let go", async () => {
  const { loadedNow } = await import('../src/renderer/src/text.ts')
  const row = (path: string) => ({ path, add: 0, del: 0, status: 'A' }) // a new file past the first 100: no counts, edited or not
  assert.deepEqual(loadedNow(['a', 'b', 'c', 'd'], [row('a'), row('b'), row('d')], new Set(['a', 'b', 'c'])), ['a', 'b'])
  assert.deepEqual(loadedNow([], [row('a')], new Set(['a'])), [])
})

// generated files (shared/overlap.ts generatedOf, files.ts genMark): Changes and Review fold them, nothing else changes
test('generatedOf: lock files by name, and what check-attr says is set or true', async () => {
  const { generatedOf } = await import('../src/shared/overlap.ts')
  const paths = ['package-lock.json', 'web/yarn.lock', 'go.sum', 'src/api.gen.ts', 'src/b.ts', 'c.ts', 'd.ts', 'lock.json']
  const said = ['src/api.gen.ts', 'linguist-generated', 'set', 'src/b.ts', 'linguist-generated', 'unspecified', 'c.ts', 'linguist-generated', 'true', 'd.ts', 'linguist-generated', 'false', ''].join('\0')
  assert.deepEqual([...generatedOf(paths, said)].sort(), ['c.ts', 'go.sum', 'package-lock.json', 'src/api.gen.ts', 'web/yarn.lock'])
  assert.deepEqual([...generatedOf(['a.ts'], '')], [], "check-attr's failure: none but lock files")
})

test('generated files: a .gitattributes line and a lock file marked gen in diff; numstat and the text as they are', async t => {
  const rig = await world(t)
  const ws = await setup(rig, { '.gitattributes': 'src/client/** linguist-generated\n', 'a.ts': 'a\n' })
  mkdirSync(join(ws.path, 'src/client'), { recursive: true })
  writeFileSync(join(ws.path, 'src/client/api.ts'), 'export const x = 1\n')
  writeFileSync(join(ws.path, 'package-lock.json'), '{}\n')
  writeFileSync(join(ws.path, 'a.ts'), 'b\n')
  gitIn(rig, ws, 'add', '-A')
  gitIn(rig, ws, 'commit', '-qm', 'gen')
  const d = await rig.rpc('diff', { ws: ws.id })
  assert.deepEqual(d.files.map((f: any) => [f.path, !!f.gen, f.add]).sort(), [['a.ts', false, 1], ['package-lock.json', true, 1], ['src/client/api.ts', true, 1]])
  assert.ok(d.diff.includes('b/src/client/api.ts') && d.diff.includes('b/package-lock.json'), 'their text still there: only the window folds them')
})

// U125: a long file's rows in blocks, each drawn as it comes near
test('U125: a long file is cut at its hunks, in order, no pair split; a line is in the block that has it', () => {
  type L = { text: string; old?: number; new?: number }
  const isHead = (l: L) => l.text.startsWith('@@')
  const plain = (n: number): L[] => Array.from({ length: n }, (_, i) => ({ text: ` ${i + 1}`, old: i + 1, new: i + 1 }))
  assert.deepEqual(blocksOf([], isHead), [])
  assert.deepEqual(blocksOf(plain(800), isHead), [[0, 800]])
  const big = plain(24_000)
  const cuts = blocksOf(big, isHead)
  assert.equal(cuts.length, 60)
  assert.deepEqual(cuts.flatMap(([a, b]) => big.slice(a, b)), big)
  // a jump to line 20,000: one block has it, by its numbers
  const has = cuts.filter(([a, b]) => inSpan(spanOf(big.slice(a, b)), 'new', 20_000))
  assert.deepEqual(has, [[19_600, 20_000]])
  // a hunk's head near the place is where it's cut; no head near: the place itself; no crumb at the end
  const heads = plain(1230).map((l, i) => (i === 385 || i === 900 ? { text: '@@ -1 +1 @@' } : l))
  assert.deepEqual(blocksOf(heads, isHead), [[0, 385], [385, 785], [785, 1230]])
  // two columns: the paired rows are cut, so both sides of one are in one block
  const edits: L[] = Array.from({ length: 1000 }, (_, i) => [{ text: '-a', old: 2 * i + 1 }, { text: '+b', new: 2 * i + 1 }, { text: ' c', old: 2 * i + 2, new: 2 * i + 2 }]).flat()
  const rows = splitRows(edits)
  const parts = blocksOf(rows, r => !!r.full && isHead(r.full))
  assert.equal(parts.length, 5)
  assert.deepEqual(parts.flatMap(([a, b]) => rows.slice(a, b)), rows)
  // a side a block has none of holds no line
  assert.equal(inSpan(spanOf([{ new: 5 }, { new: 6 }]), 'old', 0), false)
})
