// U168: ended, archived, closed and leftover rows told apart (shared/leftover.ts), and a leftover's Remove
// (daemon/leftovers.ts): the user's alone, its record only, never by itself
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { leftoversOf, tabLife } from '../src/shared/leftover.ts'
import { onlyProjects } from '../src/shared/types.ts'
import { fresh, until } from './helpers.ts'

test('U168: a row is live, ended, archived or a leftover; a hidden or archived project\'s workspaces and a gone folder are none', () => {
  const ws = [{ id: 'a', project: 'p' }, { id: 'old', project: 'p', archived: 5 }, { id: 'gone', project: 'p', broken: { kind: 'gone' } }]
  assert.deepEqual([['a', 'running'], ['a', 'idle'], ['a', 'exited'], ['old', 'exited'], ['gone', 'exited'], ['none', 'exited']].map(([workspace, status]) => tabLife({ workspace, status }, ws as never)), ['live', 'live', 'ended', 'archived', 'ended', 'leftover'])
  const s = { projects: [{ id: 'p' }, { id: 'shelved', archived: 3 }], workspaces: [...ws, { id: 'b', project: 'shelved' }, { id: 'lost', project: 'nope', name: 'Lost one' }], tabs: [{ id: 't1', name: 'claude', workspace: 'a' }, { id: 't2', name: 'claude', workspace: 'old' }, { id: 't3', name: 'codex', workspace: 'old-import' }, { id: 't4', name: 'claude', workspace: 'lost' }] }
  assert.deepEqual(leftoversOf(s as never), [{ kind: 'workspace', id: 'lost', name: 'Lost one', why: 'Its project nope is gone' }, { kind: 'tab', id: 't3', name: 'codex', why: 'Its workspace old-import is gone' }])
})

test('U168: a tab of a workspace that isn\'t there: listed apart, kept over restarts and ticks, gone by Remove alone and back by Undo; nothing else moves', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'here' })
  const tab = await until(() => rig.tab(w.id), 'its agent')
  const old = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'shelved' })
  await until(() => rig.tab(old.id), 'its agent')
  await rig.rpc('wsArchive', { id: old.id, force: true })
  await rig.stop()
  const file = join(rig.data, 'state.json')
  const st = JSON.parse(readFileSync(file, 'utf8'))
  st.tabs.push({ id: 'lost1', workspace: 'old-import', name: 'claude', kind: 'agent', preset: 'claude' }, { id: 'lost2', workspace: 'old-import', name: 'codex', kind: 'agent', preset: 'codex' })
  writeFileSync(file, JSON.stringify(st))
  await rig.start()
  const state = () => rig.rpc('state')
  const ids = async () => (s => ({ left: s.leftovers?.map((l: { id: string }) => l.id), ws: s.workspaces.map((x: { id: string; archived?: number }) => [x.id, !!x.archived]).sort(), tabs: s.tabs.map((x: { id: string }) => x.id).sort() }))(await state())
  const was = await ids()
  assert.deepEqual(was.left, ['lost1', 'lost2'])
  // agents' lists: tabs of the workspaces they have; an archived one's in neither
  const ls = async () => JSON.parse((await rig.cli('ls', '--json')).out)
  const l = await ls()
  assert.ok(l.tabs.every((x: { workspace: string }) => l.workspaces.some((y: { id: string }) => y.id === x.workspace)))
  assert.deepEqual(l.leftovers.map((x: { id: string; why: string }) => [x.id, x.why]), [['lost1', 'Its workspace old-import is gone'], ['lost2', 'Its workspace old-import is gone']])
  assert.match((await rig.cli('ls')).out, /Leftovers\n {2}claude \(tab lost1\) {2}Its workspace old-import is gone/)
  // nothing goes by itself: ticks a day on, a restart
  for (const h of [1, 8, 24]) await rig.rpc('scheduleTick', { now: Date.now() + h * 3600e3 })
  await rig.stop()
  await rig.start()
  assert.deepEqual(await ids(), was)
  // refused: one that isn't a leftover, one that runs; an agent's
  await assert.rejects(rig.rpc('leftoverRm', { kind: 'tab', id: tab.id }), /its workspace is there/)
  await assert.rejects(rig.rpc('leftoverRm', { kind: 'tab', id: 'nope' }), /gone already/)
  await assert.rejects(rig.rpc('leftoverRm', { kind: 'workspace', id: old.id }), /its project is there/)
  await assert.rejects(rig.rpc('leftoverRm', { kind: 'tab', id: 'lost1', from: { ws: w.id, tab: tab.id } }), /the user does/)
  const disk = () => [execFileSync('git', ['-C', rig.repo, 'branch', '--list'], { encoding: 'utf8' }), existsSync(w.path) && readdirSync(join(w.path, '..')).sort().join(), existsSync(join(rig.data, 'storage')) && readdirSync(join(rig.data, 'storage')).sort().join()]
  const before = disk()
  await rig.rpc('leftoverRm', { kind: 'tab', id: 'lost1' })
  assert.deepEqual((await ids()).left, ['lost2'])
  assert.deepEqual(disk(), before)
  await rig.rpc('leftoverBack', { kind: 'tab', id: 'lost1' })
  assert.deepEqual((await ids()).left!.sort(), ['lost1', 'lost2'])
  await assert.rejects(rig.rpc('leftoverBack', { kind: 'tab', id: 'lost1' }), /can’t be brought back/)
  // the archived one: Restore brings its tab back
  await rig.rpc('wsRestore', { id: old.id })
  assert.ok((await ls()).tabs.some((x: { workspace: string }) => x.workspace === old.id))
})

test('U168: one kept to some projects sees no leftover, nor the tab or workspace it is', () => {
  const v = { projects: [{ id: 'p' }, { id: 'q' }], workspaces: [{ id: 'a', project: 'p' }, { id: 'lost', project: 'nope' }], tabs: [{ id: 't1', workspace: 'a' }, { id: 't2', workspace: 'old-import' }, { id: 't3', workspace: 'lost' }], leftovers: [{ kind: 'tab', id: 't2', name: 'claude', why: 'Its workspace old-import is gone' }] }
  const o = onlyProjects(v as never, ['p'])
  assert.deepEqual([o.workspaces.map(w => w.id), o.tabs.map(x => x.id), o.leftovers], [['a'], ['t1'], undefined])
})
