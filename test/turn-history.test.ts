// F1: every turn that changed files is kept on disk (turns.ts turnKeep): the list survives a daemon restart, a turn's
// diff is its own, a rewind puts the files back and is itself undone by rewinding it, a workspace starts on a turn's
// files, the refs that keep the trees go with the workspace; agents rewind and fork nothing
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, sleep, until } from './helpers.ts'

test('kept turns: three survive a restart, each diff its own; rewind, and a rewind of the rewind; a workspace from a turn; refs gone with the workspace', async t => {
  const rig = await fresh(t)
  const git = (...a: string[]) => execFileSync('git', ['-C', rig.repo, ...a], { encoding: 'utf8' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')
  const file = (name: string) => join(ws.path, name)
  const read = (name: string) => (existsSync(file(name)) ? readFileSync(file(name), 'utf8') : null)
  const turn = async (prompt: string, edit: () => void, said = prompt.split('\n')[0]) => {
    await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt } })
    await sleep(300) // its snapshot first, as claude's first tool call comes after the hook
    edit()
    await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
    await until(async () => (await rig.rpc('turnList', { ws: ws.id })).at(-1)?.prompt === said, `turn kept: ${prompt}`)
  }
  await turn('add a\nand more words', () => writeFileSync(file('a.txt'), 'one\n'))
  await turn('change a, add b', () => (writeFileSync(file('a.txt'), 'one\ntwo\n'), writeFileSync(file('b.txt'), 'b\n')))
  await turn('Replying to your earlier message:\n> Done.\n\ndrop b', () => rmSync(file('b.txt')), 'drop b') // a reply: your words, not its quote
  // a turn that changes nothing isn't kept
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'nothing' } })
  await sleep(300) // its snapshot first, as claude's first tool call comes after the hook
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
  await sleep(500) // a turn kept would be listed by now
  let list = await rig.rpc('turnList', { ws: ws.id })
  assert.deepEqual(list.map((x: any) => [x.n, x.tab, x.prompt, x.count, x.add, x.del, x.files.map((f: any) => `${f.status} ${f.path}`).join()]), [
    [1, tab.id, 'add a', 1, 1, 0, 'A a.txt'],
    [2, tab.id, 'change a, add b', 2, 2, 0, 'M a.txt,A b.txt'],
    [3, tab.id, 'drop b', 1, 0, 1, 'D b.txt'],
  ])
  assert.ok(list.every((x: any) => x.started <= x.ended && x.ended <= Date.now()))
  const refs = () => git('for-each-ref', '--format=%(refname)', 'refs/laki/turns/').split('\n').filter(Boolean)
  assert.deepEqual(refs(), [1, 2, 3].flatMap(n => [`refs/laki/turns/${ws.id}/${n}/after`, `refs/laki/turns/${ws.id}/${n}/before`]))
  assert.deepEqual(git('for-each-ref', '--format=%(refname)', 'refs/heads/', 'refs/tags/').split('\n').filter(r => r.includes('laki/turns')), [], 'nothing a plain push takes')
  // the daemon starts again: the list is there, each turn's diff only its own
  await rig.stop()
  await rig.start()
  assert.deepEqual((await rig.rpc('turnList', { tab: tab.id })).map((x: any) => x.n), [1, 2, 3])
  const d2 = await rig.rpc('turnDiff', { ws: ws.id, n: 2 })
  assert.match(d2.diff, /\+two/)
  assert.match(d2.diff, /b\.txt/)
  assert.ok(!d2.diff.includes('+one'), "the first turn's line isn't the second's")
  assert.deepEqual([d2.n, d2.files.length], [2, 2])
  assert.equal((await rig.rpc('turnDiff', { ws: ws.id })).n, 3, 'This turn after a restart: the newest kept')
  await assert.rejects(rig.rpc('turnDiff', { ws: ws.id, n: 9 }), /turn 9 isn't kept/)
  // an agent rewinds and forks nothing
  await assert.rejects(rig.rpc('turnRewind', { ws: ws.id, n: 2, from: { tab: tab.id } }), /rewind a workspace's files/)
  await assert.rejects(rig.rpc('turnFork', { ws: ws.id, n: 2, from: { tab: tab.id } }), /start a workspace from a kept turn/)
  // R126: its agent waits for a permission: its turn isn't over, so nothing moves under it; answered and done, it does
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'nothing' } })
  await rig.rpc('hook', { tab: tab.id, state: 'waiting', payload: { hook_event_name: 'Notification', message: 'Claude needs your permission to use Bash' } })
  await until(async () => (await rig.tab(ws.id)).status === 'waiting', 'it waits')
  for (const [m, o] of [['turnRewind', { ws: ws.id, n: 2 }], ['wsUpdate', { ws: ws.id, how: 'rebase' }]] as const) await assert.rejects(rig.rpc(m, o), /waits for your answer in .*: answer it first, then (rewind|update) once its turn ends/, m)
  assert.deepEqual([read('a.txt'), read('b.txt')], ['one\ntwo\n', null], 'as they were')
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'its turn ended')
  await sleep(500) // its files as it ended are looked at first: an edit right then would be the turn's
  // your own edit since, then a rewind to before turn 2: the files of then; what was there is turn 4
  writeFileSync(file('mine.txt'), 'my own\n')
  const back = await rig.rpc('turnRewind', { ws: ws.id, n: 2 })
  assert.deepEqual([read('a.txt'), read('b.txt'), read('mine.txt')], ['one\n', null, null])
  assert.equal(back.n, 4)
  list = await rig.rpc('turnList', { ws: ws.id })
  assert.deepEqual([list.at(-1).name, list.at(-1).prompt, list.at(-1).rewind], ['You', 'Rewound to before turn 2', 2])
  // the rewind rewound: exactly what was there
  await rig.rpc('turnRewind', { ws: ws.id, n: back.n })
  assert.deepEqual([read('a.txt'), read('b.txt'), read('mine.txt')], ['one\ntwo\n', null, 'my own\n'])
  assert.deepEqual(await rig.rpc('turnRewind', { ws: ws.id, n: back.n }), { files: 0 }) // already so
  // not while a turn is under way
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'busy' } })
  await assert.rejects(rig.rpc('turnRewind', { ws: ws.id, n: 1 }), /is at work in/)
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
  // a workspace from turn 2: its files, uncommitted over the HEAD of then (no commit of Laki's in its branch); compared with the source's base
  const made = await rig.rpc('turnFork', { ws: ws.id, n: 2 })
  assert.deepEqual([readFileSync(join(made.path, 'a.txt'), 'utf8'), readFileSync(join(made.path, 'b.txt'), 'utf8')], ['one\ntwo\n', 'b\n'])
  assert.equal(made.base, ws.base)
  assert.doesNotMatch(execFileSync('git', ['-C', made.path, 'log', '--format=%an %s'], { encoding: 'utf8' }), /Laki/)
  assert.match(execFileSync('git', ['-C', made.path, 'status', '--porcelain'], { encoding: 'utf8' }), /a\.txt[^]*b\.txt/)
  // settings.turnsKept: the newest only, the others' refs let go
  await rig.rpc('settingsSet', { turnsKept: 2 })
  await turn('one more', () => writeFileSync(file('c.txt'), 'c\n'))
  list = await rig.rpc('turnList', { ws: ws.id })
  assert.equal(list.length, 2)
  assert.deepEqual(refs().length, 4)
  // Turns kept 0: nothing more is kept, but a rewind still keeps what was there (or it couldn't be undone)
  await rig.rpc('settingsSet', { turnsKept: 0 })
  const last = (await rig.rpc('turnList', { ws: ws.id })).at(-1)
  const r0 = await rig.rpc('turnRewind', { ws: ws.id, n: last.n })
  assert.equal(read('c.txt'), null)
  assert.ok(r0.n > last.n)
  await rig.rpc('turnRewind', { ws: ws.id, n: r0.n })
  assert.equal(read('c.txt'), 'c\n')
  // the workspace removed: its refs and its list with it; the other workspace's own turns untouched (it has none)
  await rig.rpc('wsRm', { id: ws.id })
  await until(() => refs().length === 0 && !existsSync(join(rig.data, 'turns', `${ws.id}.json`)), 'its refs and list gone')
})

