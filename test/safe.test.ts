// Safe mode (daemon/safe.ts): three starts in a row that died young turn it on: the view says so with the suspects, a
// due scheduled task doesn't run, Turn everything on runs it; two don't; a clean stop is no death; only you leave it
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, sleep, until } from './helpers.ts'

const seed = (data: string, starts: object[]) => writeFileSync(join(data, 'starts.json'), JSON.stringify({ starts }))
const runs = async (rig: { rpc: (m: string, p?: object) => Promise<any> }, id: string) => ((await rig.rpc('state')).runs ?? []).filter((r: any) => r.schedule === id)

test('safe mode: three young deaths; a due task waits; Turn everything on runs it; it lasts until you leave it', async t => {
  const rig = await fresh(t, { env: { LAKI_SAFE_TEST: '1' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'new', name: 'Nightly', prompt: 'nightly', when: 'every day at 2am' })
  const k = await rig.rpc('hookAdd', { name: 'k', kind: 'key', signed: false })
  const hooked = await rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'new', name: 'On a hook', prompt: 'x', on: true, trigger: { event: 'webhook', hook: 'k' } })
  const one = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const from = { ws: one.id, tab: (await until(() => rig.tab(one.id))).id }
  assert.equal((await rig.rpc('state')).safe, undefined)
  await rig.stop()
  const kept = JSON.parse(readFileSync(join(rig.data, 'starts.json'), 'utf8'))
  assert.equal(kept.starts.at(-1).clean, true, 'a clean stop is no death')
  seed(rig.data, [{ at: 1, alive: true }, { at: 2 }, { at: 3, suspects: [{ kind: 'task', id: a.id, name: 'Nightly' }] }, { at: 4 }])
  await rig.start()
  const safe = (await rig.rpc('state')).safe
  assert.deepEqual(safe?.suspects, [{ kind: 'task', id: a.id, name: 'Nightly' }])
  await rig.rpc('scheduleTick', { now: a.next })
  assert.equal((await runs(rig, a.id)).length, 0, "safe mode: a due task doesn't run")
  const port = (await until(async () => (x => x.port && x)(await rig.rpc('hookList')), 'its server')).port
  const post = async () => fetch(`http://127.0.0.1:${(await rig.rpc('hookList')).port}/hook/k`, { method: 'POST', body: '{}', headers: { 'x-laki-key': k.secret, 'x-laki-id': 'd-1' } }).then(r => [r.status, r.headers.get('retry-after')])
  assert.ok(port)
  assert.deepEqual(await post(), [503, '300'], 'R362: come again')
  assert.ok(!existsSync(join(rig.data, 'hook-deliveries.json')), 'nothing remembered')
  await sleep(400) // a webhook's task starts at once: none in safe mode
  assert.equal((await runs(rig, hooked.id)).length, 0, "safe mode: a webhook's task doesn't start")
  await assert.rejects(rig.rpc('safeOff', { from }), /it's the user's/)
  // a restart doesn't end it
  await rig.stop()
  await rig.start()
  assert.ok((await rig.rpc('state')).safe, 'still safe after a restart')
  await assert.rejects(rig.rpc('safeOff', { without: { kind: 'file', id: 'x' } }), /no suspect file/)
  await rig.rpc('safeOff', { without: { kind: 'extension', id: 'gone-since' }, now: a.next }) // removed since the crash: nothing to turn off
  assert.equal((await rig.rpc('state')).safe, undefined)
  await until(async () => (await runs(rig, a.id)).length === 1, 'Turn everything on: the due task ran')
  assert.equal((await post())[0], 202, 'R362: the same one, sent again')
  await until(async () => (await runs(rig, hooked.id)).length === 1, "the webhook's task ran")
})

test("safe mode: two young deaths don't turn it on; Turn on without turns the suspect off", async t => {
  const rig = await fresh(t, { env: { LAKI_SAFE_TEST: '1' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'new', name: 'Nightly', prompt: 'nightly', when: 'every day at 2am' })
  await rig.stop()
  seed(rig.data, [{ at: 1, alive: true }, { at: 2 }, { at: 3 }])
  await rig.start()
  assert.equal((await rig.rpc('state')).safe, undefined, 'two young deaths: not safe')
  await rig.stop()
  seed(rig.data, [{ at: 2 }, { at: 3 }, { at: 4 }])
  await rig.start()
  assert.ok((await rig.rpc('state')).safe)
  await rig.rpc('safeOff', { without: { kind: 'task', id: a.id }, now: a.next })
  const v = await rig.rpc('state')
  assert.equal(v.safe, undefined)
  assert.equal(v.schedules.find((s: any) => s.id === a.id).on, false, 'the suspect off')
  assert.equal((await runs(rig, a.id)).length, 0, 'so it never ran')
})

test('safe mode on a daemon that lives on: the third uncaught error with a suspect within 5 minutes turns it on; spread out or with none, not; the stop waits longer for exits only', async () => {
  process.env.LAKI_HOME = mkdtempSync(join(tmpdir(), 'laki-safe-')) // this process's own: safe.ts reads its folder as it loads
  const safe = await import('../src/daemon/safe.ts')
  safe.safeStart(Date.now() - 3600e3) // an hour alive: past the young deaths' minute
  assert.equal(safe.safeCrash(), false, 'no suspect: counts toward none')
  safe.safeSeen({ kind: 'extension', id: 'bad', name: 'Bad' })
  const now = Date.now()
  assert.equal(safe.safeCrash(now - 6 * 60e3), false)
  assert.equal(safe.safeCrash(now - 1000), false, 'the first fell out of the 5 minutes')
  assert.equal(safe.safeCrash(now - 500), false)
  assert.equal(safe.safeOn(), false)
  assert.equal(safe.safeCrash(now), true, 'three within 5 minutes')
  assert.deepEqual(safe.safeView()?.suspects, [{ kind: 'extension', id: 'bad', name: 'Bad' }])
  assert.ok(JSON.parse(readFileSync(join(process.env.LAKI_HOME, 'starts.json'), 'utf8')).safe, 'kept for the next start')
  assert.equal(safe.safeCrash(now), false, 'on already')
  assert.equal(safe.safeLeave(), true)
  assert.equal(safe.safeCrash(now), false, 'left: the count starts over')
  delete process.env.LAKI_SHUTDOWN_MS
  assert.equal(safe.stopGrace(0), 300, 'nothing ended: only the host and the log')
  assert.equal(safe.stopGrace(2), 1500, "terminals' and agents' exits: 1.5 s")
  process.env.LAKI_SHUTDOWN_MS = '50'
  assert.equal(safe.stopGrace(1), 50)
})
