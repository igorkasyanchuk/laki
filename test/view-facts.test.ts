// F273: what a view asks the disk, kept two seconds (daemon/viewFacts.ts), and what building one costs (laki doctor)
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh as kept, freshDrop, servedKept, viewCost, viewTook } from '../src/daemon/viewFacts.ts'
import { fresh, until } from './helpers.ts'

test('F273: a fact is read once in its time, again after it or once dropped; the views’ median and p95', () => {
  let reads = 0
  const read = () => ++reads
  assert.deepEqual([kept('/a|x', 2000, read, 0), kept('/a|x', 2000, read, 1999), reads], [1, 1, 1])
  assert.equal(kept('/a|x', 2000, read, 2000), 2)
  assert.equal(kept('/a|x', 2000, read, 1000), 3, 'the clock set back')
  freshDrop('/a|')
  assert.equal(kept('/a|x', 2000, read, 1001), 4)
  kept('/ab|x', 2000, read, 1001)
  freshDrop('/a|')
  assert.equal(kept('/ab|x', 2000, read, 1002), 5, 'another folder’s stays')
  assert.equal(kept('none', 2000, () => undefined, 1), undefined)
  assert.equal(kept('none', 2000, read, 2), undefined, 'none is an answer too')

  servedKept()
  assert.equal((kept('n', 10, read, 0), servedKept()), false, 'read anew')
  assert.deepEqual([(kept('n', 10, read, 5), servedKept()), servedKept()], [true, false], 'said once')

  assert.equal(viewCost(), undefined)
  for (let i = 0; i < 1000; i++) viewTook(i % 100, i * 100)
  assert.deepEqual(viewCost(), { n: 600, perMin: 600, median: 50, p95: 95 })
})

test('F273: a repo’s memory changed on disk shows within 3 s, one added in Laki on the next view; a setup’s end at once; doctor says what a view costs', async t => {
  const rig = await fresh(t, { config: { setup: 'while [ ! -e "$HOME/go" ]; do sleep 0.05; done' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, inRepo: true })
  const app = await rig.connect()
  t.after(() => app.close())
  const proj = async () => (await rig.rpc('state')).projects.find((x: any) => x.id === p.id)
  const texts = async () => ((await proj()).memory ?? []).map((m: any) => m.text)
  await rig.rpc('memoryAdd', { project: p.id, text: 'one' })
  assert.deepEqual(await texts(), ['one'])
  await rig.rpc('memoryAdd', { project: p.id, text: 'two' })
  assert.deepEqual(await texts(), ['one', 'two'], 'at once')
  const file = join(rig.repo, '.laki', 'memory.md')
  writeFileSync(file, `${readFileSync(file, 'utf8')}- three, by hand\n`)
  await until(async () => (await texts()).includes('three, by hand'), 'the file’s own change', 3000)
  // and in a window nobody asks: the last view held the kept answer, so one more comes by itself
  const pushed = () => app.events.filter((e: any) => e.ev === 'state').at(-1)?.view.projects.find((x: any) => x.id === p.id).memory?.map((m: any) => m.text) ?? []
  await rig.rpc('memoryAdd', { project: p.id, text: 'four' })
  await until(() => pushed().includes('four'), 'pushed')
  writeFileSync(file, `${readFileSync(file, 'utf8')}- five, by hand\n`)
  await rig.rpc('projectSet', { id: p.id, name: 'again' }) // a view within the 2 s
  await until(() => pushed().includes('five, by hand'), 'pushed by itself', 5000)

  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell' })
  const setup = async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).setup
  assert.equal(await setup(), true)
  writeFileSync(join(rig.home, 'go'), '')
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.workspace === ws.id && x.kind === 'setup')?.status === 'exited', 'its setup over')
  assert.equal(await setup(), false)

  const d = await rig.rpc('doctor')
  assert.ok(d.views.n > 1 && d.views.median > 0 && d.views.p95 >= d.views.median, JSON.stringify(d.views))
  assert.match((await rig.cli('doctor')).out, /put together \d+ times a minute: [\d.]+ ms each/)
  assert.deepEqual(Object.keys(JSON.parse((await rig.cli('doctor', '--json')).out).views), ['n', 'perMin', 'median', 'p95'])
})
