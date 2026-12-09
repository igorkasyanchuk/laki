// Desktops (Labs; shared/desktops.ts, daemon/desktops.ts): a level above projects. The pure part (a project's desktop,
// the projects a desktop lists, a name's check), then the daemon's methods
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { deskSaid, desktopName, desktopOf, desktopsOf, desktopStatus, onDesktop } from '../src/shared/desktops.ts'
import type { View } from '../src/shared/types.ts'
import { fresh, until } from './helpers.ts'

test('desktops: none kept is one named Main; a project of none or of one gone is the first\'s; Terminals and Browsers on every one; names', () => {
  assert.deepEqual(desktopsOf(undefined), [{ id: 'main', name: 'Main' }])
  const list = [{ id: 'a', name: 'Personal' }, { id: 'b', name: 'Work' }]
  assert.equal(desktopOf({}, list), 'a')
  assert.equal(desktopOf({ desktop: 'gone' }, list), 'a')
  assert.equal(desktopOf({ desktop: 'b' }, list), 'b')
  const ps = [{ id: '1' }, { id: '2', desktop: 'b' }, { id: '3', kind: 'shells' }, { id: '4', kind: 'browsers', desktop: 'a' }, { id: '5', desktop: 'zz' }]
  assert.deepEqual(onDesktop(ps, 'a', list).map(p => p.id), ['1', '3', '4', '5'])
  assert.deepEqual(onDesktop(ps, 'b', list).map(p => p.id), ['2', '3', '4'])
  assert.equal(desktopName('  Home  ', list), 'Home')
  assert.throws(() => desktopName('work', list), /a desktop named work already/)
  assert.equal(desktopName('work', list, 'b'), 'work', 'its own name, another case')
  assert.throws(() => desktopName('   ', list), /1 to 40 characters/)
  assert.throws(() => desktopName('x'.repeat(41), list), /1 to 40 characters/)
})

test("desktops' status: by the Dock's rules, Terminals and Browsers aside, muted and archived ones aside; the strongest said", () => {
  const now = Date.now()
  const desktops = [{ id: 'w', name: 'Work' }, { id: 'p', name: 'Personal' }]
  const projects = [{ id: 'a', desktop: 'w' }, { id: 'b', desktop: 'p' }, { id: 'c', desktop: 'p' }, { id: 't', kind: 'shells' }]
  const workspaces = [{ id: 'a1', project: 'a' }, { id: 'b1', project: 'b' }, { id: 'b2', project: 'b', muted: true }, { id: 'c1', project: 'c', archived: true }, { id: 't1', project: 't' }, { id: 'z1', project: 'z' }]
  const tab = (id: string, workspace: string, o: object) => ({ id, workspace, kind: 'agent', status: 'idle', ...o })
  const tabs = [
    tab('1', 'a1', { status: 'running' }),
    tab('2', 'a1', { status: 'running' }),
    tab('3', 'b1', { status: 'waiting' }),
    tab('4', 'b1', { done: true, needAt: now }), // finished, unseen
    tab('5', 'b1', { done: true, needAt: now - 2 * 864e5 }), // probably done: counted nowhere
    tab('6', 'b1', { status: 'waiting', muted: true }),
    tab('7', 'b2', { status: 'waiting' }), // a muted workspace
    tab('8', 'c1', { status: 'waiting' }), // an archived one
    tab('9', 't1', { status: 'waiting' }), // Terminals: on no desktop of its own
    tab('10', 'b1', { status: 'waiting', snoozed: now + 60000 }), // snoozed
    tab('11', 'z1', { status: 'waiting' }), // an archived project's (not in the view's projects)
  ]
  const v = { desktops, projects, workspaces, tabs, settings: {} } as unknown as View
  const st = desktopStatus(v, now)
  assert.deepEqual(st, { w: { projects: 1, asks: 0, done: 0, working: 2 }, p: { projects: 2, asks: 1, done: 1, working: 0 } })
  assert.deepEqual([deskSaid(st.p), deskSaid(st.w), deskSaid({ projects: 1, asks: 2, done: 0, working: 0 }), deskSaid({ projects: 1, asks: 0, done: 3, working: 1 }), deskSaid({ projects: 0, asks: 0, done: 0, working: 0 })], ['1 asks you', '2 working', '2 ask you', '3 done', ''])
  // Recording mode: a private project's asks are none
  const rec = { ...v, settings: { recording: true }, projects: projects.map(p => (p.id === 'b' ? { ...p, private: true } : p)) } as unknown as View
  assert.equal(desktopStatus(rec, now).p.asks, 0)
  // none kept: one Main with every project
  assert.deepEqual(Object.keys(desktopStatus({ ...v, desktops: undefined } as unknown as View, now)), ['main'])
})

