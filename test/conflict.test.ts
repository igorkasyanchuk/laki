// F17: a conflicted file's markers (shared/conflict.ts): read into places, written back with each one's pick
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { canRebuild } from '../src/daemon/lockMerge.ts'
import { markTokens, pairSides } from '../src/renderer/src/text.ts'
import { conflictDrafts, editTyped, parseConflict, placesIn, type Take, takeParts, takeText } from '../src/shared/conflict.ts'

import { fresh, shared, until } from './helpers.ts'

const world = shared()
const take = (text: string, ...t: Take[]) => takeParts(parseConflict(text)!, t)

test('parseConflict: merge and diff3 markers, two places, the lines around them', () => {
  const text = 'a\n<<<<<<< HEAD\nmine 1\n=======\ntheirs 1\ntheirs 2\n>>>>>>> main\nb\n<<<<<<< HEAD\n||||||| 1a2b3c4\nwas\n=======\nnew\n>>>>>>> main\n'
  const parts = parseConflict(text)!
  assert.deepEqual(parts, ['a\n', { mine: 'mine 1\n', theirs: 'theirs 1\ntheirs 2\n', line: 2 }, 'b\n', { mine: '', base: 'was\n', theirs: 'new\n', line: 9 }])
  assert.equal(take(text, 'mine', 'theirs'), 'a\nmine 1\nb\nnew\n')
  assert.equal(take(text, 'both', 'mine'), 'a\nmine 1\ntheirs 1\ntheirs 2\nb\n')
  assert.equal(take(text, { text: 'edited\n' }, 'both'), 'a\nedited\nb\nnew\n')
  assert.equal(take(text, 'mine'), undefined, 'one not picked yet')
  // a rebase: git's first side is the branch it goes onto, yours the second
  assert.deepEqual(placesIn(parseConflict(text, true)!).map(p => [p.mine, p.theirs]), [['theirs 1\ntheirs 2\n', 'mine 1\n'], ['new\n', '']])
})

test('parseConflict: CRLF kept, no newline at the end, a ======= that is text', () => {
  const crlf = 'a\r\n<<<<<<< HEAD\r\nx\r\n=======\r\ny\r\n>>>>>>> main\r\nz'
  assert.deepEqual(placesIn(parseConflict(crlf)!), [{ mine: 'x\r\n', theirs: 'y\r\n', line: 2 }])
  assert.equal(take(crlf, 'mine'), 'a\r\nx\r\nz')
  assert.equal(take(crlf, 'both'), 'a\r\nx\r\ny\r\nz')
  const end = '<<<<<<< HEAD\nx\n=======\ny\n>>>>>>> main' // the last marker the file's last bytes
  assert.equal(take(end, 'theirs'), 'y\n')
  assert.equal(takeText({ mine: 'x', theirs: 'y\r\n', line: 1 }, 'both'), 'x\r\ny\r\n', "a side with no newline doesn't run into the other")
  const md = 'Title\n=======\n\n<<<<<<< HEAD\nx\n=======\ny\n>>>>>>> main\nEnd\n=======\n'
  assert.deepEqual(parseConflict(md), ['Title\n=======\n\n', { mine: 'x\n', theirs: 'y\n', line: 4 }, 'End\n=======\n'])
  assert.deepEqual(parseConflict('no markers\n========\n'), ['no markers\n========\n'])
  assert.deepEqual(parseConflict(''), [])
})

test("parseConflict: markers that can't be read for sure: none, never a guess", () => {
  for (const bad of ['<<<<<<< HEAD\nx\n', '<<<<<<< HEAD\nx\n=======\ny\n', '<<<<<<< HEAD\nx\n>>>>>>> main\n', '<<<<<<< a\n<<<<<<< b\n=======\n>>>>>>> b\n=======\n>>>>>>> a\n', '<<<<<<< HEAD\nTitle\n=======\nx\n=======\ny\n>>>>>>> main\n'])
    assert.equal(parseConflict(bad), undefined, bad)
})

