// Desktops (Labs; shared/desktops.ts, daemon/desktops.ts): a level above projects. The pure part (a project's desktop,
// the projects a desktop lists, a name's check), then the daemon's methods
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { desktopName, desktopOf, desktopsOf, onDesktop } from '../src/shared/desktops.ts'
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
