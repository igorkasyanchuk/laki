import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { napAdd } from '../src/daemon/flowSleep.ts'
import { silentKeep, silentOf, silentOver, silentSign, silentStart, silentTick, silentTool } from '../src/daemon/botSilent.ts'
import { BOT_KEY, fresh, sleep, until } from './helpers.ts'

// A134: a claude first on PATH: with ~/hang its turn says one line (~/hang's a tool's start, if it says so) and hangs, else the fake one
const hangs = (home: string) => {
  mkdirSync(join(home, 'bin'), { recursive: true })
  const real = new URL('./fakes/claude', import.meta.url).pathname
  writeFileSync(join(home, 'bin', 'claude'), `#!/usr/bin/env node
const fs = require('fs')
const f = process.env.HOME + '/hang'
if (process.argv[2] === '-p' && process.argv.includes('--mcp-config') && fs.existsSync(f)) {
  fs.appendFileSync(process.env.HOME + '/runs', 'run\\n')
  console.log(JSON.stringify({ type: 'system', subtype: 'init', session_id: 'sess-h', model: 'fake' }))
  if (fs.readFileSync(f, 'utf8') === 'tool') console.log(JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 'toolu_1', name: 'Bash', input: { command: 'make' } }] } }))
  setInterval(() => {}, 1000)
} else require('child_process').spawn(process.execPath, [${JSON.stringify(real)}, ...process.argv.slice(2)], { stdio: 'inherit' }).on('exit', c => process.exit(c ?? 1))
`)
  chmodSync(join(home, 'bin', 'claude'), 0o755)
}
const chatOf = async (rig: any, bot: any) => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })) as { busy: boolean; chat: { role: string; text: string }[] }
const lines = async (rig: any, bot: any, re: RegExp) => (await chatOf(rig, bot)).chat.filter(m => re.test(m.text)).length
const view = async (rig: any, bot: any) => (await rig.rpc('state')).bots.find((b: any) => b.id === bot.id)

test("A134: a silent turn is said once; a wake-up is ended and its event comes again; the user's turn goes on till Stop", async t => {
  const rig = await fresh(t, { env: { LAKI_BOT_SILENT_MS: '600,1500,60000', LAKI_BOT_RETRY_MS: '300,300,300', LAKI_QUIET_MS: '300' } })
  hangs(rig.home)
  const hang = join(rig.home, 'hang')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Quiet', backend: 'claude' })
  // yours: said once, never ended by Laki; Keep waiting starts the clock over, with no second line
  writeFileSync(hang, '')
  const mine = rig.rpc('botAsk', { id: bot.id, text: 'look' }).catch((e: Error) => e.message)
  await until(async () => (await view(rig, bot)).silent?.length === 1, 'the strip')
  assert.equal(await lines(rig, bot, /Nothing from Claude Code for/), 1)
  await rig.rpc('botKeepWaiting', { id: bot.id, chat: `bot:${bot.id}` })
  assert.equal((await view(rig, bot)).silent, undefined)
  await sleep(1800) // past the end of a turn of Laki's: this one goes on
  assert.equal((await chatOf(rig, bot)).busy, true)
  assert.equal(await lines(rig, bot, /Nothing from Claude Code for/), 1)
  await rig.rpc('aiStop', { chat: `bot:${bot.id}` })
  assert.match(String(await mine), /stopped/)
  await assert.rejects(rig.rpc('botKeepWaiting', { id: bot.id, chat: `bot:${bot.id}` }), /that turn is over/)
  // a wake-up: ended, its event again, read once the agent works
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'codex', name: 'side', bot: bot.id, botKey: BOT_KEY })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await rig.rpc('hook', { tab: tab.id, state: 'done', payload: { last_assistant_message: 'all built' } })
  await until(async () => (await lines(rig, bot, /Stopped after .* of silence/)) >= 1, 'ended')
  assert.ok(existsSync(hang))
  rmSync(hang)
  await until(async () => (await lines(rig, bot, /The update is tried again at/)) >= 1, 'said when')
  await until(async () => (await chatOf(rig, bot)).chat.some(m => m.role === 'ai' && /asked: .*all built/s.test(m.text)), 'its event read')
})

