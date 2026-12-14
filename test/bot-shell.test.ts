// R29: a bot's background commands (laki_bot_run background): a stop ends them, SIGKILL for one that traps SIGTERM; a
// daemon killed outright leaves them, and the next takes back each whose pid runs with the same start time (Stop works),
// the rest dropped
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, openrouter, reply, until } from './helpers.ts'

const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
const text = (m: any) => (typeof m.content === 'string' ? m.content : m.content.map((x: any) => x.text).join(''))
const group = (pid: number) => {
  try {
    return process.kill(-pid, 0)
  } catch {
    return false
  }
}

async function botRig(t: Parameters<typeof fresh>[0]) {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const b = await rig.rpc('botAdd', { name: 'Runner' })
  await rig.rpc('botSet', { id: b.id, level: 'full', confirm: 'FULL' })
  const file = join(rig.data, 'bots', b.id, 'procs.json')
  const start = async (cmd: string) => {
    or.answers.push(call('laki_bot_run', { cmd, background: true }), reply({ content: 'Started.' }))
    await rig.rpc('botAsk', { id: b.id, text: 'start it' })
    const { pid } = JSON.parse(text(or.hits.at(-1)!.body.messages.at(-1)))
    assert.ok(pid > 1)
    await until(() => existsSync(file) && JSON.parse(readFileSync(file, 'utf8')).some((x: any) => x.pid === pid && x.lstart), 'kept in procs.json')
    return pid as number
  }
  return { rig, b, file, start }
}

test('R29: a stop ends a bot command that traps SIGTERM (SIGKILL past its grace), procs.json gone', { skip: process.platform !== 'darwin' }, async t => {
  const { rig, file, start } = await botRig(t)
  const pid = await start("trap '' TERM; echo ready; sleep 30")
  t.after(() => group(pid) && process.kill(-pid, 'SIGKILL'))
  assert.equal(statSync(file).mode & 0o777, 0o600)
  await rig.stop()
  await until(() => !group(pid), 'its whole group gone')
  assert.ok(!existsSync(file))
})

test('R29: a daemon killed outright: the next takes back a command with its start time, drops one with another, and Stop ends it', { skip: process.platform !== 'darwin' }, async t => {
  const { rig, b, file, start } = await botRig(t)
  const pid = await start('sleep 30')
  t.after(() => group(pid) && process.kill(-pid, 'SIGKILL'))
  const was = rig.info().pid
  process.kill(was, 'SIGKILL')
  await until(() => !group(was) && (() => { try { return process.kill(was, 0), false } catch { return true } })(), 'the daemon gone')
  assert.ok(group(pid), 'its command runs on')
  // another pid in it, running but started at another time (this test's own): never taken, never signalled
  const kept = JSON.parse(readFileSync(file, 'utf8'))
  writeFileSync(file, JSON.stringify([...kept, { pid: process.pid, cmd: 'not its', cwd: '/', at: Date.now(), lstart: 'Mon Jan  1 00:00:00 2001' }]), { mode: 0o600 })
  await rig.start()
  const procs = async () => (await rig.rpc('state')).bots.find((x: any) => x.id === b.id).procs ?? []
  const back = await until(async () => (l => l.length && l)(await procs()), 'taken back')
  assert.deepEqual(back.map((x: any) => [x.pid, x.cmd, x.adopted, x.exit]), [[pid, 'sleep 30', true, undefined]])
  await until(() => JSON.parse(readFileSync(file, 'utf8')).length === 1, 'the other dropped from procs.json')
  await rig.rpc('botProcStop', { id: b.id, pid })
  await until(() => !group(pid), 'Stop ended its group')
  assert.ok(!existsSync(file))
  assert.equal((await procs())[0].exit, 'stopped')
})
