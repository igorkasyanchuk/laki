// F117: a script, a dev server or a long shell command that ended while nobody looked (daemon/scriptEnd.ts)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { endWords, endWorth, progOf } from '../src/daemon/scriptEnd.ts'
import { fresh, sleep, until } from './helpers.ts'

test('F117: what is worth telling, and its words', () => {
  const worth = (kind: 'script' | 'dev' | 'shell', code: number | undefined, s: number) => endWorth({ kind, code, ms: s * 1000 }, 30_000)
  assert.deepEqual([worth('script', 1, 1), worth('script', 0, 5), worth('script', 0, 31), worth('script', 130, 60)], [true, false, true, false])
  assert.deepEqual([worth('dev', 0, 1), worth('dev', 1, 1), worth('dev', 143, 90)], [true, true, false], 'one ended by hand')
  assert.deepEqual([worth('shell', undefined, 31), worth('shell', undefined, 61), worth('shell', 2, 1)], [false, true, true])
  assert.equal(endWords('Test', 'cart-ui', { kind: 'script', code: 1, ms: 118_000 }), 'Test failed in cart-ui · exit 1 · 2 min')
  assert.deepEqual(['npm run build', 'DEPLOY_PASS=hunter2 ./deploy prod', `A='x y' B="z" C= make`, 'PIN=4821', ''].map(progOf), ['npm', './deploy', 'make', '', ''], 'never a value set before it')
  assert.equal(endWords('Dev', 'cart-ui', { kind: 'dev', code: 0, ms: 4_000 }), 'Dev stopped in cart-ui · 4 s')
})

test('F117: a failing script tells, a short good one, a watched one and one stopped by hand do not; a shell with marks says its code; a bell rings once', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { test: 'sleep 0.3; exit 3', lint: 'true', format: 'sleep 30' } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'cart-ui' })
  const c = await rig.connect()
  t.after(() => c.close())
  const told = (tab: string) => c.events.filter((e: any) => e.ev === 'script' && e.tab === tab)
  const tabOf = async (id: string) => (await rig.rpc('state')).tabs.find((x: any) => x.id === id)

  const bad = await rig.rpc('run', { ws: ws.id, script: 'test' })
  const said: any = await until(() => told(bad.id)[0], 'it says so')
  assert.match(said.text, /failed in cart-ui · exit 3 · 1 s$/)
  assert.equal(said.failed, true)
  assert.equal((await tabOf(bad.id)).ended, true, 'its dot')
  await rig.rpc('seen', { tab: bad.id })
  assert.equal((await tabOf(bad.id)).ended, undefined)

  const good = await rig.rpc('run', { ws: ws.id, script: 'lint' })
  await until(async () => (await tabOf(good.id))?.status === 'exited', 'it ended')

  // stopped by hand: Ctrl+C in its terminal
  const long = await rig.rpc('run', { ws: ws.id, script: 'format' })
  await until(async () => (await tabOf(long.id))?.status === 'running', 'it runs')
  await sleep(300)
  await rig.rpc('input', { tab: long.id, data: '\x03' })
  await until(async () => (await tabOf(long.id))?.status === 'exited', 'it stopped')

  const sh = await rig.rpc('tabNew', { ws: ws.id, preset: 'shell' })
  const run = (cmd: string, code: number) => rig.rpc('input', { tab: sh.id, data: `printf '\\033]133;A\\007$ \\033]133;B\\007${cmd}\\r\\n\\033]133;C\\007'; sleep 0.2; printf 'x\\r\\n\\033]133;D;${code}\\007'\r` })
  await run('make web', 2)
  assert.match(((await until(() => told(sh.id)[0], 'the shell says so')) as any).text, /^make web failed in cart-ui · exit 2/)
  await rig.rpc('tabBell', { id: sh.id })
  await run('make ok', 0)
  assert.match(((await until(() => told(sh.id)[1], 'the bell')) as any).text, /^make ok finished in cart-ui · 1 s/)
  assert.equal((await tabOf(sh.id)).bell, undefined, 'once')
  await run('make ok', 0)

  // looked at: a dot nor a word
  await c.call('view', { tab: sh.id, tabs: [sh.id], focused: true, shown: true })
  await run('make again', 2)
  await sleep(700)
  assert.deepEqual([told(sh.id).length, told(good.id).length, told(long.id).length], [2, 0, 0])
  await assert.rejects(rig.rpc('tabBell', { id: 'nope' }), /nope/)
})