test("A134: a routine's ask ended for its silence is asked again, as the provider's own failure is", async t => {
  const rig = await fresh(t, { env: { LAKI_BOT_SILENT_MS: '500,1000,60000', LAKI_BOT_RETRY_MS: '300,300,300', LAKI_RUN_ENDED_MS: '100' } })
  hangs(rig.home)
  const hang = join(rig.home, 'hang')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Sweeper', backend: 'claude', projects: [p.id] })
  const s = await rig.rpc('scheduleSet', { askBot: bot.id, prompt: 'Check my PRs', when: 'every day at 9am', name: 'Sweep' })
  const run = async () => ((await rig.rpc('state')).runs ?? []).find((r: any) => r.schedule === s.id)
  writeFileSync(hang, '')
  await rig.rpc('scheduleTick', { now: s.next })
  await until(async () => (await lines(rig, bot, /Stopped after .* of silence/)) >= 1, 'ended')
  rmSync(hang)
  assert.match((await until(async () => (r => r?.state !== 'running' && r)(await run()), 'its run ended')).said, /asked: .*from a routine/)
  assert.equal((await run()).state, 'done')
})

test("A134: a command of codex's own at work is no silence", async t => {
  const rig = await fresh(t, { env: { LAKI_BOT_SILENT_MS: '2000,4000,60000' } })
  mkdirSync(join(rig.home, 'bin'), { recursive: true })
  writeFileSync(join(rig.home, 'bin', 'codex'), `#!/usr/bin/env node
if (process.argv[2] !== 'exec') process.exit(0)
console.log(JSON.stringify({ type: 'thread.started', thread_id: 'th-1' }))
console.log(JSON.stringify({ type: 'item.started', item: { id: 'item_1', type: 'command_execution', command: 'make' } }))
setTimeout(() => console.log(JSON.stringify({ type: 'item.completed', item: { id: 'item_1', type: 'command_execution', exit_code: 0 } })), 6000)
setInterval(() => {}, 1000)
`)
  chmodSync(join(rig.home, 'bin', 'codex'), 0o755)
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Builder', backend: 'codex' })
  const ask = rig.rpc('botAsk', { id: bot.id, text: 'build it' }).catch((e: Error) => e.message)
  await until(async () => (await chatOf(rig, bot)).busy, 'at work')
  await sleep(4500) // past the silence a codex slow to start may have
  assert.equal(await lines(rig, bot, /Nothing from/), 0)
  await until(async () => (await lines(rig, bot, /Nothing from Codex/)) === 1, 'silent once it ended')
  await rig.rpc('aiStop', { chat: `bot:${bot.id}` })
  await ask
})

test('A134: an ACP agent that went silent is said once too', async t => {
  const rig = await fresh(t, { env: { LAKI_BOT_SILENT_MS: '500,1000,60000' } })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Grokker', backend: 'grok' })
  const ask = rig.rpc('botAsk', { id: bot.id, text: 'wait for it' }).catch((e: Error) => e.message)
  await until(async () => (await view(rig, bot)).silent?.length === 1, 'the strip')
  await sleep(1500) // past the end of a turn of Laki's
  assert.equal(await lines(rig, bot, /Nothing from Grok for/), 1)
  assert.equal((await chatOf(rig, bot)).busy, true)
  await rig.rpc('aiStop', { chat: `bot:${bot.id}` })
  await ask
})

test("A134: a tool at work, an ask that waits on you and the Mac's sleep are no silence; a tool over 30 minutes is", () => {
  const M = 60_000
  const t0 = Date.now()
  const said: string[] = []
  const ended: string[] = []
  let waits = false
  const h = { waits: () => waits, end: (c: string) => (ended.push(c), silentOver(c)), note: (c: string) => said.push(c), push: () => {} }
  // the tick every minute, as the daemon's (a gap reads as the Mac's sleep)
  let at = t0
  const go = (min: number) => { for (const to = at + min * M; at < to; ) silentTick(h, (at += M)) }
  silentStart('bot:x', { by: 'Claude Code', bot: 'X', yours: false })
  silentSign('bot:x', t0)
  silentTool('bot:x', 'a', true)
  go(29)
  assert.deepEqual([said, ended], [[], []], 'a tool at work')
  waits = true
  go(30)
  assert.deepEqual([said, ended], [[], []], 'an open card')
  waits = false
  go(9)
  assert.equal(said.length, 0)
  go(2)
  assert.deepEqual(said, ['bot:x'], 'the tool is past its 30 minutes: silent')
  silentKeep('bot:x')
  silentSign('bot:x', at)
  assert.deepEqual(silentOf(() => true), [])
  napAdd(at + M, at + 60 * M)
  at += 60 * M
  silentTick(h, at)
  go(8)
  assert.deepEqual(silentOf(() => true), [], 'the Mac slept')
  go(3)
  assert.equal(silentOf(() => true).length, 1)
  assert.deepEqual([said.length, ended], [1, []], 'once a turn')
  go(10)
  assert.deepEqual(ended, ['bot:x'])
})