// R11: Since I reviewed: your review marks the worktree as it was; Changes' diff since then lists only what changed
// after it, through a restart; no mark, no option; an agent can't set it
test('R11: Since I reviewed: a mark, a later turn changes two files, the diff since lists exactly those; none without a mark; kept through a restart', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')
  const file = (name: string) => join(ws.path, name)
  const turn = async (prompt: string, edit: () => void) => {
    await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt } })
    await sleep(300) // its snapshot first, as claude's first tool call comes after the hook
    edit()
    await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
    await until(async () => (await rig.rpc('turnList', { ws: ws.id })).at(-1)?.prompt === prompt, `turn kept: ${prompt}`)
  }
  await turn('first', () => (writeFileSync(file('a.txt'), 'one\n'), writeFileSync(file('keep.txt'), 'same\n')))
  // no mark: no option (nothing in the view, the diff says why)
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).reviewed, undefined)
  await assert.rejects(rig.rpc('diff', { ws: ws.id, since: true }), /no review yet/)
  // an agent can't mark your review
  await assert.rejects(rig.rpc('reviewMark', { ws: ws.id, from: { ws: ws.id, tab: tab.id } }), /an agent can't mark the user's review/)
  await rig.rpc('reviewMark', { ws: ws.id })
  const mark = (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).reviewed
  assert.equal(mark.turn, 1)
  assert.equal((await rig.rpc('diff', { ws: ws.id, since: true })).files.length, 0, 'nothing since, yet')
  await turn('second', () => (writeFileSync(file('a.txt'), 'one\ntwo\n'), writeFileSync(file('b.txt'), 'b\n')))
  const since = async () => (await rig.rpc('diff', { ws: ws.id, since: true }))
  let d = await since()
  assert.deepEqual(d.files.map((f: any) => `${f.status} ${f.path}`).sort(), ['A b.txt', 'M a.txt'])
  assert.match(d.diff, /\+two/)
  assert.ok(!d.diff.includes('+one') && !d.diff.includes('keep.txt'), 'only what changed after the mark')
  // a restart: the mark and its tree are still there
  await rig.stop()
  await rig.start()
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).reviewed.at, mark.at)
  d = await since()
  assert.equal(d.files.length, 2)
  const git = (...a: string[]) => execFileSync('git', ['-C', rig.repo, ...a], { encoding: 'utf8' })
  assert.match(git('for-each-ref', '--format=%(refname)', 'refs/laki/reviewed/'), new RegExp(`refs/laki/reviewed/${ws.id}`))
  // gone with the workspace
  await rig.rpc('wsRm', { id: ws.id })
  await until(() => !git('for-each-ref', '--format=%(refname)', 'refs/laki/reviewed/').includes(ws.id), 'its mark gone')
})

