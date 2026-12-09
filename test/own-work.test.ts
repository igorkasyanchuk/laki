// Laki's own work (toolStop.ts workCount, ownWork; Settings › Resources): each program run() starts, counted by name
// (git and gh by their command), this hour's and the last full hour's
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

test("the counter: by name, git and gh by their command past flags; the hour rolls over, an empty hour between clears the last; most first", async () => {
  const { ownWork, workCount } = await import('../src/daemon/toolStop.ts')
  const t0 = ownWork().since + 10 * 3_600_000 // far ahead: this module's hours so far are past
  workCount('git', ['status'], t0)
  workCount('/usr/bin/git', ['-C', '/x', '-c', 'a=b', '--no-pager', 'status', '--porcelain'], t0 + 1)
  workCount('git', ['log', '-1'], t0 + 2)
  workCount('gh', ['pr', 'view', '7'], t0 + 3)
  workCount('/bin/ps', ['-o', 'pid='], t0 + 4)
  workCount('lsof', [], t0 + 5)
  workCount('lsof', [], t0 + 6)
  workCount('lsof', [], t0 + 7)
  workCount('git', undefined as unknown as string[], t0 + 8) // never a throw
  const a = ownWork(t0 + 9)
  assert.ok(a.since <= t0 && t0 - a.since < 3_600_000)
  assert.deepEqual(a.now, [['lsof', 3], ['git status', 2], ['gh pr', 1], ['git', 1], ['git log', 1], ['ps', 1]])
  // the next hour: this one's is the last full hour's, the new one empty
  const next = a.since + 3_600_000
  workCount('git', ['fetch'], next + 5)
  const b = ownWork(next + 6)
  assert.equal(b.since, next)
  assert.deepEqual(b.now, [['git fetch', 1]])
  assert.deepEqual(b.lastHour, a.now)
  // two hours on, none between: the last full hour had none
  const c = ownWork(next + 2 * 3_600_000 + 1)
  assert.equal(c.since, next + 2 * 3_600_000)
  assert.deepEqual([c.now, c.lastHour], [[], []])
})

test("ownWork in the daemon: git there once a workspace is made; an agent can't read it", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const tab = await until(() => rig.tab(w.id), 'its agent')
  const o = await rig.rpc('ownWork')
  assert.ok(o.since <= Date.now())
  const names = o.now.map(([k]: [string, number]) => k)
  assert.ok(names.some((k: string) => k.startsWith('git ')), names.join(', '))
  for (let i = 1; i < o.now.length; i++) assert.ok(o.now[i - 1][1] >= o.now[i][1], 'most first')
  await assert.rejects(rig.rpc('ownWork', { from: { ws: w.id, tab: tab.id } }), /an agent can't read what Laki itself runs/)
})
