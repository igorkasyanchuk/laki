// R29: a bot's background commands (laki_bot_run background): a stop ends them, SIGKILL for one that traps SIGTERM; a
// daemon killed outright leaves them, and the next takes back each whose pid runs with the same start time (Stop works),
// the rest dropped
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { cutMiddle, Kept } from '../src/daemon/bothEnds.ts'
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

async function botRig(t: Parameters<typeof fresh>[0], env: Record<string, string> = {}) {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, ...env } })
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
  return { rig, b, file, start, or }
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
  assert.ok(big.out.length > 32_000 && big.out.length <= 32 << 10 && big.out.startsWith('xxx') && big.out.includes(' KB left out …'), String(big.out.length))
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
  assert.match(a.text, /on `echo kept`\?.* Folder: `~?\/[^`]*\/bots\/[^`]+\/work`\. Past 5 minutes it goes on in the background\.$/)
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

test('A136: a background command that ends by itself is told to its bot once, with its exit code and last lines, secrets masked; one stopped is not; one a restart took back is', { skip: process.platform !== 'darwin' }, async t => {
  const { rig, b, start, or } = await botRig(t)
  await rig.rpc('botVaultSet', { id: b.id, name: 'OWN', sites: ['x.example.com'], value: 'fake-vault-value' })
  const heard = () => or.answers.push(reply({ content: 'Seen.' })) // its wake-up's answer
  const lines = async () => (await rig.rpc('aiState', { chat: `bot:${b.id}` })).chat.filter((m: any) => m.laki && /background command ended/.test(m.text)).map((m: any) => m.text)
  await start('sleep 1; echo built; echo fake-vault-value')
  heard()
  const [ok] = await until(async () => (l => l.length === 1 && l)(await lines()), 'told')
  assert.match(ok, /ended after \d+ s with exit 0: sleep 1; echo built/)
  assert.match(ok, /```text\nbuilt\n/)
  assert.ok(!ok.includes('fake-vault-value'))
  await until(async () => (await rig.rpc('aiState', { chat: `bot:${b.id}` })).chat.at(-1)?.text === 'Seen.', 'answered')
  await start('sleep 1; exit 3')
  heard()
  await until(async () => /with exit 3/.test((await lines())[1] ?? ''), 'the failed one too')
  await until(async () => (await rig.rpc('aiState', { chat: `bot:${b.id}` })).chat.at(-1)?.text === 'Seen.', 'answered')
  const pid = await start('sleep 30')
  await rig.rpc('botProcStop', { id: b.id, pid })
  await until(() => !group(pid), 'stopped')
  const last = await start('sleep 3; echo gone')
  const was = rig.info().pid
  process.kill(was, 'SIGKILL')
  await until(() => { try { return process.kill(was, 0), false } catch { return true } }, 'the daemon gone')
  await rig.start()
  await until(() => !group(last), 'it ended')
  heard()
  for (let i = 0; i < 2; i++) await rig.rpc('scheduleTick', {})
  await until(async () => (await lines()).length === 3, 'told after the restart')
  assert.match((await lines())[2], /while Laki could not see its exit code: sleep 3; echo gone/)
  await until(async () => (await rig.rpc('aiState', { chat: `bot:${b.id}` })).chat.at(-1)?.text === 'Seen.', 'answered')
  await start("sleep 1; i=0; while [ $i -lt 3000 ]; do echo \"ok $i adds an item\"; i=$((i+1)); done; echo '# fail 1'")
  heard()
  const long = await until(async () => (await lines())[3], 'a long one')
  assert.match(long, /```text\nok 0 adds an item\n[\s\S]*… 2,9\d\d lines \(\d+ KB\) left out …\n[\s\S]*# fail 1\n/, 'C56: how much is left out, honest')
})

test('A193: a command past its time goes on in the background and its end is told, over a restart too; no room: stopped, that said; a big output cut, its exit code its own', { skip: process.platform !== 'darwin' }, async t => {
  const { rig, b, or, start } = await botRig(t, { LAKI_BOT_FG_MS: '600' })
  const run = async (cmd: string) => {
    or.answers.push(call('laki_bot_run', { cmd }), reply({ content: 'Ok.' }))
    await rig.rpc('botAsk', { id: b.id, text: 'run it' })
    return JSON.parse(text(or.hits.at(-1)!.body.messages.at(-1)))
  }
  assert.deepEqual(await run('echo quick; exit 3'), { exit: 3, out: 'quick\n' })
  const big = await run("head -c 200000 /dev/zero | tr '\\0' x; echo end; exit 4")
  assert.deepEqual([big.exit, big.cut, big.out.length <= 9000, /^x{3000,}\n… \d+ KB left out: .+\/scratch\/run-[\da-f-]+\.log …\nx+end\n$/.test(big.out)], [4, true, true, true])
  // past its time: its pid and what it printed so far, then its end, once
  or.answers.push(call('laki_bot_run', { cmd: 'echo early; sleep 1.5; echo late' }), reply({ content: 'It runs.' }), reply({ content: 'It passed.' }))
  await rig.rpc('botAsk', { id: b.id, text: 'run it' })
  const on = JSON.parse(text(or.hits.at(-1)!.body.messages.at(-1)))
  assert.deepEqual([on.running, on.pid > 1, on.out], [true, true, 'early\n'])
  assert.match(on.note, /goes on in the background: end your turn/)
  const view = async () => (await rig.rpc('state')).bots.find((x: any) => x.id === b.id)
  assert.equal((await view()).procs.some((p: any) => p.pid === on.pid && p.exit === undefined), true, 'its strip has it, with Stop')
  assert.match(JSON.stringify(await rig.rpc('botActs', { id: b.id })), /"kind":"run","label":"echo early/)
  await until(() => or.hits.some(h => /exit(?:ed)?[^"]*0[\s\S]*late/.test(text(h.body.messages.at(-1)))), 'its end told')
  const told = or.hits.length
  await new Promise(r => setTimeout(r, 400))
  assert.equal(or.hits.length, told, 'once')
  // the turn's Stop before that ends its group
  or.answers.push(call('laki_bot_run', { cmd: 'echo $$ > pid.txt; sleep 30' }))
  const asked = rig.rpc('botAsk', { id: b.id, text: 'run it' }).catch(() => {})
  const pid = Number(await until(() => (f => existsSync(f) && readFileSync(f, 'utf8').trim())(join(rig.data, 'bots', b.id, 'work/pid.txt')), 'it runs'))
  await rig.rpc('aiStop', { chat: `bot:${b.id}` })
  await asked
  await until(() => !group(pid) && (() => { try { return process.kill(pid, 0), false } catch { return true } })(), 'its group gone')
  // moved, then the daemon killed: the next one tells its end
  or.answers.push(call('laki_bot_run', { cmd: 'sleep 4' }), reply({ content: 'It runs.' }))
  await rig.rpc('botAsk', { id: b.id, text: 'run it' })
  const kept = JSON.parse(text(or.hits.at(-1)!.body.messages.at(-1)))
  await until(() => JSON.parse(readFileSync(join(rig.data, 'bots', b.id, 'procs.json'), 'utf8')).some((x: any) => x.pid === kept.pid && x.lstart), 'kept for a restart')
  const was = rig.info().pid
  process.kill(was, 'SIGKILL')
  await until(() => (() => { try { return process.kill(was, 0), false } catch { return true } })(), 'the daemon gone')
  await rig.start()
  or.answers.push(reply({ content: 'I see.' }))
  await until(async () => (await rig.rpc('scheduleTick', { now: Date.now() }), or.hits.some(h => /sleep 4/.test(text(h.body.messages.at(-1))) && /ended/.test(text(h.body.messages.at(-1))))), 'its end told after the restart', 15000)
  // eight at work already: stopped, and it says that
  const pids: number[] = []
  t.after(() => pids.forEach(p => group(p) && process.kill(-p, 'SIGKILL')))
  for (let i = 0; i < 8; i++) pids.push(await start(`sleep ${60 + i}`))
  assert.match((await run('sleep 5')).exit, /^over 5 minutes, and 8 of its commands are at work in the background already: stopped$/)
})

test("A193: it moves to the background before its CLI gives up on the call, the time its card waited counted", { skip: process.platform !== 'darwin' }, async t => {
  const ms = (file: string, re: RegExp) => Number(re.exec(readFileSync(join(import.meta.dirname, '../src/daemon', file), 'utf8'))![1].replaceAll('_', ''))
  const cli = Math.min(ms('ai.ts', /MCP_TOOL_TIMEOUT: '(\d+)'/), 1000 * ms('ai.ts', /mcp_servers\.laki\.tool_timeout_sec=(\d+)/))
  assert.ok(ms('botWork.ts', /LAKI_BOT_FG_MS\) \|\| ([\d_]+)/) <= cli - 10_000)
  const { rig, b, or } = await botRig(t, { LAKI_BOT_FG_MS: '2000' })
  await rig.rpc('botSet', { id: b.id, level: 'ask' })
  or.answers.push(call('laki_bot_run', { cmd: 'echo early; sleep 1.5' }), reply({ content: 'It runs.' }), reply({ content: 'It ended.' }))
  const asked = rig.rpc('botAsk', { id: b.id, text: 'run it' })
  const card = await until(async () => (await rig.rpc('aiState', { chat: `bot:${b.id}` })).chat.findLast((m: any) => m.ask?.perm && m.ask.picked === undefined), 'its card')
  await new Promise(r => setTimeout(r, 1200))
  await rig.rpc('aiAnswer', { chat: `bot:${b.id}`, id: card.ask.id, n: 0 })
  await asked
  const r = JSON.parse(text(or.hits[1].body.messages.at(-1)))
  assert.deepEqual([r.running, r.pid > 1], [true, true], JSON.stringify(r))
})

test('C56: cutMiddle: short whole; both ends at line ends, how much went and where; one long line; no half characters', () => {
  assert.equal(cutMiddle('a\nb\n', 4), 'a\nb\n')
  const lines = Array.from({ length: 1400 }, (_, i) => `ok ${i + 1} adds an item`).join('\n') + '\n'
  const cut = cutMiddle(lines, 1000, '/b/scratch/run-7.log')
  assert.ok(cut.length <= 1000 && cut.length > 800, String(cut.length))
  const [head, gap, tail] = /^([\s\S]*\n)(… [^\n]+ …)\n([\s\S]*)$/.exec(cut)!.slice(1)
  assert.ok(lines.startsWith(head) && lines.endsWith(tail) && head.startsWith('ok 1 ') && tail.endsWith('ok 1400 adds an item\n'))
  assert.match(tail, /^ok \d+ adds/, 'from a line start')
  const n = lines.split('\n').length - head.split('\n').length - tail.split('\n').length + 1
  assert.equal(gap, `… ${n.toLocaleString('en-US')} lines (${Math.ceil((lines.length - head.length - tail.length) / 1024)} KB) left out: /b/scratch/run-7.log …`)
  const long = cutMiddle('🎉'.repeat(5000), 1001)
  assert.match(long, /^🎉+\n… \d+ KB left out …\n🎉+$/u, 'one long line, no emoji in halves')
  assert.match(cutMiddle('Привіт '.repeat(5000), 500), /^(?:Привіт )+П?р?и?в?і?т?\n… 6\d KB left out …\n/u)
  // as it comes, a piece at a time: the same; past what it keeps, its ends and an honest count
  const kept = new Kept(100, 200)
  for (const c of lines.match(/[\s\S]{1,777}/g)!) kept.add(c)
  assert.match(kept.text(), /^ok 1 adds an item\n[\s\S]*… 1,\d{3} lines \(\d+ KB\) left out …\n(?:ok \d+ adds an item\n)+$/)
  const all = new Kept(1 << 20, 1 << 20)
  for (const c of lines.match(/[\s\S]{1,777}/g)!) all.add(c)
  assert.equal(all.text(), lines)
  const secret = 'fake-' + 'value'
  const near = new Kept(1000, 1000)
  near.add(`${'x'.repeat(196)}${secret}${'y'.repeat(600)}`)
  assert.ok(!/fake|alue/.test(near.text(560, s => s.replaceAll(secret, '[vault:X]'))), 'masked before it is cut')
})

test('C56: a bot sees both ends of a long output and where all of it is, its vault masked there; a short one has no file; a background one keeps its first lines', { skip: process.platform !== 'darwin' }, async t => {
  const { rig, b, or, start } = await botRig(t)
  await rig.rpc('botVaultSet', { id: b.id, name: 'OWN', sites: ['x.example.com'], value: 'fake-vault-value' })
  const run = async (a: object) => {
    or.answers.push(call('laki_bot_run', a), reply({ content: 'Ok.' }))
    await rig.rpc('botAsk', { id: b.id, text: 'run it' })
    return JSON.parse(text(or.hits.at(-1)!.body.messages.at(-1)))
  }
  const scratch = join(rig.data, 'bots', b.id, 'artifacts/scratch')
  const noisy = "echo 'not ok 3 keeps a discount'; i=0; while [ $i -lt 7000 ]; do echo \"ok $i adds an item to the cart\"; i=$((i+1)); [ $i = 3500 ] && echo fake-vault-value; done; echo '# fail 1'"
  assert.equal((await run({ cmd: 'echo short' })).out, 'short\n')
  assert.equal(existsSync(scratch), false, 'no file')
  const r = await run({ cmd: `${noisy}; echo why >&2; exit 1` })
  assert.deepEqual([r.exit, r.err], [1, 'why\n'])
  assert.match(r.out, /^not ok 3 keeps a discount\nok 0 [\s\S]*\n… 6,\d{3} lines \(\d+ KB\) left out: \S+\/scratch\/run-[\da-f-]+\.log …\n[\s\S]*\n# fail 1\n$/)
  const file = /left out: (\S+)/.exec(r.out)![1]
  const whole = readFileSync(file, 'utf8')
  assert.equal(statSync(file).mode & 0o777, 0o600)
  assert.equal(whole.split('\n').length, 7007, 'every line, and what it said on stderr')
  assert.ok(whole.endsWith('# fail 1\n\n[stderr]\nwhy\n') && whole.includes('[vault:OWN]') && !whole.includes('fake-vault-value'))
  or.answers.push(call('laki_bot_read', { path: file, from: 3500 }), reply({ content: 'Ok.' }))
  await rig.rpc('botAsk', { id: b.id, text: 'read on' })
  assert.match(text(or.hits.at(-1)!.body.messages.at(-1)), /ok 3498 adds an item/, 'it reads the rest there')
  assert.deepEqual((await rig.rpc('botArtifacts', { id: b.id })).filter((x: any) => /run-/.test(x.name)), [], 'not one of its artifacts')
  await start(`${noisy}; sleep 20`)
  const ps = await until(async () => (o => /# fail 1/.test(o) && o)((await run({ ps: true })).procs.at(-1).out), 'its end so far')
  assert.match(ps, /^not ok 3 keeps a discount\n[\s\S]*… 6,\d{3} lines \(\d+ KB\) left out …\n[\s\S]*# fail 1\n$/)
  utimesSync(file, new Date(), new Date(Date.now() - 8 * 86400e3))
  await rig.rpc('storageTidy', {})
  assert.equal(existsSync(file), false, "gone after a week, as a workspace's scratch/")
  // its scratch/ made a link by a command of its: what's there stays
  const out = join(rig.home, 'notes')
  mkdirSync(out)
  writeFileSync(join(out, 'old.txt'), 'mine')
  utimesSync(join(out, 'old.txt'), new Date(), new Date(Date.now() - 30 * 86400e3))
  rmSync(scratch, { recursive: true, force: true })
  symlinkSync(out, scratch)
  await rig.rpc('storageTidy', {})
  assert.equal(readFileSync(join(out, 'old.txt'), 'utf8'), 'mine', 'a link never followed')
})
