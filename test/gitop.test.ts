// a paused rebase, merge, cherry-pick or revert in a workspace's folder (pr.ts gitOps, opOf): the view's gitOp with the
// files still conflicted; wsUpdate's resolve (to its agent), continue and abort, and continue refused over a planted todo
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { parseConflict, placesIn, takeParts } from '../src/shared/conflict.ts'
import { fresh, until } from './helpers.ts'

test('gitOp: a merge stopped on a conflict shows with its files; resolve tells the agent; continue and abort run git; a todo exec line refuses', async t => {
  const rig = await fresh(t, { env: { GIT_EDITOR: 'false' } }) // an editor in Laki's environment (your shell's): Continue never opens it
  const g = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  const fails = (cwd: string, ...a: string[]) => assert.throws(() => g(cwd, ...a))
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const base = g(rig.repo, 'branch', '--show-current')
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'paused', base })
  const tab = await rig.tab(ws.id)
  const opOf = async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).gitOp
  // both change one line, the base merged in by hand: git stops
  const clash = (n: string) => {
    writeFileSync(join(rig.repo, 'clash.txt'), `main ${n}\n`)
    g(rig.repo, 'add', '-A')
    g(rig.repo, 'commit', '-qm', `main ${n}`)
    writeFileSync(join(ws.path, 'clash.txt'), `mine ${n}\n`)
    g(ws.path, 'add', '-A')
    g(ws.path, 'commit', '-qm', `mine ${n}`)
  }
  await assert.rejects(rig.rpc('wsUpdate', { ws: ws.id, how: 'continue' }), /has no paused rebase, merge, cherry-pick or revert/)
  clash('1')
  fails(ws.path, 'merge', base)
  assert.deepEqual(await until(opOf, 'the paused merge'), { kind: 'merge', conflicts: ['clash.txt'] })

  // Resolve: its agent is told, with the files
  await until(async () => (await rig.screen(tab.id)).includes('>'), 'claude up')
  assert.equal((await rig.rpc('wsUpdate', { ws: ws.id, how: 'resolve' })).told, true)
  await until(async () => (await rig.screen(tab.id)).includes('git stopped in the middle of a merge') || ((await rig.tab(ws.id)).queue ?? []).some((q: string) => q.includes('git stopped in the middle of a merge')), 'its agent was told')

  // resolved by hand: no conflicts left; Continue commits the merge (no editor)
  writeFileSync(join(ws.path, 'clash.txt'), 'both 1\n')
  g(ws.path, 'add', 'clash.txt')
  await until(async () => (await opOf())?.conflicts.length === 0, 'no conflicts left')
  await until(async () => (await rig.tab(ws.id)).status !== 'running', 'its turn over') // not under a turn
  assert.deepEqual(await rig.rpc('wsUpdate', { ws: ws.id, how: 'continue' }), { continued: 'merge' })
  assert.equal(g(ws.path, 'rev-list', '--parents', '-n1', 'HEAD').split(' ').length, 3, 'a merge commit')
  await until(async () => (await opOf()) === undefined, 'gone once done')

  // a rebase stopped: its branch named; Abort puts it back
  clash('2')
  const head = g(ws.path, 'rev-parse', 'HEAD')
  fails(ws.path, 'rebase', base)
  const op = await until(async () => (o => o?.kind === 'rebase' && o.conflicts?.length && o)(await opOf()), 'the paused rebase') // its conflicts too: under load the scan can see the rebase first
  assert.deepEqual(op, { kind: 'rebase', branch: ws.branch, conflicts: ['clash.txt'] })
  // a todo with an exec line (what a sandboxed agent could leave): continue and abort refused, said where
  const todo = join(g(ws.path, 'rev-parse', '--absolute-git-dir'), 'rebase-merge', 'git-rebase-todo')
  const was = execFileSync('cat', [todo], { encoding: 'utf8' })
  appendFileSync(todo, 'exec touch planted\n')
  await assert.rejects(rig.rpc('wsUpdate', { ws: ws.id, how: 'continue' }), /exec line/)
  writeFileSync(todo, was)
  assert.deepEqual(await rig.rpc('wsUpdate', { ws: ws.id, how: 'abort' }), { aborted: 'rebase' })
  assert.equal(g(ws.path, 'rev-parse', 'HEAD'), head)
  await until(async () => (await opOf()) === undefined, 'gone once aborted')
})

