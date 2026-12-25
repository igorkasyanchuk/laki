// F90: the Mac low on battery while agents work: one notice and one push a spell, Stop all N for those it named
import assert from 'node:assert/strict'
import { rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, sleep, until } from './helpers.ts'

test('F90: under 20% with a turn running: one notice and one push over several looks; none with no agent at work; charged and low again: another; Stop all stops those it named, or asks again', async t => {
  const pushed: any[] = []
  const srv = createServer(async (q, r) => {
    let body = ''
    for await (const x of q) body += x
    pushed.push(JSON.parse(body))
    r.end('ok')
  })
  await new Promise<void>(ok => srv.listen(0, '127.0.0.1', ok))
  t.after(() => srv.close())
  const rig = await fresh(t, { env: { LAKI_BATTERY_MS: '100' } })
  await rig.rpc('settingsSet', { pushAtMac: 'push', webhook: { url: `http://127.0.0.1:${(srv.address() as { port: number }).port}/topic`, format: 'json' } })
  const charge = (n?: number) => (n === undefined ? rmSync(join(rig.home, 'test-battery'), { force: true }) : writeFileSync(join(rig.home, 'test-battery'), String(n)))
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'long' })
  const c = await rig.connect()
  const notices = () => c.events.filter((e: any) => e.ev === 'notice')
  const low = () => pushed.filter(x => /Battery at/.test(JSON.stringify(x)))
  const work = async () => {
    const tab = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', prompt: 'slow work' })
    await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)?.status === 'running', 'a turn under way')
    return tab.id
  }

  charge(12)
  await sleep(500)
  assert.deepEqual([notices().length, low().length], [0, 0], 'no agent at work: nothing')
  const one = await work()
  await until(() => notices().length === 1 && low().length === 1, 'said')
  assert.deepEqual([notices()[0].title, notices()[0].choices], ['Battery at 12%, 1 agent is working', ['Keep going', 'Stop all 1']])
  charge(25) // under 30%: the same spell
  await sleep(300)
  charge(11)
  await sleep(500)
  assert.deepEqual([notices().length, low().length], [1, 1], 'once a spell')

  charge() // pmset didn't answer: the spell isn't over
  await sleep(300)
  charge(11)
  await sleep(400)
  assert.deepEqual([notices().length, low().length], [1, 1], 'no answer is no charge')

  // charged: its notice goes; low again: another
  charge(80)
  await until(() => c.events.some((e: any) => e.ev === 'alertDone' && e.id === notices()[0].id), 'its notice gone')
  charge(9)
  await until(() => notices().length === 2 && low().length === 2, 'said again')
  // another began meanwhile: asked again, none stopped; then both
  const two = await work()
  await rig.rpc('alertAnswer', { id: notices()[1].id, choice: 'Stop all 1' })
  await until(() => notices().length === 3, 'asked again')
  assert.deepEqual([notices()[2].title, notices()[2].choices, low().length], ['2 agents are working', ['Keep going', 'Stop all 2'], 2])
  const st = async (id: string) => (await rig.rpc('state')).tabs.find((x: any) => x.id === id).status
  assert.deepEqual([await st(one), await st(two)], ['running', 'running'])
  await rig.rpc('alertAnswer', { id: notices()[2].id, choice: 'Stop all 2' })
  await until(async () => (await st(one)) !== 'running' && (await st(two)) !== 'running', 'both stopped')
})
