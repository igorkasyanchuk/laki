// R363: a project's folder on a disk that stopped answering never holds the daemon's one thread (folderFacts.ts). The rig:
// LAKI_TEST_FAR makes every project's disk a far one, <data>/test-slow-folder names the folders that don't answer (a read
// on the thread there takes 5 s)
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, sleep, until } from './helpers.ts'
import { tmp } from './tmp.ts'

test('R363: a far folder that stops answering: its last facts stand and say so, other RPCs and the other project go on; trust and a new workspace wait for what it says now', async t => {
  const rig = await fresh(t, { env: { LAKI_TEST_FAR: '1', LAKI_VIEW_FRESH_MS: '0' } })
  const other = join(rig.home, 'other')
  execFileSync('git', ['clone', '-q', rig.repo, other], { env: rig.env })
  const [p, o] = [await rig.rpc('projectAdd', { path: rig.repo }), await rig.rpc('projectAdd', { path: other })]
  const proj = async (id = p.id) => (await rig.rpc('state')).projects.find((x: any) => x.id === id)
  assert.equal((await proj()).cfgWait, undefined)
  writeFileSync(join(rig.repo, '.laki.json'), JSON.stringify({ setup: 'echo one' }))
  await until(async () => (await proj()).cfgWait, 'its .laki.json waits for a yes')
  const hash = (await rig.rpc('projectTrust', { id: p.id })).hash
  // changed on the disk: what's asked next is as it is now, never the kept one
  writeFileSync(join(rig.repo, '.laki.json'), JSON.stringify({ setup: 'echo two' }))
  await assert.rejects(rig.rpc('projectTrust', { id: p.id, hash }), /changed since you looked/)
  await rig.rpc('projectTrust', { id: p.id, hash: (await rig.rpc('projectTrust', { id: p.id })).hash })
  assert.equal((await proj()).hasSetup, true)

  const slow = join(rig.data, 'test-slow-folder')
  writeFileSync(slow, p.path)
  await sleep(50)
  const t0 = Date.now()
  await Promise.all([rig.rpc('state'), rig.rpc('ping'), rig.rpc('state')])
  assert.ok(Date.now() - t0 < 3000, `${Date.now() - t0} ms: the thread was held`)
  const s = await proj()
  assert.deepEqual([typeof s.slow, s.hasSetup, s.gone, s.cfgWait], ['number', true, undefined, undefined], 'as it was, since when')
  const t1 = Date.now()
  for (let n = 0; n < 5; n++) await rig.rpc('state')
  assert.ok(Date.now() - t1 < 1000, 'asked once, not at each look')
  await assert.rejects(rig.rpc('wsNew', { project: p.id, preset: 'none' }), /isn't answering \(since /)
  await assert.rejects(rig.rpc('projectTrust', { id: p.id }), /isn't answering/)
  // the other one: as ever
  writeFileSync(join(other, '.laki.json'), JSON.stringify({ run: 'true' }))
  await until(async () => (await proj(o.id)).cfgWait, 'its change seen')
  assert.equal((await proj(o.id)).slow, undefined)
  assert.ok((await rig.rpc('wsNew', { project: o.id, preset: 'none' })).id)
  // the disk is gone as Laki starts: up all the same, nothing of it trusted
  await rig.stop()
  const t2 = Date.now()
  await rig.start()
  assert.ok(Date.now() - t2 < 10_000, 'up')
  assert.deepEqual((({ slow, gone, hasSetup }) => [typeof slow, gone, hasSetup])(await proj()), ['number', undefined, undefined])
  // back: read at once
  rmSync(slow)
  await until(async () => (x => x.slow === undefined && x.hasSetup)(await proj()), 'back')
  assert.ok((await rig.rpc('wsNew', { project: p.id, preset: 'none' })).id)
})

test("R363: several folders on a dead disk: two asked at most, the rest taken for silent too (no git in them), back at once; one that wasn't there at first is asked, not read, once it is", async t => {
  process.env.TMPDIR = '/tmp' // dir.ts inRig: a rig is there
  const home = tmp(t, 'far')
  Object.assign(process.env, { LAKI_HOME: join(home, 'data'), LAKI_TEST_PARENT: String(process.pid) }) // folderFacts.ts' data folder, read as it loads
  mkdirSync(join(home, 'data'))
  const { factsOld, folderSlow, foldersAsk, folderStuck, mayRead } = await import('../src/daemon/folderFacts.ts')
  const { fresh: kept, keptOf } = await import('../src/daemon/viewFacts.ts')
  const { run } = await import('../src/daemon/toolStop.ts')
  const dead = [1, 2, 3, 4, 5].map(n => join(home, `dead${n}`))
  const late = join(home, 'late')
  process.env.LAKI_TEST_FAR = '1'
  t.after(() => void delete process.env.LAKI_TEST_FAR)
  const read: string[] = []
  // one that answers and can't be read (no permission there): silent too, and the ask itself never fails
  const shut = join(home, 'shut')
  mkdirSync(shut)
  await foldersAsk([shut], 0, () => { throw new Error('EACCES') }, () => assert.equal(mayRead(shut), false, 'never read as the view is built anew'))
  assert.ok(folderSlow(shut))
  const ask = (l: string[]) => foldersAsk(l, 0, p => (read.push(p), false), () => {})
  await ask([late])
  assert.equal(mayRead(late), false, 'not there yet: never read unasked')
  for (const d of dead) mkdirSync(d)
  const slow = join(home, 'data', 'test-slow-folder')
  writeFileSync(slow, dead.join('\n'))
  const t0 = Date.now()
  await ask(dead)
  assert.ok(Date.now() - t0 < 2000, `${Date.now() - t0} ms`)
  for (const d of dead) assert.ok(folderSlow(d)), assert.throws(() => folderStuck(join(d, 'x')), /isn't answering/)
  await assert.rejects(run('true', [], { cwd: dead[4] }), /isn't answering/)
  rmSync(slow)
  await until(() => read.includes(dead[0]) && read.includes(dead[1]), 'the two asked: back')
  await ask(dead)
  assert.deepEqual(dead.map(folderSlow), dead.map(() => undefined))
  // Laki's own write of a far one's fact: what was read stands till it's read anew
  kept(`${dead[0]}|memory`, 1e6, () => 'a fact')
  factsOld(dead[0])
  assert.equal(keptOf(`${dead[0]}|memory`), 'a fact')
  read.length = 0
  await foldersAsk([dead[0]], 1e6, p => (read.push(p), false), () => {})
  assert.deepEqual(read, [dead[0]], 'asked at the next look')
})
