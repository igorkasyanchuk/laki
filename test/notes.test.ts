import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { CAPS, hasCap, oldName, sendAs } from '../src/shared/caps.ts'
import { rpc, rpcAny } from '../src/shared/conn.ts'
import { API } from '../src/shared/types.ts'
import { VERSION } from '../src/shared/version.ts'
import { connect, shared, sleep, until } from './helpers.ts'

const world = shared() // one daemon for this file's tests (helpers.ts shared)

test('notes: on unless turned off; made, saved, searched, colored, pinned, a file kept, deleted with its files', async t => {
  const rig = await world(t)
  await rig.rpc('settingsSet', { notes: false })
  await assert.rejects(rig.rpc('noteList'), /Notes are off/)
  await rig.rpc('settingsSet', { notes: true })
  assert.deepEqual(await rig.rpc('noteList'), [])
  const a = await rig.rpc('noteNew', { title: '  Deploy   steps ', color: 'teal' })
  assert.equal(a.title, 'Deploy steps')
  assert.equal(a.color, 'teal')
  const b = await rig.rpc('noteNew', {})
  // its text: the list's preview, Markdown's marks out; a title or text change moves it up, a pin or a color doesn't
  await rig.rpc('noteSave', { id: b.id, title: 'Ideas', blocks: [{ type: 'paragraph' }], md: '## Cache\n\n- [ ] try **redis** for [sessions](https://x.dev)\n' })
  let l = await rig.rpc('noteList')
  assert.deepEqual(l.map((n: any) => n.title), ['Ideas', 'Deploy steps'])
  assert.equal(l[0].preview, 'Cache try redis for sessions')
  await rig.rpc('noteSave', { id: a.id, pinned: true, color: null })
  l = await rig.rpc('noteList')
  assert.deepEqual(l.map((n: any) => [n.title, !!n.pinned, n.color ?? '']), [['Deploy steps', true, ''], ['Ideas', false, '']])
  assert.equal(l[0].at, a.at, 'a pin keeps its place in time')
  // search: every word, in its title or text, any case
  assert.deepEqual((await rig.rpc('noteList', { q: 'REDIS sessions' })).map((n: any) => n.id), [b.id])
  assert.deepEqual((await rig.rpc('noteList', { q: 'deploy' })).map((n: any) => n.id), [a.id])
  assert.deepEqual(await rig.rpc('noteList', { q: 'redis nope' }), [])
  const got = await rig.rpc('noteGet', { id: b.id })
  assert.deepEqual(got.blocks, [{ type: 'paragraph' }])
  // a pasted image: kept beside it, shown as a data URL; a name taken gets -2; nothing outside its folder
  const png = Buffer.from('89504e470d0a1a0a', 'hex').toString('base64')
  assert.deepEqual(await rig.rpc('noteUpload', { id: b.id, name: 'shot.png', data: png }), { path: 'files/shot.png' })
  assert.deepEqual(await rig.rpc('noteUpload', { id: b.id, name: '../shot.png', data: png }), { path: 'files/shot-2.png' })
  assert.match((await rig.rpc('noteFile', { id: b.id, path: 'files/shot.png' })).image, /^data:image\/png;base64,/)
  assert.deepEqual(await rig.rpc('noteFile', { id: b.id, path: 'files/../../state.json' }), {})
  await assert.rejects(rig.rpc('noteGet', { id: '../state' }), /no such note/)
  // deleted: the note and its files
  await rig.rpc('noteRm', { id: b.id })
  assert.ok(!existsSync(join(rig.data, 'notes', b.id)))
  assert.deepEqual((await rig.rpc('noteList')).map((n: any) => n.id), [a.id])
  await assert.rejects(rig.rpc('noteGet', { id: b.id }), /no such note/)
})

test('to-dos: on unless turned off; one list, saved and read back, kept in a file of its own', async t => {
  const rig = await world(t)
  assert.deepEqual(await rig.rpc('todoListGet'), { blocks: [], md: '', at: 0 }, 'on by default')
  await rig.rpc('settingsSet', { todoList: false })
  await assert.rejects(rig.rpc('todoListGet'), /To-dos are off/)
  await rig.rpc('settingsSet', { todoList: true })
  assert.deepEqual(await rig.rpc('todoListGet'), { blocks: [], md: '', at: 0 }, 'none yet')
  const blocks = [{ type: 'heading', content: 'Today' }, { type: 'checkListItem', props: { checked: true }, content: 'ship it', children: [{ type: 'checkListItem', content: 'tests' }] }]
  const { at } = await rig.rpc('todoListSave', { blocks, md: '## Today\n\n- [x] ship it\n  - [ ] tests\n' })
  assert.deepEqual(await rig.rpc('todoListGet'), { blocks, md: '## Today\n\n- [x] ship it\n  - [ ] tests\n', at })
  await assert.rejects(rig.rpc('todoListSave', { blocks: 'nope' }), /blocks: a list/)
  await rig.rpc('settingsSet', { todoList: false })
  await assert.rejects(rig.rpc('todoListSave', { blocks: [] }), /To-dos are off/, 'off: nothing written')
  await rig.rpc('settingsSet', { todoList: true })
  assert.equal((await rig.rpc('todoListGet')).at, at, 'kept while it was off')
})