test('parseConflict: a >>>>>>> that is the file\'s own text (R46): before the first place always; after one, only when a side had it and not the closing line', () => {
  assert.deepEqual(parseConflict('>>>>>>> quote\nx\n======='), ['>>>>>>> quote\nx\n======='], 'a ======= with no newline at the end too')
  const place = '<<<<<<< HEAD\nx\n=======\ny\n>>>>>>> main\n'
  assert.deepEqual(parseConflict(`>>>>>>> quote\n${place}`), ['>>>>>>> quote\n', { mine: 'x\n', theirs: 'y\n', line: 2 }])
  const after = `${place}z\n>>>>>>> quote\nend\n`
  assert.equal(parseConflict(after), undefined, 'which of the two closed it is not known')
  assert.deepEqual(parseConflict(after, false, ['>>>>>>> quote']), [{ mine: 'x\n', theirs: 'y\n', line: 1 }, 'z\n>>>>>>> quote\nend\n'])
  // the quote is in a side: the first > is the side's own, so nothing is sure
  const inside = '<<<<<<< HEAD\nx\n=======\ny\n>>>>>>> quote\nz\n>>>>>>> main\n'
  assert.equal(parseConflict(inside, false, ['>>>>>>> quote']), undefined)
  assert.equal(parseConflict(`${place}x\n>>>>>>> main\n`, false, ['>>>>>>> main']), undefined, "git's label and the file's own line are the same")
  assert.equal(parseConflict('<<<<<<< HEAD\nx\n=======', false, ['>>>>>>> quote']), undefined, 'one not closed')
})

// R51
test('conflictDrafts: picks and Edit text by workspace and file, for the file as it was read; on disk too; saved or over: gone', () => {
  let text = ''
  const disk = { read: () => text, write: (s: string) => void (text = s) }
  const a = conflictDrafts(disk)
  a.set('w1', 'a.ts', { was: 'x', takes: ['mine', undefined, { text: 'mine\n' }] })
  a.set('w2', 'a.ts', { was: 'x', takes: ['theirs'] })
  assert.deepEqual(a.get('w1', 'a.ts', 'x'), ['mine', undefined, { text: 'mine\n' }])
  // a reload: from the disk; each workspace and file its own
  const b = conflictDrafts(disk)
  assert.deepEqual(b.get('w1', 'a.ts', 'x'), ['mine', undefined, { text: 'mine\n' }])
  assert.deepEqual(b.get('w2', 'a.ts', 'x'), ['theirs'])
  assert.equal(b.get('w1', 'b.ts', 'x'), undefined)
  // the file changed since: forgotten, there too
  assert.equal(b.get('w2', 'a.ts', 'y'), undefined)
  assert.equal(b.get('w2', 'a.ts', 'x'), undefined)
  // another window's kept as this one writes; saved, or the merge over: gone
  b.set('w1', 'b.ts', { was: 'x', takes: ['both'] })
  a.set('w3', 'c.ts', { was: 'x', takes: ['mine'] })
  assert.deepEqual(conflictDrafts(disk).get('w1', 'b.ts', 'x'), ['both'])
  a.drop('w3', 'c.ts')
  b.drop('w1')
  assert.deepEqual([b.get('w1', 'a.ts', 'x'), b.get('w1', 'b.ts', 'x'), text], [undefined, undefined, ''])
  a.set('w1', 'a.ts', { was: 'x', takes: [undefined] })
  assert.equal(text, '', 'nothing picked: nothing kept')
  // past the cap the oldest goes from the disk, not from memory; a broken or refused disk: memory alone
  a.set('w', 'old', { was: 'x', takes: ['mine'] }, 1)
  a.set('w', 'big', { was: 'x', takes: [{ text: 'b'.repeat(399_990) }] }, 2)
  assert.deepEqual([conflictDrafts(disk).get('w', 'old', 'x'), a.get('w', 'old', 'x')], [undefined, ['mine']])
  const c = conflictDrafts({ read: () => '{"w\\u0000a":{"was":1}', write: () => {} })
  c.set('w', 'a', { was: 'x', takes: ['mine'] })
  assert.deepEqual(c.get('w', 'a', 'x'), ['mine'])
})

