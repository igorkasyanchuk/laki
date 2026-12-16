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

test("U32: a background command's Log: its output while it runs and once it ended, secrets masked; Laki's window's only", { skip: process.platform !== 'darwin' }, async t => {
  const { rig, b, start } = await botRig(t)
  const made = `ghp_${'a1B2c3D4'.repeat(4)}`
  await rig.rpc('botVaultSet', { id: b.id, name: 'OWN', sites: ['x.example.com'], value: 'fake-vault-value' })
  const pid = await start(`printf '\\033[32mready\\033[0m\\n'; echo ${made}; echo fake-vault-value; sleep 30`)
  t.after(() => group(pid) && process.kill(-pid, 'SIGKILL'))
  const read = (p: unknown = pid, id = b.id) => rig.rpc('botProcOut', { id, pid: p })
  const x = await until(async () => (r => r.out.split('\n').length > 3 && r)(await read()), 'its output')
  assert.match(x.out, /^ready\n/, 'no colors')
  for (const v of [made, 'fake-vault-value']) assert.ok(!JSON.stringify(x).includes(v), `${v} masked, in its command too`)
  assert.deepEqual([x.pid, x.exit, x.end, typeof x.at, x.cwd.startsWith('/')], [pid, undefined, undefined, 'number', true])
  await rig.rpc('botProcStop', { id: b.id, pid })
  const ended = await until(async () => (r => r.end && r)(await read()), 'ended')
  assert.deepEqual([ended.exit, ended.out], ['stopped', x.out])
  const long = await start("head -c 60000 /dev/zero | tr '\\0' x; echo end; sleep 30")
  t.after(() => group(long) && process.kill(-long, 'SIGKILL'))
  const big = await until(async () => (r => r.out.endsWith('xend\n') && r)(await read(long)), 'the long one written')
  assert.equal(big.out.length, 32 << 10)
  assert.equal((await rig.rpc('state')).bots.find((y: any) => y.id === b.id).procs.some((p: any) => 'out' in p), false, 'not in the view')
  await assert.rejects(read(1), /no command of its with pid 1/)
  await assert.rejects(read(pid, 'nope'), /no bot/)
  const { port, token } = rig.info()
  const cli = await fetch(`http://127.0.0.1:${port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ method: 'botProcOut', params: { id: b.id, pid } }) })
  assert.match(await cli.text(), /only Laki's window reads/)
})

// S38: at Ask me, its card says the folder and whether it stays running; Always for one it waits for never lets the same
// one through in the background
test("S38: a command's card: its folder, that it stays running; Always for it asks again in the background", { skip: process.platform !== 'darwin' }, async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const b = await rig.rpc('botAdd', { name: 'Runner', level: 'ask' })
  const open = async () => (await rig.rpc('aiState', { chat: `bot:${b.id}` })).chat.findLast((m: any) => m.ask?.perm && m.ask.picked === undefined)
  const run = (args: object) => {
    or.answers.push(call('laki_bot_run', args), reply({ content: 'Done.' }))
    return rig.rpc('botAsk', { id: b.id, text: 'run it' })
  }
  const first = run({ cmd: 'echo kept' })
  const a = await until(open, 'its card')
  assert.match(a.text, /on `echo kept`\?.* Folder: `~?\/[^`]*\/bots\/[^`]+\/work`\.$/)
  assert.deepEqual(a.ask.options, ['Allow once', 'Always: echo kept …', 'Deny'])
  await rig.rpc('aiAnswer', { chat: `bot:${b.id}`, id: a.ask.id, n: 1 })
  await first
  await run({ cmd: 'echo kept' })
  assert.equal(await open(), undefined, 'kept: not asked')
  assert.deepEqual(JSON.parse(text(or.hits.at(-1)!.body.messages.at(-1))), { exit: 0, out: 'kept\n' })
  const back = run({ cmd: 'echo kept', background: true })
  const c = await until(open, 'asked again')
  assert.match(c.text, / Stays running after the reply\.$/)
  assert.deepEqual(c.ask.options, ['Allow once', 'Always: echo kept …, in the background', 'Deny'])
  await rig.rpc('aiAnswer', { chat: `bot:${b.id}`, id: c.ask.id, n: 2 })
  await back
  assert.match(text(or.hits.at(-1)!.body.messages.at(-1)), /The user said no/)
  assert.deepEqual((await rig.rpc('state')).bots.find((x: any) => x.id === b.id).allowTools, ['Bash(echo kept:*)'])
})