test('R32: a page\'s full write made on an older list or note is refused after an add, a tick or another save; one on the newest goes; each change an event', async t => {
  const rig = await world(t)
  await rig.rpc('settingsSet', { notes: true, todoList: true })
  const app = await connect(rig)
  t.after(() => app.close())
  const evs = (ev: string, id?: string) => app.events.filter(e => e.ev === ev && (!id || e.id === id))
  // to-dos: the page's save on the list it loaded goes; then laki_notes adds and ticks (no expectedAt: as ever)
  const l0 = await rig.rpc('todoListGet')
  await sleep(5)
  const mine = await rig.rpc('todoListSave', { blocks: [], md: '', expectedAt: l0.at })
  await sleep(5)
  const added = await rig.rpc('todoListSave', { add: 'buy milk' })
  await assert.rejects(rig.rpc('todoListSave', { blocks: [], md: '', expectedAt: mine.at }), /^Error: Updated elsewhere — reload to see the latest changes/)
  await sleep(5)
  const ticked = await rig.rpc('todoListSave', { tick: 'milk' })
  await assert.rejects(rig.rpc('todoListSave', { blocks: [], md: '', expectedAt: added.at }), /Updated elsewhere/)
  assert.match((await rig.rpc('todoListGet')).md, /- \[x\] buy milk/, 'the tick kept')
  await sleep(5)
  const ok = await rig.rpc('todoListSave', { blocks: [], md: '', expectedAt: ticked.at })
  await until(() => evs('todos').some(e => e.at === ok.at), 'its event')
  assert.deepEqual(evs('todos').map(e => e.at).slice(-4), [mine.at, added.at, ticked.at, ok.at], 'one each, none for a refused one')
  // a note: the same, by its at; a pin or a color moves no at
  const n = await rig.rpc('noteNew', { title: 'Plan' })
  await sleep(5)
  const s1 = await rig.rpc('noteSave', { id: n.id, blocks: [], md: 'a', expectedAt: n.at })
  await sleep(5)
  const s2 = await rig.rpc('noteSave', { id: n.id, add: 'from a bot' })
  await assert.rejects(rig.rpc('noteSave', { id: n.id, blocks: [], md: 'mine', expectedAt: s1.at }), /Updated elsewhere/)
  assert.match((await rig.rpc('noteGet', { id: n.id })).md, /from a bot/)
  assert.equal((await rig.rpc('noteSave', { id: n.id, pinned: true })).at, s2.at)
  await sleep(5)
  const s3 = await rig.rpc('noteSave', { id: n.id, blocks: [], md: 'mine', expectedAt: s2.at })
  await rig.rpc('noteRm', { id: n.id })
  await rig.rpc('noteRestore', { id: n.id })
  await until(() => evs('notes', n.id).length === 7, 'its events')
  assert.deepEqual(evs('notes', n.id).slice(0, 5).map(e => e.at), [n.at, s1.at, s2.at, s2.at, s3.at])
  assert.deepEqual(evs('notes', n.id).slice(5).map(e => !!e.gone), [true, false], 'deleted, then back')
})