test('V38: pairSides: the lines both sides have, the words that differ where they part, a line alone with none', () => {
  const { mine, theirs } = pairSides('function total(a) {\n  return a * 2\n}\n', 'function total(a) {\n  log(a)\n  return a * 3\n}\n')
  assert.deepEqual(mine.map(l => [l.text, !!l.same]), [['function total(a) {', true], ['  return a * 2', false], ['}', true]])
  assert.deepEqual(theirs.map(l => [l.text, !!l.same]), [['function total(a) {', true], ['  log(a)', false], ['  return a * 3', false], ['}', true]])
  assert.deepEqual([mine[1].words!.filter(w => w[1]), theirs[1].words, theirs[2].words!.filter(w => w[1])], [[['2', true]], undefined, [['3', true]]], 'the line like it, past a new one')
  const far = pairSides('  for (const i of items) sum += i.price * i.qty\n', '  if (!items) return 0 // none\n  for (const i of items) sum += i.price - i.off\n')
  assert.deepEqual([!!far.theirs[0].words, !!far.theirs[1].words], [false, true], 'the most like it, not the first')
  const one = pairSides('const n = 1\r\n', 'const n = 2\r\n')
  assert.deepEqual(one.mine[0].words!.filter(w => w[1]), [['1', true]])
  assert.deepEqual(one.theirs[0], { text: 'const n = 2', words: [['const n = ', false], ['2', true]] })
  assert.deepEqual(pairSides('', 'a\n\nb'), { mine: [], theirs: [{ text: 'a' }, { text: '' }, { text: 'b' }] }, 'deleted on one side')
  assert.equal(pairSides('x'.repeat(600), 'y').mine[0].words, undefined, 'too long to mark')
  const big = Array.from({ length: 500 }, (_, i) => `line ${i}`).join('\n')
  assert.equal(pairSides(big, `new\n${big}`).theirs.length, 501, 'past the table: in order')
})

test('V38: markTokens: the colored tokens cut at the marked words, nothing lost', () => {
  assert.deepEqual(markTokens([['k', 'const'], ['', ' total = '], ['n', '12']], [['const ', false], ['total', true], [' = 1', false], ['2', true]]), [['k', 'const', false], ['', ' ', false], ['', 'total', true], ['', ' = ', false], ['n', '1', false], ['n', '2', true]])
  assert.deepEqual(markTokens([['', 'ab']]), [['', 'ab', false]])
  assert.equal(markTokens([['', 'abc']], [['a', true]]).map(x => x[1]).join(''), 'abc', 'marks that end early')
})

test('U86: leaving Edit asks for an Undo only when its text was typed, none of the sides as they are', () => {
  const p = { mine: 'x\n', theirs: 'y\n', line: 1 }
  assert.equal(editTyped(p, { text: 'x\ny\n' }), false, 'Both, untouched')
  assert.equal(editTyped(p, { text: 'y\n' }), false, 'Theirs, untouched')
  assert.equal(editTyped(p, { text: 'z\n' }), true)
  assert.equal(editTyped(p, 'mine'), false)
  assert.equal(editTyped(p, undefined), false)
})

test('F176: canRebuild: lock files alone, each one Laki knows how to make again, both sides’ words', () => {
  const c = (path: string, kind = 'content') => ({ path, kind })
  assert.deepEqual(canRebuild([c('package-lock.json'), c('web/pnpm-lock.yaml')])?.map(x => [x.path, x.cmd.split(' ')[0]]), [['package-lock.json', 'npm'], ['web/pnpm-lock.yaml', 'pnpm']])
  assert.ok(canRebuild([c('package-lock.json')])![0].cmd.includes('--ignore-scripts'))
  for (const no of [[], [c('package-lock.json'), c('package.json')], [c('yarn.lock')], [c('package-lock.json', 'delete/modify')], [c('src/package-lock.json.ts')]]) assert.equal(canRebuild(no), undefined, JSON.stringify(no))
})