test('desktops in the daemon: add, rename, a duplicate refused; remove moves its projects, never the last; an agent refused; a new project keeps its desktop across a restart', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  assert.equal((await rig.rpc('state')).desktops, undefined, 'none until a change')
  const work = await rig.rpc('desktopAdd', { name: ' Work ' })
  assert.equal(work.name, 'Work')
  let v = await rig.rpc('state')
  assert.deepEqual(v.desktops.map((d: { name: string }) => d.name), ['Main', 'Work'])
  assert.equal(desktopOf(v.projects.find((x: { id: string }) => x.id === p.id), v.desktops), 'main', 'a project of none: the first')
  await assert.rejects(rig.rpc('desktopAdd', { name: 'WORK' }), /a desktop named WORK already/)
  assert.equal((await rig.rpc('desktopSet', { id: work.id, name: 'Job' })).name, 'Job')
  await assert.rejects(rig.rpc('desktopSet', { id: 'main', name: 'job' }), /already/)
  // a project moved; Main removed with its projects moved to Job; no 'to' while it has some: refused
  const other = join(rig.home, 'other')
  mkdirSync(other)
  const q = await rig.rpc('projectAdd', { path: other, desktop: work.id })
  assert.equal(q.desktop, work.id)
  assert.equal((await rig.rpc('projectAdd', { path: other, desktop: 'main' })).desktop, work.id, 'added again: stays on its desktop')
  const third = join(rig.home, 'third')
  mkdirSync(third)
  const r = await rig.rpc('projectAdd', { path: third, desktop: 'gone' })
  assert.equal(r.desktop, undefined, 'a desktop gone meanwhile: none, still added')
  await rig.rpc('projectDesktop', { id: r.id, desktop: work.id }) // off Main: its count below as it was
  await assert.rejects(rig.rpc('desktopRm', { id: 'main' }), /move its 1 project to which desktop\?/)
  await assert.rejects(rig.rpc('desktopRm', { id: 'main', to: 'main' }), /which desktop/)
  await assert.rejects(rig.rpc('projectDesktop', { id: p.id, desktop: 'nope' }), /no desktop nope/)
  const home = await rig.rpc('desktopAdd', { name: 'Home' })
  await rig.rpc('projectDesktop', { id: q.id, desktop: home.id })
  assert.deepEqual(await rig.rpc('desktopRm', { id: 'main', to: work.id }), { moved: 1 })
  v = await rig.rpc('state')
  assert.deepEqual(v.desktops.map((d: { id: string }) => d.id), [work.id, home.id])
  assert.equal(v.projects.find((x: { id: string }) => x.id === p.id).desktop, work.id)
  assert.deepEqual(await rig.rpc('desktopRm', { id: home.id, to: work.id }), { moved: 1 })
  await assert.rejects(rig.rpc('desktopRm', { id: work.id }), /there is always one desktop/)
  // an agent: none of them
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const from = { ws: w.id, tab: (await until(() => rig.tab(w.id), 'its agent')).id }
  for (const [m, x] of [['desktopAdd', { name: 'X' }], ['desktopSet', { id: work.id, name: 'Y' }], ['desktopRm', { id: work.id }], ['projectDesktop', { id: p.id, desktop: work.id }]] as const)
    await assert.rejects(rig.rpc(m, { ...x, from }), /an agent can't .*: it's the user's/, m)
  // kept across a restart
  await rig.stop()
  await rig.start()
  v = await rig.rpc('state')
  assert.equal(v.projects.find((x: { id: string }) => x.id === q.id).desktop, work.id)
  assert.deepEqual(v.desktops, [{ id: work.id, name: 'Job' }])
})