test("to-dos: a file that doesn't read is never saved over with an empty list", async t => {
  const rig = await world(t)
  await rig.rpc('settingsSet', { todoList: true })
  writeFileSync(join(rig.data, 'todo-list.json'), '{"blocks": [')
  await assert.rejects(rig.rpc('todoListGet'), /doesn't read as JSON/)
  writeFileSync(join(rig.data, 'todo-list.json'), '{}') // JSON, but no list
  await assert.rejects(rig.rpc('todoListGet'), /doesn't read as JSON/)
})

test('note.* (H6.3): the namespaced names reach the same handlers and checks; caps in the view and from ping', async t => {
  const rig = await world(t)
  await rig.rpc('settingsSet', { notes: false })
  await assert.rejects(rig.rpc('note.list'), /Notes are off/) // the handler's own check, as noteList's
  await rig.rpc('settingsSet', { notes: true })
  const n = await rig.rpc('note.new', { title: 'Pilot' })
  await rig.rpc('note.save', { id: n.id, blocks: [{ type: 'paragraph' }], md: 'aliases work' })
  assert.equal((await rig.rpc('noteGet', { id: n.id })).title, 'Pilot') // old and new names: one note
  assert.deepEqual((await rig.rpc('note.list', { q: 'aliases' })).map((x: any) => x.id), [n.id])
  await assert.rejects(rig.rpc('note.nope'), /^Error: unknown method note\.nope$/)
  await assert.rejects(rig.rpc('constructor'), /^Error: unknown method constructor$/) // not the table's prototype
  assert.equal(await rig.rpc('ping'), 'pong') // what every CLI's alive() checks
  const { build, from, ...said } = await rig.rpc('ping', { caps: true })
  assert.deepEqual(said, { pong: true, api: API, caps: CAPS, version: VERSION }) // version: A9's laki --version
  assert.deepEqual([typeof build, typeof from], ['object', 'string']) // E43: which build it is, and from where
  assert.deepEqual((await rig.rpc('state')).caps, CAPS)
  assert.ok(CAPS.includes('ns:note') && CAPS.includes('ws.peek'))
})

test('caps against an older daemon: hasCap by its API number; the CLI sends a name it refuses once more by the old one, then that one', async t => {
  assert.equal(hasCap({ api: 94 }, 'ws.peek'), true) // no caps: the API number it came with
  assert.equal(hasCap({ api: 93 }, 'ws.peek'), false)
  assert.equal(hasCap({ api: 149 }, 'ns:note'), false) // no number for it: only a daemon that lists it
  assert.equal(hasCap({ api: 200, caps: ['ns:note'] }, 'ws.peek'), false) // caps listed: those only
  assert.equal(hasCap(null, 'layouts'), false)
  assert.equal(oldName('note.list'), 'noteList')
  assert.equal(oldName('constructor'), 'constructor')
  assert.equal(sendAs('note.list', []), 'noteList') // the renderer's: no view yet, or an older daemon
  assert.equal(sendAs('note.list', ['ns:note']), 'note.list')
  assert.equal(sendAs('noteList', ['ns:note']), 'noteList')
  assert.equal(sendAs('note.nope', []), 'note.nope') // not an alias: as it is
  const seen: string[] = []
  const srv = createServer(async (req, res) => {
    let b = ''
    for await (const c of req) b += c
    const { method } = JSON.parse(b)
    seen.push(method)
    res.end(JSON.stringify(method === 'noteList' ? { result: ['old'] } : { error: `unknown method ${method}` })) // API 149's
  })
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', r))
  t.after(() => srv.close())
  const home = mkdtempSync(join(tmpdir(), 'laki-old-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  writeFileSync(join(home, 'daemon.json'), JSON.stringify({ port: (srv.address() as { port: number }).port, token: 'x' }))
  const was = process.env.LAKI_HOME
  process.env.LAKI_HOME = home
  t.after(() => (was === undefined ? delete process.env.LAKI_HOME : (process.env.LAKI_HOME = was)))
  assert.deepEqual(await rpc('note.list'), ['old'])
  assert.deepEqual(await rpc('note.list'), ['old'])
  await assert.rejects(rpcAny('note.nope'), /^Error: unknown method note\.nope$/) // not an alias: refused as it is
  assert.deepEqual(seen, ['note.list', 'noteList', 'noteList', 'note.nope'])
})

test("a deleted note goes to the trash: restore brings back its text and a pasted file; one past 30 days is swept; an agent can't restore", async t => {
  const rig = await world(t)
  const n = await rig.rpc('noteNew', { title: 'Keep me' })
  await rig.rpc('noteSave', { id: n.id, blocks: [{ type: 'paragraph', content: 'the steps' }], md: 'the steps' })
  const png = Buffer.from('89504e470d0a1a0a', 'hex').toString('base64')
  await rig.rpc('noteUpload', { id: n.id, name: 'shot.png', data: png })
  const r = await rig.rpc('note.rm', { id: n.id })
  assert.match(r.trash, new RegExp(`^${n.id}-\\d+$`))
  assert.ok(!existsSync(join(rig.data, 'notes', `${n.id}.json`)) && !existsSync(join(rig.data, 'notes', n.id)))
  assert.ok(existsSync(join(rig.data, 'trash', 'notes', r.trash, n.id, 'shot.png')))
  // an agent's restore is refused; yours brings it back, files and all
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await rig.tab(ws.id)
  await assert.rejects(rig.rpc('noteRestore', { id: n.id, from: { tab: tab.id } }), /an agent can't change the user's notes/)
  const back = await rig.rpc('note.restore', { id: n.id })
  assert.equal(back.title, 'Keep me')
  assert.equal((await rig.rpc('noteGet', { id: n.id })).md, 'the steps')
  assert.match((await rig.rpc('noteFile', { id: n.id, path: 'files/shot.png' })).image, /^data:image\/png;base64,/)
  assert.ok(!existsSync(join(rig.data, 'trash', 'notes', r.trash)))
  await assert.rejects(rig.rpc('noteRestore', { id: n.id }), /a note with that id is there now/)
  // past 30 days: gone for good (as the next note goes)
  const old = await rig.rpc('noteRm', { id: n.id })
  const aged = `${n.id}-${Date.now() - 31 * 86400e3}`
  renameSync(join(rig.data, 'trash', 'notes', old.trash), join(rig.data, 'trash', 'notes', aged))
  const other = await rig.rpc('noteNew', { title: 'x' })
  await rig.rpc('noteRm', { id: other.id })
  assert.ok(!existsSync(join(rig.data, 'trash', 'notes', aged)))
  await assert.rejects(rig.rpc('noteRestore', { id: n.id }), /no such note in the trash/)
})