test("R3: a restart mid-turn (its terminal kept) keeps the turn's start: its card, the kept turn and Undo still come", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')
  const flight = join(rig.data, 'turns', 'inflight.json')
  const flying = () => (existsSync(flight) ? JSON.parse(readFileSync(flight, 'utf8')) : {})
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'mid restart' } })
  const f = await until(() => flying()[tab.id], 'its start kept')
  assert.deepEqual([f.ws, f.asked, typeof f.before], [ws.id, 'mid restart', 'string'])
  writeFileSync(join(ws.path, 'README.md'), 'hello\nacross a restart\n')
  assert.equal((await rig.cli('stop', '--keep')).code, 0)
  await until(() => !existsSync(join(rig.data, 'daemon.json')), 'the daemon stopped')
  await rig.start()
  assert.equal((await rig.tab(ws.id)).status, 'running', 'mid-turn still')
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
  const ch = await until(async () => (await rig.tab(ws.id)).changes, 'its card')
  assert.deepEqual(ch.files.map((x: any) => `${x.status} ${x.path}`), ['M README.md'])
  assert.equal(ch.risk, undefined, 'nothing risky in it')
  const kept = await rig.rpc('turnList', { ws: ws.id })
  assert.deepEqual(kept.map((x: any) => [x.prompt, x.files.map((y: any) => y.path)]), [['mid restart', ['README.md']]])
  assert.equal(flying()[tab.id], undefined, 'let go as it ended')
  assert.deepEqual(await rig.rpc('turnUndo', { tab: tab.id }), { files: 1 })
  assert.equal(readFileSync(join(ws.path, 'README.md'), 'utf8'), 'hello\n')
  // B1: the next turn touches a sign-in: its card has the line, the password in it masked
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'sign in' } })
  await sleep(300)
  mkdirSync(join(ws.path, 'src'))
  writeFileSync(join(ws.path, 'src', 'auth.ts'), "import { a } from './a'\nexport const ok = (p: string) => p === password || p === 'x'\nconst password = 'hunter2'\n")
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
  const risky = await until(async () => (c => c?.risk && c)((await rig.tab(ws.id)).changes), 'its card, with its line')
  assert.deepEqual([risky.risk?.file, risky.risk?.reason], ['src/auth.ts', 'auth'])
  assert.ok(risky.files[0].line.startsWith('+ '), 'B25: a changed line of its first files')
  assert.ok(risky.risk.line.startsWith('+ ') && !JSON.stringify(await rig.rpc('state')).includes('hunter2'), 'no secret in the view')
})