test('F17: conflicts by hand: each place picked, a whole side, one to the agent; a file changed meanwhile is never written over', async t => {
  const rig = await fresh(t)
  const g = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  const fails = (cwd: string, ...a: string[]) => assert.throws(() => g(cwd, ...a))
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const base = g(rig.repo, 'branch', '--show-current')
  const write = (cwd: string, f: string, text: string | Buffer) => writeFileSync(join(cwd, f), text)
  const commit = (cwd: string, m: string) => (g(cwd, 'add', '-A'), g(cwd, 'commit', '-qm', m))
  const list = (a: string, b: string) => `one ${a}\n\nkeep\nkeep\nkeep\n\ntwo ${b}\n`
  write(rig.repo, 'list.txt', list('0', '0')), write(rig.repo, 'gone.txt', 'x\n'), write(rig.repo, 'pic.bin', Buffer.from([0, 1])), write(rig.repo, 'package-lock.json', '{}\n')
  commit(rig.repo, 'start')
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'by hand', base })
  const read = (path: string) => rig.rpc('conflictRead', { ws: ws.id, path })
  const apply = (o: object) => rig.rpc('conflictApply', { ws: ws.id, ...o })
  await assert.rejects(read('list.txt'), /has no paused rebase, merge/)
  write(rig.repo, 'list.txt', list('main', 'main')), write(rig.repo, 'gone.txt', 'main\n'), write(rig.repo, 'pic.bin', Buffer.from([0, 2])), write(rig.repo, 'package-lock.json', '{"a":1}\n')
  commit(rig.repo, 'main changed')
  write(ws.path, 'list.txt', list('mine', 'mine')), rmSync(join(ws.path, 'gone.txt')), write(ws.path, 'pic.bin', Buffer.from([0, 3])), write(ws.path, 'package-lock.json', '{"b":1}\n')
  commit(ws.path, 'mine changed')
  fails(ws.path, 'merge', base)
  const tab = await rig.tab(ws.id)
  await until(async () => (await rig.screen(tab.id)).includes('>') && (await rig.tab(ws.id)).status !== 'running', 'claude up')

  // what each file is: two places to pick, a side that deleted it, a binary; a lock file said
  const f = await read('list.txt')
  assert.deepEqual([f.op, f.swap, f.labels, f.whole, f.lock], ['merge', false, { mine: ws.branch, theirs: base }, undefined, undefined])
  assert.equal(placesIn(parseConflict(f.text)!).length, 2)
  assert.deepEqual((r => [r.whole, r.mine, r.theirs, r.text])(await read('gone.txt')), ['gone', false, true, undefined])
  assert.equal((await read('pic.bin')).whole, 'binary')
  assert.equal((await read('package-lock.json')).lock, true)
  await assert.rejects(read('../out.txt'), /inside the workspace/)

  // markers left, or the file changed since: refused, the file as it was
  const text = takeParts(parseConflict(f.text)!, ['mine', 'both'])!
  await assert.rejects(apply({ path: 'list.txt', was: f.was, text: f.text }), /still has conflict markers/)
  write(ws.path, 'list.txt', `${f.text}an agent's line\n`)
  await assert.rejects(apply({ path: 'list.txt', was: f.was, text }), /list\.txt changed since you opened it/)
  await assert.rejects(apply({ path: 'list.txt', was: f.was, side: 'mine' }), /changed since you opened it/)
  assert.equal(readFileSync(join(ws.path, 'list.txt'), 'utf8'), `${f.text}an agent's line\n`)
  write(ws.path, 'list.txt', f.text)

  // picked, written and added; the whole sides; then Continue commits it
  assert.deepEqual(await apply({ path: 'list.txt', was: f.was, text }), { left: 3 })
  assert.equal(readFileSync(join(ws.path, 'list.txt'), 'utf8'), 'one mine\n\nkeep\nkeep\nkeep\n\ntwo mine\ntwo main\n')
  // R52: resolved by mistake: conflicted again as it was, its picks' file the same, the others untouched; changed since: refused
  const op = async () => (await rig.rpc('state')).workspaces.find((x: any) => x.id === ws.id).gitOp
  const reopen = (path: string, o = {}) => rig.rpc('conflictReopen', { ws: ws.id, path, ...o })
  await until(async () => (await op()).resolved?.join() === 'list.txt', 'resolved, in the view')
  const others = g(ws.path, 'ls-files', '-u')
  write(ws.path, 'list.txt', 'a later edit\n')
  await assert.rejects(reopen('list.txt'), /changed since it was resolved/)
  write(ws.path, 'list.txt', text)
  assert.deepEqual(await reopen('list.txt'), { left: 4 })
  assert.deepEqual([readFileSync(join(ws.path, 'list.txt'), 'utf8'), (await read('list.txt')).was], [f.text, f.was])
  assert.ok(g(ws.path, 'ls-files', '-u').includes(others) || others.split('\n').every(l => g(ws.path, 'ls-files', '-u').includes(l)))
  await assert.rejects(reopen('list.txt'), /is conflicted already/)
  for (const x of ['../out.txt', 'never.txt']) await assert.rejects(reopen(x), /inside the workspace|kept no conflict/)
  await until(async () => !(await op()).resolved, 'conflicted, in the view')
  // one a side deleted, and a binary: both back
  for (const path of ['gone.txt', 'pic.bin']) {
    const was = readFileSync(join(ws.path, path))
    await apply({ path, was: (await read(path)).was, side: 'mine' })
    await reopen(path)
    assert.deepEqual([(await read(path)).whole, readFileSync(join(ws.path, path))], [path === 'gone.txt' ? 'gone' : 'binary', was], path)
  }
  // resolved outside Laki (an agent's git add): git merges it again
  write(ws.path, 'list.txt', 'mine alone\n'), g(ws.path, 'add', 'list.txt')
  await reopen('list.txt')
  assert.equal(placesIn(parseConflict(readFileSync(join(ws.path, 'list.txt'), 'utf8'))!).length, 2)
  await apply({ path: 'list.txt', was: (await read('list.txt')).was, text })
  await assert.rejects(apply({ path: 'list.txt', was: f.was, text }), /isn't conflicted any more/)
  await apply({ path: 'gone.txt', was: (await read('gone.txt')).was, side: 'mine' })
  await apply({ path: 'pic.bin', was: (await read('pic.bin')).was, side: 'theirs' })
  assert.deepEqual(await apply({ path: 'package-lock.json', was: (await read('package-lock.json')).was, side: 'theirs' }), { left: 0 })
  assert.deepEqual(await rig.rpc('wsUpdate', { ws: ws.id, how: 'continue' }), { continued: 'merge' })
  assert.equal(g(ws.path, 'status', '--porcelain'), '')
  assert.deepEqual([existsSync(join(ws.path, 'gone.txt')), [...readFileSync(join(ws.path, 'pic.bin'))]], [false, [0, 2]])

  // R46: a line of the file's own that looks like a conflict's end stays; one left of a conflict is still refused
  const doc = (top: string) => `${top}\n\nkeep\nkeep\nkeep\n\n>>>>>>> quoted\nTitle\n=======`
  write(rig.repo, 'doc.md', doc('0')), commit(rig.repo, 'doc'), g(ws.path, 'merge', '-q', base)
  write(rig.repo, 'doc.md', doc('main')), commit(rig.repo, 'doc main')
  write(ws.path, 'doc.md', doc('mine')), commit(ws.path, 'doc mine')
  fails(ws.path, 'merge', base)
  const m = await read('doc.md')
  assert.deepEqual([m.whole, m.own], [undefined, ['>>>>>>> quoted']])
  const picked = takeParts(parseConflict(m.text, m.swap, m.own)!, ['mine'])!
  assert.equal(picked, doc('mine'))
  await assert.rejects(apply({ path: 'doc.md', was: m.was, text: `${picked}\n>>>>>>> ${base}\n` }), /still has conflict markers/)
  assert.deepEqual(await apply({ path: 'doc.md', was: m.was, text: picked }), { left: 0 })
  await rig.rpc('wsUpdate', { ws: ws.id, how: 'continue' })

  // a rebase: Mine is your branch though git calls it theirs, and the branch is named
  write(rig.repo, 'list.txt', list('main 2', 'main'))
  commit(rig.repo, 'main again')
  write(ws.path, 'list.txt', list('mine 2', 'mine'))
  commit(ws.path, 'mine again')
  fails(ws.path, 'rebase', base)
  const r = await read('list.txt')
  assert.deepEqual([r.op, r.swap, r.labels], ['rebase', true, { mine: ws.branch, theirs: base }])
  const places = placesIn(parseConflict(r.text, true)!)
  assert.match(places[0].mine, /mine/)
  assert.match(places[0].theirs, /main 2/)
  // one place to its agent: that place alone, as data; then, while it works, nothing is written
  assert.equal((await rig.rpc('conflictAsk', { ws: ws.id, path: 'list.txt', line: places[0].line })).told, true)
  await assert.rejects(rig.rpc('conflictAsk', { ws: ws.id, path: 'list.txt', line: 999 }), /no conflict at line 999/)
  // an agent's call, and one from its tab: refused
  for (const m of ['conflictRead', 'conflictApply', 'conflictReopen', 'conflictAsk']) await assert.rejects(rig.rpc(m, { ws: ws.id, path: 'list.txt', from: { ws: ws.id, tab: tab.id } }), /an agent can't resolve a conflict through Laki/)
  await until(async () => (await rig.tab(ws.id)).status !== 'running', 'its turn over')
  await apply({ path: 'list.txt', was: (await read('list.txt')).was, side: 'mine' })
  assert.match(readFileSync(join(ws.path, 'list.txt'), 'utf8'), /mine/)
})
