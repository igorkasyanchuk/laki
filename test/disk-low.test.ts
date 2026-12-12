// Before the disk fills: a worktree's volume under settings.diskLow GB says so once a low spell (a notice in Laki's
// window, Make room… opening Settings › Resources › Disk), quiet again once it has twice that; 0: never.
import assert from 'node:assert/strict'
import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, seen, sleep, until } from './helpers.ts'
import { vmUsed } from '../src/daemon/resources.ts'

test('disk low: one notice a low spell, Make room… opens the Disk page, again only after it had room', async t => {
  const rig = await fresh(t, { env: { LAKI_DISK_LOW_MS: '200' } })
  const app = await rig.connect()
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const low = join(rig.data, 'test-disk-low')
  writeFileSync(low, String(3e9)) // 3 GB free: under the default 5
  const n = await seen(app, (e: any) => e.ev === 'notice' && e.title === 'The disk is filling up', 'the notice')
  assert.match(n.text, /3\.0 GB free on the disk that holds/)
  assert.deepEqual(n.choices, ['Make room…', 'Later'])
  await sleep(700) // three more ticks, still low: no second notice
  assert.equal(app.events.filter((e: any) => e.ev === 'notice').length, 1)
  await rig.rpc('alertAnswer', { id: n.id, choice: 'Make room…' })
  await seen(app, (e: any) => e.ev === 'ui' && e.do === 'link' && e.link === 'laki://settings/resources?spot=Disk', 'the Disk page opened')
  // room again (twice the threshold), then low: a new spell, a new notice
  writeFileSync(low, String(11e9))
  await sleep(500)
  writeFileSync(low, String(4e9))
  await until(() => app.events.filter((e: any) => e.ev === 'notice').length === 2, 'a second spell')
  // never: no notice at all
  await rig.rpc('settingsSet', { diskLow: 0 })
  writeFileSync(low, String(20e9))
  await sleep(500)
  writeFileSync(low, String(1e9))
  await sleep(700)
  assert.equal(app.events.filter((e: any) => e.ev === 'notice').length, 2)
  rmSync(low)
  app.close()
})

// #1: the Mac short on memory or overloaded: the view's load while either is up (the status bar's pill), laki load for
// agents; the load per core enters a level at its mark and leaves it only under a lower one
test('load: memory pressure and load per core, a level with a lower mark to leave it; the view, laki load, an agent may ask', async t => {
  const rig = await fresh(t, { env: { LAKI_LOAD_MS: '600000' } }) // its tick: laki load's own look moves it
  const at = join(rig.data, 'test-load')
  const set = (mem: number, perCore: number) => writeFileSync(at, JSON.stringify({ mem, perCore }))
  // Activity Monitor's Memory Used: App Memory (anonymous less purgeable) + Wired + Compressed
  const vm = 'Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages wired down:   213409.\nPages purgeable:   18314.\nAnonymous pages:   618358.\nPages occupied by compressor:   303498.\n'
  assert.equal(vmUsed(vm), (618358 - 18314 + 213409 + 303498) * 16384)
  assert.equal(vmUsed('Pages free: 1.'), undefined)
  // the status bar's free memory and disk (a Terminals workspace's): numbers, each under its total
  const f = await rig.rpc('machineFree')
  assert.ok(f.mem > 0 && f.mem <= f.memTotal && f.disk > 0 && f.disk <= f.diskTotal, JSON.stringify(f))
  const m = await rig.rpc('machineFree', { disk: false }) // the bar's every 5 s: memory only
  assert.ok(m.mem > 0 && m.disk === undefined, JSON.stringify(m))
  set(1, 0.4)
  let r = await rig.rpc('load')
  assert.deepEqual([r.level, r.mem, r.perCore, r.why], [0, 0, 0.4, undefined])
  assert.equal((await rig.rpc('state')).load, undefined)
  set(4, 0.4) // macOS's critical
  r = await rig.rpc('load')
  assert.deepEqual([r.level, r.why, r.mem], [2, 'memory', 2])
  const v = (await rig.rpc('state')).load
  assert.deepEqual([v.level, v.why, v.heavy], [2, 'memory', []])
  set(1, 2.2) // memory fine, the load up: elevated
  assert.deepEqual([(r = await rig.rpc('load')).level, r.why], [1, 'cpu'])
  set(1, 1.7) // under its mark, over the lower one: still
  assert.equal((await rig.rpc('load')).level, 1)
  set(1, 3.1)
  assert.equal((await rig.rpc('load')).level, 2)
  set(1, 2.7)
  assert.equal((await rig.rpc('load')).level, 2, 'severe till under 2.5')
  set(1, 1.2)
  assert.equal((await rig.rpc('load')).level, 0)
  assert.equal((await rig.rpc('state')).load, undefined, 'gone from the view')
  set(2, 0.2)
  const c = await rig.cli('load')
  assert.equal(c.code, 0, c.err)
  assert.match(c.out, /^Memory pressure: warn · load 0\.2 per core \(\d+ cores\)\nMemory is slowing agents down \(elevated, 1 min\): hold off/)
  rmSync(at)
})