test('R194: an untracked file too big for a snapshot never goes into .git: named, left by Undo, rewind and a file that grew; a tracked one is in it; the archive has it whole', async t => {
  const rig = await fresh(t, { env: { LAKI_TURN_FILE_MAX: String(1 << 20) } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')
  const file = (name: string) => join(ws.path, name)
  const kb = () => Number(/^size: (\d+)/m.exec(execFileSync('git', ['-C', rig.repo, 'count-objects', '-v'], { encoding: 'utf8' }))![1])
  const big = randomBytes(3 << 20) // nothing to compress
  const turn = async (prompt: string, edit: () => void) => {
    await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt } })
    await sleep(400)
    edit()
    await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
    return until(async () => (x => x?.prompt === prompt && x)((await rig.rpc('turnList', { ws: ws.id })).at(-1)), prompt)
  }
  const names = (x: any) => x.files.map((f: any) => `${f.status} ${f.path}`).sort()
  const was = kb()
  const odd = 'a [1] *.txt' // a name with a glob's marks is a name
  const one = await turn('one', () => (writeFileSync(file('big.bin'), big), writeFileSync(file(odd), 'x\n'), writeFileSync(file('grow.bin'), 'small\n'), rmSync(file('README.md'))))
  assert.deepEqual([names(one), one.skipped], [[`A ${odd}`, 'A grow.bin', 'D README.md'], [{ path: 'big.bin', bytes: big.length }]])
  assert.ok(kb() - was < 300, `.git grew by ${kb() - was} KB`)
  // Undo: the turn's own files back, the big one left and named
  const back = await rig.rpc('turnUndo', { tab: tab.id })
  assert.deepEqual([back.files, back.left], [3, ', left as it is: big.bin (3 MB)'])
  assert.deepEqual([existsSync(file(odd)), existsSync(file('README.md')), readFileSync(file('big.bin')).equals(big)], [false, true, true])

  // one that grew past it isn't the turn's: nothing puts the small one back over it; one the user tracks is, at any size
  await turn('two', () => (writeFileSync(file('grow.bin'), 'small\n'), writeFileSync(file('kept.bin'), 'k\n')))
  execFileSync('git', ['-C', ws.path, 'add', 'kept.bin'])
  const three = await turn('three', () => (writeFileSync(file('grow.bin'), big), writeFileSync(file('kept.bin'), big), writeFileSync(file('note.txt'), 'n\n')))
  assert.deepEqual(names(three), ['A note.txt', 'M kept.bin'])
  const shown = (await rig.rpc('turnDiff', { ws: ws.id, n: three.n })).diff
  assert.ok(shown.includes('note.txt') && !shown.includes('grow.bin'), 'nor shown as deleted')
  const r = await rig.rpc('turnRewind', { ws: ws.id, n: three.n })
  assert.match(r.left, /big\.bin \(3 MB\)/)
  assert.deepEqual([readFileSync(file('grow.bin')).equals(big), readFileSync(file('kept.bin'), 'utf8'), existsSync(file('note.txt'))], [true, 'k\n', false])

  // deleted in a turn: no snapshot has it, so Undo says it isn't back, not that it's as it was
  await turn('four', () => (rmSync(file('big.bin')), writeFileSync(file('four.txt'), '4\n')))
  assert.equal((await rig.rpc('turnUndo', { tab: tab.id })).left, ', left as it is: grow.bin (3 MB), not brought back: big.bin (3 MB)')
  writeFileSync(file('big.bin'), big)

  // archived and restored: whole
  await rig.rpc('wsArchive', { id: ws.id, force: true })
  await rig.rpc('wsRestore', { id: ws.id })
  await until(() => existsSync(file('big.bin')), 'restored')
  assert.ok(readFileSync(file('big.bin')).equals(big) && readFileSync(file('grow.bin')).equals(big))
})