const git = (at: string, ...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: at, encoding: 'utf8' }).trim()
const put = (at: string, files: Record<string, string>, msg: string) => {
  for (const [f, text] of Object.entries(files)) writeFileSync(join(at, f), text)
  git(at, 'add', '-A')
  git(at, 'commit', '-qm', msg)
}
test('F176: Update finishes a merge that conflicts in the lock file alone; a manifest too, a tool that fails or touches more: put back, its agent told', async t => {
  const rig = await world(t)
  const bin = join(rig.env.HOME, 'bin')
  mkdirSync(bin, { recursive: true })
  const npm = (body: string) => (writeFileSync(join(bin, 'npm'), `#!/bin/sh\necho "npm $*" >> "$FAKE_LOG"\n${body}\n`), chmodSync(join(bin, 'npm'), 0o755))
  const main = git(rig.repo, 'branch', '--show-current')
  put(rig.repo, { 'package.json': '{"dependencies":{}}\n', 'package-lock.json': '{"v":0}\n' }, 'a lock')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', base: main, noSetup: true })
  await until(async () => (await rig.tab(ws.id, 'claude'))?.status === 'idle', 'its agent is up')
  const read = (f: string) => readFileSync(join(ws.path, f), 'utf8')
  const clean = () => git(ws.path, 'status', '--porcelain')
  const head = () => git(ws.path, 'rev-parse', 'HEAD')

  put(ws.path, { 'package-lock.json': '{"v":"ours"}\n' }, 'ours')
  put(rig.repo, { 'package-lock.json': '{"v":"theirs"}\n' }, 'theirs')
  const was = head()
  // its tool fails: as it was, the agent told why
  npm('echo "npm error code E404 no such package" >&2; exit 1')
  let r = await rig.rpc('wsUpdate', { ws: ws.id })
  assert.equal(r.told, true)
  assert.deepEqual([head(), clean(), existsSync(join(ws.path, '.git', 'MERGE_HEAD'))], [was, '', false])
  // its tool touches another file, and makes one: both gone again, in a commit the agent's message names
  const quiet = (said: RegExp) => until(async () => (async x => x?.status === 'idle' && !x.queue?.length && said.test(await rig.screen(x.id)))(await rig.tab(ws.id, 'claude')), 'its agent is done')
  await quiet(/E404/)
  npm('echo x >> package.json; echo y > made.txt; echo "{}" > package-lock.json')
  r = await rig.rpc('wsUpdate', { ws: ws.id })
  assert.equal(r.told, true)
  assert.deepEqual([head(), clean(), read('package.json')], [was, '', '{"dependencies":{}}\n'])
  await quiet(/git show [0-9a-f]{12}/)
  const kept = /git show ([0-9a-f]{12})/.exec(await rig.screen((await rig.tab(ws.id, 'claude')).id))![1]
  assert.deepEqual([git(ws.path, 'show', `${kept}:made.txt`), git(ws.path, 'show', `${kept}:package.json`)], ['y', '{"dependencies":{}}\nx'])
  // it works: the base's lock file, made again, committed as the merge
  await until(async () => (await rig.tab(ws.id, 'claude'))?.status === 'idle' && !(await rig.tab(ws.id, 'claude'))?.queue?.length, 'its agent is done')
  npm(`grep -q theirs package-lock.json && echo '{"v":"made"}' > package-lock.json`)
  r = await rig.rpc('wsUpdate', { ws: ws.id })
  assert.deepEqual([r.merged, r.rebuilt, r.told], [true, ['package-lock.json'], undefined])
  assert.deepEqual([read('package-lock.json'), clean(), git(ws.path, 'rev-list', '--parents', '-n1', 'HEAD').split(' ').length], ['{"v":"made"}\n', '', 3])
  assert.match(readFileSync(rig.env.FAKE_LOG, 'utf8'), /^npm install --package-lock-only --ignore-scripts --no-audit --no-fund$/m)
  // Undo: back before it, once
  assert.deepEqual(await rig.rpc('wsUpdate', { ws: ws.id, how: 'undo' }), { undone: true })
  assert.equal(head(), was)
  await assert.rejects(rig.rpc('wsUpdate', { ws: ws.id, how: 'undo' }), /nothing undone/)
  // a sandboxed agent there, at work or not: no tool of Laki's runs outside its sandbox on what it may have written
  const ran = () => readFileSync(rig.env.FAKE_LOG, 'utf8').split('npm install').length
  const before = ran()
  const boxed = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', sandbox: true, perm: '' })
  await until(async () => (await rig.rpc('state')).tabs.find((x: { id: string }) => x.id === boxed.id)?.status === 'idle', 'the sandboxed one is up')
  r = await rig.rpc('wsUpdate', { ws: ws.id })
  assert.deepEqual([r.told, ran(), head()], [true, before, was])
  await rig.rpc('tabClose', { id: boxed.id })
  // its manifest conflicts too: the agent's, no tool run
  put(ws.path, { 'package.json': '{"a":1}\n' }, 'ours too')
  put(rig.repo, { 'package.json': '{"b":1}\n' }, 'theirs too')
  const runs = readFileSync(rig.env.FAKE_LOG, 'utf8').split('npm install').length
  r = await rig.rpc('wsUpdate', { ws: ws.id })
  assert.deepEqual([r.told, readFileSync(rig.env.FAKE_LOG, 'utf8').split('npm install').length], [true, runs])
})