test('R194: a restart keeps what a snapshot left out: a held turn and one under way neither put an old file over one that grew, nor call one that shrank new', async t => {
  const rig = await fresh(t, { env: { LAKI_TURN_FILE_MAX: String(1 << 20) } })
  await rig.rpc('settingsSet', { riskHold: ['DROP TABLE'] })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const idle = () => until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')
  const tab = await idle()
  const file = (name: string) => join(ws.path, name)
  const big = randomBytes(3 << 20)
  const begin = (prompt: string) => rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt } })
  const end = () => rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
  const flight = () => (f => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8'))[tab.id] : undefined))(join(rig.data, 'turns', 'inflight.json'))
  // held: grow.bin grew past the limit in it
  writeFileSync(file('grow.bin'), 'small\n')
  await begin('grows')
  await until(flight, 'its start')
  writeFileSync(file('grow.bin'), big)
  writeFileSync(file('clean.ts'), "sql('DROP TABLE users')\n")
  await end()
  await until(async () => (await rig.tab(ws.id)).riskHeld, 'held')
  await rig.stop()
  await rig.start()
  await idle()
  const back = await until(() => rig.rpc('turnUndo', { tab: tab.id }).catch(() => undefined), 'undone after the restart')
  assert.deepEqual([back.files, back.left], [1, ', left as it is: grow.bin (3 MB)'])
  assert.deepEqual([existsSync(file('clean.ts')), readFileSync(file('grow.bin')).equals(big)], [false, true])
  // under way: it shrank after the restart
  await begin('shrinks')
  assert.deepEqual((await until(flight, 'its start')).skipped, [{ path: 'grow.bin', bytes: big.length }])
  assert.equal((await rig.cli('stop', '--keep')).code, 0)
  await until(() => !existsSync(join(rig.data, 'daemon.json')), 'the daemon stopped')
  await rig.start()
  writeFileSync(file('grow.bin'), 'small again\n')
  writeFileSync(file('note.txt'), 'n\n')
  await end()
  const kept = await until(async () => (x => x?.prompt === 'shrinks' && x)((await rig.rpc('turnList', { ws: ws.id })).at(-1)), 'kept')
  assert.deepEqual(kept.files.map((f: any) => f.path), ['note.txt'])
})

test('R194: Since I reviewed lists a file that grew past the limit or shrank under it as changed, without its lines; not one only added to git', async t => {
  const rig = await fresh(t, { env: { LAKI_TURN_FILE_MAX: String(1 << 20) } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const put = (name: string, text: string) => writeFileSync(join(ws.path, name), text)
  const big = 'a'.repeat(2 << 20)
  put('shrinks.json', big), put('added.json', big), put('grows.txt', 'small\n')
  await rig.rpc('reviewMark', { ws: ws.id })
  put('shrinks.json', '{}\n'), put('grows.txt', big), put('new.txt', 'n\n')
  execFileSync('git', ['-C', ws.path, 'add', 'added.json'])
  const d = await rig.rpc('diff', { ws: ws.id, since: true })
  assert.deepEqual(d.files.map((f: any) => `${f.status} ${f.path}`).sort(), ['A new.txt', 'M grows.txt', 'M shrinks.json'])
  assert.deepEqual([...d.diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m: any) => m[1]), ['new.txt'])
})