test('F176: Fix merge conflicts: a PR that conflicts in its lock file alone is merged and pushed by Laki, its agent not asked', async t => {
  const rig = await world(t)
  const bin = join(rig.env.HOME, 'bin')
  mkdirSync(bin, { recursive: true })
  writeFileSync(join(bin, 'npm'), `#!/bin/sh\necho '{"v":"made"}' > package-lock.json\n`)
  chmodSync(join(bin, 'npm'), 0o755)
  const origin = join(rig.home, 'origin.git')
  const main = git(rig.repo, 'branch', '--show-current')
  put(rig.repo, { 'package.json': '{}\n', 'package-lock.json': '{"v":0}\n' }, 'a lock')
  git(rig.home, 'init', '-q', '--bare', origin)
  git(rig.repo, 'remote', 'add', 'origin', origin)
  git(rig.repo, 'push', '-q', 'origin', main)
  git(rig.repo, 'fetch', '-q', 'origin')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', base: `origin/${main}`, noSetup: true })
  await until(async () => (await rig.tab(ws.id, 'claude'))?.status === 'idle', 'its agent is up')
  put(ws.path, { 'package-lock.json': '{"v":"ours"}\n' }, 'ours')
  git(ws.path, 'push', '-q', 'origin', `HEAD:refs/heads/${ws.branch}`)
  put(rig.repo, { 'package-lock.json': '{"v":"theirs"}\n' }, 'theirs')
  git(rig.repo, 'push', '-q', 'origin', main)
  const head = git(ws.path, 'rev-parse', 'HEAD')
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), JSON.stringify({ number: 9, state: 'OPEN', url: 'https://github.com/o/r/pull/9', headRefOid: head, baseRefName: main, mergeable: 'CONFLICTING', statusCheckRollup: [] }))
  await rig.rpc('wsSet', { id: ws.id, autoMerge: true })
  const w = async () => (await rig.rpc('state')).workspaces.find((x: { id: string }) => x.id === ws.id)
  await until(async () => (await w()).fix?.merge === head, 'dealt with', 20_000)
  assert.equal(git(origin, 'show', `${ws.branch}:package-lock.json`), '{"v":"made"}')
  assert.equal(git(origin, 'rev-parse', ws.branch), git(ws.path, 'rev-parse', 'HEAD'))
  assert.deepEqual([(await w()).fix.merges, (await rig.tab(ws.id, 'claude')).queue?.length], [undefined, undefined], 'no try counted, nothing sent')
  assert.ok(!(await rig.screen((await rig.tab(ws.id, 'claude')).id)).includes('merge conflicts'))
})

// the tool may take minutes: an agent asked something meanwhile writes there, and nothing of its work may go
test('F176: an agent that starts while the lock file is made again keeps what it wrote: only the merge is taken back', async t => {
  const rig = await world(t)
  const bin = join(rig.env.HOME, 'bin')
  mkdirSync(bin, { recursive: true })
  const [begun, go] = [join(rig.home, 'begun'), join(rig.home, 'go')]
  writeFileSync(join(bin, 'npm'), `#!/bin/sh\n: > '${begun}'\nwhile [ ! -e '${go}' ]; do sleep 0.05; done\necho '{"v":"made"}' > package-lock.json\n`)
  chmodSync(join(bin, 'npm'), 0o755)
  const main = git(rig.repo, 'branch', '--show-current')
  put(rig.repo, { 'package.json': '{}\n', 'package-lock.json': '{"v":0}\n' }, 'a lock')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', base: main, noSetup: true })
  await until(async () => (await rig.tab(ws.id, 'claude'))?.status === 'idle', 'its agent is up')
  put(ws.path, { 'package-lock.json': '{"v":"ours"}\n' }, 'ours')
  put(rig.repo, { 'package-lock.json': '{"v":"theirs"}\n' }, 'theirs')
  const was = git(ws.path, 'rev-parse', 'HEAD')
  const update = rig.rpc('wsUpdate', { ws: ws.id })
  await until(() => existsSync(begun), 'its tool runs')
  await rig.rpc('send', { target: (await rig.tab(ws.id, 'claude')).id, text: 'slow one' })
  await until(async () => (await rig.tab(ws.id, 'claude')).status === 'running', 'at work')
  writeFileSync(join(ws.path, 'work.txt'), 'its work\n')
  writeFileSync(join(ws.path, 'package.json'), '{"its":1}\n')
  writeFileSync(go, '')
  assert.equal((await update).told, true)
  const read = (f: string) => readFileSync(join(ws.path, f), 'utf8')
  assert.deepEqual([read('work.txt'), read('package.json'), read('package-lock.json')], ['its work\n', '{"its":1}\n', '{"v":"ours"}\n'])
  assert.deepEqual([git(ws.path, 'rev-parse', 'HEAD'), git(ws.path, 'status', '--porcelain')], [was, 'M package.json\n?? work.txt'])
})

test('F176: Fix merge conflicts: the other PRs’ scan never waits for a slow lock file; a program planted in its git folder runs nothing of Laki’s', async t => {
  const rig = await fresh(t, { env: { LAKI_PR_GATES_MS: '300' } })
  const bin = join(rig.env.HOME, 'bin')
  mkdirSync(bin, { recursive: true })
  const [begun, go] = [join(rig.home, 'begun'), join(rig.home, 'go')]
  writeFileSync(join(bin, 'npm'), `#!/bin/sh\necho x >> '${begun}'\nwhile [ ! -e '${go}' ]; do sleep 0.05; done\necho '{"v":"made"}' > package-lock.json\n`)
  chmodSync(join(bin, 'npm'), 0o755)
  const origin = join(rig.home, 'origin.git')
  const main = git(rig.repo, 'branch', '--show-current')
  put(rig.repo, { 'package.json': '{}\n', 'package-lock.json': '{"v":0}\n' }, 'a lock')
  git(rig.home, 'init', '-q', '--bare', origin)
  git(rig.repo, 'remote', 'add', 'origin', origin)
  git(rig.repo, 'push', '-q', 'origin', main)
  git(rig.repo, 'fetch', '-q', 'origin')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', base: `origin/${main}`, noSetup: true })
  await until(async () => (await rig.tab(ws.id, 'claude'))?.status === 'idle', 'its agent is up')
  const w = async () => (await rig.rpc('state')).workspaces.find((x: { id: string }) => x.id === ws.id)
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  const pr = (head: string) => writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), JSON.stringify({ number: 9, state: 'OPEN', url: 'https://github.com/o/r/pull/9', headRefOid: head, baseRefName: main, mergeable: 'CONFLICTING', statusCheckRollup: [] }))
  put(ws.path, { 'package-lock.json': '{"v":"ours"}\n' }, 'ours')
  git(ws.path, 'push', '-q', 'origin', `HEAD:refs/heads/${ws.branch}`)
  put(rig.repo, { 'package-lock.json': '{"v":"theirs"}\n' }, 'theirs')
  git(rig.repo, 'push', '-q', 'origin', main)
  const head = git(ws.path, 'rev-parse', 'HEAD')
  pr(head)
  // planted in its worktree's own git folder: nothing of Laki's git runs there, its agent is told
  const own = git(ws.path, 'rev-parse', '--absolute-git-dir')
  git(rig.repo, 'config', 'extensions.worktreeConfig', 'true')
  const planted = join(rig.home, 'planted')
  writeFileSync(join(own, 'config.worktree'), `[core]\n\tsshCommand = touch '${planted}'\n`)
  await rig.rpc('wsSet', { id: ws.id, autoMerge: true })
  await until(async () => (await w()).fix?.merges === 1, 'sent to its agent')
  assert.deepEqual([existsSync(planted), existsSync(begun), git(ws.path, 'rev-parse', 'HEAD')], [false, false, head])
  writeFileSync(join(own, 'config.worktree'), '')
  await until(async () => (x => x.status === 'idle' && !x.queue?.length)(await rig.tab(ws.id, 'claude')), 'its agent is done')
  // its next head: the tool hangs, and two scans end all the same, the second leaving it to the first
  put(ws.path, { 'a.txt': 'a\n' }, 'more')
  git(ws.path, 'push', '-q', 'origin', `HEAD:refs/heads/${ws.branch}`)
  const next = git(ws.path, 'rev-parse', 'HEAD')
  pr(next)
  await rig.rpc('prRefresh')
  await until(() => existsSync(begun), 'its tool runs')
  await rig.rpc('prRefresh')
  assert.deepEqual([readFileSync(begun, 'utf8'), (await w()).fix.merge], ['x\n', head])
  writeFileSync(go, '')
  await until(async () => (await w()).fix?.merge === next, 'merged and pushed')
  assert.equal(git(origin, 'show', `${ws.branch}:package-lock.json`), '{"v":"made"}')
})
